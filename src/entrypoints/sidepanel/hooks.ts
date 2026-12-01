import { useEffect, useState } from "react";
import { roomIdFromPageUrl } from "@/core/urls";

// 활성 탭이 zeta 대화방이면 그 방의 id, 아니면 null.
export function useActiveRoomId(): string | null {
  const [roomId, setRoomId] = useState<string | null>(null);

  useEffect(() => {
    let unmounted = false;
    const refresh = async () => {
      const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
      // tabs 권한이 없어 zeta가 아닌 탭은 url이 비어 온다. 그 경우도 대화방이 아닌 것으로 본다.
      if (!unmounted) setRoomId(roomIdFromPageUrl(tab?.url ?? ""));
    };

    void refresh();
    // zeta에서 다른 사이트로 나가면 바뀐 url을 알려 주지 않으므로, url 변경만 고르지 않고 매번 다시 읽는다.
    browser.tabs.onActivated.addListener(refresh);
    browser.tabs.onUpdated.addListener(refresh);
    return () => {
      unmounted = true;
      browser.tabs.onActivated.removeListener(refresh);
      browser.tabs.onUpdated.removeListener(refresh);
    };
  }, []);

  return roomId;
}

type Stored<T> = { loading: boolean; value: T | undefined };

// 저장소의 키 하나를 읽고, 바뀌면 다시 그리게 한다. 
export function useStored<T>(key: string | null): Stored<T> {
  const [stored, setStored] = useState<Stored<T>>({ loading: true, value: undefined });

  useEffect(() => {
    setStored({ loading: key !== null, value: undefined });
    if (key === null) return;

    let unmounted = false;
    void browser.storage.local.get(key).then((items) => {
      if (!unmounted) setStored({ loading: false, value: items[key] as T | undefined });
    });

    const onChanged = (changes: Record<string, { newValue?: unknown }>, area: string) => {
      const change = changes[key];
      if (area !== "local" || change === undefined) return;
      setStored({ loading: false, value: change.newValue as T | undefined });
    };
    browser.storage.onChanged.addListener(onChanged);
    return () => {
      unmounted = true;
      browser.storage.onChanged.removeListener(onChanged);
    };
  }, [key]);

  return stored;
}
