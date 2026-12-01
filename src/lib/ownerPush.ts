import webpush from "web-push";
import type { SupabaseClient } from "@supabase/supabase-js";
import { VAPID_PUBLIC_KEY } from "./ownerPushKey";

/**
 * Push alerts to the café owner's phone.
 *
 * Standard Web Push: the owner taps "Turn on" in the dashboard, the browser
 * hands back an address at its push service (Google's for Chrome, Apple's for
 * Safari), and that address is saved in owner_push_subscriptions. Sending is
 * a signed, encrypted POST to it, so the alert arrives with the dashboard
 * closed and the phone locked.
 *
 * The private key that signs is VAPID_PRIVATE_KEY on Vercel and never leaves
 * the server; the public half is in ownerPushKey.ts.
 */
let configured: boolean | null = null;

function configure(): boolean {
  if (configured !== null) return configured;

  const privateKey = process.env.VAPID_PRIVATE_KEY;
  if (!privateKey) {
    configured = false;
    return false;
  }

  try {
    webpush.setVapidDetails("https://www.bookmygame.co.in", VAPID_PUBLIC_KEY, privateKey);
    configured = true;
  } catch (err) {
    console.error("Owner push is misconfigured:", err);
    configured = false;
  }
  return configured;
}

export type OwnerAlert = {
  title: string;
  body: string;
  /** Where tapping the alert opens. */
  url: string;
  /** Alerts with the same tag replace each other instead of piling up. */
  tag?: string;
};

/**
 * Sends one alert to every device the café's owners turned alerts on for.
 * Never throws: a failed alert must not fail the booking that caused it.
 */
export async function sendOwnerAlert(
  supabase: SupabaseClient,
  cafeId: string,
  alert: OwnerAlert
): Promise<void> {
  try {
    if (!configure()) return;

    const { data: rows, error } = await supabase
      .from("owner_push_subscriptions")
      .select("id, endpoint, p256dh, auth")
      .eq("cafe_id", cafeId)
      .limit(20);

    if (error || !rows?.length) return;

    const payload = JSON.stringify(alert);
    const gone: string[] = [];

    await Promise.all(
      rows.map(async (row) => {
        try {
          await webpush.sendNotification(
            { endpoint: row.endpoint, keys: { p256dh: row.p256dh, auth: row.auth } },
            payload,
            { TTL: 60 * 60, urgency: "high" }
          );
        } catch (err) {
          const status = (err as { statusCode?: number }).statusCode;
          // 404/410: the subscription is gone for good (site data cleared,
          // app removed). Anything else may be temporary, so it is kept.
          if (status === 404 || status === 410) gone.push(row.id);
          else console.error("Owner push failed:", status ?? err);
        }
      })
    );

    if (gone.length) {
      await supabase.from("owner_push_subscriptions").delete().in("id", gone);
    }
  } catch (err) {
    console.error("Owner push failed:", err);
  }
}
