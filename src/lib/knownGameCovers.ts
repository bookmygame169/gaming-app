/**
 * Steam's cover for well-known games, by name, as a last resort for a tile
 * the café has not given a cover and the PC has no picture for: most often a
 * game installed outside Steam (GTA V from Rockstar or Epic, FC from the EA
 * app, Rocket League from Epic), whose art the PC cannot find in Steam's
 * files. Matched on the exact name only, since a wrong cover is worse than
 * none. Games that are not on Steam at all (Valorant, Fortnite, Minecraft,
 * League) are not here: the café uploads those in the dashboard.
 */

import { normalizeGameName, steamTallCover } from "./gameCovers";

const STEAM_APP_IDS: Record<string, number> = {
  "counter strike 2": 730,
  "counter strike global offensive": 730,
  "dota 2": 570,
  "grand theft auto v": 271590,
  "grand theft auto v enhanced": 271590,
  "gta v": 271590,
  "gta 5": 271590,
  "pubg battlegrounds": 578080,
  "pubg": 578080,
  "apex legends": 1172470,
  "rocket league": 252950,
  "tom clancy s rainbow six siege": 359550,
  "rainbow six siege": 359550,
  "red dead redemption 2": 1174180,
  "cyberpunk 2077": 1091500,
  "elden ring": 1245620,
  "forza horizon 5": 1551360,
  "tekken 8": 1778820,
  "marvel rivals": 2767030,
  "the finals": 2073850,
  "overwatch 2": 2357570,
  "ea sports fc 24": 2195250,
  "ea sports fc 25": 2669320,
  "among us": 945360,
  "fall guys": 1097150,
};

export function knownGameCover(name: string): string | null {
  const id = STEAM_APP_IDS[normalizeGameName(name)];
  return id ? steamTallCover(id) : null;
}
