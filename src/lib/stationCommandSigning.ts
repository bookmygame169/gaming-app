import { createPrivateKey, createPublicKey, sign, verify, type KeyObject } from "node:crypto";

/**
 * Signs the commands sent to station agents, so that only this website can
 * unlock a PC.
 *
 * Why this exists: every PC has to hold a broker login to hear its commands,
 * and that login sits in a file the customer's Windows account can read. The
 * broker cannot tell the website from somebody who copied that file, so anyone
 * holding it could publish "unlock pc-01 for 24 hours" from their phone.
 *
 * A signature fixes that whatever the broker allows. The private key exists
 * only in this website's environment; the agent carries the public half,
 * compiled into the exe, and drops anything it cannot verify. A copied broker
 * password is then good for listening and nothing else.
 *
 * ECDSA P-256 with SHA-256, signature in IEEE P1363 form (64 raw bytes), which
 * is what .NET's ECDsa.VerifyData expects by default.
 */

export const SIGNATURE_VERSION = "v1";

/** The fields a command can carry, as they go out on the wire. */
export type SignableCommand = {
  action: string;
  duration_seconds?: number;
  session_id?: string;
  open_ended?: boolean;
  remaining_seconds?: number;
  command_id: string;
  issued_at: number;
  cafe_id?: string;
};

function formatNumber(value: number | undefined): string {
  if (value === undefined || value === null) return "";
  if (!Number.isInteger(value)) {
    // The agent reads these as whole numbers; a fraction would not survive
    // the trip and the signature would never match.
    throw new Error(`Station command numbers must be whole, got ${value}`);
  }
  return String(value);
}

/**
 * The exact text that is signed.
 *
 * Built from the values rather than from the JSON, because the JSON's key order
 * and spacing are not something both sides can be trusted to reproduce. The
 * agent builds the same line from what it parsed, using
 * PcLockAgent/CommandSignature.cs. Change one and you must change the other.
 *
 * The station is in it so an unlock captured for pc-02 cannot be replayed onto
 * pc-01, and the café so one café's pc-01 cannot be opened by another's.
 */
export function canonicalCommandText(stationName: string, command: SignableCommand): string {
  return [
    SIGNATURE_VERSION,
    stationName.trim().toLowerCase(),
    command.cafe_id ?? "",
    command.action.trim().toLowerCase(),
    formatNumber(command.duration_seconds),
    command.session_id ?? "",
    command.open_ended === true ? "1" : "0",
    formatNumber(command.remaining_seconds),
    command.command_id,
    formatNumber(command.issued_at),
  ].join("|");
}

let cached: { raw: string; key: KeyObject } | null = null;

/**
 * Reads STATION_COMMAND_SIGNING_KEY.
 *
 * Accepts either a PEM block or the base64 of the DER bytes on one line. The
 * one-line form exists because pasting a multi-line PEM into a hosting
 * dashboard is an easy way to lose a newline and end up with a key that does
 * not load.
 */
export function loadSigningKey(raw = process.env.STATION_COMMAND_SIGNING_KEY): KeyObject | null {
  // Forgives what pasting into a dashboard tends to add: surrounding quotes,
  // the "STATION_COMMAND_SIGNING_KEY=" prefix copied along with the value, and
  // spaces or line breaks in the middle of the one-line form.
  let value = raw?.trim() ?? "";
  value = value.replace(/^STATION_COMMAND_SIGNING_KEY\s*=\s*/, "").replace(/^["']|["']$/g, "").trim();
  if (!value) return null;
  if (cached?.raw === value) return cached.key;

  let key: KeyObject;
  try {
    key = value.includes("-----BEGIN")
      ? createPrivateKey(value.replace(/\\n/g, "\n"))
      : createPrivateKey({
          key: Buffer.from(value.replace(/\s+/g, ""), "base64"),
          format: "der",
          type: "pkcs8",
        });
  } catch {
    // The raw OpenSSL message ("asn1 encoding routines::too long") reached the
    // owner's dashboard and told them nothing. This says what was found and
    // what was expected. Only the length and a yes/no on the opening are
    // shown: if the wrong thing was pasted it may be a password, and none of
    // it should reach a dashboard.
    const compact = value.replace(/\s+/g, "");
    const looksLikeKey = compact.startsWith("MIGH");
    throw new Error(
      `STATION_COMMAND_SIGNING_KEY on the server is not a valid signing key ` +
        `(it is ${compact.length} characters${looksLikeKey ? "" : " and does not start like a key"}; ` +
        `expected 184 characters starting "MIGH"). Paste it again from your saved copy and redeploy.`
    );
  }

  cached = { raw: value, key };
  return key;
}

/** Signs one command for one station. Returns base64. */
export function signCommand(
  stationName: string,
  command: SignableCommand,
  key: KeyObject
): string {
  const text = canonicalCommandText(stationName, command);
  return sign("sha256", Buffer.from(text, "utf8"), { key, dsaEncoding: "ieee-p1363" }).toString(
    "base64"
  );
}

/** For tests, and for checking a key pair matches. */
export function verifyCommandSignature(
  stationName: string,
  command: SignableCommand,
  signature: string,
  publicKey: KeyObject | string
): boolean {
  const key = typeof publicKey === "string" ? createPublicKey(publicKey) : publicKey;
  return verify(
    "sha256",
    Buffer.from(canonicalCommandText(stationName, command), "utf8"),
    { key, dsaEncoding: "ieee-p1363" },
    Buffer.from(signature, "base64")
  );
}
