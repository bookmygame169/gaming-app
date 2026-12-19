/**
 * The PIN on wallet payments made from a café PC.
 *
 * Whoever sits at a PC during a session could otherwise spend the customer's
 * wallet with a tap. The first wallet payment on a PC sets the PIN; every one
 * after asks for it. Five wrong tries in a row stop PC wallet payments for 15
 * minutes. Staff clear a forgotten PIN from the dashboard, and the next payment
 * sets a new one.
 */

import { randomBytes, scrypt as scryptCallback, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import type { SupabaseClient } from "@supabase/supabase-js";

const scrypt = promisify(scryptCallback) as (password: string, salt: string, keylen: number) => Promise<Buffer>;

export const MAX_PIN_TRIES = 5;
export const PIN_LOCK_MINUTES = 15;

/** What the PC should ask for next. */
export type PinNeed = "create" | "enter" | "locked";

export type PinCheck =
  | { ok: true }
  | { ok: false; status: number; pin: PinNeed; error: string };

export function isValidPin(value: unknown): value is string {
  return typeof value === "string" && /^\d{4}$/.test(value);
}

/** Salted scrypt, as "s1$salt$hash". */
export async function hashPin(pin: string): Promise<string> {
  const salt = randomBytes(16).toString("hex");
  const hash = await scrypt(pin, salt, 32);
  return `s1$${salt}$${hash.toString("hex")}`;
}

export async function pinMatches(pin: string, stored: string): Promise<boolean> {
  const [version, salt, hex] = stored.split("$");
  if (version !== "s1" || !salt || !hex) return false;
  const expected = Buffer.from(hex, "hex");
  const actual = await scrypt(pin, salt, expected.length);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

function isMissingPinTable(message: string | undefined): boolean {
  return /wallet_pins/.test(message ?? "") && /does not exist|schema cache/i.test(message ?? "");
}

/**
 * Checks the PIN sent with a wallet payment from a PC, or sets it the first
 * time. `body.pin` is the PIN typed; `body.newPin` is one being set.
 */
export async function checkWalletPin(
  supabase: SupabaseClient,
  cafeId: string,
  phone: string,
  body: { pin?: unknown; newPin?: unknown } | null | undefined,
  now = new Date()
): Promise<PinCheck> {
  const { data: row, error } = await supabase
    .from("wallet_pins")
    .select("pin_hash, failed_attempts, locked_until")
    .eq("cafe_id", cafeId)
    .eq("customer_phone", phone)
    .maybeSingle();

  if (error) {
    // Not migrated yet: payments work as they did before the PIN.
    if (isMissingPinTable(error.message)) return { ok: true };
    console.error("Wallet PIN lookup failed:", error.message);
    return { ok: false, status: 500, pin: "enter", error: "Could not check your PIN. Nothing was charged." };
  }

  if (!row) {
    if (!isValidPin(body?.newPin)) {
      return { ok: false, status: 428, pin: "create", error: "Set a 4-digit PIN to pay from your wallet on this PC." };
    }
    const { error: insertError } = await supabase.from("wallet_pins").insert({
      cafe_id: cafeId,
      customer_phone: phone,
      pin_hash: await hashPin(body.newPin),
    });
    // Two taps racing to set it: the other one won, so ask for the PIN.
    if (insertError?.code === "23505") {
      return { ok: false, status: 428, pin: "enter", error: "Enter your wallet PIN." };
    }
    if (insertError) {
      console.error("Wallet PIN create failed:", insertError.message);
      return { ok: false, status: 500, pin: "create", error: "Could not save your PIN. Nothing was charged." };
    }
    return { ok: true };
  }

  const lockedUntil = row.locked_until ? new Date(row.locked_until) : null;
  if (lockedUntil && lockedUntil > now) {
    const minutes = Math.max(1, Math.ceil((lockedUntil.getTime() - now.getTime()) / 60_000));
    return {
      ok: false,
      status: 423,
      pin: "locked",
      error: `Too many wrong PINs. Try again in ${minutes} min, or pay at the counter.`,
    };
  }

  if (!isValidPin(body?.pin)) {
    return { ok: false, status: 428, pin: "enter", error: "Enter your wallet PIN." };
  }

  if (await pinMatches(body.pin, row.pin_hash as string)) {
    if ((row.failed_attempts as number) > 0 || row.locked_until) {
      await supabase
        .from("wallet_pins")
        .update({ failed_attempts: 0, locked_until: null, updated_at: now.toISOString() })
        .eq("cafe_id", cafeId)
        .eq("customer_phone", phone);
    }
    return { ok: true };
  }

  const tries = (row.failed_attempts as number) + 1;
  const lock = tries >= MAX_PIN_TRIES;
  await supabase
    .from("wallet_pins")
    .update({
      failed_attempts: lock ? 0 : tries,
      locked_until: lock ? new Date(now.getTime() + PIN_LOCK_MINUTES * 60_000).toISOString() : null,
      updated_at: now.toISOString(),
    })
    .eq("cafe_id", cafeId)
    .eq("customer_phone", phone);

  if (lock) {
    return {
      ok: false,
      status: 423,
      pin: "locked",
      error: `Too many wrong PINs. Wallet payments on PCs are paused for ${PIN_LOCK_MINUTES} min. Pay at the counter, or ask staff to reset your PIN.`,
    };
  }
  const left = MAX_PIN_TRIES - tries;
  return { ok: false, status: 403, pin: "enter", error: `Wrong PIN. ${left} ${left === 1 ? "try" : "tries"} left.` };
}

/** Whether a customer has a PIN at a café, for the dashboard. */
export async function hasWalletPin(supabase: SupabaseClient, cafeId: string, phone: string): Promise<boolean> {
  const { data, error } = await supabase
    .from("wallet_pins")
    .select("customer_phone")
    .eq("cafe_id", cafeId)
    .eq("customer_phone", phone)
    .maybeSingle();
  return !error && !!data;
}

/** Staff clear a forgotten PIN; the next PC wallet payment sets a new one. */
export async function resetWalletPin(supabase: SupabaseClient, cafeId: string, phone: string): Promise<string | null> {
  const { error } = await supabase.from("wallet_pins").delete().eq("cafe_id", cafeId).eq("customer_phone", phone);
  return error ? error.message : null;
}
