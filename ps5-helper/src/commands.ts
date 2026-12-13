import { verify } from "node:crypto";

/**
 * Station commands, exactly as the website sends them to every station agent.
 *
 * The checks mirror pc-lock-agent/PcLockAgent/MqttService.cs and
 * CommandSignature.cs, and the signed text mirrors src/lib/stationCommandSigning.ts
 * on the website. Change one and you must change the others.
 */

export type StationCommand = {
  action: string;
  duration_seconds?: number;
  session_id?: string;
  open_ended?: boolean;
  remaining_seconds?: number;
  command_id?: string;
  issued_at?: number;
  cafe_id?: string;
  sig?: string;
};

const SIGNATURE_VERSION = "v1";

/** The website's command-signing public key (the private half never leaves the server). */
const PUBLIC_KEY_PEM =
  "-----BEGIN PUBLIC KEY-----\n" +
  "MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAE1uqy4hVSy/gqCTWHnktHiVgmcQnl\n" +
  "T+w+Dc5i+8sk22pY/5jDRxsZICbXYi7DR6AiLIUDp1lRkl63vd2r9ObueA==\n" +
  "-----END PUBLIC KEY-----\n";

const COMMAND_LIFETIME_MS = 5 * 60 * 1000;

function formatNumber(value: number | undefined): string {
  return typeof value === "number" ? String(value) : "";
}

export function canonicalText(stationName: string, command: StationCommand): string {
  return [
    SIGNATURE_VERSION,
    stationName.trim().toLowerCase(),
    command.cafe_id ?? "",
    (command.action ?? "").trim().toLowerCase(),
    formatNumber(command.duration_seconds),
    command.session_id ?? "",
    command.open_ended === true ? "1" : "0",
    formatNumber(command.remaining_seconds),
    command.command_id ?? "",
    formatNumber(command.issued_at),
  ].join("|");
}

export function parseCommand(payload: string): StationCommand | null {
  try {
    const value = JSON.parse(payload) as unknown;
    if (!value || typeof value !== "object") return null;
    const command = value as StationCommand;
    if (typeof command.action !== "string" || !command.action.trim()) return null;
    for (const key of ["duration_seconds", "remaining_seconds", "issued_at"] as const) {
      const n = command[key];
      // The agents read these as whole numbers; anything else cannot match the signature.
      if (n !== undefined && !(typeof n === "number" && Number.isInteger(n))) return null;
    }
    return command;
  } catch {
    return null;
  }
}

/** Returns null when the command is genuine, otherwise why it was refused. */
export function signatureProblem(
  command: StationCommand,
  stationName: string,
  ownCafeId: string,
  publicKeyPem: string = PUBLIC_KEY_PEM
): string | null {
  if (!command.sig) return "it is not signed";
  if (!command.command_id || command.issued_at === undefined) return "it has no command_id or issued_at";
  if (command.cafe_id !== ownCafeId) return `it is for café '${command.cafe_id ?? "(none)"}', not this one`;

  let ok = false;
  try {
    ok = verify(
      "sha256",
      Buffer.from(canonicalText(stationName, command), "utf8"),
      { key: publicKeyPem, dsaEncoding: "ieee-p1363" },
      Buffer.from(command.sig, "base64")
    );
  } catch (err) {
    return `the signature could not be checked (${(err as Error).message})`;
  }
  return ok ? null : "the signature does not match (not from the website, edited, or for another station)";
}

/** Refuses a command older than five minutes or one already acted on. */
export class ReplayGuard {
  private readonly seen = new Set<string>();
  private readonly order: string[] = [];
  private readonly now: () => number;

  constructor(now: () => number = Date.now) {
    this.now = now;
  }

  problem(command: StationCommand): string | null {
    if (command.issued_at !== undefined) {
      const ageMs = this.now() - command.issued_at * 1000;
      if (ageMs > COMMAND_LIFETIME_MS) {
        return `it was issued ${Math.round(ageMs / 60000)} minutes ago (replayed, or this PC's clock is wrong)`;
      }
    }
    const id = command.command_id;
    if (!id) return null;
    if (this.seen.has(id)) return "it was already acted on";
    this.seen.add(id);
    this.order.push(id);
    while (this.order.length > 200) this.seen.delete(this.order.shift()!);
    return null;
  }
}
