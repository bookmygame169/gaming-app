import { describe, expect, it } from "vitest";
import { findGame, gameSessionPrice, gamesForConsole, type CafeGame } from "@/lib/gamePricing";

const gta6: CafeGame = {
  id: "g1",
  name: "GTA 6",
  consoleType: "ps5",
  halfHourPrice: 200,
  hourPrice: 300,
  perPlayer: true,
};

describe("gameSessionPrice", () => {
  it("charges the half-hour and hour prices for one player", () => {
    expect(gameSessionPrice(gta6, 1, 30)).toBe(200);
    expect(gameSessionPrice(gta6, 1, 60)).toBe(300);
  });

  it("adds a trailing half hour to whole hours", () => {
    expect(gameSessionPrice(gta6, 1, 90)).toBe(500);
    expect(gameSessionPrice(gta6, 1, 120)).toBe(600);
  });

  it("multiplies by players when the price is per player", () => {
    expect(gameSessionPrice(gta6, 2, 60)).toBe(600);
    expect(gameSessionPrice(gta6, 3, 30)).toBe(600);
  });

  it("does not multiply a flat price", () => {
    expect(gameSessionPrice({ ...gta6, perPlayer: false }, 4, 60)).toBe(300);
  });

  it("rounds an odd duration up to the next half hour", () => {
    expect(gameSessionPrice(gta6, 1, 45)).toBe(300);
  });
});

describe("finding a game", () => {
  it("only offers a game on its own console", () => {
    expect(gamesForConsole([gta6], "PS5")).toHaveLength(1);
    expect(gamesForConsole([gta6], "pc")).toHaveLength(0);
    expect(findGame([gta6], "ps5", "GTA 6")).toBe(gta6);
    expect(findGame([gta6], "pc", "GTA 6")).toBeNull();
    expect(findGame([gta6], "ps5", null)).toBeNull();
  });
});
