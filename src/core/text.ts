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

export function preview(text: string, max: number): string {
  const oneLine = text.replace(/\s+/g, " ").trim();
  // 글자 단위 배열로 자르기 
  const characters = Array.from(oneLine);
  if (characters.length <= max) return oneLine;
  return characters.slice(0, max).join("") + "…";
}
