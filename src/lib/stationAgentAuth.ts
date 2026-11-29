import { createHmac } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { timingSafeEqualString } from "@/lib/signedCookie";

/**
 * Authentication for requests coming from a lock agent on a café PC.
 *
 * There is no owner session and no user session on a gaming PC — nobody is
 * signed in, and the machine is sitting in a public room. What it has instead
 * is a shared bearer token issued at enrolment, which proves the caller is one
 * of our agents. Tokens issued since per-station tokens arrived also say
 * *which* station it is (see ownStationToken); older ones do not.
 *
 * That distinction is the reason `requireKnownStation` exists and is not
 * optional. The token alone would let any enrolled PC name any station in any
 * café — including one it does not belong to — so every route that acts on a
 * station has to check the pairing before it acts.
 */

export type StationIdentity = {
  cafeId: string;
  stationName: string;
};

function masterStationToken(): string | null {
  return process.env.STATION_HEARTBEAT_TOKEN?.trim() || null;
}

/**
 * Token bound to one café. What enrolment handed out before per-station
 * tokens; still accepted until STATION_REQUIRE_OWN_TOKEN is turned on.
 */
export function cafeStationToken(cafeId: string): string | null {
  const master = masterStationToken();
  if (!master || !cafeId) return null;
  return createHmac("sha256", master).update(`station:${cafeId}`).digest("hex");
}

/**
 * Token bound to one station in one café. What enrolment hands out now.
 *
 * Every PC's token sits in a file its customer can read. With a token shared
 * across the café, a customer who copied it could act as any other PC there -
 * end somebody else's session, or report it as locked while it is in use. With
 * one per station, the worst they can do is act as the PC they are sitting at.
 *
 * Derived rather than stored, so there is nothing to migrate: the server can
 * always work it out again from the master secret.
 */
export function ownStationToken(cafeId: string, stationName: string): string | null {
  const master = masterStationToken();
  const station = stationName.trim().toLowerCase();
  if (!master || !cafeId || !station) return null;
  return createHmac("sha256", master).update(`station:${cafeId}:${station}`).digest("hex");
}

/**
 * Whether the older shared tokens are refused.
 *
 * Off by default, so PCs enrolled before per-station tokens keep working. Turn
 * it on once every PC has been set up again with a fresh code - from then on a
 * copied café-wide token is worthless.
 */
function sharedTokensRefused(): boolean {
  return process.env.STATION_REQUIRE_OWN_TOKEN?.trim().toLowerCase() === "true";
}

function readBearerToken(request: NextRequest): string {
  const header = request.headers.get("authorization") || "";
  return header.toLowerCase().startsWith("bearer ") ? header.slice(7).trim() : "";
}

/**
 * Checks the bearer token.
 *
 * Pass the café and the station the request claims to be. A station's own
 * token is accepted only for that station, so naming a different one fails
 * here rather than relying on every route to notice.
 */
export function requireStationToken(
  request: NextRequest,
  cafeId?: string | null,
  stationName?: string | null
): NextResponse | null {
  const expected = masterStationToken();
  if (!expected) {
    console.error("STATION_HEARTBEAT_TOKEN is not set; rejecting station request.");
    return NextResponse.json({ error: "Server not configured" }, { status: 503 });
  }

  const provided = readBearerToken(request);
  if (!provided) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (cafeId && stationName) {
    const own = ownStationToken(cafeId, stationName);
    if (own && timingSafeEqualString(provided, own)) {
      return null;
    }
  }

  if (!sharedTokensRefused()) {
    if (timingSafeEqualString(provided, expected)) {
      return null;
    }

    if (cafeId) {
      const scoped = cafeStationToken(cafeId);
      if (scoped && timingSafeEqualString(provided, scoped)) {
        return null;
      }
    }
  }

  return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
}

/**
 * Pulls cafeId and stationName out of a body and normalises them.
 */
export function readStationIdentity(body: unknown): StationIdentity | null {
  const source = (body ?? {}) as Record<string, unknown>;

  const cafeId = typeof source.cafeId === "string" ? source.cafeId.trim() : "";
  const stationName =
    typeof source.stationName === "string" ? source.stationName.trim().toLowerCase() : "";

  if (!cafeId || !stationName) {
    return null;
  }

  return { cafeId, stationName };
}

/**
 * Confirms the station really belongs to the café that named it.
 *
 * Without this, one café's token could act on another café's machines: the
 * token says "an agent", not "this agent".
 */
export async function requireKnownStation(
  supabase: SupabaseClient,
  identity: StationIdentity
): Promise<NextResponse | null> {
  const { data, error } = await supabase
    .from("station_status")
    .select("station_name")
    .eq("cafe_id", identity.cafeId)
    .eq("station_name", identity.stationName)
    .maybeSingle();

  if (error) {
    console.error("Station lookup failed:", error.message);
    return NextResponse.json({ error: "Could not verify this station" }, { status: 500 });
  }

  if (!data) {
    return NextResponse.json({ error: "Unknown station" }, { status: 404 });
  }

  return null;
}
