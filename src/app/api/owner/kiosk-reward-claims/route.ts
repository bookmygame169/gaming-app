import { NextRequest, NextResponse } from "next/server";
import { requireOwnerCafeAccess, requireOwnerContext } from "@/lib/ownerAuth";
import { getBalance, getLoyaltySettings } from "@/lib/loyalty";
import { staffInstruction } from "@/lib/kioskRewards";

export const dynamic = "force-dynamic";

const COLUMNS =
  "id, cafe_id, booking_id, station_name, customer_name, customer_phone, reward_id, reward_name, reward_kind, reward_value, points_cost, status, created_at";

type ClaimRow = {
  id: string;
  cafe_id: string;
  station_name: string;
  customer_name: string | null;
  customer_phone: string;
  reward_id: string;
  reward_name: string;
  reward_kind: string;
  reward_value: number;
  points_cost: number;
  status: string;
  created_at: string;
};

/** GET /api/owner/kiosk-reward-claims?cafeId=... - rewards claimed on the PCs and waiting. */
export async function GET(request: NextRequest) {
  const auth = await requireOwnerContext(request);
  if (auth.response) return auth.response;
  const { ownerId, supabase } = auth.context;

  const cafeId = request.nextUrl.searchParams.get("cafeId") || "";
  if (!cafeId) return NextResponse.json({ error: "cafeId is required" }, { status: 400 });
  const accessError = await requireOwnerCafeAccess(supabase, ownerId, cafeId);
  if (accessError) return accessError;

  const { data, error } = await supabase
    .from("kiosk_reward_claims")
    .select(COLUMNS)
    .eq("cafe_id", cafeId)
    .eq("status", "pending")
    .order("created_at");

  // Before the migration runs, say nothing rather than break the dashboard.
  if (error) return NextResponse.json({ pending: [], unavailable: true });

  return NextResponse.json({
    pending: ((data ?? []) as ClaimRow[]).map((row) => ({
      id: row.id,
      stationName: row.station_name,
      customerName: row.customer_name,
      rewardName: row.reward_name,
      pointsCost: row.points_cost,
      instruction: staffInstruction(row.reward_kind, row.reward_value, row.reward_name),
      createdAt: row.created_at,
    })),
  });
}

/**
 * POST /api/owner/kiosk-reward-claims  { claimId, decision: "accept" | "reject" }
 *
 * Accepting spends the points the same way staff redeem a reward by hand: a
 * 'redeemed' row in loyalty_ledger for the reward. Staff then hand it over.
 */
export async function POST(request: NextRequest) {
  const auth = await requireOwnerContext(request);
  if (auth.response) return auth.response;
  const { ownerId, supabase } = auth.context;

  const body = await request.json().catch(() => ({}));
  const claimId = String(body?.claimId || "");
  const decision = body?.decision === "accept" ? "accept" : body?.decision === "reject" ? "reject" : null;
  if (!claimId || !decision) return NextResponse.json({ error: "claimId and decision are required" }, { status: 400 });

  const { data: found } = await supabase.from("kiosk_reward_claims").select(COLUMNS).eq("id", claimId).maybeSingle();
  if (!found) return NextResponse.json({ error: "Claim not found" }, { status: 404 });
  const claim = found as ClaimRow;

  const accessError = await requireOwnerCafeAccess(supabase, ownerId, claim.cafe_id);
  if (accessError) return accessError;
  if (claim.status !== "pending") {
    return NextResponse.json({ error: `This claim was already ${claim.status}.` }, { status: 409 });
  }

  const now = new Date().toISOString();

  if (decision === "reject") {
    const { data } = await supabase
      .from("kiosk_reward_claims")
      .update({ status: "rejected", decided_at: now, decided_by: ownerId })
      .eq("id", claimId)
      .eq("status", "pending")
      .select("id")
      .maybeSingle();
    if (!data) return NextResponse.json({ error: "Someone else already decided this." }, { status: 409 });
    return NextResponse.json({ ok: true });
  }

  // The points must still be there: they may have been spent at the counter.
  const settings = await getLoyaltySettings(supabase, claim.cafe_id);
  const balance = await getBalance(supabase, claim.cafe_id, claim.customer_phone, settings.pointsExpiryDays);
  if (balance < claim.points_cost) {
    return NextResponse.json(
      { error: `They only have ${balance} points now, and this needs ${claim.points_cost}. Reject it.` },
      { status: 409 }
    );
  }

  // Claim it first, so two people pressing Accept cannot spend the points twice.
  const { data: claimed } = await supabase
    .from("kiosk_reward_claims")
    .update({ status: "accepted", decided_at: now, decided_by: ownerId })
    .eq("id", claimId)
    .eq("status", "pending")
    .select("id")
    .maybeSingle();
  if (!claimed) return NextResponse.json({ error: "Someone else already decided this." }, { status: 409 });

  const { error } = await supabase.from("loyalty_ledger").insert({
    cafe_id: claim.cafe_id,
    customer_phone: claim.customer_phone,
    points: -claim.points_cost,
    reason: "redeemed",
    reward_id: claim.reward_id,
    note: claim.reward_name,
  });

  if (error) {
    await supabase.from("kiosk_reward_claims").update({ status: "pending", decided_at: null, decided_by: null }).eq("id", claimId);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({
    ok: true,
    instruction: staffInstruction(claim.reward_kind, claim.reward_value, claim.reward_name),
  });
}
