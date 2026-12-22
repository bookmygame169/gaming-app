/** Longest a PC may take to report a session that ended while it was offline or off. */
const MAX_LATE_SECONDS = 60 * 24 * 60 * 60;

/** Under this, "late" is only the time a request takes to arrive. */
const LATE_AFTER_SECONDS = 3;

/**
 * When a session ended, from how long ago the PC says it did. Anything missing
 * or silly means now, which is what every agent before this one meant.
 */
export function sessionEnd(secondsAgo: unknown, now = Date.now()): { endedAt: Date; late: boolean } {
  const n = typeof secondsAgo === "number" && Number.isFinite(secondsAgo) ? secondsAgo : 0;
  const seconds = Math.min(MAX_LATE_SECONDS, Math.max(0, n));
  return { endedAt: new Date(now - seconds * 1000), late: seconds > LATE_AFTER_SECONDS };
}

/** No sitting lasts a day: a member timer started before this was never stopped. */
export function oldestLiveTimer(now = Date.now()): string {
  return new Date(now - 24 * 60 * 60 * 1000).toISOString();
}
