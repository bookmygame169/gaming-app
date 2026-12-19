import { useEffect, useState } from "react";

export function useArtworkFailures() {
  const [failed, fail] = useState<string[]>([]);
  const retry = failed.some(url => !url.startsWith("data:"));
  useEffect(() => {
    if (!retry) return;
    const reset = () => fail(prev => prev.filter(url => url.startsWith("data:")));
    const timer = window.setTimeout(reset, 300_000);
    window.addEventListener("online", reset);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("online", reset);
    };
  }, [retry]);
  return [failed, fail] as const;
}
