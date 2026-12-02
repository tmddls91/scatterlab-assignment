import { describe, expect, it } from "vitest";
import { buildRuleRecap, shouldShowRecap } from "../src/core/recap-rule";
import { emptyRoom, mergeMessages } from "../src/core/store";
import type { RoomRecord, StoredMessage, StoredPart } from "../src/core/types";

const REQUESTED_AT = "2026-12-01T00:00:00.000Z";

// 분 단위로 시각을 만든다. 
function minute(n: number): string {
  return new Date(Date.UTC(2026, 10, 28, 10, n)).toISOString();
}

function part(speaker: string | null, text: string, position = "LEFT"): StoredPart {
  return { speaker, position, text };
}

function bot(id: string, time: string, parts: StoredPart[], isIntro = false): StoredMessage {
  return { id, sender: "BOT", parts, candidateId: null, time, isIntro, requestedAt: REQUESTED_AT };
}

function user(id: string, time: string, text: string, isIntro = false): StoredMessage {
  const parts = [part("Guest", text, "RIGHT")];
  return { id, sender: "USER", parts, candidateId: null, time, isIntro, requestedAt: REQUESTED_AT };
}

function room(messages: StoredMessage[]): RoomRecord {
  const record = {
    ...emptyRoom("room-test-1"),
    characters: [
      { name: "하윤", imageUrl: "https://example.com/hayoon.png" },
      { name: "도겸", imageUrl: null },
    ],
  };
  return mergeMessages(record, messages);
}

const narrator = (text: string) => part("내레이터", text, "NARRATOR");

const story = room([
  bot("m1", minute(0), [narrator("*비 내리는 항구 도시.*")], true),
  user("m2", minute(1), "*창밖을 본다* 오늘도 배가 안 들어오네요."),
  bot("m3", minute(2), [
    part("하윤", "*등불을 닦으며* 폭풍이 오기 전엔 늘 이래."),
    part("도겸", "그 배, 오늘 밤에 올 거야."),
    narrator("*도겸의 말에 하윤의 손이 멈췄다.*"),
  ]),
]);

describe("buildRuleRecap", () => {
  it("메시지가 없으면 null이다", () => {
    expect(buildRuleRecap(emptyRoom("room-test-1"))).toBeNull();
  });

  it("lastPlayedAt은 마지막 메시지의 시각이다", () => {
    expect(buildRuleRecap(story)?.lastPlayedAt).toBe(minute(2));
  });

  describe("presentCast", () => {
    it("최근에 말한 순서로, 내레이터는 빼고, 인물 이미지를 이름으로 찾는다", () => {
      expect(buildRuleRecap(story)?.presentCast).toEqual([
        { name: "도겸", imageUrl: null },
        { name: "하윤", imageUrl: "https://example.com/hayoon.png" },
      ]);
    });

    it("characters에 없는 화자는 이미지가 null이다", () => {
      const record = room([bot("m1", minute(0), [part("낯선 사람", "길을 잃었나?")])]);
      expect(buildRuleRecap(record)?.presentCast).toEqual([{ name: "낯선 사람", imageUrl: null }]);
    });

    it("같은 인물은 한 번만 넣고 최대 5명이다", () => {
      const names = ["가", "나", "다", "라", "마", "바"];
      const record = room([
        bot("m1", minute(0), names.map((name) => part(name, "안녕."))),
        bot("m2", minute(1), [part("바", "또 나야.")]),
      ]);
      const cast = buildRuleRecap(record)?.presentCast.map((each) => each.name);
      expect(cast).toEqual(["바", "마", "라", "다", "나"]);
    });

    it("최근 10개 메시지보다 오래된 화자는 넣지 않는다", () => {
      const old = bot("m0", minute(0), [part("옛 인물", "예전 일이지.")]);
      const recent = Array.from({ length: 10 }, (_, index) =>
        user(`u${index}`, minute(index + 1), "계속한다."),
      );
      expect(buildRuleRecap(room([old, ...recent]))?.presentCast).toEqual([]);
    });

    it("유저의 말은 인물로 세지 않는다", () => {
      const record = room([user("m1", minute(0), "혼잣말.")]);
      expect(buildRuleRecap(record)?.presentCast).toEqual([]);
    });
  });

  describe("lastScene", () => {
    it("마지막 BOT 메시지의 마지막 지문이다", () => {
      expect(buildRuleRecap(story)?.lastScene).toEqual({
        speaker: "내레이터",
        text: "도겸의 말에 하윤의 손이 멈췄다.",
      });
    });

    it("지문이 없으면 마지막 대사다", () => {
      const record = room([
        bot("m1", minute(0), [part("하윤", "정말?"), part("도겸", "내가 봤거든.")]),
      ]);
      expect(buildRuleRecap(record)?.lastScene).toEqual({ speaker: "도겸", text: "내가 봤거든." });
    });

    it("유저 메시지가 마지막이어도 그 앞의 BOT 메시지에서 고른다", () => {
      const record = room([
        bot("m1", minute(0), [part("하윤", "*고개를 든다.* 정말?")]),
        user("m2", minute(1), "*문을 닫는다*"),
      ]);
      expect(buildRuleRecap(record)?.lastScene).toEqual({ speaker: "하윤", text: "고개를 든다." });
    });

    it("120자에서 자른다", () => {
      const record = room([bot("m1", minute(0), [narrator(`*${"가".repeat(200)}*`)])]);
      expect(buildRuleRecap(record)?.lastScene?.text).toBe(`${"가".repeat(120)}…`);
    });

    it("BOT 메시지가 없으면 null이다", () => {
      expect(buildRuleRecap(room([user("m1", minute(0), "여보세요?")]))?.lastScene).toBeNull();
    });
  });

  describe("myRecentActions", () => {
    it("내가 보낸 메시지를 최신순으로 최대 3개, 도입부는 뺀다", () => {
      const record = room([
        user("m0", minute(0), "플롯이 넣어 둔 내 첫 대사", true),
        user("m1", minute(1), "하나"),
        user("m2", minute(2), "둘"),
        bot("m3", minute(3), [part("하윤", "응.")]),
        user("m4", minute(4), "셋"),
        user("m5", minute(5), "넷"),
      ]);
      expect(buildRuleRecap(record)?.myRecentActions).toEqual([
        { time: minute(5), text: "넷" },
        { time: minute(4), text: "셋" },
        { time: minute(2), text: "둘" },
      ]);
    });

    it("지문 표시(*)는 떼고 내용은 남긴다", () => {
      const record = room([user("m1", minute(0), "*창밖을 본다* 오늘도 배가 안 들어오네요.")]);
      expect(buildRuleRecap(record)?.myRecentActions[0]?.text).toBe(
        "창밖을 본다 오늘도 배가 안 들어오네요.",
      );
    });

    it("80자에서 자르고 줄바꿈을 공백으로 바꾼다", () => {
      const record = room([user("m1", minute(0), `첫 줄\n${"나".repeat(100)}`)]);
      const text = buildRuleRecap(record)?.myRecentActions[0]?.text;
      expect(text).toBe(`첫 줄 ${"나".repeat(76)}…`);
    });
  });
});

describe("shouldShowRecap", () => {
  const settings = { recapAfterHours: 6 };
  const lastTime = Date.parse(minute(2));
  const hoursLater = (hours: number) => new Date(lastTime + hours * 60 * 60 * 1000);

  it("마지막 메시지에서 기준 시간이 지났으면 띄운다", () => {
    expect(shouldShowRecap(story, hoursLater(6), settings, null)).toBe(true);
    expect(shouldShowRecap(story, hoursLater(48), settings, null)).toBe(true);
  });

  it("기준 시간이 지나지 않았으면 띄우지 않는다", () => {
    expect(shouldShowRecap(story, hoursLater(5.9), settings, null)).toBe(false);
  });

  it("기준 시간 설정을 따른다", () => {
    expect(shouldShowRecap(story, hoursLater(1), { recapAfterHours: 1 }, null)).toBe(true);
    expect(shouldShowRecap(story, hoursLater(1), { recapAfterHours: 3 }, null)).toBe(false);
  });

  it("내가 보낸 메시지가 없는 새 방에서는 띄우지 않는다", () => {
    const introOnly = room([
      bot("m1", minute(0), [narrator("*비 내리는 항구 도시.*")], true),
      user("m2", minute(1), "플롯이 넣어 둔 내 첫 대사", true),
    ]);
    expect(shouldShowRecap(introOnly, hoursLater(48), settings, null)).toBe(false);
  });

  it("메시지가 하나도 없으면 띄우지 않는다", () => {
    expect(shouldShowRecap(emptyRoom("room-test-1"), hoursLater(48), settings, null)).toBe(false);
  });

  it("닫은 뒤 새 메시지가 없으면 다시 띄우지 않는다", () => {
    expect(shouldShowRecap(story, hoursLater(48), settings, "m3")).toBe(false);
  });

  it("닫은 뒤 새 메시지가 생겼으면 다시 띄운다", () => {
    expect(shouldShowRecap(story, hoursLater(48), settings, "m2")).toBe(true);
  });
});
