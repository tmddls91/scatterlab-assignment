import type { TargetKind } from "./urls";

export type StoredPart = { speaker: string | null; position: string; text: string };

export type StoredMessage = {
  id: string;
  sender: "USER" | "BOT";
  parts: StoredPart[];
  candidateId: string | null;
  time: string;
  isIntro: boolean;
  // 이 내용을 받아 온 요청을 보낸 시각
  requestedAt: string;
};

export type RoomRecord = {
  roomId: string;
  plotName: string | null;
  characters: { name: string; imageUrl: string | null }[];
  messages: Record<string, StoredMessage>;
  updatedAt: string;
};

export type CollectStatus = { state: "ok" | "halted"; reason?: string; at: string };

export type Settings = { hasGeminiKey: boolean; aiConsent: boolean; recapAfterHours: number };

export const DEFAULT_SETTINGS: Settings = {
  hasGeminiKey: false,
  aiConsent: false,
  recapAfterHours: 6,
};

// 키가 있고 동의했을 때만 AI 리캡 사용 
export function isAiEnabled(settings: Settings): boolean {
  return settings.hasGeminiKey && settings.aiConsent;
}

export type AiErrorCode =
  | "NO_KEY"
  | "NO_STORY"
  | "INVALID_KEY"
  | "ACCESS_DENIED"
  | "RATE_LIMITED"
  | "UNAVAILABLE"
  | "INVALID_OUTPUT"
  | "NETWORK";

// AI 리캡의 결과 -> 성공이든 실패든 어느 시점의 방을 보고 만든 것인지 함께 남긴다.
export type RecapRecord =
  | {
      cacheKey: string;
      source: "ai";
      episodeTitle: string;
      lines: { text: string; refs: number[] }[];
      refs: Record<number, { speaker: string | null; text: string }>;
      createdAt: string;
    }
  | { cacheKey: string; source: "error"; code: AiErrorCode; createdAt: string };

export const SETTINGS_KEY = "settings";
// Gemini API 키 -> background와 options만 읽고 쓴다.
export const GEMINI_KEY_KEY = "geminiKey";

export function roomKey(roomId: string): string {
  return `room:${roomId}`;
}

// 값은 카드를 닫을 때의 마지막 메시지 id
export function dismissedKey(roomId: string): string {
  return `dismissed:${roomId}`;
}

// 수집 상태도 방마다 둔다. 한 방의 응답이 어긋나도 다른 방의 수집과 표시는 그대로여야 한다.
export function statusKey(roomId: string): string {
  return `status:${roomId}`;
}

export function recapKey(roomId: string): string {
  return `recap:${roomId}`;
}

// 확장 안 메시지 프로토콜 

export type RecapRequest = { type: "recap:ai"; roomId: string; force?: boolean };
export type RecapResponse = { ok: true } | { ok: false; code: AiErrorCode };

// 아직 저장하지 않은 키를 확인한다. 확인에 성공한 키만 options가 저장한다.
export type KeyCheckRequest = { type: "key:check"; key: string };
export type KeyCheckResponse = { ok: boolean };

// 페이지 안 메시지 프로토콜 (MAIN world 관찰자 <-> 콘텐츠 스크립트)

export const OBSERVER_SOURCE = "zeta-recap";
export const CONTENT_SOURCE = "zeta-recap-content";

export type ObservedEvent =
  | {
      source: typeof OBSERVER_SOURCE;
      type: TargetKind;
      roomId: string;
      requestedAt: string;
      payload: unknown;
    }
  | { source: typeof OBSERVER_SOURCE; type: "observe.error"; roomId: string; reason: string };

// 두 스크립트 중 어느 쪽이 먼저 붙을지 알 수 없어, 준비 신호를 양쪽에서 보낸다.
export type ObserverReadySignal = { source: typeof OBSERVER_SOURCE; type: "observer.ready" };

export type ReadySignal = { source: typeof CONTENT_SOURCE; type: "ready" };
