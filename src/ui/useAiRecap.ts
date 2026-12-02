import { useCallback, useState } from "react";
import {
  recapKey,
  type AiErrorCode,
  type RecapRecord,
  type RecapRequest,
  type RecapResponse,
} from "@/core/types";
import { useStored } from "./useStored";

export type AiRecap = Extract<RecapRecord, { source: "ai" }>;

// 화면이 AI 리캡 자리에 무엇을 그릴지
export type AiView =
  | { state: "off" } // 키가 없거나 동의하지 않음
  | { state: "none" } // 켜져 있지만 아직 만든 적 없음
  | { state: "loading" }
  | { state: "ready"; recap: AiRecap; refreshFailed: boolean }
  | { state: "error"; code: AiErrorCode };

// 카드와 패널이 함께 쓴다. 저장된 AI 리캡을 구독하고, background에 만들어 달라고 요청한다.
export function useAiRecap(roomId: string, enabled: boolean) {
  const stored = useStored<RecapRecord>(recapKey(roomId));
  const [requesting, setRequesting] = useState(false);
  // 방금 한 요청이 실패했으면 그 이유 반환 
  const [failedCode, setFailedCode] = useState<AiErrorCode | null>(null);

  const request = useCallback(
    async (force: boolean) => {
      setRequesting(true);
      setFailedCode(null);
      try {
        const message: RecapRequest = { type: "recap:ai", roomId, force };
        // 리캡은 응답이 아니라 저장소(recap:{roomId})의 변화로 받는다. (실패 여부만 응답으로)
        const response: RecapResponse | undefined = await browser.runtime.sendMessage(message);
        if (response?.ok === false) setFailedCode(response.code);
      } catch {
        // background가 응답하지 못한 경우 조용히 넘기지 않고 실패로 보여준다.
        setFailedCode("NETWORK");
      } finally {
        setRequesting(false);
      }
    },
    [roomId],
  );

  return { view: toView(enabled, requesting, failedCode, stored.value), request };
}

function toView(
  enabled: boolean,
  requesting: boolean,
  failedCode: AiErrorCode | null,
  record: RecapRecord | undefined,
): AiView {
  if (!enabled) return { state: "off" };
  if (requesting) return { state: "loading" };
  if (record === undefined) {
    // 저장된 것이 없는데 요청이 실패했으면, 이유를 보여준다.
    return failedCode === null ? { state: "none" } : { state: "error", code: failedCode };
  }
  if (record.source === "ai") {
    return { state: "ready", recap: record, refreshFailed: failedCode !== null };
  }
  return { state: "error", code: record.code };
}
