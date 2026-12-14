/**
 * Finding cover art for a café's games.
 *
 * Steam's public store search is the source: no key, and every game on it has
 * a tall 600x900 library cover at a predictable address. Games that are not on
 * Steam (Valorant, League) find nothing here and are uploaded instead.
 */

export type CoverCandidate = { appId: number; name: string; cover: string };

/** "Counter-Strike 2™" → "counter strike 2". */
export function normalizeGameName(name: string): string {
  return name
    .toLowerCase()
    .replace(/[™®©]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

// Things the store search returns alongside a game that are not the game.
const NOT_A_GAME = /\b(soundtrack|ost|dlc|demo|season pass|artbook|art book|wallpaper|bundle|upgrade|expansion|costume|skin|playtest|dedicated server|sdk|editor)\b/i;

export function isNotAGame(name: string): boolean {
  return NOT_A_GAME.test(name);
}

export function steamTallCover(appId: number): string {
  return `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${appId}/library_600x900.jpg`;
}

/**
 * The result that is clearly this game, for filling covers in without asking.
 * An exact name match, else a result whose name starts with the game's whole
 * name ("Grand Theft Auto V" → "Grand Theft Auto V Enhanced"). Anything looser
 * is left for the owner to pick, because a wrong cover is worse than none.
 */
export function bestCoverMatch(gameName: string, candidates: CoverCandidate[]): CoverCandidate | null {
  const wanted = normalizeGameName(gameName);
  if (!wanted) return null;
  const exact = candidates.find((c) => normalizeGameName(c.name) === wanted);
  if (exact) return exact;
  return candidates.find((c) => normalizeGameName(c.name).startsWith(`${wanted} `)) ?? null;
}

const STEAM_TALL = /^https:\/\/shared\.akamai\.steamstatic\.com\/store_item_assets\/steam\/apps\/(\d+)\/library_600x900\.jpg$/;

/**
 * The wide banner art for a cover picked from Steam, for the kiosk's Home
 * banner. Null for any other cover: an upload or a link has no wide version.
 */
export function steamHeroFor(cover: string | null | undefined): string | null {
  const match = cover ? STEAM_TALL.exec(cover) : null;
  return match ? `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${match[1]}/library_hero.jpg` : null;
}
