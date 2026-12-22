import { useEffect, useState } from "react";
import type { CafeRow } from "../types";

const LAST_CAFE_KEY = "ownerLastCafeId";

/**
 * Which café the console is showing.
 *
 * Starts from the one used last time on this device, so a tab can ask for its
 * own data straight away instead of waiting for the café list first.
 */
export function useSelectedCafe(cafes: CafeRow[]) {
  const [selectedCafeId, setSelectedCafeId] = useState("");

  // Read after mount, so the server and the browser draw the same first frame.
  useEffect(() => {
    try {
      const saved = localStorage.getItem(LAST_CAFE_KEY);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- one read of device storage on mount
      if (saved) setSelectedCafeId((current) => current || saved);
    } catch {
      // Storage blocked: wait for the café list.
    }
  }, []);

  // Once the cafés load, fall back to the first if the remembered one is not among them.
  if (cafes.length > 0 && !cafes.some((cafe) => cafe.id === selectedCafeId)) {
    setSelectedCafeId(cafes[0].id);
  }

  const currentCafe = cafes.find((cafe) => cafe.id === selectedCafeId) || cafes[0] || null;
  // Before the café list arrives, the remembered id stands in for it.
  const currentCafeId = currentCafe?.id || (cafes.length === 0 ? selectedCafeId : "");

  useEffect(() => {
    if (!currentCafe?.id) return;
    try {
      localStorage.setItem(LAST_CAFE_KEY, currentCafe.id);
    } catch {
      // Private mode or storage full: next visit just waits.
    }
  }, [currentCafe?.id]);

  return { selectedCafeId, currentCafe, currentCafeId };
}
