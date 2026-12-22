import { useEffect, useState } from "react";

const KEY = "ownerBillingPayWhen";
export type PayWhen = "now" | "end";

/**
 * Whether walk-ins pay before they play or when they leave, remembering the
 * counter's habit. Starts on "at the end", the safe side: a forgotten tap asks
 * for money that was paid, never skips money that was not.
 */
export function usePayWhen() {
  const [payWhen, setState] = useState<PayWhen>("end");

  useEffect(() => {
    try {
      const saved = localStorage.getItem(KEY);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- one read of device storage on mount
      if (saved === "now" || saved === "end") setState(saved);
    } catch {
      // Storage blocked: stays on "at the end".
    }
  }, []);

  const setPayWhen = (value: PayWhen) => {
    setState(value);
    try {
      localStorage.setItem(KEY, value);
    } catch {
      // Not remembered next time; the choice still applies now.
    }
  };

  return { payWhen, setPayWhen };
}
