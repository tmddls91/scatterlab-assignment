import { useEffect, useState } from "react";
import { roomIdFromPageUrl } from "@/core/urls";

// 활성 탭이 zeta 대화방이면 그 방의 id, 아니면 null.
export function useActiveRoomId(): string | null {
  const [roomId, setRoomId] = useState<string | null>(null);

  useEffect(() => {
    let unmounted = false;
    let latestRequest = 0;

    const refresh = async () => {
      latestRequest += 1;
      const request = latestRequest;
      const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
      // 탭을 빠르게 옮기면 조회가 겹친다. 먼저 보낸 조회가 늦게 끝나도 마지막 조회의 결과만 쓴다.
      if (unmounted || request !== latestRequest) return;
      // tabs 권한이 없어 zeta가 아닌 탭은 url이 비어 온다. 그 경우도 대화방이 아닌 것으로 본다.
      setRoomId(roomIdFromPageUrl(tab?.url ?? ""));
    };

    const onUpdated = (_tabId: number, _change: unknown, tab: { active: boolean }) => {
      if (tab.active) void refresh();
    };

    void refresh();
    browser.tabs.onActivated.addListener(refresh);
    browser.tabs.onUpdated.addListener(onUpdated);
    return () => {
      unmounted = true;
      browser.tabs.onActivated.removeListener(refresh);
      browser.tabs.onUpdated.removeListener(onUpdated);
    };
  }, []);

  return roomId;
}
