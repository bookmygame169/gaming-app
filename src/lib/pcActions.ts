/**
 * The owner's per-PC actions on the dashboard: which ones may run against a
 * PC in its current state, and what each one sends. Kept apart from the
 * route so the rules can be tested without a broker or a database.
 */

import type { StationCommand } from "./stationCommands";

export type PcAction =
  | "reboot"
  | "shutdown"
  | "add_time"
  | "remove_time"
  | "scan_apps"
  | "wake"
  | "rename"
  | "remove"
  | "restore";

export const PC_ACTIONS: readonly PcAction[] = [
  "reboot",
  "shutdown",
  "add_time",
  "remove_time",
  "scan_apps",
  "wake",
  "rename",
  "remove",
  "restore",
];

export function isPcAction(value: unknown): value is PcAction {
  return typeof value === "string" && (PC_ACTIONS as readonly string[]).includes(value);
}

/** What the dashboard knows about a PC, from its last heartbeat. */
export type PcState = {
  stationName: string;
  online: boolean;
  status: string;
  sessionId: string | null;
  macAddress: string | null;
};

/** Minutes staff may add or take away in one go. */
export const TIME_STEPS = [5, 15, 30, 60] as const;
const MAX_TIME_MINUTES = 240;

export const DISPLAY_NAME_MAX = 32;

/**
 * A session staff started by hand from the dashboard. Only these may have
 * time added or removed here: a booked session's length is the booking's,
 * and changing it without the booking would leave the bill and the PC
 * disagreeing.
 */
export function isManualSession(sessionId: string | null): boolean {
  return !!sessionId && sessionId.startsWith("manual-");
}

/** "AA:BB:CC:DD:EE:FF" from any common spelling, or null if it is not one. */
export function normalizeMac(value: string | null | undefined): string | null {
  const hex = (value ?? "").replace(/[^0-9a-f]/gi, "").toUpperCase();
  if (hex.length !== 12 || /^0+$/.test(hex) || /^F+$/.test(hex)) return null;
  return hex.match(/.{2}/g)!.join(":");
}

export type PcActionPlan =
  | { ok: true; command: StationCommand | null }
  /** error: a sentence for a message; short: a few words for a greyed-out button. */
  | { ok: false; error: string; short: string };

/**
 * Whether this action may run against this PC now, and the command it sends
 * (null for the ones that only change the dashboard's own records).
 */
export function planPcAction(
  action: PcAction,
  pc: PcState,
  options: { minutes?: number } = {}
): PcActionPlan {
  const name = pc.stationName.toUpperCase();
  const inUse = pc.status === "unlocked";
  const no = (error: string, short: string): PcActionPlan => ({ ok: false, error, short });
  const off = () => no(`${name} is not reporting, so it cannot be reached.`, "PC is off");

  switch (action) {
    case "reboot":
    case "shutdown": {
      if (!pc.online) return off();
      if (inUse) return no(`${name} is in use. Lock it first, so nobody loses their game.`, "In use: lock first");
      return { ok: true, command: { action } };
    }

    case "add_time":
    case "remove_time": {
      if (!pc.online) return off();
      if (!inUse || !pc.sessionId) return no(`${name} has no session running.`, "No session");
      if (!isManualSession(pc.sessionId)) {
        return no(`${name} is on a booking. Change its time in Billing, so the bill matches.`, "Booked: use Billing");
      }
      const minutes = Math.round(Number(options.minutes));
      if (!Number.isFinite(minutes) || minutes < 1 || minutes > MAX_TIME_MINUTES) {
        return no(`Choose between 1 and ${MAX_TIME_MINUTES} minutes.`, "Pick minutes");
      }
      return {
        ok: true,
        command: { action, duration_seconds: minutes * 60, session_id: pc.sessionId },
      };
    }

    case "scan_apps":
      if (!pc.online) return off();
      return { ok: true, command: { action: "scan_apps" } };

    case "wake": {
      if (pc.online) return no(`${name} is already on.`, "Already on");
      const mac = normalizeMac(pc.macAddress);
      if (!mac) {
        return no(
          `${name} has not told us its network address yet. Turn it on once by hand with the new lock app.`,
          "Needs new lock app"
        );
      }
      return { ok: true, command: { action: "wake", session_id: mac } };
    }

    case "rename":
    case "remove":
    case "restore":
      return { ok: true, command: null };
  }
}

/**
 * PCs that can send the wake packet for another: on, in the same café, not
 * the target. Locked ones first, since nobody is playing on them; at most
 * two, so one PC with a broken network card is not the only hope.
 */
export function pickWakeHelpers(target: string, pcs: PcState[]): string[] {
  return pcs
    .filter((pc) => pc.online && pc.stationName !== target)
    .sort((a, b) => Number(a.status === "unlocked") - Number(b.status === "unlocked"))
    .slice(0, 2)
    .map((pc) => pc.stationName);
}

/** The owner's name for a PC, tidied; empty clears it back to the station name. */
export function cleanDisplayName(value: unknown): string | null {
  const text = String(value ?? "")
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, DISPLAY_NAME_MAX);
  return text || null;
}
