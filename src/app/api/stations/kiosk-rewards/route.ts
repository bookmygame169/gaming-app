import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import { readStationIdentity, requireKnownStation, requireStationToken } from "@/lib/stationAgentAuth";
import { findLiveBookingForStation } from "@/lib/stationLiveSession";
import { getBalance, getLoyaltySettings, getRewards, phoneKey } from "@/lib/loyalty";
import { buildRewardList, earnRuleText, historyLabel, type KioskRewardsView } from "@/lib/kioskRewards";
import { firstNameOf } from "@/lib/kioskState";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" };
function reply(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: NO_STORE });
}

/**
 * POST /api/stations/kiosk-rewards - loyalty points on a PC's kiosk.
 *
 * Body: { cafeId, stationName, action, ... } with the station's own token.
 *   view   - points, what they buy, recent history and this visit's claims.
 *   claim  - { rewardId, requestId } asks staff for a reward.
 *   cancel - { claimId } withdraws a claim staff have not accepted.
 *
 * The customer is whoever is on the booking live on this PC. Their phone
 * number is how points are kept, and it never leaves this server.
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const identity = readStationIdentity(body);
    const unauthorized = requireStationToken(request, identity?.cafeId, identity?.stationName);
    if (unauthorized) return unauthorized;
    if (!identity) return reply({ error: "cafeId and stationName are required" }, 400);

    const supabase = getSupabaseAdmin();
    const unknown = await requireKnownStation(supabase, identity);
    if (unknown) return unknown;

    const settings = await getLoyaltySettings(supabase, identity.cafeId);
    const earnRule = earnRuleText(settings.minDailySpend, settings.pointsPerDay);
    if (!settings.enabled) return reply({ enabled: false } satisfies KioskRewardsView);

    const booking = await findLiveBookingForStation(supabase, identity.cafeId, identity.stationName);
    const phone = phoneKey(booking?.customerPhone ?? "");
    if (!booking || !phone) {
      if (body?.action === "view") return reply({ enabled: true, identified: false, earnRule } satisfies KioskRewardsView);
      return reply({ error: "Ask at the counter to use your points." }, 409);
    }

    const pendingPoints = async () => {
      const { data } = await supabase
        .from("kiosk_reward_claims")
        .select("points_cost")
        .eq("cafe_id", identity.cafeId)
        .eq("customer_phone", phone)
        .eq("status", "pending");
      return (data ?? []).reduce((sum, row) => sum + (Number(row.points_cost) || 0), 0);
    };

    const action = String(body?.action || "");

    if (action === "view") {
      const [balance, rewards, pending, ledger, claims] = await Promise.all([
        getBalance(supabase, identity.cafeId, phone, settings.pointsExpiryDays),
        getRewards(supabase, identity.cafeId),
        pendingPoints(),
        supabase
          .from("loyalty_ledger")
          .select("points, reason, note, created_at")
          .eq("cafe_id", identity.cafeId)
          .eq("customer_phone", phone)
          .order("created_at", { ascending: false })
          .limit(5),
        supabase
          .from("kiosk_reward_claims")
          .select("id, reward_name, points_cost, status, created_at")
          .eq("booking_id", booking.id)
          .order("created_at", { ascending: false })
          .limit(10),
      ]);

      const available = Math.max(0, balance - pending);
      const { rewards: list, next } = buildRewardList(rewards, available);

      return reply({
        enabled: true,
        identified: true,
        balance,
        available,
        earnRule,
        rewards: list,
        next,
        history: (ledger.data ?? []).map((row) => ({
          points: Number(row.points) || 0,
          label: historyLabel(String(row.reason), (row.note as string | null) ?? null),
          date: row.created_at as string,
        })),
        claims: (claims.data ?? []).map((row) => ({
          id: row.id as string,
          rewardName: row.reward_name as string,
          pointsCost: Number(row.points_cost) || 0,
          status: row.status as string,
          createdAt: row.created_at as string,
        })),
      } satisfies KioskRewardsView);
    }

    if (action === "claim") {
      const rewardId = String(body?.rewardId || "");
      const requestId = String(body?.requestId || "").trim();
      if (!/^[A-Za-z0-9_-]{8,80}$/.test(requestId)) return reply({ error: "requestId is required" }, 400);

      const { data: existing } = await supabase
        .from("kiosk_reward_claims")
        .select("id, status")
        .eq("cafe_id", identity.cafeId)
        .eq("request_id", requestId)
        .maybeSingle();
      if (existing) return reply({ claim: existing });

      const reward = (await getRewards(supabase, identity.cafeId)).find((r) => r.id === rewardId);
      if (!reward) return reply({ error: "That reward is no longer available." }, 409);

      const { count: waiting } = await supabase
        .from("kiosk_reward_claims")
        .select("id", { count: "exact", head: true })
        .eq("cafe_id", identity.cafeId)
        .eq("customer_phone", phone)
        .eq("status", "pending");
      if ((waiting ?? 0) >= 2) return reply({ error: "You have 2 rewards waiting for staff already." }, 429);

      const balance = await getBalance(supabase, identity.cafeId, phone, settings.pointsExpiryDays);
      const available = balance - (await pendingPoints());
      if (available < reward.pointsCost) {
        return reply({ error: `You need ${reward.pointsCost - Math.max(0, available)} more points for this.` }, 409);
      }

      const { data: claim, error } = await supabase
        .from("kiosk_reward_claims")
        .insert({
          cafe_id: identity.cafeId,
          booking_id: booking.id,
          station_name: identity.stationName,
          customer_name: firstNameOf(booking.customerName),
          customer_phone: phone,
          reward_id: reward.id,
          reward_name: reward.name,
          reward_kind: reward.kind,
          reward_value: reward.value,
          points_cost: reward.pointsCost,
          request_id: requestId,
        })
        .select("id, status")
        .single();

      if (error) {
        if (error.code === "23505") return reply({ error: "Already sent." }, 409);
        console.error("Could not save reward claim:", error.message);
        return reply({ error: "Could not send. Please ask at the counter." }, 500);
      }
      return reply({ claim });
    }

    if (action === "cancel") {
      const { data, error } = await supabase
        .from("kiosk_reward_claims")
        .update({ status: "cancelled", decided_at: new Date().toISOString() })
        .eq("id", String(body?.claimId || ""))
        .eq("booking_id", booking.id)
        .eq("status", "pending")
        .select("id, status")
        .maybeSingle();
      if (error) return reply({ error: "Could not cancel. Please ask at the counter." }, 500);
      if (!data) return reply({ error: "Staff have already picked this up." }, 409);
      return reply({ claim: data });
    }

    return reply({ error: "Unknown action" }, 400);
  } catch (err) {
    console.error("Kiosk rewards error:", err);
    return reply({ error: "Internal server error" }, 500);
  }
}
