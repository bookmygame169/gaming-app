import { randomBytes } from "crypto";
import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * How long a scanned code is good for.
 *
 * Short because it is a key to a machine: the shorter it lives, the smaller the
 * window in which a photograph of somebody else's screen is worth anything. Not
 * so short that a customer opening their phone, unlocking it and pointing the
 * camera runs out of time.
 */
export const TOKEN_LIFETIME_SECONDS = 120;

/**
 * Issues a fresh single-use code for one station, the thing /play/<token> runs
 * on. Used by a PC's lock screen (a new QR every minute) and by a PS5's printed
 * sticker (a new code each time someone opens it).
 */
export async function issueUnlockToken(
  supabase: SupabaseClient,
  cafeId: string,
  stationName: string
): Promise<{ token: string; expiresAt: Date } | { error: string }> {
  // 32 bytes of randomness, base64url so it survives a URL and a QR without
  // escaping. Guessing is not a viable attack on this.
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + TOKEN_LIFETIME_SECONDS * 1000);

  const { error } = await supabase.from("station_unlock_tokens").insert({
    cafe_id: cafeId,
    station_name: stationName,
    token,
    expires_at: expiresAt.toISOString(),
  });

  if (error) {
    console.error("Could not store unlock token:", error.message);
    return { error: "Could not issue a code" };
  }

  // Best effort, and deliberately not awaited for correctness: without a sweep
  // the table grows by about 1,400 rows per locked PC per day. Failing to tidy
  // up must never stop a customer starting a session.
  void supabase.rpc("purge_expired_unlock_tokens").then(
    () => undefined,
    () => undefined
  );

  return { token, expiresAt };
}
