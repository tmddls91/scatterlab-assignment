import { createSseParser } from "@/core/sse";
import { CONTENT_SOURCE, OBSERVER_SOURCE, type ObservedEvent } from "@/core/types";
import { matchTarget, readRequest, type Target } from "@/core/urls";

const MAX_PENDING = 200;

type Send = (event: ObservedEvent) => void;

export default defineContentScript({
  matches: ["https://zeta-ai.io/*"],
  world: "MAIN",
  runAt: "document_start",
  main() {
    const send = createSender();
    const originalFetch = window.fetch;

    window.fetch = async function (this: unknown, ...args: Parameters<typeof fetch>) {
      const response = await originalFetch.apply(this, args);
      try {
        const { method, url } = readRequest(...args);
        const target = matchTarget(method, url);
        // 실패 응답은 본문 모양이 달라 스키마 불일치로 오인되므로 관찰 X
        if (target && response.ok) void observe(target, response.clone(), send);
      } catch {
        // 관찰 실패가 페이지에 번지지 않도록 
      }
      return response;
    };
  },
});

// 콘텐츠 스크립트가 늦게 붙을 수 있어, 준비 신호를 받기 전의 이벤트는 모아 두었다가 한 번에 전송 
function createSender(): Send {
  const pending: ObservedEvent[] = [];
  let contentReady = false;
  const post = (event: ObservedEvent) => window.postMessage(event, location.origin);

  window.addEventListener("message", (message) => {
    if (message.source !== window) return;
    if (message.data?.source !== CONTENT_SOURCE || message.data?.type !== "ready") return;
    contentReady = true;
    pending.splice(0).forEach(post);
  });

  return (event) => {
    if (contentReady) post(event);
    else if (pending.length < MAX_PENDING) pending.push(event);
  };
}

// 페이지를 기다리게 하지 않으려고 fetch 래퍼는 이 함수를 await하지 않는다. 
async function observe(target: Target, clone: Response, send: Send): Promise<void> {
  const { kind, roomId } = target;
  try {
    if (kind === "message.completed") {
      const payload = await readChatComplete(clone);
      if (payload !== null) send({ source: OBSERVER_SOURCE, type: kind, roomId, payload });
    } else {
      send({ source: OBSERVER_SOURCE, type: kind, roomId, payload: await clone.json() });
    }
  } catch (error) {
    send({ source: OBSERVER_SOURCE, type: "observe.error", roomId, reason: String(error) });
  }
}

// 스트림 종료를 기다리지 않는다.
async function readChatComplete(clone: Response): Promise<unknown> {
  const reader = clone.body?.getReader();
  if (!reader) return null;
  const parser = createSseParser();

  while (true) {
    const { done, value } = await reader.read();
    if (done) return null;
    const complete = parser.push(value).find(isChatComplete);
    if (complete !== undefined) {
      // 복사본만 닫고, 페이지가 읽는 원본 스트림에는 영향 X
      void reader.cancel();
      return complete;
    }
  }
}

function isChatComplete(event: unknown): boolean {
  return (
    typeof event === "object" &&
    event !== null &&
    (event as { event?: unknown }).event === "CHAT_COMPLETE"
  );
}
