import { describe, expect, it } from "vitest";
import { cleanReported } from "./cleanReported";

describe("text reported by a PC", () => {
  it("ends at a NUL, which Postgres cannot store", () => {
    expect(cleanReported("Forza Horizon 5\u0000\u0000junk", 120)).toBe("Forza Horizon 5");
    expect(cleanReported("\u0000", 120)).toBeNull();
  });
  it("drops control characters and broken emoji but keeps real text", () => {
    expect(cleanReported("Half\u0007Life", 120)).toBe("Half Life");
    expect(cleanReported("Game \ud83d", 120)).toBe("Game");
    expect(cleanReported("पब्जी 🎮", 120)).toBe("पब्जी 🎮");
  });
  it("refuses empty, too long and non-text values", () => {
    for (const bad of ["  ", "x".repeat(121), 5, null]) expect(cleanReported(bad, 120)).toBeNull();
  });
});
