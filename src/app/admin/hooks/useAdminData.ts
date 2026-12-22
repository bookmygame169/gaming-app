import { useCallback, useEffect, useRef, useState } from "react";

type Options<T> = {
  /** What is being loaded. A new key loads again; null loads nothing. */
  key: string | null;
  load: () => Promise<T>;
  empty: T;
  onError?: () => void;
};

/** Loads something for a tab, with the loading flag and a way to reload or edit it. */
export function useAdminData<T>({ key, load, empty, onError }: Options<T>) {
  const [loaded, setLoaded] = useState<{ request: string | null; data: T }>({ request: null, data: empty });
  const [attempt, setAttempt] = useState(0);
  const request = key === null ? null : `${key}#${attempt}`;

  // The newest callbacks, so only `request` decides when to load.
  const latest = useRef({ load, onError });
  useEffect(() => {
    latest.current = { load, onError };
  });

  useEffect(() => {
    if (request === null) return;
    let cancelled = false;

    latest.current.load().then(
      (data) => {
        if (cancelled) return;
        setLoaded({ request, data });
      },
      (err) => {
        console.error(`Could not load ${request}:`, err);
        if (cancelled) return;
        setLoaded((current) => ({ request, data: current.data }));
        latest.current.onError?.();
      }
    );

    return () => {
      cancelled = true;
    };
  }, [request]);

  const setData = useCallback((change: (data: T) => T) => {
    setLoaded((current) => ({ ...current, data: change(current.data) }));
  }, []);
  const reload = useCallback(() => setAttempt((n) => n + 1), []);

  return { data: loaded.data, loading: request !== null && loaded.request !== request, setData, reload };
}
