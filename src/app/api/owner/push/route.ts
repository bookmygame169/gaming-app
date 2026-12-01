import { NextRequest, NextResponse } from "next/server";
import { requireOwnerCafeAccess, requireOwnerContext } from "@/lib/ownerAuth";
import { sendOwnerAlert } from "@/lib/ownerPush";

export const dynamic = "force-dynamic";

/** Only real push services, so a saved row can never point this server at an arbitrary host. */
function isPushEndpoint(value: unknown): value is string {
  if (typeof value !== "string" || value.length > 1000) return false;
  try {
    const url = new URL(value);
    return (
      url.protocol === "https:" &&
      /(^|\.)(googleapis\.com|push\.apple\.com|mozilla\.com|mozaws\.net|notify\.windows\.com)$/.test(url.hostname)
    );
  } catch {
    return false;
  }
}

function missingTable(message: string) {
  return NextResponse.json(
    {
      error: message.includes("owner_push_subscriptions")
        ? "Phone alerts are not set up yet. Run migration 20261201120000_owner_push_subscriptions.sql in Supabase."
        : "Could not save this phone.",
    },
    { status: 500 }
  );
}

/**
 * POST /api/owner/push
 *
 * body: { cafeId, subscription: { endpoint, keys: { p256dh, auth } } }
 *   Saves this phone for the café's new-booking alerts and sends a test one.
 * body: { cafeId, action: "test" }
 *   Sends a test alert to every phone saved for the café.
 */
export async function POST(request: NextRequest) {
  const auth = await requireOwnerContext(request);
  if (auth.response) return auth.response;

  const { ownerId, supabase } = auth.context;
  const body = await request.json().catch(() => ({}));
  const cafeId = typeof body.cafeId === "string" ? body.cafeId : "";

  if (!cafeId) return NextResponse.json({ error: "cafeId is required" }, { status: 400 });

  const accessError = await requireOwnerCafeAccess(supabase, ownerId, cafeId);
  if (accessError) return accessError;

  if (!process.env.VAPID_PRIVATE_KEY) {
    return NextResponse.json({ error: "Phone alerts are not configured on the server yet." }, { status: 503 });
  }

  if (body.action !== "test") {
    const sub = body.subscription;
    const endpoint = sub?.endpoint;
    const p256dh = sub?.keys?.p256dh;
    const authKey = sub?.keys?.auth;

    if (!isPushEndpoint(endpoint) || typeof p256dh !== "string" || typeof authKey !== "string") {
      return NextResponse.json({ error: "This browser sent an alert address we cannot use." }, { status: 400 });
    }

    const { error } = await supabase.from("owner_push_subscriptions").upsert(
      {
        owner_id: ownerId,
        cafe_id: cafeId,
        endpoint,
        p256dh: p256dh.slice(0, 200),
        auth: authKey.slice(0, 100),
        user_agent: (request.headers.get("user-agent") || "").slice(0, 300),
      },
      { onConflict: "endpoint" }
    );

    if (error) return missingTable(error.message);
  }

  await sendOwnerAlert(supabase, cafeId, {
    title: "Booking alerts are on",
    body: "New bookings will show up here, even with the dashboard closed.",
    url: "/owner",
    tag: "bmg-test",
  });

  return NextResponse.json({ success: true });
}

/**
 * DELETE /api/owner/push — body: { cafeId, endpoint }
 * Turns alerts off for this phone.
 */
export async function DELETE(request: NextRequest) {
  const auth = await requireOwnerContext(request);
  if (auth.response) return auth.response;

  const { ownerId, supabase } = auth.context;
  const body = await request.json().catch(() => ({}));
  const cafeId = typeof body.cafeId === "string" ? body.cafeId : "";

  if (!cafeId || typeof body.endpoint !== "string") {
    return NextResponse.json({ error: "cafeId and endpoint are required" }, { status: 400 });
  }

  const accessError = await requireOwnerCafeAccess(supabase, ownerId, cafeId);
  if (accessError) return accessError;

  const { error } = await supabase
    .from("owner_push_subscriptions")
    .delete()
    .eq("cafe_id", cafeId)
    .eq("endpoint", body.endpoint);

  if (error) return missingTable(error.message);
  return NextResponse.json({ success: true });
}
