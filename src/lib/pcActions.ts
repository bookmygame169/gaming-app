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
  | "benchmark"
  | "logout"
  | "guest"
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
  "benchmark",
  "logout",
  "guest",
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
  options: { minutes?: number; sessionId?: string } = {}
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

    // Both only on a locked PC: one loads every core for two seconds, the
    // other closes every program.
    case "benchmark":
    case "logout":
      if (!pc.online) return off();
      if (inUse) return no(`${name} is in use. Lock it first, so nobody loses their game.`, "In use: lock first");
      return { ok: true, command: { action } };

    // A walk-in who pays when they leave: no end time, the clock counts up,
    // and the 12 hours is only a backstop against a PC left open overnight.
    case "guest":
      if (!pc.online) return off();
      if (inUse) return no(`${name} is already in use.`, "Already in use");
      return {
        ok: true,
        command: {
          action: "unlock",
          duration_seconds: GUEST_BACKSTOP_SECONDS,
          session_id: options.sessionId ?? guestSessionId("staff", Date.now()),
          open_ended: true,
        },
      };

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

export const GUEST_BACKSTOP_SECONDS = 12 * 3600;

/** "guest-<staff>-<started ms>": a guest session carries its own start time. */
export function guestSessionId(staffId: string, startedMs: number): string {
  return `guest-${staffId.slice(0, 8)}-${startedMs}`;
}

/** When a guest session started, from its id; null for any other session. */
export function guestStartedAt(sessionId: string | null | undefined): number | null {
  const match = /^guest-[^-]*-(\d{12,14})$/.exec(sessionId ?? "");
  return match ? Number(match[1]) : null;
}

const MAX_LIST = 20;

function text(value: unknown, max = 80): string | null {
  if (typeof value !== "string" && typeof value !== "number") return null;
  const cleaned = String(value).replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, max);
  return cleaned || null;
}

function number(value: unknown): number | null {
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

/**
 * What a PC sent about itself, reduced to the fields the dashboard shows and
 * with every string bounded: it is written by a PC a customer sits at, so it
 * is treated as untrusted. Fields the PC did not send are left out, so the
 * last values stay.
 */
export function cleanPcReport(body: unknown): Record<string, unknown> {
  const source = (body ?? {}) as Record<string, unknown>;
  const out: Record<string, unknown> = {};

  if (source.specs && typeof source.specs === "object") {
    const specs = source.specs as Record<string, unknown>;
    out.specs = {
      cpu: text(specs.cpu),
      cores: number(specs.cores),
      gpu: text(specs.gpu),
      ramGb: number(specs.ramGb),
      windows: text(specs.windows),
      uptimeHours: number(specs.uptimeHours),
      cpuScore: number(specs.cpuScore),
      testedAt: text(specs.testedAt, 40),
      drives: Array.isArray(specs.drives)
        ? specs.drives.slice(0, 8).map((d) => {
            const drive = (d ?? {}) as Record<string, unknown>;
            return { name: text(drive.name, 8), freeGb: number(drive.freeGb), totalGb: number(drive.totalGb) };
          })
        : [],
    };
  }

  if (Array.isArray(source.launcherAccounts)) {
    out.launcher_accounts = source.launcherAccounts.slice(0, MAX_LIST).map((a) => {
      const account = (a ?? {}) as Record<string, unknown>;
      return {
        launcher: text(account.launcher, 20),
        account: text(account.account, 64),
        name: text(account.name, 64),
        current: account.current === true,
      };
    });
  }

  if (Array.isArray(source.downloads)) {
    out.downloads = source.downloads.slice(0, MAX_LIST).map((d) => {
      const download = (d ?? {}) as Record<string, unknown>;
      return {
        launcher: text(download.launcher, 20),
        appId: text(download.appId, 12),
        name: text(download.name),
        downloadedMb: number(download.downloadedMb),
        totalMb: number(download.totalMb),
      };
    });
  }

  return out;
}
