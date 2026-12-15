/**
 * What the café floor looks like right now, from the PCs' own reports.
 *
 * Shared by the console's top bar (the live pill), the home page's floor card
 * and the Stations page, so all three count the same way.
 */

export type FloorPc = {
  station_name: string;
  display_name?: string | null;
  status: string;
  online: boolean;
  seconds_left?: number | null;
  session_id?: string | null;
};

export type FloorSummary = {
  total: number;
  online: number;
  inUse: number;
  free: number;
  offline: number;
  /** Free PCs, by the name staff know them by. */
  freeNow: string[];
  /** The in-use PC whose time runs out first, if within `soonSeconds`. */
  nextFree: { name: string; seconds: number } | null;
};

export const NEXT_FREE_WINDOW_SECONDS = 30 * 60;

export function pcName(pc: Pick<FloorPc, "station_name" | "display_name">): string {
  return pc.display_name?.trim() || pc.station_name;
}

export function summariseFloor(pcs: FloorPc[], soonSeconds = NEXT_FREE_WINDOW_SECONDS): FloorSummary {
  const online = pcs.filter((pc) => pc.online);
  const inUse = online.filter((pc) => pc.status === "unlocked");
  const free = online.filter((pc) => pc.status !== "unlocked");

  let nextFree: FloorSummary["nextFree"] = null;
  for (const pc of inUse) {
    const left = pc.seconds_left;
    // A session with no end (a guest) has no time left to count down.
    if (typeof left !== "number" || left <= 0 || left > soonSeconds) continue;
    if (!nextFree || left < nextFree.seconds) nextFree = { name: pcName(pc), seconds: left };
  }

  return {
    total: pcs.length,
    online: online.length,
    inUse: inUse.length,
    free: free.length,
    offline: pcs.length - online.length,
    freeNow: free.map(pcName).sort((a, b) => a.localeCompare(b, undefined, { numeric: true })),
    nextFree,
  };
}

/** "in 4 min", "in under a minute". */
export function inMinutes(seconds: number): string {
  if (seconds < 60) return "in under a minute";
  return `in ${Math.round(seconds / 60)} min`;
}
