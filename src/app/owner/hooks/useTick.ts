import { useEffect, useState } from "react";

/** The time now, refreshed every `everyMs` while `running`. */
export function useTick(everyMs: number, running: boolean): Date {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => setNow(new Date()), everyMs);
    return () => clearInterval(timer);
  }, [everyMs, running]);

  return now;
}
