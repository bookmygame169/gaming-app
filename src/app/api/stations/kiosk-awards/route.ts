import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import { readStationIdentity, requireKnownStation, requireStationToken } from "@/lib/stationAgentAuth";
import { findLiveBookingForStation } from "@/lib/stationLiveSession";
import { getLoyaltySettings, phoneKey } from "@/lib/loyalty";
import { getIndiaDateString } from "@/lib/indiaTime";
import { badgesFor, challengeProgress, leaderboard, levelFor, playerStats } from "@/lib/kioskAwards";
import { loadChallenges, loadPlayRows } from "@/lib/kioskAwardsData";
import { firstNameOf } from "@/lib/kioskState";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" };
function reply(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: NO_STORE });
}

/**
 * POST /api/stations/kiosk-awards - levels, badges, challenges and the
 * leaderboard on a PC's kiosk, with the station's own token.
 *
 *   view  - everything on the Awards screen.
 *   claim - { challengeId } pays the points for a finished challenge.
 *
 * Built from completed bookings only: the session running now counts once it
 * ends. The customer is whoever is booked on this PC; their phone number is
 * how they are matched and it never leaves this server.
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

    const today = getIndiaDateString();
    const [rows, challenges, settings, booking] = await Promise.all([
      loadPlayRows(supabase, identity.cafeId),
      loadChallenges(supabase, identity.cafeId, today),
      getLoyaltySettings(supabase, identity.cafeId),
      findLiveBookingForStation(supabase, identity.cafeId, identity.stationName),
    ]);
    const phone = phoneKey(booking?.customerPhone ?? "");
    const month = today.slice(0, 7);
    const board = leaderboard(rows.filter((r) => r.date.startsWith(month)), phone);

    const action = String(body?.action || "");

    if (action === "view") {
      if (!phone) {
        return reply({
          identified: false,
          leaderboard: board,
          challenges: challenges.map((c) => challengeProgress(c, [], false)),
        });
      }

      const mine = rows.filter((r) => r.phone === phone);
      const stats = playerStats(mine, today);
      const { data: claims } = await supabase
        .from("cafe_challenge_claims")
        .select("challenge_id")
        .eq("cafe_id", identity.cafeId)
        .eq("customer_phone", phone);
      const claimed = new Set((claims ?? []).map((c) => c.challenge_id as string));

      return reply({
        identified: true,
        name: firstNameOf(booking?.customerName ?? null) || "Player",
        level: levelFor(stats.minutes),
        stats,
        badges: badgesFor(mine, stats),
        challenges: challenges.map((c) => challengeProgress(c, mine, claimed.has(c.id))),
        canClaim: settings.enabled,
        leaderboard: board,
      });
    }

    if (action === "claim") {
      if (!phone) return reply({ error: "Ask at the counter to claim this." }, 409);
      if (!settings.enabled) return reply({ error: "Points are switched off here. Ask at the counter." }, 409);

      const challenge = challenges.find((c) => c.id === String(body?.challengeId || ""));
      if (!challenge) return reply({ error: "That challenge has finished." }, 409);
      const progress = challengeProgress(challenge, rows.filter((r) => r.phone === phone), false);
      if (!progress.complete) return reply({ error: `Not finished yet: ${progress.progressText}.` }, 409);

      // The unique (challenge, phone) index is what stops a second payout.
      const { data: claim, error: claimError } = await supabase
        .from("cafe_challenge_claims")
        .insert({
          challenge_id: challenge.id,
          cafe_id: identity.cafeId,
          customer_phone: phone,
          points: challenge.rewardPoints,
          station_name: identity.stationName,
        })
        .select("id")
        .single();
      if (claimError) {
        if (claimError.code === "23505") return reply({ error: "You already claimed this one." }, 409);
        console.error("Could not save challenge claim:", claimError.message);
        return reply({ error: "Could not claim. Please ask at the counter." }, 500);
      }

      const { error: ledgerError } = await supabase.from("loyalty_ledger").insert({
        cafe_id: identity.cafeId,
        customer_phone: phone,
        points: challenge.rewardPoints,
        reason: "bonus",
        note: `Challenge: ${challenge.title}`,
      });
      if (ledgerError) {
        await supabase.from("cafe_challenge_claims").delete().eq("id", claim.id);
        console.error("Could not pay challenge points:", ledgerError.message);
        return reply({ error: "Could not claim. Please ask at the counter." }, 500);
      }

      return reply({ ok: true, points: challenge.rewardPoints });
    }

    return reply({ error: "Unknown action" }, 400);
  } catch (err) {
    console.error("Kiosk awards error:", err);
    return reply({ error: "Internal server error" }, 500);
  }
}
