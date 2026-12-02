import { buildRuleRecap, shouldShowRecap } from "@/core/recap-rule";
import { observedEventSchema } from "@/core/schema";
import {
  applyEvent,
  createWriteQueue,
  emptyRoom,
  findMismatch,
  sortedMessages,
} from "@/core/store";
import {
  CONTENT_SOURCE,
  DEFAULT_SETTINGS,
  dismissedKey,
  isAiEnabled,
  OBSERVER_SOURCE,
  roomKey,
  SETTINGS_KEY,
  statusKey,
  type CollectStatus,
  type ReadySignal,
  type RoomRecord,
  type Settings,
} from "@/core/types";
import { roomIdFromPageUrl, type TargetKind } from "@/core/urls";
import { createRecapCard } from "./recap-card";

export default defineContentScript({
  matches: ["https://zeta-ai.io/*"],
  runAt: "document_start",
  main(ctx) {
    const enqueue = createWriteQueue();
    const card = createRecapCard(ctx);
    // 지금 보고 있는 방과, 이번 방문에서 리캡을 띄울지 이미 판단했는지
    let visitRoomId = roomIdFromPageUrl(location.href);
    let judgedThisVisit = false;

    // 응답이 한 번 어긋난 방은 이 페이지에서 수집을 멈추고, 새로고침하면 다시 시도한다.
    // 방마다 따로 센다. 한 방이 어긋났다고 다른 방까지 멈추지 않는다.
    const haltedRooms = new Set<string>();
    const okRooms = new Set<string>();

    async function save(
      kind: TargetKind,
      roomId: string,
      requestedAt: string,
      payload: unknown,
    ): Promise<void> {
      if (haltedRooms.has(roomId)) return;
      const key = roomKey(roomId);
      const now = new Date().toISOString();

      const stored = await browser.storage.local.get(key);
      const record = (stored[key] as RoomRecord | undefined) ?? emptyRoom(roomId);
      const next = applyEvent(record, kind, payload, requestedAt);

      if (next === null) {
        haltedRooms.add(roomId);
        // 어느 응답의 어느 필드가 어긋났는지 남긴다. 
        const reason = `${kind}: ${findMismatch(kind, payload) ?? ""}`;
        await writeStatus(roomId, { state: "halted", reason, at: now });
        return;
      }
      await browser.storage.local.set({ [key]: next });

      if (kind === "messages.page") void judgeRecap(roomId, next).catch(() => undefined);

      if (!okRooms.has(roomId)) {
        okRooms.add(roomId);
        await writeStatus(roomId, { state: "ok", at: now });
      }
    }

    // 방에 들어와 첫 메시지 목록을 저장한 직후에 불린다.
    async function judgeRecap(roomId: string, record: RoomRecord): Promise<void> {
      if (roomId !== visitRoomId || judgedThisVisit) return;
      judgedThisVisit = true;

      const stored = await browser.storage.local.get([SETTINGS_KEY, dismissedKey(roomId)]);
      const savedSettings = stored[SETTINGS_KEY] as Partial<Settings> | undefined;
      const settings = { ...DEFAULT_SETTINGS, ...savedSettings };
      const dismissedId = (stored[dismissedKey(roomId)] as string | undefined) ?? null;

      const recap = buildRuleRecap(record);
      const lastMessageId = sortedMessages(record).at(-1)?.id;
      if (recap === null || lastMessageId === undefined) return;
      if (!shouldShowRecap(record, new Date(), settings, dismissedId)) return;
      // 설정을 읽는 사이에 방을 나갔으면 띄우지 않는다.
      if (roomId !== visitRoomId) return;

      await card.show({ roomId, recap, aiEnabled: isAiEnabled(settings) }, () => {
        card.hide();
        void browser.storage.local.set({ [dismissedKey(roomId)]: lastMessageId });
      });
    }

    // zeta는 SPA라 방을 옮겨도 이 스크립트는 그대로 산다. URL의 방이 바뀌면 새 방문으로 본다.
    // 이 이벤트는 주소가 실제로 바뀌기 전에 온다. location.href가 아니라 이벤트가 알려 주는 새 주소를 쓴다.
    ctx.addEventListener(window, "wxt:locationchange", ({ newUrl }) => {
      const nextRoomId = roomIdFromPageUrl(newUrl.href);
      if (nextRoomId === visitRoomId) return;
      visitRoomId = nextRoomId;
      judgedThisVisit = false;
      card.hide();
    });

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

function writeStatus(roomId: string, status: CollectStatus): Promise<void> {
  return browser.storage.local.set({ [statusKey(roomId)]: status });
}
