import { isMyMessage } from "./recap-rule";
import { sortedMessages } from "./store";
import { dialogueOnly, preview } from "./text";
import type { RoomRecord } from "./types";

const LAST_LINE_MAX_LENGTH = 60;
const RECENT_LINE_COUNT = 5;
const RECENT_LINE_MAX_LENGTH = 120;

// 사이드패널 "인물" 탭의 한 줄
export type CastMember = {
  name: string;
  imageUrl: string | null;
  lineCount: number;
  lastSeenAt: string;
  lastLine: string;
  recentLines: { time: string; text: string }[];
};

// BOT 메시지의 화자를 대사 횟수가 많은 순으로 모은다. 
export function buildCast(record: RoomRecord): CastMember[] {
  const linesByName = new Map<string, { time: string; text: string }[]>();

  for (const message of sortedMessages(record)) {
    if (message.sender !== "BOT") continue;
    // 도입부도 빼지 않는다. 도입부의 캐릭터 대사는 이야기에 실제로 나온 대사이기 때문 
    for (const part of message.parts) {
      if (part.position === "NARRATOR" || part.speaker === null) continue;
      // 인물 탭은 "대사"를 센다. 지문(*…*)은 빼고, 지문뿐인 조각은 세지 않는다.
      const dialogue = dialogueOnly(part.text);
      if (dialogue === "") continue;
      const lines = linesByName.get(part.speaker) ?? [];
      lines.push({ time: message.time, text: dialogue });
      linesByName.set(part.speaker, lines);
    }
  }

  const cast: CastMember[] = [];
  for (const [name, lines] of linesByName) {
    const last = lines.at(-1);
    if (last === undefined) continue;
    cast.push({
      name,
      imageUrl: record.characters.find((each) => each.name === name)?.imageUrl ?? null,
      lineCount: lines.length,
      lastSeenAt: last.time,
      lastLine: preview(last.text, LAST_LINE_MAX_LENGTH),
      recentLines: lines.slice(-RECENT_LINE_COUNT).map((line) => ({
        time: line.time,
        text: preview(line.text, RECENT_LINE_MAX_LENGTH),
      })),
    });
  }

  // 횟수가 같으면 더 최근에 등장한 인물을 앞에 둔다.
  return cast.sort(
    (a, b) => b.lineCount - a.lineCount || Date.parse(b.lastSeenAt) - Date.parse(a.lastSeenAt),
  );
}

// 사이드패널 내 선택 기록 탭의 한 줄
export type MyChoice = { id: string; time: string; text: string };

export function listMyChoices(record: RoomRecord): MyChoice[] {
  return sortedMessages(record)
    .filter(isMyMessage)
    .reverse()
    .map((message) => ({
      id: message.id,
      time: message.time,
      text: message.parts.map((part) => part.text).join("\n"),
    }));
}
