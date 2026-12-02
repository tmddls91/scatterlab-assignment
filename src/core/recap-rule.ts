import { sortedMessages } from "./store";
import { preview, splitSegments, withoutNarrationMarks } from "./text";
import type { RoomRecord, Settings, StoredMessage } from "./types";

const CAST_LOOKBACK_MESSAGES = 10;
const CAST_MAX = 5;
const SCENE_MAX_LENGTH = 120;
const ACTION_COUNT = 3;
const ACTION_MAX_LENGTH = 80;
const HOUR_MS = 60 * 60 * 1000;

// AI 없이 저장된 메시지만으로 만드는 리캡.같은 입력이면 항상 같은 결과
export type RuleRecap = {
  lastPlayedAt: string;
  presentCast: { name: string; imageUrl: string | null }[];
  lastScene: { speaker: string | null; text: string } | null;
  myRecentActions: { time: string; text: string }[];
};

export function buildRuleRecap(record: RoomRecord): RuleRecap | null {
  const messages = sortedMessages(record);
  const last = messages.at(-1);
  if (last === undefined) return null;

  return {
    lastPlayedAt: last.time,
    presentCast: findPresentCast(messages, record.characters),
    lastScene: findLastScene(messages),
    myRecentActions: findMyRecentActions(messages),
  };
}

// 최근 메시지에서 말한 캐릭터를 가장 최근에 말한 순서로 모은다. 
function findPresentCast(
  messages: StoredMessage[],
  characters: RoomRecord["characters"],
): RuleRecap["presentCast"] {
  const names: string[] = [];
  const recentFirst = messages.slice(-CAST_LOOKBACK_MESSAGES).reverse();

  for (const message of recentFirst) {
    if (message.sender !== "BOT") continue;
    for (const part of [...message.parts].reverse()) {
      if (part.position === "NARRATOR" || part.speaker === null) continue;
      if (!names.includes(part.speaker)) names.push(part.speaker);
    }
  }

  return names.slice(0, CAST_MAX).map((name) => {
    const character = characters.find((each) => each.name === name);
    return { name, imageUrl: character?.imageUrl ?? null };
  });
}

// 마지막 BOT 메시지의 마지막 지문
function findLastScene(messages: StoredMessage[]): RuleRecap["lastScene"] {
  const lastBotMessage = messages.findLast((message) => message.sender === "BOT");
  if (lastBotMessage === undefined) return null;

  const segments = lastBotMessage.parts.flatMap((part) =>
    splitSegments(part.text).map((segment) => ({ ...segment, speaker: part.speaker })),
  );
  const chosen = segments.findLast((segment) => segment.kind === "narration") ?? segments.at(-1);
  if (chosen === undefined) return null;

  return { speaker: chosen.speaker, text: preview(chosen.text, SCENE_MAX_LENGTH) };
}

function findMyRecentActions(messages: StoredMessage[]): RuleRecap["myRecentActions"] {
  return messages
    .filter(isMyMessage)
    .slice(-ACTION_COUNT)
    .reverse()
    .map((message) => ({
      time: message.time,
      // 내 지문은 곧 내 행동이라 내용은 두고 * 표시만 뗀다.
      text: preview(
        message.parts.map((part) => withoutNarrationMarks(part.text)).join(" "),
        ACTION_MAX_LENGTH,
      ),
    }));
}

// 플롯이 넣어 둔 도입부의 유저 대사는 내가 한 행동이 아님 
export function isMyMessage(message: StoredMessage): boolean {
  return message.sender === "USER" && !message.isIntro;
}

// 방에 다시 들어왔을 때 리캡 카드를 띄울지 판단
export function shouldShowRecap(
  record: RoomRecord,
  now: Date,
  settings: Pick<Settings, "recapAfterHours">,
  dismissedId: string | null,
): boolean {
  const messages = sortedMessages(record);
  const last = messages.at(-1);
  if (last === undefined) return false;

  // 도입부만 있는 새 방에는 돌아볼 이야기가 없음 
  if (!messages.some(isMyMessage)) return false;

  // 기준은 zeta가 돌려준 마지막 메시지 시각으로 
  const hoursSinceLast = (now.getTime() - Date.parse(last.time)) / HOUR_MS;
  if (hoursSinceLast < settings.recapAfterHours) return false;

  // 닫은 뒤 새 메시지가 없으면 같은 카드를 다시 보여주지 않는다.
  return dismissedId !== last.id;
}
