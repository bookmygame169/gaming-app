import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import { requireUser } from "@/lib/userAuth";
import { enforceRateLimit } from "@/lib/ratelimit";

export const dynamic = "force-dynamic";

/**
 * POST /api/coupons/validate  { code, cafeId, orderAmount }
 *
 * The checkout's "Apply coupon" preview. validate_coupon used to be callable
 * straight from the browser, by anyone, with no limit - a way to guess codes.
 * It now runs only here: signed in, rate limited, and with the phone number
 * taken from the customer's own profile rather than from the request. The
 * booking route re-checks the coupon against the server price regardless.
 */
export async function POST(request: NextRequest) {
  const rateLimitResponse = await enforceRateLimit(request, null, 20, 10 * 60 * 1000);
  if (rateLimitResponse) return rateLimitResponse;

  const auth = await requireUser(request);
  if (auth.response) return auth.response;

  let body: { code?: unknown; cafeId?: unknown; orderAmount?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  const code = typeof body.code === "string" ? body.code.trim() : "";
  const cafeId = typeof body.cafeId === "string" ? body.cafeId : "";
  const orderAmount = Number(body.orderAmount);

  if (!code || code.length > 64 || !cafeId || !Number.isFinite(orderAmount) || orderAmount < 0) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  const supabase = getSupabaseAdmin();

  const { data: profile } = await supabase
    .from("profiles")
    .select("phone")
    .eq("id", auth.userId)
    .maybeSingle();

  const { data, error } = await supabase.rpc("validate_coupon", {
    p_code: code,
    p_cafe_id: cafeId,
    p_order_amount: orderAmount,
    p_user_phone: profile?.phone?.trim() || undefined,
  });

  if (error) {
    console.error("validate_coupon failed:", error.message);
    return NextResponse.json({ error: "Could not check the coupon." }, { status: 500 });
  }

  const result = Array.isArray(data) ? data[0] : null;
  if (!result) {
    return NextResponse.json({ error: "Could not check the coupon." }, { status: 500 });
  }

  return NextResponse.json({ result });
}
