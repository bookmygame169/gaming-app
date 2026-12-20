import { describe, expect, it } from "vitest";
import { parseHostMessage, type KioskGame } from "./kioskBridge";
import { buildTiles, filterTiles, ownerCoverFor, genreOf, makeGameArt, matchesSearch, popularTiles, gameAliases, looksLikeApp, throughOurSite, tileForWindow } from "./kioskLibrary";

const game = (name: string, plays = 0, category = "game"): KioskGame => ({ id: name, name, category, plays });

describe("matchesSearch", () => {
  it("finds by part of the name, ignoring case and punctuation", () => {
    expect(matchesSearch("Counter-Strike 2", "counter")).toBe(true);
    expect(matchesSearch("Counter-Strike 2", "counterstrike")).toBe(true);
    expect(matchesSearch("Counter-Strike 2", "STRIKE")).toBe(true);
    expect(matchesSearch("Valorant", "fifa")).toBe(false);
  });

  it("finds by initials", () => {
    expect(matchesSearch("Counter-Strike 2", "cs")).toBe(true);
    expect(matchesSearch("Grand Theft Auto V", "gta")).toBe(true);
    expect(matchesSearch("Valorant", "v")).toBe(true); // plain substring
  });

  it("shows everything for an empty search", () => {
    expect(matchesSearch("Valorant", "  ")).toBe(true);
  });
});

describe("library tiles", () => {
  const games = [game("Valorant", 5), game("Chrome", 9, "app"), game("Steam", 0, "launcher"), game("FIFA 24", 2)];
  const media = { type: "media" as const, icons: { Chrome: "data:image/png;base64,AA" }, covers: { Valorant: "data:image/jpeg;base64,BB" } };

  it("prefers the owner's cover, then Steam's, and drops launchers", () => {
    const tiles = buildTiles(games, media, { "fifa 24": "https://example.com/fifa.jpg" });
    expect(tiles.map((t) => t.name)).toEqual(["Valorant", "Chrome", "FIFA 24"]);
    expect(tiles.find((t) => t.name === "FIFA 24")?.cover).toBe("https://example.com/fifa.jpg");
    expect(tiles.find((t) => t.name === "Valorant")?.cover).toBe("data:image/jpeg;base64,BB");
    expect(tiles.find((t) => t.name === "Chrome")?.icon).toBe("data:image/png;base64,AA");
  });

  it("filters by tab and sorts most played first", () => {
    const tiles = buildTiles(games, media, {});
    expect(filterTiles(tiles, "games", "").map((t) => t.name)).toEqual(["Valorant", "FIFA 24"]);
    expect(filterTiles(tiles, "apps", "").map((t) => t.name)).toEqual(["Chrome"]);
    expect(filterTiles(tiles, "all", "").map((t) => t.name)).toEqual(["Chrome", "Valorant", "FIFA 24"]);
  });

  it("popular is games played at least twice", () => {
    const tiles = buildTiles([...games, game("Fortnite", 1)], media, {});
    expect(popularTiles(tiles).map((t) => t.name)).toEqual(["Valorant", "FIFA 24"]);
  });
});

describe("media message", () => {
  it("keeps only data:image pictures", () => {
    const parsed = parseHostMessage({
      type: "media",
      icons: { A: "data:image/png;base64,AA", B: "https://evil.example/x.png", C: "data:text/html;base64,AA" },
      covers: { A: "data:image/jpeg;base64,BB" },
    });
    expect(parsed).toEqual({ type: "media", icons: { A: "data:image/png;base64,AA" }, covers: { A: "data:image/jpeg;base64,BB" } });
  });

  it("reads play counts and defaults them to 0", () => {
    const parsed = parseHostMessage({ type: "state", locked: false, games: [{ id: "a", name: "A", plays: 3.7 }, { id: "b", name: "B" }] });
    expect(parsed?.type === "state" && parsed.games.map((g) => g.plays)).toEqual([3, 0]);
  });
});

describe("genreOf", () => {
  it("knows the usual café games by the names PCs report", () => {
    expect(genreOf("Counter-Strike 2")).toBe("Tactical shooter");
    expect(genreOf("EA SPORTS FC 25")).toBe("Football");
    expect(genreOf("PUBG: BATTLEGROUNDS")).toBe("Battle royale");
    expect(genreOf("Grand Theft Auto V")).toBe("Open world");
    expect(genreOf("F1 24")).toBe("Racing");
  });
  it("does not guess", () => {
    expect(genreOf("Notepad")).toBeNull();
    expect(genreOf("Fifteen Puzzle")).toBeNull();
    expect(genreOf("Affinity")).toBeNull();
  });
});

describe("game art for news", () => {
  it("finds a tournament's game by name, ignoring case and punctuation", () => {
    const tiles = buildTiles(
      [
        { id: "cs2", name: "Counter-Strike 2", category: "game", plays: 0 },
        { id: "val", name: "VALORANT", category: "game", plays: 0 },
      ],
      null,
      { "counter-strike 2": "https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/730/library_600x900.jpg" }
    );
    const art = makeGameArt(tiles);
    expect(art("counter strike 2")?.hero).toBe(
      "/api/kiosk/cover?src=" +
        encodeURIComponent("https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/730/library_hero.jpg")
    );
    // On this PC, but no art for it.
    expect(art("Valorant")).toBeNull();
    expect(art("Tekken 8")).toBeNull();
  });
});

describe("game names in text", () => {
  it("knows the short names players write", () => {
    expect(gameAliases("Counter-Strike 2")).toContain("cs2");
    expect(gameAliases("Grand Theft Auto V")).toContain("gtav");
    expect(gameAliases("EA SPORTS FC 24")).toContain("fc24");
    expect(gameAliases("Valorant")).toEqual(["valorant"]);
  });

  it("finds a game's art from a post that mentions it, and not a different edition", () => {
    const tiles = [
      { id: "1", name: "Counter-Strike 2", isApp: false, cover: "c.jpg", hero: "h.jpg" },
      { id: "2", name: "EA SPORTS FC 24", isApp: false, cover: "fc.jpg", hero: null },
    ] as unknown as Parameters<typeof makeGameArt>[0];
    const art = makeGameArt(tiles);
    expect(art("Friday night CS2 scrims")?.hero).toBe("h.jpg");
    expect(art("Four PS5s with FC 25 and Tekken 8")).toBeNull();
    expect(art("Happy hours: 20% off")).toBeNull();
  });
});

describe("ownerCoverFor", () => {
  const covers = {
    "ea sports fc 25": "fc25.jpg",
    "pubg battlegrounds": "pubg.jpg",
    "grand theft auto v": "gta.jpg",
    "counter-strike 2": "cs2.jpg",
  };

  it("matches the exact name", () => {
    expect(ownerCoverFor("Counter-Strike 2", covers)).toBe("cs2.jpg");
  });

  it("ignores trademark signs, case and punctuation", () => {
    expect(ownerCoverFor("EA SPORTS FC™ 25", covers)).toBe("fc25.jpg");
    expect(ownerCoverFor("PUBG: BATTLEGROUNDS", covers)).toBe("pubg.jpg");
  });

  it("lets one name extend the other by whole words", () => {
    expect(ownerCoverFor("Grand Theft Auto V Enhanced", covers)).toBe("gta.jpg");
  });

  it("does not guess between several or from part of a word", () => {
    expect(ownerCoverFor("Counter-Strike 20", covers)).toBeNull();
    expect(ownerCoverFor("EA SPORTS FC", { "ea sports fc 24": "a", "ea sports fc 25": "b" })).toBeNull();
    expect(ownerCoverFor("Valorant", covers)).toBeNull();
  });
});

describe("cover fallbacks", () => {
  it("tries the owner's cover, then the PC's, then a known Steam cover", () => {
    const [tile] = buildTiles(
      [{ id: "1", name: "Grand Theft Auto V", category: "game", plays: 0 } as never],
      { covers: { "Grand Theft Auto V": "data:image/jpeg;base64,AAA" }, icons: {} } as never,
      { "grand theft auto v": "https://example.com/gta.jpg" }
    );
    const steam = "https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/271590/library_600x900.jpg";
    expect(tile.covers).toEqual([
      // Not a host we pass through, so only as it is.
      "https://example.com/gta.jpg",
      "data:image/jpeg;base64,AAA",
      // Through our site first, then straight from Steam.
      `/api/kiosk/cover?src=${encodeURIComponent(steam)}`,
      steam,
      "/api/kiosk/cover?name=Grand%20Theft%20Auto%20V",
    ]);
    expect(tile.cover).toBe("https://example.com/gta.jpg");
    expect(decodeURIComponent(tile.hero ?? "")).toContain("/271590/library_hero.jpg");
  });

  it("gives a game installed outside Steam its known cover, and an unknown one a lookup by name", () => {
    const tiles = buildTiles(
      [
        { id: "1", name: "EA SPORTS FC 24", category: "game", plays: 0 } as never,
        { id: "2", name: "Some Indie Game", category: "game", plays: 0 } as never,
        { id: "3", name: "Discord", category: "app", plays: 0 } as never,
      ],
      null,
      {}
    );
    expect(decodeURIComponent(tiles[0].cover ?? "")).toContain("/2195250/");
    expect(tiles[1].covers).toEqual(["/api/kiosk/cover?name=Some%20Indie%20Game"]);
    expect(tiles[2].covers).toEqual([]);
  });
});

it("matches genre queries within the selected station library", () => {
  const tiles = buildTiles([game("VALORANT"), game("Dota 2"), game("Discord", 0, "app")], null, {});
  expect(filterTiles(tiles, "games", "TACTICAL").map(t=>t.name)).toEqual(["VALORANT"]);
  expect(filterTiles(tiles, "apps", "tactical")).toEqual([]);
});

describe("apps the PC reports as games", () => {
  it("are recognised by name, shortcut copies included", () => {
    for (const name of ["Steam (2)", "Opera GX Browser", "EA", "NVIDIA App", "WhatsApp", "Riot Client", "Epic Games Launcher", "LuaTools", "SKlauncher", "MSI App Player", "MSI App Player Engine", "noLag", "FastClient"]) {
      expect(looksLikeApp(name)).toBe(true);
    }
    for (const name of ["Counter-Strike 2", "VALORANT", "Grand Theft Auto V Enhanced", "Phasmophobia", "EA SPORTS FC 25"]) {
      expect(looksLikeApp(name)).toBe(false);
    }
  });

  it("go to Apps and get no cover lookup", () => {
    const [tile] = buildTiles([{ id: "s", name: "Steam (2)", category: "game", plays: 0 }], null, {});
    expect(tile.isApp).toBe(true);
    expect(tile.covers).toEqual([]);
  });
});

describe("covers for games the PC has no picture of", () => {
  it("use the Steam id, then a lookup by name", () => {
    const [tile] = buildTiles([{ id: "p", name: "Phasmophobia", category: "game", plays: 0, steamAppId: "739630" }], null, {});
    expect(tile.covers).toEqual(["/api/kiosk/cover?appId=739630", "/api/kiosk/cover?name=Phasmophobia"]);
  });
});

describe("shortcuts that are not something to play", () => {
  it("are left off the menu", () => {
    const tiles = buildTiles(
      [
        { id: "a", name: "Call of Duty Modern Warfare 3 - Dedicated Server", category: "game", plays: 0 },
        { id: "b", name: "Call of Duty®: Modern Warfare® 3 (2011) - Multiplayer", category: "game", plays: 0 },
      ],
      null,
      {}
    );
    expect(tiles.map((t) => t.id)).toEqual(["b"]);
  });
});

describe("reading the PC's game list", () => {
  it("keeps the Steam id", () => {
    const message = parseHostMessage({
      type: "state",
      locked: false,
      connected: true,
      sessionGeneration: 1,
      games: [{ id: "p", name: "Phasmophobia", category: "game", plays: 0, steamAppId: "739630" }],
      prices: [],
    });
    expect(message && "games" in message ? message.games[0].steamAppId : null).toBe("739630");
  });
});

describe("covers through our own site", () => {
  it("passes Steam, Epic, Microsoft Store and uploaded pictures through, nothing else", () => {
    for (const url of [
      "https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/730/library_600x900.jpg",
      "https://cdn2.unrealengine.com/fortnite-1200x1600.jpg",
      "https://store-images.s-microsoft.com/image/apps.1.2",
      "https://abc.supabase.co/storage/v1/object/public/uploads/cover.jpg",
    ]) {
      expect(throughOurSite(url)).toBe(`/api/kiosk/cover?src=${encodeURIComponent(url)}`);
    }
    for (const url of ["https://example.com/a.jpg", "data:image/png;base64,AA", "http://cdn2.unrealengine.com/a.jpg"]) {
      expect(throughOurSite(url)).toBe(url);
    }
  });
});

it("lists Roblox as a playable sandbox game with bundled art, keeping Studio separate", () => {
  const tiles = buildTiles([game("Roblox"), game("Roblox Studio")], null, {});
  const results = filterTiles(tiles, "games", "roblox");
  expect(results.map(tile => tile.name)).toEqual(["Roblox"]);
  expect(results[0].covers).toContain("/kiosk-art/roblox.svg");
  expect(genreOf(results[0].name)).toBe("Sandbox");
});

describe("taskbar windows", () => {
  const tiles = buildTiles([game("Rocket League"), game("Counter-Strike 2"), game("GTA"), game("Chrome", 0, "app")], null, {});

  it("matches a game window by its title or process", () => {
    expect(tileForWindow({ title: "Rocket League (64-bit, DX11, Cooked)", process: "RocketLeague" }, tiles)?.name).toBe("Rocket League");
    expect(tileForWindow({ title: "Counter-Strike 2", process: "cs2" }, tiles)?.name).toBe("Counter-Strike 2");
    expect(tileForWindow({ title: "Loading...", process: "RocketLeague" }, tiles)?.name).toBe("Rocket League");
  });

  it("leaves unrelated windows and very short names alone", () => {
    expect(tileForWindow({ title: "YouTube - Google Chrome", process: "chrome" }, tiles)?.name).toBe("Chrome");
    expect(tileForWindow({ title: "GTA fan wiki - Notes", process: "notepad" }, tiles)).toBeNull();
    expect(tileForWindow({ title: "Steam", process: "steamwebhelper" }, tiles)).toBeNull();
  });

  it("keeps only windows with a real handle from the agent", () => {
    const parsed = parseHostMessage({
      type: "state",
      locked: false,
      windows: [
        { id: "65826", title: "Steam", process: "steamwebhelper", game: false },
        { id: "javascript:alert(1)", title: "Bad" },
        { id: "3", title: 5 },
        { id: "131074", title: "Counter-Strike 2", process: "cs2", game: true },
      ],
    });
    expect(parsed?.type === "state" && parsed.windows).toEqual([
      { id: "65826", title: "Steam", process: "steamwebhelper", game: false },
      { id: "131074", title: "Counter-Strike 2", process: "cs2", game: true },
    ]);
  });

  it("tells an older agent's missing list apart from an empty one", () => {
    const old = parseHostMessage({ type: "state", locked: false });
    const empty = parseHostMessage({ type: "state", locked: false, windows: [] });
    expect(old?.type === "state" && old.windows).toBeNull();
    expect(empty?.type === "state" && empty.windows).toEqual([]);
  });
});
