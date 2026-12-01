import type { TargetKind } from "./urls";

export type StoredPart = { speaker: string | null; position: string; text: string };

export type StoredMessage = {
  id: string;
  sender: "USER" | "BOT";
  parts: StoredPart[];
  candidateId: string | null;
  time: string;
  isIntro: boolean;
};

export type RoomRecord = {
  roomId: string;
  plotName: string | null;
  characters: { name: string; imageUrl: string | null }[];
  messages: Record<string, StoredMessage>;
  updatedAt: string;
};

export type CollectStatus = { state: "ok" | "halted"; reason?: string; at: string };

export const STATUS_KEY = "status";

export function roomKey(roomId: string): string {
  return `room:${roomId}`;
}

// 페이지 안 메시지 프로토콜 (MAIN world 관찰자 <-> 콘텐츠 스크립트)

export const OBSERVER_SOURCE = "zeta-recap";
export const CONTENT_SOURCE = "zeta-recap-content";

export type ObservedEvent =
  | { source: typeof OBSERVER_SOURCE; type: TargetKind; roomId: string; payload: unknown }
  | { source: typeof OBSERVER_SOURCE; type: "observe.error"; roomId: string; reason: string };

export type ReadySignal = { source: typeof CONTENT_SOURCE; type: "ready" };
