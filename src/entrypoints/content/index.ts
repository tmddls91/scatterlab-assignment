import { observedEventSchema } from "@/core/schema";
import { applyEvent, createWriteQueue, emptyRoom } from "@/core/store";
import {
  CONTENT_SOURCE,
  OBSERVER_SOURCE,
  roomKey,
  STATUS_KEY,
  type CollectStatus,
  type ReadySignal,
  type RoomRecord,
} from "@/core/types";
import type { TargetKind } from "@/core/urls";

export default defineContentScript({
  matches: ["https://zeta-ai.io/*"],
  runAt: "document_start",
  main() {
    const enqueue = createWriteQueue();
    // 스키마가 한 번 어긋나면 이 페이지에서는 수집을 멈추고, 새로고침하면 다시 시도
    let halted = false;
    let reportedOk = false;

    async function save(
      kind: TargetKind,
      roomId: string,
      requestedAt: string,
      payload: unknown,
    ): Promise<void> {
      if (halted) return;
      const key = roomKey(roomId);
      const now = new Date().toISOString();

      const stored = await browser.storage.local.get(key);
      const record = (stored[key] as RoomRecord | undefined) ?? emptyRoom(roomId);
      const next = applyEvent(record, kind, payload, requestedAt);

      if (next === null) {
        halted = true;
        await writeStatus({ state: "halted", reason: kind, at: now });
        return;
      }
      await browser.storage.local.set({ [key]: next });

      if (!reportedOk) {
        reportedOk = true;
        await writeStatus({ state: "ok", at: now });
      }
    }

    const announceReady = () => {
      const ready: ReadySignal = { source: CONTENT_SOURCE, type: "ready" };
      window.postMessage(ready, location.origin);
    };

    window.addEventListener("message", (message) => {
      if (message.source !== window || message.data?.source !== OBSERVER_SOURCE) return;
      // 관찰자가 나중에 붙었다는 신호다. 처음 보낸 ready를 놓쳤을 테니 다시 보낸다.
      if (message.data.type === "observer.ready") {
        announceReady();
        return;
      }
      // 페이지도 같은 모양의 메시지를 보낼 수 있다. 봉투가 어긋난 것은 무시하고, 내용은 save에서 다시 검증
      const event = observedEventSchema.safeParse(message.data);
      if (!event.success || event.data.type === "observe.error") return;

      const { type, roomId, requestedAt, payload } = event.data;
      // 저장 실패(용량, 확장 재시작 등)가 페이지 콘솔에 오류로 남지 않도록 
      enqueue(roomKey(roomId), () => save(type, roomId, requestedAt, payload)).catch(() => undefined);
    });

    announceReady();
  },
});

function writeStatus(status: CollectStatus): Promise<void> {
  return browser.storage.local.set({ [STATUS_KEY]: status });
}
