import { describe, expect, it } from "vitest";
import {
  isChatMessage,
  messageSchema,
  messagesPageSchema,
  messageUpdatedSchema,
} from "../src/core/schema";
import {
  applyEvent,
  createWriteQueue,
  emptyRoom,
  findMismatch,
  mergeMessages,
  sortedMessages,
  toStoredMessage,
} from "../src/core/store";
import type { RoomRecord, StoredMessage } from "../src/core/types";
import type { TargetKind } from "../src/core/urls";
import { readFixture, readJsonFixture } from "./fixtures";

// 요청을 보낸 시각. LATER는 NOW보다 나중에 보낸 요청
const NOW = "2026-12-01T00:00:00.000Z";
const LATER = "2026-12-01T00:00:05.000Z";

const pagePayload = readJsonFixture("messages-page.json");
const roomPayload = readJsonFixture("room.json");
const putPayload = readJsonFixture("put-message.json");
const imageIntroPayload = readJsonFixture("messages-page-image-intro.json");
// 위로 스크롤해 받은 이전 페이지. 첫 페이지와 메시지 하나가 겹치고, 순서가 섞여 있다.
const olderPagePayload = readJsonFixture("messages-page-older.json");
const completePayload: unknown = JSON.parse(
  readFixture("stream-complete.txt")
    .split("\n")
    .find((line) => line.includes('"CHAT_COMPLETE"'))!
    .slice("data:".length),
);

const pageMessages = messagesPageSchema
  .parse(pagePayload)
  .messages.filter(isChatMessage)
  .map((each) => toStoredMessage(each, NOW));
const regenerated = toStoredMessage(messageUpdatedSchema.parse(putPayload).message, LATER);

function message(id: string, time: string): StoredMessage {
  return { id, sender: "BOT", parts: [], candidateId: null, time, isIntro: false, requestedAt: NOW };
}

function apply(events: [kind: TargetKind, payload: unknown, requestedAt?: string][]): RoomRecord {
  let record = emptyRoom("room-test-1");
  for (const [kind, payload, requestedAt = NOW] of events) {
    const next = applyEvent(record, kind, payload, requestedAt);
    if (next === null) throw new Error(`${kind} 검증 실패`);
    record = next;
  }
  return record;
}

describe("toStoredMessage", () => {
  it("저장에 쓰는 모양으로 옮긴다", () => {
    expect(pageMessages[1]).toEqual({
      id: "MESSAGE-899-b",
      sender: "USER",
      parts: [{ speaker: "Guest", position: "RIGHT", text: "*창밖을 본다* 오늘도 배가 안 들어오네요." }],
      candidateId: "CANDIDATE-u-1",
      time: "2026-11-28T10:01:00.000Z",
      isIntro: false,
      requestedAt: NOW,
    });
  });

  it("type이 TEXT가 아닌 contents는 저장하지 않는다", () => {
    const zetaMessage = messageSchema.parse({
      id: "MESSAGE-1",
      sender: { type: "BOT" },
      contents: [
        { type: "IMAGE", speakerName: null, position: "LEFT", text: "" },
        { type: "TEXT", speakerName: "하윤", position: "LEFT", text: "안녕." },
      ],
      candidateId: null,
      messageTime: "2026-11-28T10:00:00.000Z",
      isIntro: false,
    });
    expect(toStoredMessage(zetaMessage, NOW).parts).toEqual([
      { speaker: "하윤", position: "LEFT", text: "안녕." },
    ]);
  });
});

describe("mergeMessages", () => {
  it("id 기준으로 넣는다", () => {
    const record = mergeMessages(emptyRoom("room-test-1"), pageMessages);
    expect(Object.keys(record.messages)).toHaveLength(3);
    expect(record.updatedAt).toBe(NOW);
  });

  it("같은 메시지를 다시 넣어도 결과가 같다", () => {
    const once = mergeMessages(emptyRoom("room-test-1"), pageMessages);
    const twice = mergeMessages(once, pageMessages);
    expect(twice).toEqual(once);
  });

  it("넣는 순서가 달라도 결과가 같다", () => {
    const forward = mergeMessages(emptyRoom("room-test-1"), pageMessages);
    const backward = mergeMessages(emptyRoom("room-test-1"), [...pageMessages].reverse());
    expect(backward).toEqual(forward);
  });

  it("같은 id가 다시 오면 새 내용으로 바꾸고 개수는 그대로다(재생성)", () => {
    const before = mergeMessages(emptyRoom("room-test-1"), pageMessages);
    const after = mergeMessages(before, [regenerated]);
    expect(Object.keys(after.messages)).toHaveLength(3);
    expect(after.messages["MESSAGE-898-c"]?.candidateId).toBe("CANDIDATE-b-2");
    expect(after.messages["MESSAGE-898-c"]?.parts).toHaveLength(1);
  });

  it("먼저 보낸 요청의 응답이 늦게 도착해도 나중 내용을 되돌리지 않는다", () => {
    const regeneratedFirst = mergeMessages(emptyRoom("room-test-1"), [regenerated]);
    const stalePageArrived = mergeMessages(regeneratedFirst, pageMessages);
    expect(stalePageArrived.messages["MESSAGE-898-c"]?.candidateId).toBe("CANDIDATE-b-2");
    expect(Object.keys(stalePageArrived.messages)).toHaveLength(3);
  });

  it("같은 id의 다른 내용도 도착 순서와 무관하게 나중에 요청한 쪽이 남는다", () => {
    const pageThenPut = mergeMessages(mergeMessages(emptyRoom("room-test-1"), pageMessages), [regenerated]);
    const putThenPage = mergeMessages(mergeMessages(emptyRoom("room-test-1"), [regenerated]), pageMessages);
    expect(putThenPage).toEqual(pageThenPut);
    expect(putThenPage.updatedAt).toBe(LATER);
  });

  it("받은 레코드를 고치지 않고 새 레코드를 돌려준다", () => {
    const before = emptyRoom("room-test-1");
    mergeMessages(before, pageMessages);
    expect(before.messages).toEqual({});
  });
});

describe("sortedMessages", () => {
  it("id가 아니라 time 순으로 정렬한다(픽스처는 나중 메시지의 id 숫자가 더 작다)", () => {
    const record = mergeMessages(emptyRoom("room-test-1"), pageMessages);
    expect(sortedMessages(record).map((each) => each.id)).toEqual([
      "MESSAGE-900-a",
      "MESSAGE-899-b",
      "MESSAGE-898-c",
    ]);
  });

  it("time이 같으면 id 순이다", () => {
    const sameTime = "2026-11-28T10:00:00.000Z";
    const record = mergeMessages(
      emptyRoom("room-test-1"),
      [message("b", sameTime), message("a", sameTime)],
    );
    expect(sortedMessages(record).map((each) => each.id)).toEqual(["a", "b"]);
  });

  it("표기(시간대)가 달라도 실제 시각으로 비교한다", () => {
    const record = mergeMessages(
      emptyRoom("room-test-1"),
      [message("late", "2026-11-28T10:00:00.000Z"), message("early", "2026-11-28T18:30:00.000+09:00")],
    );
    expect(sortedMessages(record).map((each) => each.id)).toEqual(["early", "late"]);
  });
});

describe("applyEvent", () => {
  it("room.seen은 플롯 이름과 인물만 바꾸고 메시지는 건드리지 않는다", () => {
    const record = apply([
      ["messages.page", pagePayload],
      ["room.seen", roomPayload],
    ]);
    expect(record.plotName).toBe("등대의 밤");
    expect(record.characters.map((each) => each.name)).toEqual(["하윤", "도겸"]);
    expect(Object.keys(record.messages)).toHaveLength(3);
  });

  it("message.completed는 유저 메시지와 응답 2개를 더한다", () => {
    const record = apply([
      ["messages.page", pagePayload],
      ["message.completed", completePayload],
    ]);
    expect(Object.keys(record.messages)).toHaveLength(5);
    expect(record.messages["MESSAGE-897-e"]?.sender).toBe("USER");
    expect(record.messages["MESSAGE-897-d"]?.sender).toBe("BOT");
  });

  it("message.updated는 같은 id의 내용을 바꾼다", () => {
    const record = apply([
      ["messages.page", pagePayload],
      ["message.updated", putPayload],
    ]);
    expect(Object.keys(record.messages)).toHaveLength(3);
    expect(record.messages["MESSAGE-898-c"]?.parts[0]?.text).toBe("배는 안 와. 대신 다른 게 올 거야.");
  });

  it("서로 다른 이벤트는 어떤 순서로, 몇 번을 넣어도 결과가 같다", () => {
    const events: [TargetKind, unknown][] = [
      ["room.seen", roomPayload],
      ["messages.page", pagePayload],
      ["message.completed", completePayload],
    ];
    const expected = apply(events);
    expect(apply([...events].reverse())).toEqual(expected);
    expect(apply([events[1]!, events[0]!, events[2]!, events[1]!, events[2]!])).toEqual(expected);
  });

  it("재생성 결과(PUT)와 그보다 먼저 요청한 페이지 응답은 도착 순서가 달라도 결과가 같다", () => {
    const page: [TargetKind, unknown, string] = ["messages.page", pagePayload, NOW];
    const put: [TargetKind, unknown, string] = ["message.updated", putPayload, LATER];
    const expected = apply([page, put]);
    expect(apply([put, page])).toEqual(expected);
    expect(expected.messages["MESSAGE-898-c"]?.candidateId).toBe("CANDIDATE-b-2");
  });

  describe("이전 페이지 병합(위로 스크롤)", () => {
    const merged = [
      "MESSAGE-901-z",
      "MESSAGE-902-y",
      "MESSAGE-900-a",
      "MESSAGE-899-b",
      "MESSAGE-898-c",
    ];

    it("겹치는 메시지는 한 번만 남고, 페이지 안의 순서가 섞여 있어도 시간순으로 정렬된다", () => {
      const record = apply([
        ["messages.page", pagePayload],
        ["messages.page", olderPagePayload, LATER],
      ]);
      expect(sortedMessages(record).map((each) => each.id)).toEqual(merged);
    });

    it("이전 페이지가 먼저 도착해도 결과가 같다", () => {
      const record = apply([
        ["messages.page", olderPagePayload, LATER],
        ["messages.page", pagePayload],
      ]);
      expect(sortedMessages(record).map((each) => each.id)).toEqual(merged);
    });

    it("같은 페이지를 다시 불러와도 개수가 늘지 않는다", () => {
      const record = apply([
        ["messages.page", pagePayload],
        ["messages.page", olderPagePayload, LATER],
        ["messages.page", olderPagePayload, LATER],
        ["messages.page", pagePayload],
      ]);
      expect(Object.keys(record.messages)).toHaveLength(5);
    });

    it("이전 페이지를 합쳐도 방 정보는 그대로다", () => {
      const record = apply([
        ["room.seen", roomPayload],
        ["messages.page", pagePayload],
        ["messages.page", olderPagePayload, LATER],
      ]);
      expect(record.plotName).toBe("등대의 밤");
    });
  });

  it("이미지 도입부가 섞인 목록에서도 글이 있는 메시지는 모두 저장한다", () => {
    const record = applyEvent(emptyRoom("room-test-2"), "messages.page", imageIntroPayload, NOW);
    expect(record).not.toBeNull();
    const stored = sortedMessages(record!);
    expect(stored.map((each) => each.id)).toEqual(["MESSAGE-949-b", "MESSAGE-948-c", "MESSAGE-947-d"]);
    // 글과 이미지가 섞인 응답은 글만 남긴다.
    expect(stored[2]?.parts).toEqual([
      { speaker: "하윤", position: "LEFT", text: "쉿. 저 배, 어젯밤엔 없었어." },
    ]);
  });

  it("글이 하나도 없는 메시지는 저장하지 않는다", () => {
    const imageOnly = {
      id: "MESSAGE-1",
      sender: { type: "BOT" },
      contents: [{ type: "IMAGE" }],
      candidateId: null,
      messageTime: "2026-11-28T10:00:00.000Z",
      isIntro: false,
    };
    const record = applyEvent(emptyRoom("room-test-2"), "messages.page", { messages: [imageOnly] }, NOW);
    expect(record?.messages).toEqual({});
  });

  it("이미지 도입부가 섞인 목록을 다시 넣어도 결과가 같다", () => {
    const once = applyEvent(emptyRoom("room-test-2"), "messages.page", imageIntroPayload, NOW);
    const twice = applyEvent(once!, "messages.page", imageIntroPayload, NOW);
    expect(twice).toEqual(once);
  });

  it("모양이 다른 응답이면 null을 돌려주고 추측해서 저장하지 않는다", () => {
    const record = emptyRoom("room-test-1");
    expect(applyEvent(record, "messages.page", { items: [] }, NOW)).toBeNull();
    expect(applyEvent(record, "room.seen", { id: "room-test-1" }, NOW)).toBeNull();
    expect(applyEvent(record, "message.completed", { event: "IN_PROGRESS" }, NOW)).toBeNull();
    expect(applyEvent(record, "message.updated", { message: null }, NOW)).toBeNull();
  });
});

describe("findMismatch", () => {
  it("어긋난 곳의 필드 경로를 돌려준다", () => {
    expect(findMismatch("messages.page", { items: [] })).toBe("messages");
    expect(findMismatch("room.seen", { id: "room-test-1", plot: { name: "등대의 밤" } })).toBe(
      "plot.characters",
    );
    expect(findMismatch("message.updated", { message: { id: "MESSAGE-1" } })).toBe("message.sender");
  });

  it("목록에서는 몇 번째 메시지가 어긋났는지 알려준다", () => {
    const broken = { id: "MESSAGE-1", sender: { type: "BOT" } };
    const page = messagesPageSchema.parse(pagePayload);
    expect(findMismatch("messages.page", { messages: [...page.messages, broken] })).toBe(
      "messages.3",
    );
  });

  it("응답의 값은 담지 않는다(경로만)", () => {
    const secret = { message: { id: "MESSAGE-1", sender: { type: "비밀 닉네임" } } };
    expect(findMismatch("message.updated", secret)).not.toContain("비밀");
  });

  it("어긋난 곳이 없으면 null이다", () => {
    expect(findMismatch("messages.page", pagePayload)).toBeNull();
    expect(findMismatch("room.seen", roomPayload)).toBeNull();
  });
});

describe("createWriteQueue", () => {
  const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

  // 저장소 흉내. 읽기와 쓰기 사이에 시간이 걸려, 큐가 없으면 뒤 작업이 앞 작업의 결과를 덮어쓴다.
  function slowAppend(store: { items: string[] }, item: string, delayMs: number) {
    return async () => {
      const read = [...store.items];
      await wait(delayMs);
      store.items = [...read, item];
    };
  }

  it("같은 키의 작업은 앞 작업이 끝난 뒤에 돈다(서로 덮어쓰지 않는다)", async () => {
    const enqueue = createWriteQueue();
    const store = { items: [] as string[] };
    const first = enqueue("room:1", slowAppend(store, "first", 20));
    const second = enqueue("room:1", slowAppend(store, "second", 0));
    await Promise.all([first, second]);
    expect(store.items).toEqual(["first", "second"]);
  });

  it("다른 키의 작업은 서로 기다리지 않는다", async () => {
    const enqueue = createWriteQueue();
    const finished: string[] = [];
    const slow = enqueue("room:1", async () => {
      await wait(20);
      finished.push("room:1");
    });
    const fast = enqueue("room:2", async () => {
      finished.push("room:2");
    });
    await Promise.all([slow, fast]);
    expect(finished).toEqual(["room:2", "room:1"]);
  });

  it("앞 작업이 실패해도 다음 작업은 돈다", async () => {
    const enqueue = createWriteQueue();
    const failed = enqueue("room:1", async () => {
      throw new Error("저장 실패");
    });
    let ran = false;
    const next = enqueue("room:1", async () => {
      ran = true;
    });
    await expect(failed).rejects.toThrow("저장 실패");
    await next;
    expect(ran).toBe(true);
  });
});
