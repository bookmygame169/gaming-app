import { NextRequest, NextResponse } from "next/server";
import { getOwnedCafeIdForRecord, requireOwnerCafeAccess, requireOwnerContext } from "@/lib/ownerAuth";

export const dynamic = "force-dynamic";

/**
 * A café's game prices (e.g. GTA 6 on PS5), for the owner to change.
 *
 * GET    ?cafeId=                 every game price, active or not
 * POST   { cafeId, ...fields }    add one
 * PUT    { id, ...fields }        change one; the café comes from the row
 * DELETE ?id=                     remove one
 *
 * Fields: gameName, consoleType, halfHourPrice, hourPrice, perPlayer, isActive.
 * Read by the café page, the booking page and billing through
 * src/lib/gamePricing.ts, so a change here is what customers see next.
 */

const CONSOLE_TYPES = new Set([
  "ps5", "ps4", "xbox", "pc", "vr", "racing_sim", "steering_wheel", "pool", "snooker", "arcade",
]);

const MISSING_TABLE =
  "The game prices table does not exist yet. Run migration 20261129150000_cafe_game_pricing.sql, then try again.";

type GameFields = {
  game_name?: string;
  console_type?: string;
  half_hour_price?: number;
  hour_price?: number;
  per_player?: boolean;
  is_active?: boolean;
};

function readPrice(value: unknown): number | null {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0 || n > 100000) return null;
  return Math.round(n);
}

/**
 * The fields a request is allowed to set, checked. `partial` for an edit,
 * where anything left out stays as it is.
 */
function readFields(body: Record<string, unknown>, partial: boolean): { fields: GameFields } | { error: string } {
  const fields: GameFields = {};

  if (body.gameName !== undefined || !partial) {
    const name = typeof body.gameName === "string" ? body.gameName.trim() : "";
    if (!name) return { error: "Give the game a name." };
    if (name.length > 40) return { error: "Keep the name to 40 characters." };
    fields.game_name = name;
  }

  if (body.consoleType !== undefined || !partial) {
    const consoleType = typeof body.consoleType === "string" ? body.consoleType.trim().toLowerCase() : "";
    if (!CONSOLE_TYPES.has(consoleType)) return { error: "Pick which machine it is played on." };
    fields.console_type = consoleType;
  }

  if (body.halfHourPrice !== undefined || !partial) {
    const price = readPrice(body.halfHourPrice);
    if (price === null) return { error: "The 30-minute price must be a number of rupees." };
    fields.half_hour_price = price;
  }

  if (body.hourPrice !== undefined || !partial) {
    const price = readPrice(body.hourPrice);
    if (price === null) return { error: "The 1-hour price must be a number of rupees." };
    fields.hour_price = price;
  }

  if (body.perPlayer !== undefined) fields.per_player = Boolean(body.perPlayer);
  if (body.isActive !== undefined) fields.is_active = Boolean(body.isActive);

  return { fields };
}

function toGame(row: Record<string, unknown>) {
  return {
    id: row.id,
    gameName: row.game_name,
    consoleType: row.console_type,
    // numeric columns arrive from PostgREST as strings.
    halfHourPrice: Number(row.half_hour_price) || 0,
    hourPrice: Number(row.hour_price) || 0,
    perPlayer: row.per_player !== false,
    isActive: row.is_active !== false,
  };
}

function failure(message: string) {
  if (/cafe_game_pricing/i.test(message)) {
    return NextResponse.json({ error: MISSING_TABLE }, { status: 503 });
  }
  if (/duplicate key|unique/i.test(message)) {
    return NextResponse.json(
      { error: "That game already has a price on that machine. Change the existing one instead." },
      { status: 409 }
    );
  }
  return NextResponse.json({ error: message }, { status: 500 });
}

export async function GET(request: NextRequest) {
  const auth = await requireOwnerContext(request);
  if (auth.response) return auth.response;
  const { ownerId, supabase } = auth.context;

  const cafeId = request.nextUrl.searchParams.get("cafeId") || "";
  if (!cafeId) return NextResponse.json({ error: "cafeId is required" }, { status: 400 });

  const denied = await requireOwnerCafeAccess(supabase, ownerId, cafeId);
  if (denied) return denied;

  const { data, error } = await supabase
    .from("cafe_game_pricing")
    .select("id, game_name, console_type, half_hour_price, hour_price, per_player, is_active")
    .eq("cafe_id", cafeId)
    .order("sort_order", { ascending: true })
    .order("game_name", { ascending: true });

  if (error) return failure(error.message);
  return NextResponse.json({ games: (data ?? []).map(toGame) });
}

export async function POST(request: NextRequest) {
  const auth = await requireOwnerContext(request);
  if (auth.response) return auth.response;
  const { ownerId, supabase } = auth.context;

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const cafeId = typeof body.cafeId === "string" ? body.cafeId : "";
  if (!cafeId) return NextResponse.json({ error: "cafeId is required" }, { status: 400 });

  const denied = await requireOwnerCafeAccess(supabase, ownerId, cafeId);
  if (denied) return denied;

  const read = readFields(body, false);
  if ("error" in read) return NextResponse.json({ error: read.error }, { status: 400 });

  const { data, error } = await supabase
    .from("cafe_game_pricing")
    .insert({ cafe_id: cafeId, per_player: true, is_active: true, ...read.fields })
    .select("id, game_name, console_type, half_hour_price, hour_price, per_player, is_active")
    .single();

  if (error) return failure(error.message);
  return NextResponse.json({ game: toGame(data) });
}

export async function PUT(request: NextRequest) {
  const auth = await requireOwnerContext(request);
  if (auth.response) return auth.response;
  const { ownerId, supabase } = auth.context;

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const id = typeof body.id === "string" ? body.id : "";
  if (!id) return NextResponse.json({ error: "id is required" }, { status: 400 });

  // The café comes from the row, never from the request.
  const cafeId = await getOwnedCafeIdForRecord(supabase, "cafe_game_pricing", id, ownerId);
  if (!cafeId) return NextResponse.json({ error: "Game price not found" }, { status: 404 });

  const read = readFields(body, true);
  if ("error" in read) return NextResponse.json({ error: read.error }, { status: 400 });

  // A game's machine is fixed once it is added - GTA 6 stays a PS5 game. The
  // dashboard no longer offers the choice; this holds even if something else
  // sends one. To offer a game on another machine, add it again for that one.
  if (read.fields.console_type !== undefined) {
    const { data: existing } = await supabase
      .from("cafe_game_pricing")
      .select("console_type")
      .eq("id", id)
      .maybeSingle();

    if (existing && existing.console_type !== read.fields.console_type) {
      return NextResponse.json(
        { error: "A game's machine cannot be changed. Add it again for the other machine instead." },
        { status: 400 }
      );
    }
    delete read.fields.console_type;
  }

  const { data, error } = await supabase
    .from("cafe_game_pricing")
    .update({ ...read.fields, updated_at: new Date().toISOString() })
    .eq("id", id)
    .eq("cafe_id", cafeId)
    .select("id, game_name, console_type, half_hour_price, hour_price, per_player, is_active")
    .single();

  if (error) return failure(error.message);
  return NextResponse.json({ game: toGame(data) });
}

export async function DELETE(request: NextRequest) {
  const auth = await requireOwnerContext(request);
  if (auth.response) return auth.response;
  const { ownerId, supabase } = auth.context;

  const id = request.nextUrl.searchParams.get("id") || "";
  if (!id) return NextResponse.json({ error: "id is required" }, { status: 400 });

  const cafeId = await getOwnedCafeIdForRecord(supabase, "cafe_game_pricing", id, ownerId);
  if (!cafeId) return NextResponse.json({ error: "Game price not found" }, { status: 404 });

  // Past bookings keep their game_title text, so removing a price never
  // changes what an old bill says.
  const { error } = await supabase.from("cafe_game_pricing").delete().eq("id", id).eq("cafe_id", cafeId);
  if (error) return failure(error.message);

  return NextResponse.json({ success: true });
}
