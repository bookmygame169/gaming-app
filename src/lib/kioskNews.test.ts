import { describe, expect, it } from "vitest";
import {
  chatSince,
  cleanMessage,
  cleanNewsInput,
  orderNews,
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
