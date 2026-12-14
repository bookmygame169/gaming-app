import { describe, expect, it } from "vitest";
import { waitMinutes } from "./HelpCenter";

describe("help wait time", () => {
  it("counts whole minutes since sending", () => {
    const sent = "2026-12-14T10:00:00.000Z";
    expect(waitMinutes(sent, Date.parse("2026-12-14T10:00:40.000Z"))).toBe(0);
    expect(waitMinutes(sent, Date.parse("2026-12-14T10:03:10.000Z"))).toBe(3);
  });

  it("never goes negative and ignores bad dates", () => {
    expect(waitMinutes("2026-12-14T10:05:00.000Z", Date.parse("2026-12-14T10:00:00.000Z"))).toBe(0);
    expect(waitMinutes("not a date", Date.now())).toBe(0);
  });
});
