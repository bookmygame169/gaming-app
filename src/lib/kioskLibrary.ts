import { artworkId, artworkKey, artworkName } from "./kioskArt";
/**
 * The game library on the kiosk: which tiles to show, in what order, with
 * which picture. Kept apart from the page so it can be tested.
 */

import type { KioskGame, KioskMedia } from "./kioskBridge";
import { normalizeGameName, steamHeroFor } from "./gameCovers";
import { knownGameCover } from "./knownGameCovers";

export type LibraryTab = "all" | "games" | "apps";

export type LibraryTile = {
  id: string;
  name: string;
  isApp: boolean;
  plays: number;
  /** A tall cover: the owner's from the dashboard first, else Steam's from the PC. */
  cover: string | null;
  /**
   * Every cover worth trying, best first: the owner's, the PC's own copy from
   * Steam's files, then a known Steam cover for the game. The kiosk moves to
   * the next when one fails to load (a café network blocking Steam's image
   * server, say) and draws a poster only when none loads.
   */
  covers?: string[];
  /** Wide banner art, when the cover came from Steam. */
  hero: string | null;
  icon: string | null;
};

/** Lower-case, accents and punctuation gone: "Counter-Strike 2" → "counterstrike 2". */
export function normalizeForSearch(text: string): string {
  return text
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** "cs" finds "Counter-Strike 2" by initials as well as by plain substring. */
export function matchesSearch(name: string, query: string): boolean {
  const q = normalizeForSearch(query);
  if (!q) return true;
  const n = normalizeForSearch(name);
  if (n.includes(q) || n.replace(/ /g, "").includes(q.replace(/ /g, ""))) return true;
  const initials = normalizeForSearch(name.replace(/[-_:]/g, " "))
    .split(" ")
    .map((word) => word[0] ?? "")
    .join("");
  return q.length >= 2 && !q.includes(" ") && initials.startsWith(q);
}

/**
 * The owner's cover for a game, matched loosely: the dashboard and the PC
 * often spell a game differently ("EA SPORTS FC™ 25" on the PC's shortcut,
 * "EA Sports FC 25" in the dashboard; "PUBG: BATTLEGROUNDS" and "PUBG
 * Battlegrounds"). An exact match wins; otherwise an edition label may extend the
 * other by whole words ("Grand Theft Auto V" covers "Grand Theft Auto V
 * Enhanced"), but only when exactly one cover fits, since a wrong cover is
 * worse than none.
 */
export function ownerCoverFor(name: string, ownerCovers: Record<string, string>): string | null {
  const exact = ownerCovers[name.trim().toLowerCase()];
  if (exact) return exact;
  const wanted = normalizeGameName(name);
  if (!wanted) return null;
  const entries = Object.entries(ownerCovers).map(([key, url]) => [normalizeGameName(key), url] as const);
  const same = entries.find(([key]) => key === wanted);
  if (same) return same[1];
  // A shortcut label and the dashboard title can differ across PCs.
  const compact = artworkKey(artworkName(name));
  const aliases = Object.entries(ownerCovers).filter(([key]) => compact && artworkKey(artworkName(key)) === compact);
  if (aliases.length === 1) return aliases[0][1];
  const extends_ = entries.filter(([key]) => {
    if (!key) return false;
    const [base, full] = key.length < wanted.length ? [key, wanted] : [wanted, key];
    return full.startsWith(base + " ") && /^(enhanced|remastered|definitive edition|deluxe edition|standard edition|remake)$/.test(full.slice(base.length + 1));
  });
  return extends_.length === 1 ? extends_[0][1] : null;
}

/**
 * Apps a PC may still report as games: older agents matched app names
 * exactly, so "Steam (2)" or "Opera GX Browser" landed among the games.
 */
const APP_NAMES =
  /^(steam|epic games( launcher| store)?|ea( app| desktop)?|origin|battle net( launcher)?|ubisoft( connect)?|uplay|riot client|rockstar games launcher|rockstar launcher|gog galaxy|xbox( app)?|microsoft store|discord|spotify|whatsapp|telegram|obs( studio)?|nvidia app|geforce experience|faceit( ac)?|medal|google chrome|chrome|microsoft edge|edge|firefox|opera( gx)?|brave|youtube|netflix|prime video|instagram|google play games|bluestacks( 5)?|msi app player( engine)?|luatools|nolag|fastclient|exitlag|gearup|ldplayer|noxplayer|sklauncher|tlauncher)( \d+)?$|( browser| launcher)$/;

export function looksLikeApp(name: string): boolean {
  const key=normalizeGameName(name).replace(/ shortcut$/, "");
  return APP_NAMES.test(key) || /^(vlc media player|logitech g hub|riot vanguard|roblox studio)$/.test(key) || key.endsWith(" chrome");
}

/** Steam's cover by the game's name, looked up by our own server. */
export function coverByNameUrl(name: string): string {
  return `/api/kiosk/cover?name=${encodeURIComponent(name)}`;
}

/** Steam's cover by its app id, at the exact address our server looks up. */
export function coverBySteamIdUrl(appId: string): string {
  return `/api/kiosk/cover?appId=${appId}`;
}

const PROXIED_HOSTS =
  /^https:\/\/(shared\.akamai\.steamstatic\.com|cdn\.akamai\.steamstatic\.com|steamcdn-a\.akamaihd\.net|cdn\.cloudflare\.steamstatic\.com|cdn2\.unrealengine\.com|store-images\.s-microsoft\.com|[a-z0-9-]+\.supabase\.co\/storage\/v1\/object\/public)\//i;

/**
 * A cover from Steam, Epic, the Microsoft Store or an owner's upload, loaded
 * through our own site: café PCs reach it but not, it seems, those servers.
 * Anything else is left as it is.
 */
export function throughOurSite(url: string): string {
  return PROXIED_HOSTS.test(url) ? `/api/kiosk/cover?src=${encodeURIComponent(url)}` : url;
}

/** Shortcuts that are part of a game but not something to play. */
const NOT_PLAYABLE = /\b(dedicated server|server|uninstall|benchmark|editor|sdk)\b/;

export function buildTiles(
  games: KioskGame[],
  media: KioskMedia | null,
  ownerCovers: Record<string, string>
): LibraryTile[] {
  const hasSilentHill=games.some(game=>artworkId(game.name)===1636440);
  return games
    .filter((game) => game.category !== "launcher")
    .filter((game) => !NOT_PLAYABLE.test(normalizeGameName(game.name)))
    .map((game) => {
      const isApp = game.category === "app" || looksLikeApp(game.name);
      // A standalone Townfall is a different game. Pair the short shortcut only with local evidence.
      const alias = hasSilentHill && artworkKey(game.name)==="townfall" ? "SILENT HILL: Townfall" : game.name;
      const steamId = game.steamAppId && /^\d{1,10}$/.test(game.steamAppId)
        ? game.steamAppId : artworkId(alias)?.toString() ?? null;

      // Best first; the tile moves to the next when one fails to load.
      const owner = ownerCoverFor(game.name, ownerCovers) ?? ownerCoverFor(artworkName(game.name), ownerCovers);
      const known = isApp ? null : knownGameCover(alias);
      const iconId = steamId ?? known?.match(/\/apps\/(\d+)\//)?.[1];
      const lookup = iconId ? coverBySteamIdUrl(iconId) : coverByNameUrl(alias);
      // Each picture from another site through ours first, then straight from
      // that site in case ours cannot fetch it.
      const covers = [
        owner && throughOurSite(owner),
        owner,
        media?.covers[game.name] ?? null,
        isApp ? null : media?.repairs?.[game.name.toLowerCase()],
        isApp || steamId === null ? null : coverBySteamIdUrl(steamId),
        known && throughOurSite(known),
        known,
        isApp ? null : coverByNameUrl(alias),
        !isApp && artworkKey(game.name)==="roblox" ? "/kiosk-art/roblox.svg" : null,
      ].filter((url, index, all): url is string => !!url && all.indexOf(url) === index);
      const hero = [owner, media?.covers[game.name], known].map(steamHeroFor).find(Boolean) ?? null;
      const cover = covers[0] ?? null;
      return {
        id: game.id,
        name: game.name,
        isApp,
        plays: game.plays,
        cover,
        covers,
        hero: hero && throughOurSite(hero),
        icon: media?.icons[game.name] ?? (isApp ? null : `${lookup}&kind=icon`),
      };
    });
}

/** The tiles for a tab and search, most played first, then by name. */
export function filterTiles(tiles: LibraryTile[], tab: LibraryTab, query: string): LibraryTile[] {
  return tiles
    .filter((tile) => (tab === "games" ? !tile.isApp : tab === "apps" ? tile.isApp : true))
    .filter((tile) => matchesSearch(tile.name, query) || (!tile.isApp && matchesSearch(genreOf(tile.name) ?? "", query)))
    .sort((a, b) => b.plays - a.plays || a.name.localeCompare(b.name));
}

/** Up to `count` games played at least twice here, most played first. */
export function popularTiles(tiles: LibraryTile[], count = 6): LibraryTile[] {
  return tiles
    .filter((tile) => !tile.isApp && tile.plays >= 2)
    .sort((a, b) => b.plays - a.plays || a.name.localeCompare(b.name))
    .slice(0, count);
}

/**
 * A short genre for the games most cafés have, matched on the name the PC
 * reports ("Counter-Strike 2", "EA SPORTS FC 25"). Null for anything else:
 * the tile then shows no genre line rather than a guess.
 */
const GENRES: [string, string][] = [
  ["valorant", "Tactical shooter"],
  ["counterstrike", "Tactical shooter"],
  ["rainbow six", "Tactical shooter"],
  ["call of duty", "Shooter"],
  ["warzone", "Battle royale"],
  ["overwatch", "Hero shooter"],
  ["marvel rivals", "Hero shooter"],
  ["the finals", "Shooter"],
  ["apex legends", "Battle royale"],
  ["fortnite", "Battle royale"],
  ["pubg", "Battle royale"],
  ["free fire", "Battle royale"],
  ["dota", "MOBA"],
  ["league of legends", "MOBA"],
  ["grand theft auto", "Open world"],
  ["gta", "Open world"],
  ["red dead", "Open world"],
  ["cyberpunk", "Action RPG"],
  ["elden ring", "Action RPG"],
  ["genshin", "Action RPG"],
  ["ea sports fc", "Football"],
  ["fifa", "Football"],
  ["efootball", "Football"],
  ["rocket league", "Car football"],
  ["nba 2k", "Basketball"],
  ["wwe 2k", "Wrestling"],
  ["forza", "Racing"],
  ["need for speed", "Racing"],
  ["f1 ", "Racing"],
  ["asphalt", "Racing"],
  ["tekken", "Fighting"],
  ["mortal kombat", "Fighting"],
  ["street fighter", "Fighting"],
  ["minecraft", "Sandbox"],
  ["roblox", "Sandbox"],
  ["among us", "Party"],
  ["fall guys", "Party"],
];

export function genreOf(name: string): string | null {
  const n = `${normalizeForSearch(name)} `;
  for (const [key, genre] of GENRES) {
    if (n.startsWith(key) || n.includes(` ${key}`)) return genre;
  }
  return null;
}

/** The cover and banner of the game a tournament or post names, if this PC has art for it. */
const ROMAN = new Set(["i", "ii", "iii", "iv", "v", "vi", "vii", "viii", "ix", "x"]);

/**
 * The short names players write for a game: "Counter-Strike 2" is also
 * "cs2", "Grand Theft Auto V" "gtav", "EA SPORTS FC 24" "fc24". Joined, no
 * spaces, the way gameKey writes them.
 */
export function gameAliases(name: string): string[] {
  const words = normalizeForSearch(name.replace(/[-_:]/g, " ")).split(" ").filter(Boolean);
  const out = new Set<string>();
  if (words.length > 0) out.add(words.join(""));
  const last = words[words.length - 1];
  if (words.length >= 3 && last && (/^\d+$/.test(last) || ROMAN.has(last))) {
    // Initials and the number: "cs2", "gtav".
    out.add(words.slice(0, -1).map((w) => w[0]).join("") + last);
    // The last word and the number: "fc24".
    out.add(words[words.length - 2] + last);
  }
  return [...out].filter((alias) => alias.length >= 3);
}

export function makeGameArt(tiles: LibraryTile[]) {
  // Spaces and punctuation out, so "Counter-Strike 2" and "counter strike 2" meet.
  const key = (name: string) => normalizeForSearch(name.replace(/[-_:]/g, " ")).replace(/ /g, "");
  // A lookup by name is only a maybe, so it does not count as having art.
  const sure = (url: string | null) => !!url && !url.startsWith("/api/kiosk/cover?name=");
  const withArt = tiles.filter((t) => !t.isApp && (sure(t.cover) || t.hero));
  const art = (tile: LibraryTile) => ({ cover: tile.cover, hero: tile.hero });
  /**
   * A game's name, or any text that mentions one ("Friday night CS2
   * scrims"): the art of that game when this PC has it.
   */
  return (text: string): { cover: string | null; hero: string | null } | null => {
    const wanted = key(text);
    if (!wanted) return null;
    const exact = withArt.find((t) => key(t.name) === wanted);
    if (exact) return art(exact);
    const named = withArt.find((t) => gameAliases(t.name).some((alias) => wanted.includes(alias)));
    return named ? art(named) : null;
  };
}

/**
 * The library tile an open window belongs to, for its picture on the taskbar.
 *
 * Matched on the window title, which for a game is nearly always its name
 * ("Counter-Strike 2", "Rocket League (64-bit, DX11)"), or on its process
 * name. Only names of four letters or more count, so a short name cannot
 * claim an unrelated window.
 */
export function tileForWindow(
  window: { title: string; process: string },
  tiles: LibraryTile[],
): LibraryTile | null {
  const title = normalizeForSearch(window.title);
  const process = normalizeForSearch(window.process).replace(/ /g, "");
  let best: LibraryTile | null = null;
  for (const tile of tiles) {
    const name = normalizeForSearch(tile.name);
    if (name.replace(/ /g, "").length < 4) continue;
    const hit =
      title === name ||
      title.startsWith(name + " ") ||
      (process.length >= 4 && process === name.replace(/ /g, ""));
    if (hit && (!best || tile.name.length > best.name.length)) best = tile;
  }
  return best;
}
