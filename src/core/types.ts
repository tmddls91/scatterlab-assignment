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

export const STATUS_KEY = "status";

export function roomKey(roomId: string): string {
  return `room:${roomId}`;
}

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
