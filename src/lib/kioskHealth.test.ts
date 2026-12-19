import { expect, it } from "vitest";
import { parseReport, canRefresh } from "./kioskHealth";
import { buildTiles } from "./kioskLibrary";
const safe = {
  idle: true,
  serverIdle: true,
  hostAge: 5000,
  serverAge: 20000,
  idleMs: 60000,
  sinceAttempt: 500000,
  current: "old",
  target: "new",
};
it("waits for a stable idle period with fresh independent checks", () => {
  expect(canRefresh(safe)).toBe(true);
  for (const change of [
    { idle: false },
    { serverIdle: false },
    { hostAge: 12000 },
    { serverAge: 41000 },
    { idleMs: 59999 },
    { sinceAttempt: 299999 },
    { target: "old" },
    { target: "" },
  ]) {
    expect(canRefresh({ ...safe, ...change })).toBe(false);
  }
});
it("keeps only bounded game data and uses the server timestamp", () => {
  const game = { name: "Game", cover: true, icon: "crop" };
  const report = { release: "abc", screen: "menu", games: [game], total: 1 };
  expect(
    parseReport({ ...report, checkedAt: 400, token: "private", games: [{ ...game, path: "private" }] }, 10),
  ).toEqual({ ...report, checkedAt: 10 });
  for (const change of [
    { total: 0 },
    { screen: "../" },
    { games: [null] },
    { games: [{ ...game, icon: "bogus" }] },
    { games: Array(301).fill(game), total: 301 },
  ])
    expect(parseReport({ ...report, ...change }, 10)).toBeNull();
});
it("uses verified shortcut aliases and keeps a distinct Steam ID authoritative", () => {
  const games = [
    "Aim Lab",
    "Resident Evil Village BIOHAZARD VILLAGE",
    "SILENT HILL: Townfall",
    "Townfall",
    "Roblox",
    "VLC media player",
  ].map((name) => ({ name, category: "game", id: name, plays: 0 }));
  const tiles = buildTiles(games, null, {});
  expect(tiles.slice(0, 4).map((t) => t.cover)).toEqual(
    [714010, 1196590, 1636440, 1636440].map((id) => "/api/kiosk/cover?appId=" + id),
  );
  expect(tiles[4].covers).toContain("/kiosk-art/roblox.svg");
  expect(tiles[5].isApp).toBe(true);
  expect(buildTiles([games[3]], null, {})[0].cover).toContain("name=Townfall");
  expect(buildTiles([games[2], { ...games[3], steamAppId: "456" }], null, {})[1].cover).toContain("appId=456");
});
