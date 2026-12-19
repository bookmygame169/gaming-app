import { describe, expect, it } from "vitest";
import { hashPassword, normalizeUsername, passwordMatches, passwordProblem } from "./ownerPassword";

describe("owner password login", () => {
  it("takes usernames in lowercase and refuses odd ones", () => {
    expect(normalizeUsername("  PlayTime_01 ")).toBe("playtime_01");
    for (const bad of ["ab", "-start", "has space", "a".repeat(31), 5, null]) expect(normalizeUsername(bad)).toBeNull();
  });

  it("wants 8+ characters with letters and a number", () => {
    expect(passwordProblem("short1")).toMatch(/8/);
    expect(passwordProblem("onlyletters")).toMatch(/number/);
    expect(passwordProblem("12345678")).toMatch(/letters/);
    expect(passwordProblem("cafe2026x")).toBeNull();
  });

  it("checks a password against its hash, never storing it", async () => {
    const stored = await hashPassword("cafe2026x");
    expect(stored).not.toContain("cafe2026x");
    expect(await passwordMatches("cafe2026x", stored)).toBe(true);
    expect(await passwordMatches("cafe2026y", stored)).toBe(false);
    expect(await passwordMatches("cafe2026x", "garbage")).toBe(false);
  });
});
