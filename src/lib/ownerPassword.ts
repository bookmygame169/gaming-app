import { promisify } from "node:util";
import { randomBytes, scrypt as scryptCallback, timingSafeEqual } from "node:crypto";

const scrypt = promisify(scryptCallback) as (password: string, salt: string, keylen: number) => Promise<Buffer>;

/** Wrong passwords in a row before password sign-in pauses. */
export const MAX_PASSWORD_TRIES = 5;
/** How long it pauses for. Google sign-in keeps working meanwhile. */
export const PASSWORD_LOCK_MINUTES = 15;

/** 3 to 30 of a-z, 0-9, dot, dash and underscore, starting with a letter or digit. */
export function normalizeUsername(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const name = value.trim().toLowerCase();
  return /^[a-z0-9][a-z0-9._-]{2,29}$/.test(name) ? name : null;
}

/** Why a new password will not do, or null when it is fine. */
export function passwordProblem(value: unknown): string | null {
  if (typeof value !== "string" || value.length < 8) return "Use at least 8 characters.";
  if (value.length > 128) return "Use at most 128 characters.";
  if (!/[A-Za-z]/.test(value) || !/\d/.test(value)) return "Use letters and at least one number.";
  return null;
}

/** Salted scrypt, as "s1$salt$hash". */
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16).toString("hex");
  const hash = await scrypt(password, salt, 32);
  return `s1$${salt}$${hash.toString("hex")}`;
}

export async function passwordMatches(password: string, stored: string): Promise<boolean> {
  const [version, salt, hex] = stored.split("$");
  if (version !== "s1" || !salt || !hex) return false;
  const expected = Buffer.from(hex, "hex");
  const actual = await scrypt(password, salt, expected.length);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

/**
 * Spends the time a real check takes, for a username that does not exist, so
 * how long the answer takes does not say which usernames do.
 */
export async function passwordDecoy(password: string): Promise<void> {
  await scrypt(password, "decoy-salt-0000", 32);
}

export function isMissingPasswordTable(message: string | undefined): boolean {
  return /owner_password_logins/.test(message ?? "") && /does not exist|schema cache/i.test(message ?? "");
}
