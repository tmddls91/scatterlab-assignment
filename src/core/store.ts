import {
  chatCompleteSchema,
  messagesPageSchema,
  messageUpdatedSchema,
  roomSchema,
  type ZetaMessage,
} from "./schema";
import type { RoomRecord, StoredMessage } from "./types";
import type { TargetKind } from "./urls";

export function emptyRoom(roomId: string): RoomRecord {
  return { roomId, plotName: null, characters: [], messages: {}, updatedAt: "" };
}

export function toStoredMessage(message: ZetaMessage): StoredMessage {
  return {
    id: message.id,
    sender: message.sender.type,
    parts: message.contents
      .filter((content) => content.type === "TEXT")
      .map((content) => ({
        speaker: content.speakerName,
        position: content.position,
        text: content.text,
      })),
    candidateId: message.candidateId,
    time: message.messageTime,
    isIntro: message.isIntro,
  };
}

// id 기준 upsert -> 같은 id가 다시 오면 새 값으로 변경 
export function mergeMessages(
  record: RoomRecord,
  incoming: StoredMessage[],
  now: string,
): RoomRecord {
  const messages = { ...record.messages };
  for (const message of incoming) {
    messages[message.id] = message;
  }
  return { ...record, messages, updatedAt: now };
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
  now: string,
): RoomRecord | null {
  switch (kind) {
    case "room.seen": {
      const room = roomSchema.safeParse(payload);
      if (!room.success) return null;
      const { name, characters } = room.data.plot;
      return { ...record, plotName: name, characters, updatedAt: now };
    }
    case "messages.page": {
      const page = messagesPageSchema.safeParse(payload);
      if (!page.success) return null;
      return mergeMessages(record, page.data.messages.map(toStoredMessage), now);
    }
    case "message.completed": {
      const complete = chatCompleteSchema.safeParse(payload);
      if (!complete.success) return null;
      const { requestMessage, replyMessage } = complete.data;
      return mergeMessages(record, [requestMessage, replyMessage].map(toStoredMessage), now);
    }
    case "message.updated": {
      const updated = messageUpdatedSchema.safeParse(payload);
      if (!updated.success) return null;
      return mergeMessages(record, [toStoredMessage(updated.data.message)], now);
    }
  }
}

export type Enqueue = (key: string, task: () => Promise<void>) => Promise<void>;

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
