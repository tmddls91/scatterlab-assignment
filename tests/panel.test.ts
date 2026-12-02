import { describe, expect, it } from "vitest";
import { buildCast, listMyChoices } from "../src/core/panel";
import { emptyRoom, mergeMessages } from "../src/core/store";
import type { RoomRecord, StoredMessage, StoredPart } from "../src/core/types";

const REQUESTED_AT = "2026-12-01T00:00:00.000Z";

function minute(n: number): string {
  return new Date(Date.UTC(2026, 10, 28, 10, n)).toISOString();
}

function part(speaker: string | null, text: string, position = "LEFT"): StoredPart {
  return { speaker, position, text };
}

function bot(id: string, time: string, parts: StoredPart[], isIntro = false): StoredMessage {
  return { id, sender: "BOT", parts, candidateId: null, time, isIntro, requestedAt: REQUESTED_AT };
}

function user(id: string, time: string, texts: string[], isIntro = false): StoredMessage {
  const parts = texts.map((text) => part("Guest", text, "RIGHT"));
  return { id, sender: "USER", parts, candidateId: null, time, isIntro, requestedAt: REQUESTED_AT };
}

function room(messages: StoredMessage[]): RoomRecord {
  const record = {
    ...emptyRoom("room-test-1"),
    characters: [{ name: "하윤", imageUrl: "https://example.com/hayoon.png" }],
  };
  return mergeMessages(record, messages);
}

describe("buildCast", () => {
  const record = room([
    bot("m1", minute(0), [part("내레이터", "*비가 온다.*", "NARRATOR")], true),
    user("m2", minute(1), ["오늘도 배가 안 들어오네요."]),
    bot("m3", minute(2), [
      part("하윤", "폭풍이 오기 전엔 늘 이래."),
      part("도겸", "그 배, 오늘 밤에 올 거야."),
      part("하윤", "정말?"),
    ]),
    bot("m4", minute(5), [part("하윤", "*고개를 든다.* 언제?")]),
  ]);

  it("대사 횟수가 많은 순으로, 내레이터와 유저는 빼고 모은다", () => {
    const cast = buildCast(record);
    expect(cast.map((member) => [member.name, member.lineCount])).toEqual([
      ["하윤", 3],
      ["도겸", 1],
    ]);
  });

  it("이미지는 characters에서 이름으로 찾고, 없으면 null이다", () => {
    const cast = buildCast(record);
    expect(cast[0]?.imageUrl).toBe("https://example.com/hayoon.png");
    expect(cast[1]?.imageUrl).toBeNull();
  });

  it("마지막 등장 시각과 마지막 대사를 담는다", () => {
    const hayoon = buildCast(record)[0];
    expect(hayoon?.lastSeenAt).toBe(minute(5));
    // 지문(*…*)은 대사가 아니므로 제거 
    expect(hayoon?.lastLine).toBe("언제?");
  });

  it("지문뿐인 조각은 대사로 세지 않고, 마지막 대사도 되지 않는다", () => {
    const acting = room([
      bot("m1", minute(0), [part("하윤", "어서 와.")]),
      bot("m2", minute(1), [part("하윤", "*말없이 등불을 닦는다.*")]),
    ]);
    const hayoon = buildCast(acting)[0];
    expect(hayoon?.lineCount).toBe(1);
    expect(hayoon?.lastLine).toBe("어서 와.");
    expect(hayoon?.lastSeenAt).toBe(minute(0));
  });

  it("최근 대사에도 지문과 * 기호가 나오지 않는다", () => {
    const mixed = room([bot("m1", minute(0), [part("하윤", "*웃으며* 왔구나. *손을 흔든다*")])]);
    expect(buildCast(mixed)[0]?.recentLines).toEqual([{ time: minute(0), text: "왔구나." }]);
  });

  it("마지막 대사는 60자에서 자른다", () => {
    const long = room([bot("m1", minute(0), [part("하윤", "가".repeat(100))])]);
    expect(buildCast(long)[0]?.lastLine).toBe(`${"가".repeat(60)}…`);
  });

  it("최근 대사는 시간순으로 최대 5개, 각 120자다", () => {
    const lines = Array.from({ length: 7 }, (_, index) =>
      bot(`m${index}`, minute(index), [part("하윤", `${index}번째 ${"나".repeat(200)}`)]),
    );
    const recent = buildCast(room(lines))[0]?.recentLines;
    expect(recent?.map((line) => line.time)).toEqual([2, 3, 4, 5, 6].map(minute));
    expect(recent?.[0]?.text).toBe(`2번째 ${"나".repeat(116)}…`);
  });

  it("대사 횟수가 같으면 더 최근에 등장한 인물이 앞이다", () => {
    const tie = room([
      bot("m1", minute(0), [part("가", "먼저.")]),
      bot("m2", minute(1), [part("나", "나중.")]),
    ]);
    expect(buildCast(tie).map((member) => member.name)).toEqual(["나", "가"]);
  });

  it("도입부에 나온 캐릭터의 대사도 센다(이야기에 실제로 나온 대사다)", () => {
    const withIntro = room([
      bot("m1", minute(0), [part("하윤", "어서 와.")], true),
      bot("m2", minute(1), [part("하윤", "앉아.")]),
    ]);
    expect(buildCast(withIntro)[0]?.lineCount).toBe(2);
  });

  it("메시지가 없으면 빈 배열이다", () => {
    expect(buildCast(emptyRoom("room-test-1"))).toEqual([]);
  });
});

describe("listMyChoices", () => {
  it("내가 보낸 메시지만 최신순으로, 도입부는 뺀다", () => {
    const record = room([
      user("m0", minute(0), ["플롯이 넣어 둔 내 첫 대사"], true),
      user("m1", minute(1), ["하나"]),
      bot("m2", minute(2), [part("하윤", "응.")]),
      user("m3", minute(3), ["둘"]),
    ]);
    expect(listMyChoices(record)).toEqual([
      { id: "m3", time: minute(3), text: "둘" },
      { id: "m1", time: minute(1), text: "하나" },
    ]);
  });

  it("전문을 자르지 않고 줄바꿈을 유지한다", () => {
    const long = `첫 줄\n${"나".repeat(300)}`;
    const record = room([user("m1", minute(0), [long, "둘째 조각"])]);
    expect(listMyChoices(record)[0]?.text).toBe(`${long}\n둘째 조각`);
  });
});
