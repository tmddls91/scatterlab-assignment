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

type Stored<T> = { loading: boolean; value: T | undefined };

// 저장소의 키 하나를 읽고, 바뀌면 다시 그리게 한다. 
export function useStored<T>(key: string | null): Stored<T> {
  // 값과 함께 어느 키에서 읽은 값인지를 기억
  const [loaded, setLoaded] = useState<{ key: string; value: T | undefined } | null>(null);

  useEffect(() => {
    if (key === null) return;

    let unmounted = false;
    void browser.storage.local.get(key).then((items) => {
      if (!unmounted) setLoaded({ key, value: items[key] as T | undefined });
    });

    const onChanged = (changes: Record<string, { newValue?: unknown }>, area: string) => {
      const change = changes[key];
      if (area !== "local" || change === undefined) return;
      setLoaded({ key, value: change.newValue as T | undefined });
    };
    browser.storage.onChanged.addListener(onChanged);
    return () => {
      unmounted = true;
      browser.storage.onChanged.removeListener(onChanged);
    };
  }, [key]);

  if (key === null) return { loading: false, value: undefined };
  // 키가 바뀐 직후에는 이전 키의 값이 남아 있다. 그 값을 새 키의 값처럼 그리지 않도록 읽는 중으로 판단 
  if (loaded?.key !== key) return { loading: true, value: undefined };
  return { loading: false, value: loaded.value };
}
