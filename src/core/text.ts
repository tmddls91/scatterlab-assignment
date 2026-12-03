export type Segment = { kind: "narration" | "dialogue"; text: string };

// 지문은 *…* 로 감싸져 있음 
const NARRATION = /\*([^*]*)\*/g;

export function splitSegments(text: string): Segment[] {
  const segments: Segment[] = [];
  const add = (kind: Segment["kind"], raw: string) => {
    const trimmed = raw.trim();
    if (trimmed !== "") segments.push({ kind, text: trimmed });
  };

  let dialogueStart = 0;
  for (const found of text.matchAll(NARRATION)) {
    add("dialogue", text.slice(dialogueStart, found.index));
    add("narration", found[1] ?? "");
    dialogueStart = found.index + found[0].length;
  }
  add("dialogue", text.slice(dialogueStart));

  return segments;
}

export function splitPreviewSegments(text: string): Segment[] {
  const starCount = text.split("*").length - 1;
  const wasCutInsideNarration = text.endsWith("…") && starCount % 2 === 1;
  if (!wasCutInsideNarration) return splitSegments(text);

  const lastStar = text.lastIndexOf("*");
  const segments = splitSegments(text.slice(0, lastStar));
  const cutNarration = text.slice(lastStar + 1).trim();
  if (cutNarration !== "") segments.push({ kind: "narration", text: cutNarration });
  return segments;
}

// 대사만 이어 붙인다.
export function dialogueOnly(text: string): string {
  return splitSegments(text)
    .filter((segment) => segment.kind === "dialogue")
    .map((segment) => segment.text)
    .join(" ");
}

// 지문 표시(*…*)만 떼고 내용은 남긴다.
export function withoutNarrationMarks(text: string): string {
  return text.replace(NARRATION, "$1");
}

export function preview(text: string, max: number): string {
  const oneLine = text.replace(/\s+/g, " ").trim();
  // 글자 단위 배열로 자르기 
  const characters = Array.from(oneLine);
  if (characters.length <= max) return oneLine;
  return characters.slice(0, max).join("") + "…";
}

const MINUTE_MS = 60 * 1000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

// "3분 전", "2일 전". now를 인자로 받아 테스트에서 시각을 고정
export function relativeTime(fromIso: string, now: Date): string {
  const elapsed = now.getTime() - Date.parse(fromIso);
  if (elapsed < MINUTE_MS) return "방금 전";

  const formatter = new Intl.RelativeTimeFormat("ko", { numeric: "always" });
  if (elapsed < HOUR_MS) return formatter.format(-Math.floor(elapsed / MINUTE_MS), "minute");
  if (elapsed < DAY_MS) return formatter.format(-Math.floor(elapsed / HOUR_MS), "hour");
  return formatter.format(-Math.floor(elapsed / DAY_MS), "day");
}

// timeZone을 주지 않으면 브라우저의 시간대를 쓴다(테스트에서만 고정)
export function formatDateTime(iso: string, timeZone?: string): string {
  const formatter = new Intl.DateTimeFormat("ko", {
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone,
  });
  return formatter.format(new Date(iso));
}
