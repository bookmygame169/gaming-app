import { describe, expect, it } from "vitest";
import {
  chatSince,
  cleanMessage,
  cleanNewsInput,
  daysUntilLabel,
  eventDayParts,
  orderNews,
  todayInIndiaIso,
  type KioskNewsItem,
} from "./kioskNews";

describe("cleanMessage", () => {
  it("trims, strips control characters and caps the length", () => {
    expect(cleanMessage("  hi\u0007 there  ")).toBe("hi there");
    expect(cleanMessage("a\n\n\n\nb")).toBe("a\n\nb");
    expect(cleanMessage("x".repeat(600))?.length).toBe(500);
    expect(cleanMessage("   ")).toBeNull();
    expect(cleanMessage(5)).toBeNull();
  });
});

describe("cleanNewsInput", () => {
  it("needs a title and an https picture", () => {
    expect(cleanNewsInput({ title: "  " })).toEqual({ error: "Give the post a title." });
    expect(cleanNewsInput({ title: "Offer", imageUrl: "http://x.com/a.jpg" })).toEqual({
      error: "The picture link must start with https://",
    });
    expect(cleanNewsInput({ title: "Offer", body: " 20% off ", pinned: true, expiresAt: "2026-12-31T18:30:00.000Z" })).toEqual({
      title: "Offer",
      body: "20% off",
      imageUrl: null,
      pinned: true,
      expiresAt: "2026-12-31T18:30:00.000Z",
    });
  });
});

describe("chatSince", () => {
  const now = Date.parse("2026-12-14T12:00:00Z");
  it("starts the conversation at the session's start", () => {
    expect(chatSince(600, now).toISOString()).toBe("2026-12-14T11:49:00.000Z");
  });
  it("never reaches further back than a day, and guesses 12 hours when unknown", () => {
    expect(chatSince(10 ** 9, now).toISOString()).toBe("2026-12-13T11:59:00.000Z");
    expect(chatSince(undefined, now).toISOString()).toBe("2026-12-13T23:59:00.000Z");
    expect(chatSince(-5, now).toISOString()).toBe("2026-12-13T23:59:00.000Z");
  });
});

describe("orderNews", () => {
  const item = (id: string, pinned: boolean, createdAt: string): KioskNewsItem => ({
    id, kind: "post", title: id, body: null, imageUrl: null, pinned, when: null, createdAt,
  });
  it("puts pinned posts first, then the newest", () => {
    const sorted = orderNews([item("old", false, "2026-01-01"), item("pin", true, "2025-01-01"), item("new", false, "2026-02-01")]);
    expect(sorted.map((i) => i.id)).toEqual(["pin", "new", "old"]);
  });
});

describe("tournament days", () => {
  it("splits a day for the date block", () => {
    expect(eventDayParts("2026-12-20")).toEqual({ weekday: "Sun", day: "20", month: "Dec" });
    expect(eventDayParts("soon")).toBeNull();
  });

  it("counts down in words", () => {
    expect(daysUntilLabel("2026-12-14", "2026-12-14")).toBe("Today");
    expect(daysUntilLabel("2026-12-15", "2026-12-14")).toBe("Tomorrow");
    expect(daysUntilLabel("2026-12-20", "2026-12-14")).toBe("In 6 days");
    expect(daysUntilLabel("2026-12-01", "2026-12-14")).toBeNull();
  });

  it("knows the date in India, not UTC", () => {
    // 20:00 UTC on the 14th is 01:30 on the 15th in India.
    expect(todayInIndiaIso(Date.UTC(2026, 11, 14, 20, 0))).toBe("2026-12-15");
  });
});
