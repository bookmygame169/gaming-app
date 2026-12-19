/**
 * What the kiosk screen on a gaming PC shows about the person sitting at it.
 *
 * Kept apart from the route so the rules about what reaches a shared screen
 * can be tested without a database. That screen is in a public room: the next
 * customer, a friend leaning over, anyone walking past can read it. So it gets
 * a first name, never a surname or a phone number.
 */

export type KioskPlan = {
  name: string;
  /** Null for an unlimited plan, where there is nothing to count down. */
  hoursRemaining: number | null;
};

export type KioskCustomer = {
  firstName: string;
  initials: string;
  walletBalance: number;
  plan: KioskPlan | null;
};

export type CoverRepairs = { version:string; images: Record<string,string> };
export type KioskState = {
  repairs?: CoverRepairs;
  release?: string;
  idle?: boolean;
  bookingId: string | null;
  cafeName: string | null;
  stationName: string;
  customer: KioskCustomer | null;
  /** Owner-set cover art, keyed by lower-cased game name. */
  covers: Record<string, string>;
};

/**
 * An owner's cover image link, or null. Only https (the kiosk page refuses
 * anything else, and so does the database), and short enough to be a link
 * rather than a pasted image.
 */
export function cleanCoverUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 1000) return null;
  try {
    const url = new URL(trimmed);
    return url.protocol === "https:" ? url.toString() : null;
  } catch {
    return null;
  }
}

/** "Aarav Mehta" → "Aarav"; nothing usable → null. */
export function firstNameOf(name: string | null | undefined): string | null {
  const cleaned = (name ?? "").trim().replace(/\s+/g, " ");
  if (!cleaned) return null;
  const first = cleaned.split(" ")[0];
  // Placeholders staff type at the counter are not a name worth greeting.
  if (/^(guest|walk-?in|customer|na|n\/a|-)$/i.test(first)) return null;
  // Digits mean a phone number was typed into the name box.
  if (/\d/.test(first)) return null;
  return first.slice(0, 24);
}

/** "Aarav Mehta" → "AM", "Aarav" → "A", nothing → "". */
export function initialsOf(name: string | null | undefined): string {
  const words = (name ?? "")
    .trim()
    .split(/\s+/)
    .filter((word) => /^[\p{L}]/u.test(word));
  if (words.length === 0) return "";
  const first = words[0][0];
  const last = words.length > 1 ? words[words.length - 1][0] : "";
  return (first + last).toUpperCase();
}

export function buildKioskCustomer(input: {
  customerName: string | null;
  walletBalance: number;
  plan: { name: string | null; hoursRemaining: number; unlimited: boolean } | null;
}): KioskCustomer | null {
  const firstName = firstNameOf(input.customerName);
  const plan = input.plan
    ? {
        name: input.plan.name?.trim() || "Membership",
        hoursRemaining: input.plan.unlimited
          ? null
          : Math.max(0, Math.round(input.plan.hoursRemaining * 10) / 10),
      }
    : null;

  // A walk-in with no name, no money held and no plan has nothing personal to
  // show; the screen greets them generically instead.
  if (!firstName && input.walletBalance <= 0 && !plan) return null;

  return {
    firstName: firstName ?? "Player",
    initials: firstName ? initialsOf(input.customerName) : "",
    walletBalance: Math.max(0, Math.round(input.walletBalance)),
    plan,
  };
}
