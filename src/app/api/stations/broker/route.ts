import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import {
  readStationIdentity,
  requireKnownStation,
  requireStationToken,
} from "@/lib/stationAgentAuth";
import { stationBrokerSettings } from "@/lib/stationBroker";

export const dynamic = "force-dynamic";

/**
 * GET /api/stations/broker?cafeId=...&stationName=...
 *
 * Where this PC should connect for its commands, and with which login.
 *
 * Asked at startup and every few minutes after, so a move to a different
 * broker reaches every PC on its own: change the Vercel settings, redeploy,
 * and each machine follows within minutes. Before this, the broker was fixed
 * into each PC at enrolment and changing it meant visiting every one.
 *
 * Nothing here is new to the caller - enrolment already handed the same login
 * to this PC - and the station's own token is required, as on every station
 * route.
 */
export async function GET(request: NextRequest) {
  try {
    const params = request.nextUrl.searchParams;
    const identity = readStationIdentity({
      cafeId: params.get("cafeId"),
      stationName: params.get("stationName"),
    });

    const unauthorized = requireStationToken(request, identity?.cafeId, identity?.stationName);
    if (unauthorized) return unauthorized;

    if (!identity) {
      return NextResponse.json({ error: "cafeId and stationName are required" }, { status: 400 });
    }

    const unknown = await requireKnownStation(getSupabaseAdmin(), identity);
    if (unknown) return unknown;

    const broker = stationBrokerSettings();
    if (!broker.ok) {
      console.error(`Cannot tell ${identity.stationName} its broker: ${broker.problem}`);
      return NextResponse.json({ error: "Not configured" }, { status: 503 });
    }

    return NextResponse.json(
      { mqtt: broker.settings },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err: unknown) {
    console.error("Station broker lookup error:", err);
    return NextResponse.json({ error: "Failed to look up the broker" }, { status: 500 });
  }
}
