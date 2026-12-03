import { describe, expect, it } from "vitest";
import {
  dialogueOnly,
  formatDateTime,
  preview,
  relativeTime,
  splitPreviewSegments,
  splitSegments,
  withoutNarrationMarks,
} from "../src/core/text";

describe("splitSegments", () => {
  it("*…*는 지문, 나머지는 대사로 나눈다", () => {
    expect(splitSegments("*창밖을 본다* 오늘도 배가 안 들어오네요.")).toEqual([
      { kind: "narration", text: "창밖을 본다" },
      { kind: "dialogue", text: "오늘도 배가 안 들어오네요." },
    ]);
  });

  it("지문만 있는 글", () => {
    expect(splitSegments("*도겸의 말에 하윤의 손이 멈췄다.*")).toEqual([
      { kind: "narration", text: "도겸의 말에 하윤의 손이 멈췄다." },
    ]);
  });

  it("대사만 있는 글", () => {
    expect(splitSegments("그 배, 오늘 밤에 올 거야.")).toEqual([
      { kind: "dialogue", text: "그 배, 오늘 밤에 올 거야." },
    ]);
  });

  it("대사와 지문이 번갈아 나오면 순서를 지킨다", () => {
    expect(splitSegments("정말? *고개를 든다.* 언제? *창가로 간다*")).toEqual([
      { kind: "dialogue", text: "정말?" },
      { kind: "narration", text: "고개를 든다." },
      { kind: "dialogue", text: "언제?" },
      { kind: "narration", text: "창가로 간다" },
    ]);
  });

  it("앞뒤 공백과 줄바꿈을 지운다", () => {
    expect(splitSegments("  * 등불을 닦으며 *  폭풍이 오기 전엔 늘 이래.\n")).toEqual([
      { kind: "narration", text: "등불을 닦으며" },
      { kind: "dialogue", text: "폭풍이 오기 전엔 늘 이래." },
    ]);
  });

  it("빈 조각은 넣지 않는다", () => {
    expect(splitSegments("")).toEqual([]);
    expect(splitSegments("  \n ")).toEqual([]);
    expect(splitSegments("**")).toEqual([]);
    expect(splitSegments("* *대사")).toEqual([{ kind: "dialogue", text: "대사" }]);
  });

  it("짝이 없는 *는 지문으로 추측하지 않고 대사에 그대로 둔다", () => {
    expect(splitSegments("별 * 하나")).toEqual([{ kind: "dialogue", text: "별 * 하나" }]);
    expect(splitSegments("*웃는다* 그래 *")).toEqual([
      { kind: "narration", text: "웃는다" },
      { kind: "dialogue", text: "그래 *" },
    ]);
  });
});

describe("splitPreviewSegments", () => {
  it("잘리지 않은 미리보기는 splitSegments와 같게 나눈다", () => {
    expect(splitPreviewSegments("*등불을 닦으며* 폭풍이 오기 전엔 늘 이래.")).toEqual([
      { kind: "narration", text: "등불을 닦으며" },
      { kind: "dialogue", text: "폭풍이 오기 전엔 늘 이래." },
    ]);
  });

  it("지문이 잘려 닫는 표시가 없어도 지문으로 본다", () => {
    expect(splitPreviewSegments("*비 내리는 항구 도시. 당신은 등대지기의…")).toEqual([
      { kind: "narration", text: "비 내리는 항구 도시. 당신은 등대지기의…" },
    ]);
  });

  it("대사 뒤의 지문이 잘린 경우 앞은 그대로 나누고 잘린 부분만 지문으로 본다", () => {
    expect(splitPreviewSegments("*웃는다* 그래. *창가로 걸어가며 등불을…")).toEqual([
      { kind: "narration", text: "웃는다" },
      { kind: "dialogue", text: "그래." },
      { kind: "narration", text: "창가로 걸어가며 등불을…" },
    ]);
  });

  it("잘린 긴 원문을 preview로 줄인 결과에도 * 기호가 남지 않는다", () => {
    const cut = preview("*" + "가".repeat(200) + "*", 120);
    const segments = splitPreviewSegments(cut);
    expect(segments).toHaveLength(1);
    expect(segments[0]?.kind).toBe("narration");
    expect(segments[0]?.text.includes("*")).toBe(false);
  });

  it("잘리지 않은 글의 짝 없는 *는 splitSegments처럼 대사로 둔다", () => {
    expect(splitPreviewSegments("별 * 하나")).toEqual([{ kind: "dialogue", text: "별 * 하나" }]);
  });
});

describe("dialogueOnly", () => {
  it("지문은 빼고 대사만 이어 붙인다", () => {
    expect(dialogueOnly("*등불을 닦으며* 폭풍이 오기 전엔 늘 이래. *한숨* 정말이야.")).toBe(
      "폭풍이 오기 전엔 늘 이래. 정말이야.",
    );
  });

  it("지문뿐이면 빈 문자열이다", () => {
    expect(dialogueOnly("*고개를 든다.*")).toBe("");
  });
});

describe("withoutNarrationMarks", () => {
  it("지문 표시(*)만 떼고 내용은 남긴다", () => {
    expect(withoutNarrationMarks("*창밖을 본다* 오늘도 배가 안 들어오네요.")).toBe(
      "창밖을 본다 오늘도 배가 안 들어오네요.",
    );
  });

  it("표시를 뗀 자리에 공백을 끼워 넣지 않는다", () => {
    expect(withoutNarrationMarks("*고개를 끄덕인다*.")).toBe("고개를 끄덕인다.");
    expect(withoutNarrationMarks("좋아요.*웃는다*")).toBe("좋아요.웃는다");
  });

  it("짝이 없는 *는 건드리지 않는다", () => {
    expect(withoutNarrationMarks("별점은 * 하나.")).toBe("별점은 * 하나.");
  });
});

describe("preview", () => {
  it("max자 이하면 그대로 둔다", () => {
    expect(preview("배는 안 와.", 80)).toBe("배는 안 와.");
    expect(preview("12345", 5)).toBe("12345");
  });

  it("max자를 넘으면 자르고 …를 붙인다", () => {
    expect(preview("123456", 5)).toBe("12345…");
  });

  it("줄바꿈과 이어진 공백을 공백 하나로 바꾼다", () => {
    expect(preview("첫 줄\n\n둘째 줄\t 끝 \n", 80)).toBe("첫 줄 둘째 줄 끝");
  });

  it("이모지 한 글자를 반으로 자르지 않는다", () => {
    expect(preview("가😀나", 2)).toBe("가😀…");
  });
});

describe("relativeTime", () => {
  const now = new Date("2026-12-01T12:00:00.000Z");
  const ago = (ms: number) => new Date(now.getTime() - ms).toISOString();
  const MINUTE = 60 * 1000;
  const HOUR = 60 * MINUTE;
  const DAY = 24 * HOUR;

  it("1분이 안 됐으면 '방금 전'이다", () => {
    expect(relativeTime(ago(0), now)).toBe("방금 전");
    expect(relativeTime(ago(59 * 1000), now)).toBe("방금 전");
  });

  it("1시간 미만은 분, 하루 미만은 시간, 그 이상은 일로 적는다", () => {
    expect(relativeTime(ago(3 * MINUTE), now)).toBe("3분 전");
    expect(relativeTime(ago(59 * MINUTE), now)).toBe("59분 전");
    expect(relativeTime(ago(HOUR), now)).toBe("1시간 전");
    expect(relativeTime(ago(23 * HOUR + 59 * MINUTE), now)).toBe("23시간 전");
    expect(relativeTime(ago(2 * DAY), now)).toBe("2일 전");
    expect(relativeTime(ago(40 * DAY), now)).toBe("40일 전");
  });

  it("시계가 어긋나 미래 시각이 와도 '방금 전'이다", () => {
    expect(relativeTime(ago(-5 * MINUTE), now)).toBe("방금 전");
  });
});

describe("formatDateTime", () => {
  it("'11. 30. 22:10' 모양으로 적는다", () => {
    expect(formatDateTime("2026-11-30T13:10:00.000Z", "Asia/Seoul")).toBe("11. 30. 22:10");
  });

  it("자정 직후는 24시가 아니라 00시다", () => {
    expect(formatDateTime("2026-11-30T15:05:00.000Z", "Asia/Seoul")).toBe("12. 1. 00:05");
  });
});
