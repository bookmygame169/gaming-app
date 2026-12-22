import type { CafeRow } from "../types";
import { ownerApi } from "../ownerApi";
import { useStableHandler } from "./useStableHandler";

export type SaveCafe = (updates: Partial<CafeRow>) => Promise<void>;

/** Saves some of the café's details, and shows them without reloading. Throws if the server refuses. */
export function useSaveCafe(cafeId: string, setCafes: React.Dispatch<React.SetStateAction<CafeRow[]>>): SaveCafe {
  return useStableHandler(async (updates: Partial<CafeRow>) => {
    await ownerApi("/api/owner/cafes", { method: "PUT", body: { cafeId, updates } });
    setCafes((cafes) => cafes.map((cafe) => (cafe.id === cafeId ? { ...cafe, ...updates } : cafe)));
  });
}
