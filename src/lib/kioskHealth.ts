export const release = process.env.NEXT_PUBLIC_KIOSK_RELEASE || "development";
export type ArtCheck = {
  steamAppId?: string;
  name: string;
  cover: boolean;
  icon: "native" | "store" | "crop" | "missing";
};
export type HealthReport = {
  release: string;
  screen: "lock" | "menu" | "legacy";
  checkedAt: number;
  games: ArtCheck[];
  total: number;
};
export function parseReport(input: unknown, now: number): HealthReport | null {
  if (!input || typeof input !== "object") return null;
  const v = input as Record<string, unknown>;
  if (
    typeof v.release !== "string" ||
    !/^[a-z0-9_-]{1,64}$/i.test(v.release) ||
    (v.screen !== "lock" && v.screen !== "menu" && v.screen !== "legacy") ||
    !Array.isArray(v.games) ||
    v.games.length > 300 ||
    typeof v.total !== "number" ||
    !Number.isSafeInteger(v.total) ||
    v.total < v.games.length ||
    v.total > 10000
  )
    return null;
  const games: ArtCheck[] = [];
  for (const g of v.games) {
    if (
      typeof g?.name !== "string" ||
      !g.name.trim() ||
      g.name.length > 120 ||
      typeof g.cover !== "boolean" ||
      !["native", "store", "crop", "missing"].includes(g.icon)
    )
      return null;
    const steamAppId =
      typeof g.steamAppId === "string" && /^\d{1,10}$/.test(g.steamAppId) ? g.steamAppId : undefined;
    games.push({ name: g.name, cover: g.cover, icon: g.icon, ...(steamAppId ? { steamAppId } : {}) });
  }
  return { release: v.release, screen: v.screen, checkedAt: now, games, total: v.total };
}

export function canRefresh(s: {
  target: string;
  current: string;
  idleMs: number;
  hostAge: number;
  serverAge: number;
  idle: boolean;
  serverIdle: boolean;
  sinceAttempt: number;
}) {
  return (
    !!s.target &&
    s.target !== s.current &&
    s.idle &&
    s.serverIdle &&
    s.idleMs >= 60000 &&
    s.hostAge >= 0 &&
    s.hostAge < 12000 &&
    s.serverAge >= 0 &&
    s.serverAge < 40000 &&
    s.sinceAttempt >= 300000
  );
}
