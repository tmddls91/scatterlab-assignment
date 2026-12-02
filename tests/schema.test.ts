import { describe, expect, it } from "vitest";
import {
  chatCompleteSchema,
  isChatMessage,
  messageSchema,
  messagesPageSchema,
  messageUpdatedSchema,
  roomSchema,
} from "../src/core/schema";
import { readFixture, readJsonFixture } from "./fixtures";

function validMessage(): Record<string, unknown> {
  return {
    id: "MESSAGE-1",
    sender: { type: "BOT" },
    contents: [{ type: "TEXT", speakerName: "하윤", position: "LEFT", text: "안녕." }],
    candidateId: null,
    messageTime: "2026-11-28T10:00:00.000Z",
    isIntro: false,
  };
}

describe("픽스처 통과", () => {
  it("room.json", () => {
    const room = roomSchema.parse(readJsonFixture("room.json"));
    expect(room.plot.name).toBe("등대의 밤");
    expect(room.plot.characters).toHaveLength(2);
  });

  it("messages-page.json", () => {
    const page = messagesPageSchema.parse(readJsonFixture("messages-page.json"));
    expect(page.messages).toHaveLength(3);
    expect(page.messages.filter(isChatMessage)[2]?.contents).toHaveLength(3);
  });

  it("messages-page-image-intro.json (시스템이 보낸 이미지 도입부가 섞인 목록)", () => {
    const page = messagesPageSchema.safeParse(readJsonFixture("messages-page-image-intro.json"));
    expect(page.success).toBe(true);
    expect(page.data?.messages).toHaveLength(4);
  });

  it("put-message.json", () => {
    const updated = messageUpdatedSchema.parse(readJsonFixture("put-message.json"));
    expect(updated.message.candidateId).toBe("CANDIDATE-b-2");
  });

  it("stream-complete.txt의 CHAT_COMPLETE 이벤트", () => {
    const line = readFixture("stream-complete.txt")
      .split("\n")
      .find((each) => each.includes('"CHAT_COMPLETE"'));
    const complete = chatCompleteSchema.parse(JSON.parse(line!.slice("data:".length)));
    expect(complete.requestMessage.sender.type).toBe("USER");
    expect(complete.replyMessage.sender.type).toBe("BOT");
  });
});

describe("messageSchema", () => {
  it("쓰는 필드만 남기고 나머지는 버린다", () => {
    const input = { ...validMessage(), roomId: "room-1", sender: { id: "BOT-1", type: "BOT" } };
    expect(messageSchema.parse(input)).toEqual(validMessage());
  });

  it("speakerName과 candidateId는 null일 수 있다", () => {
    const input = {
      ...validMessage(),
      candidateId: null,
      contents: [{ type: "TEXT", speakerName: null, position: "NARRATOR", text: "*비가 온다.*" }],
    };
    expect(messageSchema.safeParse(input).success).toBe(true);
  });

  it("필수 필드가 없으면 실패한다", () => {
    for (const field of ["id", "sender", "contents", "candidateId", "messageTime", "isIntro"]) {
      const input = validMessage();
      delete input[field];
      expect(messageSchema.safeParse(input).success, field).toBe(false);
    }
  });

  it("타입이 다르면 실패한다", () => {
    expect(messageSchema.safeParse({ ...validMessage(), id: 123 }).success).toBe(false);
    expect(messageSchema.safeParse({ ...validMessage(), isIntro: "false" }).success).toBe(false);
    expect(messageSchema.safeParse({ ...validMessage(), contents: "안녕." }).success).toBe(false);
  });

  it("모르는 sender type은 실패한다", () => {
    const input = { ...validMessage(), sender: { type: "SYSTEM" } };
    expect(messageSchema.safeParse(input).success).toBe(false);
  });

  it("TEXT가 아닌 contents는 type만 있으면 통과한다", () => {
    const image = { type: "IMAGE", id: "IMAGE-1", url: "https://example.com/a.png", aspectRatio: 1.5 };
    const input = { ...validMessage(), contents: [image] };
    expect(messageSchema.safeParse(input).success).toBe(true);
  });

  it("TEXT인 contents는 필드가 하나라도 없으면 실패한다", () => {
    for (const field of ["speakerName", "position", "text"]) {
      const content: Record<string, unknown> = {
        type: "TEXT",
        speakerName: "하윤",
        position: "LEFT",
        text: "안녕.",
      };
      delete content[field];
      const input = { ...validMessage(), contents: [content] };
      expect(messageSchema.safeParse(input).success, field).toBe(false);
    }
  });

  it("type이 없는 contents는 실패한다", () => {
    const input = { ...validMessage(), contents: [{ url: "https://example.com/a.png" }] };
    expect(messageSchema.safeParse(input).success).toBe(false);
  });

  it("날짜로 읽을 수 없는 messageTime은 실패한다", () => {
    const input = { ...validMessage(), messageTime: "어제" };
    expect(messageSchema.safeParse(input).success).toBe(false);
  });
});

describe("응답 스키마", () => {
  it("메시지 하나라도 어긋나면 페이지 전체가 실패한다", () => {
    const broken = { ...validMessage(), id: undefined };
    const page = { messages: [validMessage(), broken], nextCursor: null, prevCursor: null };
    expect(messagesPageSchema.safeParse(page).success).toBe(false);
  });

  it("목록에서는 유저·캐릭터가 아닌 메시지를 sender type만 보고 통과시킨다", () => {
    const system = { sender: { type: "SYSTEM" }, contents: [{ type: "IMAGE" }], isIntro: true };
    const page = { messages: [system, validMessage()] };
    expect(messagesPageSchema.safeParse(page).success).toBe(true);
  });

  it("유저·캐릭터 메시지는 목록에서도 모양이 어긋나면 실패한다", () => {
    const noText = { ...validMessage(), contents: [{ type: "TEXT", speakerName: "하윤", position: "LEFT" }] };
    expect(messagesPageSchema.safeParse({ messages: [validMessage(), noText] }).success).toBe(false);
  });

  it("전송 완료와 재생성 응답은 유저·캐릭터 메시지만 받는다", () => {
    const system = { ...validMessage(), sender: { type: "SYSTEM" } };
    expect(messageUpdatedSchema.safeParse({ message: system }).success).toBe(false);
  });

  it("plot이 없는 방 응답은 실패한다", () => {
    expect(roomSchema.safeParse({ id: "room-1" }).success).toBe(false);
  });

  it("CHAT_COMPLETE가 아닌 이벤트는 chatCompleteSchema에 실패한다", () => {
    const inProgress = { event: "IN_PROGRESS", chunkMessage: { contents: [] } };
    expect(chatCompleteSchema.safeParse(inProgress).success).toBe(false);
  });

  it("CHAT_COMPLETE에 requestMessage가 없으면 실패한다", () => {
    const input = { event: "CHAT_COMPLETE", replyMessage: validMessage() };
    expect(chatCompleteSchema.safeParse(input).success).toBe(false);
  });
});
