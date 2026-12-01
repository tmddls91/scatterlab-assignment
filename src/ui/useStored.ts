import { useEffect, useState } from "react";

export type Stored<T> = { loading: boolean; value: T | undefined };

// 저장소의 키 하나를 읽고, 바뀌면 다시 그리게 한다. key가 null이면 읽지 않는다.
export function useStored<T>(key: string | null): Stored<T> {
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
  if (loaded?.key !== key) return { loading: true, value: undefined };
  return { loading: false, value: loaded.value };
}
