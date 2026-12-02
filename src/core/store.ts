import {
  chatCompleteSchema,
  isChatMessage,
  messagesPageSchema,
  messageUpdatedSchema,
  roomSchema,
  type TextContent,
  type ZetaMessage,
} from "./schema";
import type { RoomRecord, StoredMessage } from "./types";
import type { TargetKind } from "./urls";

export function emptyRoom(roomId: string): RoomRecord {
  return { roomId, plotName: null, characters: [], messages: {}, updatedAt: "" };
}

export function toStoredMessage(message: ZetaMessage, requestedAt: string): StoredMessage {
  return {
    id: message.id,
    sender: message.sender.type,
    parts: message.contents
      .filter((content): content is TextContent => content.type === "TEXT")
      .map((content) => ({
        speaker: content.speakerName,
        position: content.position,
        text: content.text,
      })),
    candidateId: message.candidateId,
    time: message.messageTime,
    isIntro: message.isIntro,
    requestedAt,
  };
}

// id 기준 upsert -> 같은 id가 다시 오면 새 값으로 변경 
export function mergeMessages(record: RoomRecord, incoming: StoredMessage[]): RoomRecord {
  const messages = { ...record.messages };
  let updatedAt = record.updatedAt;
  for (const message of incoming) {
    const existing = messages[message.id];
    // 먼저 보낸 요청의 응답이 늦게 도착한 것이면 버린다. 도착 순서가 아니라 요청 순서가 기준
    if (existing && existing.requestedAt > message.requestedAt) continue;
    messages[message.id] = message;
    updatedAt = later(updatedAt, message.requestedAt);
  }
  return { ...record, messages, updatedAt };
}

function later(a: string, b: string): string {
  return a > b ? a : b;
}

// 메시지 id는 시간순이 아닌 time으로 정렬하고, 같으면 id로 순서를 고정
export function sortedMessages(record: RoomRecord): StoredMessage[] {
  return Object.values(record.messages).sort((a, b) => {
    const timeDifference = Date.parse(a.time) - Date.parse(b.time);
    if (timeDifference !== 0) return timeDifference;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });
}

// 관찰한 응답 하나를 방 레코드에 반영하고, 응답이 예상한 모양이 아니면 null
export function applyEvent(
  record: RoomRecord,
  kind: TargetKind,
  payload: unknown,
  requestedAt: string,
): RoomRecord | null {
  // 이미지뿐인 메시지처럼 글이 하나도 없으면 리캡에 쓸 것이 없으므로 저장하지 않는다.
  const toStored = (messages: ZetaMessage[]) =>
    messages
      .map((message) => toStoredMessage(message, requestedAt))
      .filter((message) => message.parts.length > 0);

  switch (kind) {
    case "room.seen": {
      const room = roomSchema.safeParse(payload);
      if (!room.success) return null;
      const { name, characters } = room.data.plot;
      const updatedAt = later(record.updatedAt, requestedAt);
      return { ...record, plotName: name, characters, updatedAt };
    }
    case "messages.page": {
      const page = messagesPageSchema.safeParse(payload);
      if (!page.success) return null;
      return mergeMessages(record, toStored(page.data.messages.filter(isChatMessage)));
    }
    case "message.completed": {
      const complete = chatCompleteSchema.safeParse(payload);
      if (!complete.success) return null;
      const { requestMessage, replyMessage } = complete.data;
      return mergeMessages(record, toStored([requestMessage, replyMessage]));
    }
    case "message.updated": {
      const updated = messageUpdatedSchema.safeParse(payload);
      if (!updated.success) return null;
      return mergeMessages(record, toStored([updated.data.message]));
    }
  }
}

const SCHEMA_BY_KIND = {
  "room.seen": roomSchema,
  "messages.page": messagesPageSchema,
  "message.completed": chatCompleteSchema,
  "message.updated": messageUpdatedSchema,
};

// 응답이 예상한 모양과 어디서 어긋났는지. 수집이 멈춘 이유를 화면 없이도 알 수 있게 status에 남긴다.
export function findMismatch(kind: TargetKind, payload: unknown): string | null {
  const result = SCHEMA_BY_KIND[kind].safeParse(payload);
  if (result.success) return null;
  const path = result.error.issues[0]?.path ?? [];
  // 배열 안에서는 몇 번째 항목인지까지만 쓴다.
  const firstIndex = path.findIndex((step) => typeof step === "number");
  return (firstIndex === -1 ? path : path.slice(0, firstIndex + 1)).join(".");
}

export type Enqueue =(key: string, task: () => Promise<void>) => Promise<void>;

// 키별 쓰기 큐. 읽기-병합-쓰기가 겹치면 뒤 작업이 앞 작업의 결과를 덮어쓰므로, 같은 키의 작업을 한 줄로 세운다.
export function createWriteQueue(): Enqueue {
  const lastTaskByKey = new Map<string, Promise<void>>();

  return (key, task) => {
    const previous = lastTaskByKey.get(key) ?? Promise.resolve();
    // 앞 작업이 실패했어도 다음 작업은 계속 진행되도록 
    const current = previous.catch(() => undefined).then(task);
    lastTaskByKey.set(key, current);
    return current;
  };
}
