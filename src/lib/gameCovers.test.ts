import { describe, expect, it } from "vitest";
import { bestCoverMatch, isNotAGame, normalizeGameName, steamHeroFor, steamTallCover } from "./gameCovers";

const c = (appId: number, name: string) => ({ appId, name, cover: steamTallCover(appId) });

describe("game covers", () => {
  it("normalises names for matching", () => {
    expect(normalizeGameName("Counter-Strike 2™")).toBe("counter strike 2");
    expect(normalizeGameName("  EA SPORTS FC™ 24 ")).toBe("ea sports fc 24");
  });

  it("knows a soundtrack or DLC is not the game", () => {
    expect(isNotAGame("Counter-Strike 2 Soundtrack")).toBe(true);
    expect(isNotAGame("Cyberpunk 2077: Phantom Liberty DLC")).toBe(true);
    expect(isNotAGame("Rocket League")).toBe(false);
  });

  it("prefers an exact match over the first result", () => {
    expect(bestCoverMatch("Counter-Strike 2", [c(10, "Counter-Strike"), c(730, "Counter-Strike 2")])?.appId).toBe(730);
  });

  it("accepts an edition of the same game, nothing looser", () => {
    expect(bestCoverMatch("Grand Theft Auto V", [c(3240220, "Grand Theft Auto V Enhanced")])?.appId).toBe(3240220);
    expect(bestCoverMatch("Counter-Strike", [c(730, "Counter-Strike 2")])?.appId).toBe(730);
    expect(bestCoverMatch("FIFA", [c(1, "FIFAzone Manager")])).toBeNull();
    expect(bestCoverMatch("Valorant", [])).toBeNull();
  });

  it("builds the tall cover address", () => {
    expect(steamTallCover(730)).toBe(
      "https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/730/library_600x900.jpg"
    );
  });

  it("finds the wide banner only for a Steam cover", () => {
    expect(steamHeroFor(steamTallCover(730))).toBe(
      "https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/730/library_hero.jpg"
    );
    expect(steamHeroFor("https://example.com/cover.jpg")).toBeNull();
    expect(steamHeroFor(null)).toBeNull();
  });
});
