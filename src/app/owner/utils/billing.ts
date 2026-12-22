import { getCafePayee } from "@/lib/upi";
import { CONSOLE_LABELS, type ConsoleId } from "@/lib/constants";
import { gameSessionPrice, findGame, type CafeGame } from "@/lib/gamePricing";
import { getIndiaDateTimeParts } from "@/lib/indiaTime";
import { distributeWholeRupees } from "@/lib/rupees";
import { minutesToTimeString, parseTimeToMinutes } from "@/lib/timeUtils";
import { normaliseConsoleType } from "./index";

export type PaymentMode = "cash" | "upi";
export type UpiPayee = ReturnType<typeof getCafePayee>;

/** One console on a session bill. Its price is always worked out, never stored. */
export type BillLine = {
  id: string;
  console: string;
  quantity: number;
  duration: number;
  /** A specific machine, or undefined for whichever is free. */
  station?: string;
  /** A game priced above its console, e.g. "GTA 6" on PS5. See src/lib/gamePricing.ts. */
  game?: string;
};
export type PricedLine = BillLine & { price: number };

/** One membership plan being sold. */
export type PlanLine = { id: string; planId: string; quantity: number };

export type MembershipPlan = {
  id: string;
  name: string;
  price: number;
  hours: number | null;
  validity_days: number;
  plan_type: string;
  console_type: string;
};

/** Only called from click handlers. */
export const newLineId = () => Math.random().toString(36).slice(2, 11);

export const consoleLabel = (type: string) => CONSOLE_LABELS[type as ConsoleId] || type.toUpperCase();

/** The time in India as "HH:MM", the way a time box wants it. */
export function indiaClock(date: Date = new Date()): string {
  const { hour, minute } = getIndiaDateTimeParts(date);
  return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}

/** Changes a line, dropping a game or machine that no longer fits it. */
export function changeLine(line: BillLine, patch: Partial<BillLine>, games: CafeGame[]): BillLine {
  const next = { ...line, ...patch };
  // A game belongs to one console: a PC must not be billed at GTA 6 prices.
  if (!findGame(games, normaliseConsoleType(next.console), next.game)) next.game = undefined;
  // A named machine is one machine of one kind.
  if (next.console !== line.console || next.quantity !== 1) next.station = undefined;
  return next;
}

export function linePrice(
  line: BillLine,
  games: CafeGame[],
  consolePrice: (type: string, quantity: number, duration: number) => number
): number {
  const game = findGame(games, normaliseConsoleType(line.console), line.game);
  return game ? gameSessionPrice(game, line.quantity, line.duration) : consolePrice(line.console, line.quantity, line.duration);
}

/**
 * What each line is saved at. Checkout and reports add up the lines, not the
 * bill's total, so a discount or extra charge has to be in them. Snacks always
 * keep their own price.
 */
export const chargedPrices = (lines: PricedLine[], charge: number, snackTotal: number) =>
  distributeWholeRupees(charge - snackTotal, lines.map((line) => line.price));

/** The bill is one session: it is over when the last console is. */
export const longestDuration = (lines: BillLine[]) => Math.max(0, ...lines.map((line) => line.duration)) || 60;

export function sessionEnd(startTime: string, lines: BillLine[]): string {
  const start = parseTimeToMinutes(startTime);
  return start === null || lines.length === 0 ? "—" : minutesToTimeString((start + longestDuration(lines)) % 1440);
}

/** What is missing from a session bill, or null if it can be taken. */
export function sessionProblem({ advance, name, phone, date, today, startTime, lines, charge, snackTotal }: {
  advance: boolean; name: string; phone: string; date: string; today: string; startTime: string; lines: BillLine[];
  charge: number; snackTotal: number;
}): string | null {
  if (!name.trim() || !startTime || lines.length === 0) return "Please fill all required fields and add at least one console.";
  if (advance && !phone.trim()) return "Customer phone is required to send the advance booking link.";
  if (advance && !date) return "Choose a date for the advance booking.";
  if (advance && date < today) return "Advance booking date cannot be in the past.";
  if (snackTotal > 0 && charge <= snackTotal) return `The charge must be more than the snacks (₹${snackTotal}), which keep their own price.`;
  return null;
}

/** "Day pass", "20h" or "Unlimited". */
export function planLength(plan: Pick<MembershipPlan, "plan_type" | "hours">): string {
  if (plan.plan_type === "day_pass") return "Day pass";
  return plan.hours ? `${plan.hours}h` : "Unlimited";
}
