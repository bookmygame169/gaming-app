/**
 * Adding up a ledger, per customer.
 *
 * Both the wallet and the loyalty screens are the same shape of problem: rows
 * of signed amounts against a phone number, which have to become one line per
 * customer. Pulled out of the two API routes so the arithmetic can be tested —
 * neither ledger has ever had a row in it, so tests are the only way any of
 * this has been checked at all.
 *
 * Money in and money out are counted separately rather than netted, because
 * "topped up ₹2,000, spent ₹1,800" and "topped up ₹200, spent nothing" are the
 * same balance and tell the owner completely different things.
 */

import { phoneKey } from "./phone";

export type WalletRow = {
  customer_phone?: string | null;
  /** Positive is a top-up, negative is a spend. */
  amount?: number | string | null;
  created_at?: string | null;
};

export type WalletTotals = {
  toppedUp: number;
  spent: number;
  lastAt: string | null;
};

export type LoyaltyRow = {
  customer_phone?: string | null;
  /** Positive is points earned, negative is points redeemed. */
  points?: number | string | null;
  created_at?: string | null;
};

export type LoyaltyTotals = {
  phone: string;
  balance: number;
  earned: number;
  redeemed: number;
  /** Points earned in the last 30 days. Redemptions do not reduce this. */
  earned30d: number;
  /** Points this member has already lost to expiry. Zero when expiry is off. */
  expired: number;
  /**
   * When this member's oldest surviving points lapse, or null if nothing
   * expires - either because expiry is switched off, or they hold nothing.
   */
  nextExpiryAt: string | null;
  lastActivity: string | null;
};

const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * One batch of points earned at one moment, and what is left of it.
 *
 * Expiry has to be tracked per batch rather than against the balance, because
 * points earned in March and points earned in August lapse on different days.
 * A single number cannot answer "what does this customer still hold".
 */
type Lot = {
  remaining: number;
  /** null when expiry is switched off. */
  expiresAt: number | null;
};

/**
 * `integer` columns arrive as numbers, but `numeric` ones arrive as strings
 * from PostgREST, and a ledger that grew a decimal column later would start
 * concatenating instead of adding. Coerced once, here.
 */
function toAmount(value?: number | string | null): number {
  if (typeof value === "number") return Number.isFinite(value) ? value : 0;
  const parsed = Number.parseFloat(value ?? "0");
  return Number.isFinite(parsed) ? parsed : 0;
}

function laterOf(a: string | null, b: string | null | undefined): string | null {
  if (!b) return a;
  if (!a) return b;
  return b > a ? b : a;
}

/** Per-phone wallet totals, keyed the same way balances are. */
export function summariseWalletLedger(rows: WalletRow[]): Map<string, WalletTotals> {
  const byPhone = new Map<string, WalletTotals>();

  for (const row of rows) {
    // Numbers are stored inconsistently across the app - with and without the
    // country code - so they are normalised before being used as a key, or one
    // customer shows up as two.
    const key = phoneKey(row.customer_phone ?? null);
    if (!key) continue;

    const entry = byPhone.get(key) ?? { toppedUp: 0, spent: 0, lastAt: null };
    const amount = toAmount(row.amount);

    if (amount > 0) entry.toppedUp += amount;
    else entry.spent += Math.abs(amount);

    entry.lastAt = laterOf(entry.lastAt, row.created_at);
    byPhone.set(key, entry);
  }

  return byPhone;
}

/**
 * Per-phone loyalty totals, including what was earned in the last 30 days.
 *
 * `now` is passed in rather than read from the clock so the window can be
 * tested, and so every row in one response is measured against the same
 * instant instead of drifting as the loop runs.
 */
export function summariseLoyaltyLedger(
  rows: LoyaltyRow[],
  now: Date = new Date(),
  expiryDays = 0
): Map<string, LoyaltyTotals> {
  const nowMs = now.getTime();
  const cutoff = nowMs - THIRTY_DAYS_MS;
  const expires = expiryDays > 0;

  // Grouped first, then walked oldest to newest. Order matters once points can
  // expire: a redemption can only spend points the customer actually held at
  // the time, and the rows arrive newest first from the route.
  const rowsByPhone = new Map<string, LoyaltyRow[]>();
  for (const row of rows) {
    const key = phoneKey(row.customer_phone ?? null);
    if (!key) continue;
    const list = rowsByPhone.get(key);
    if (list) list.push(row);
    else rowsByPhone.set(key, [row]);
  }

  const byPhone = new Map<string, LoyaltyTotals>();

  for (const [phone, unordered] of rowsByPhone) {
    const ordered = unordered.map((row) => {
      const time = Date.parse(row.created_at ?? "");
      return { row, time: Number.isFinite(time) ? time : -Infinity };
    }).sort((a, b) => a.time - b.time);

    const entry: LoyaltyTotals = {
      phone,
      balance: 0,
      earned: 0,
      redeemed: 0,
      earned30d: 0,
      expired: 0,
      nextExpiryAt: null,
      lastActivity: null,
    };

    const lots: Lot[] = [];
    let firstAvailableLot = 0;
    // Redemptions with nothing left to take them from - a manual deduction, or
    // points taken off after they lapsed. Carried so the balance still matches
    // the plain sum of the ledger when nothing is expiring.
    let unmatched = 0;

    for (const { row, time } of ordered) {
      const points = toAmount(row.points);
      entry.lastActivity = laterOf(entry.lastActivity, row.created_at);

      if (points >= 0) {
        entry.earned += points;
        if (time >= cutoff) entry.earned30d += points;
        if (points === 0) continue;

        lots.push({
          remaining: points,
          // No timestamp means nothing to count from, so those points stay.
          // Better to keep points the café cannot date than to delete them.
          expiresAt: expires && Number.isFinite(time) ? time + expiryDays * DAY_MS : null,
        });
        continue;
      }

      let owed = -points;
      entry.redeemed += owed;

      // Oldest first, which is the customer-friendly order: it spends the
      // points closest to lapsing before the ones with months left on them.
      // Points that had already expired when the redemption happened are not
      // available to it.
      while (owed > 0 && firstAvailableLot < lots.length) {
        const lot = lots[firstAvailableLot];
        if (lot.expiresAt !== null && lot.expiresAt <= time) {
          firstAvailableLot++;
          continue;
        }
        const taken = Math.min(lot.remaining, owed);
        lot.remaining -= taken;
        owed -= taken;
        if (lot.remaining === 0) firstAvailableLot++;
      }
      unmatched += owed;
    }

    let nextExpiryAt = Infinity;
    for (const lot of lots) {
      if (lot.remaining <= 0) continue;

      if (lot.expiresAt !== null && lot.expiresAt <= nowMs) {
        entry.expired += lot.remaining;
        continue;
      }

      entry.balance += lot.remaining;
      if (lot.expiresAt !== null) nextExpiryAt = Math.min(nextExpiryAt, lot.expiresAt);
    }

    if (Number.isFinite(nextExpiryAt)) entry.nextExpiryAt = new Date(nextExpiryAt).toISOString();
    entry.balance -= unmatched;
    byPhone.set(phone, entry);
  }

  return byPhone;
}
