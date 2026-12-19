/**
 * The kiosk's news feed and chat: shared shapes and the small rules both
 * sides need. The PC screen is public, so nothing here carries a phone number.
 */

import { cleanCoverUrl } from "./kioskState";

export type KioskNewsItem = {
  id: string;
  kind: "post" | "tournament";
  title: string;
  body: string | null;
  imageUrl: string | null;
  pinned: boolean;
  /** For a tournament: its date and time, as the café wrote them. */
  when: string | null;
  createdAt: string;
  /** For a tournament: the day (YYYY-MM-DD), its start time, game and prize. */
  date?: string | null;
  time?: string | null;
  game?: string | null;
  prize?: string | null;
  status?: string | null;
  capacity?: number | null;
  entered?: number | null;
};

export type KioskMessage = {
  id: string;
  sender: "customer" | "staff";
  body: string;
  createdAt: string;
  /** A customer message staff have opened on the counter screen. */
  seen?: boolean;
};

export const MAX_MESSAGE_LENGTH = 500;

/** Trimmed, control characters out, at most 500 characters; null if empty. */
export function cleanMessage(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const cleaned = value
    .replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, MAX_MESSAGE_LENGTH);
  return cleaned || null;
}

export type NewsInput = {
  title: string;
  body: string | null;
  imageUrl: string | null;
  pinned: boolean;
  expiresAt: string | null;
};

/** Checks what an owner typed for a post. */
export function cleanNewsInput(raw: unknown): NewsInput | { error: string } {
  const value = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const title = typeof value.title === "string" ? value.title.trim().slice(0, 120) : "";
  if (!title) return { error: "Give the post a title." };

  const body = typeof value.body === "string" && value.body.trim() ? value.body.trim().slice(0, 1000) : null;

  const rawImage = typeof value.imageUrl === "string" ? value.imageUrl.trim() : "";
  const imageUrl = rawImage ? cleanCoverUrl(rawImage) : null;
  if (rawImage && !imageUrl) return { error: "The picture link must start with https://" };

  let expiresAt: string | null = null;
  if (typeof value.expiresAt === "string" && value.expiresAt.trim()) {
    const date = new Date(value.expiresAt);
    if (Number.isNaN(date.getTime())) return { error: "That end date is not a date." };
    expiresAt = date.toISOString();
  }

  return { title, body, imageUrl, pinned: value.pinned === true, expiresAt };
}

/**
 * When the session began, from what the kiosk says it has played. Messages
 * before this are the previous customer's. Never more than 24 hours back, and
 * a missing or silly number means "the last 12 hours" at most.
 */
export function chatSince(secondsPlayed: unknown, now = Date.now()): Date {
  const n = Number(secondsPlayed);
  const seconds = Number.isFinite(n) && n >= 0 ? Math.min(n, 24 * 3600) : 12 * 3600;
  // A minute of slack, for the clocks of the PC and the server.
  return new Date(now - (seconds + 60) * 1000);
}

/** Posts first by pin, then newest; tournaments by date after the pinned posts. */
export function orderNews(items: KioskNewsItem[]): KioskNewsItem[] {
  return [...items].sort((a, b) => {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
    return b.createdAt.localeCompare(a.createdAt);
  });
}

/** Today's date in India as YYYY-MM-DD, which is how tournament days are stored. */
export function todayInIndiaIso(now = Date.now()): string {
  return new Date(now + 5.5 * 3600_000).toISOString().slice(0, 10);
}

function parseDay(day: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  return match ? new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]))) : null;
}

/** "2026-12-20" → { weekday: "Sun", day: "20", month: "Dec" }. */
export function eventDayParts(day: string | null | undefined): { weekday: string; day: string; month: string } | null {
  const date = day ? parseDay(day) : null;
  if (!date) return null;
  return {
    weekday: date.toLocaleDateString("en-IN", { weekday: "short", timeZone: "UTC" }),
    day: String(date.getUTCDate()),
    month: date.toLocaleDateString("en-IN", { month: "short", timeZone: "UTC" }),
  };
}

/** "Today", "Tomorrow", "In 6 days"; null for a day already gone or unreadable. */
export function daysUntilLabel(day: string | null | undefined, today: string): string | null {
  const target = day ? parseDay(day) : null;
  const from = parseDay(today);
  if (!target || !from) return null;
  const days = Math.round((target.getTime() - from.getTime()) / 86_400_000);
  if (days < 0) return null;
  if (days === 0) return "Today";
  if (days === 1) return "Tomorrow";
  return `In ${days} days`;
}
