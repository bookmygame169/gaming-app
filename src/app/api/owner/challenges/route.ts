import { NextRequest, NextResponse } from "next/server";
import { requireOwnerCafeAccess, requireOwnerContext } from "@/lib/ownerAuth";

export const dynamic = "force-dynamic";

const COLUMNS = "id, title, description, kind, target, starts_on, ends_on, reward_points, is_active, created_at";
const DATE = /^\d{4}-\d{2}-\d{2}$/;

function toChallenge(row: Record<string, unknown>, claims: number) {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    kind: row.kind,
    target: row.target,
    startsOn: row.starts_on,
    endsOn: row.ends_on,
    rewardPoints: row.reward_points,
    isActive: row.is_active,
    claims,
  };
}

/** GET /api/owner/challenges?cafeId=... - every challenge, newest first, with how many claimed it. */
export async function GET(request: NextRequest) {
  const auth = await requireOwnerContext(request);
  if (auth.response) return auth.response;
  const { ownerId, supabase } = auth.context;

  const cafeId = request.nextUrl.searchParams.get("cafeId") || "";
  if (!cafeId) return NextResponse.json({ error: "cafeId is required" }, { status: 400 });
  const accessError = await requireOwnerCafeAccess(supabase, ownerId, cafeId);
  if (accessError) return accessError;

  const [{ data, error }, { data: claims }] = await Promise.all([
    supabase.from("cafe_challenges").select(COLUMNS).eq("cafe_id", cafeId).order("ends_on", { ascending: false }).limit(100),
    supabase.from("cafe_challenge_claims").select("challenge_id").eq("cafe_id", cafeId),
  ]);
  if (error) return NextResponse.json({ challenges: [], unavailable: true });

  const counts = new Map<string, number>();
  for (const c of claims ?? []) counts.set(c.challenge_id as string, (counts.get(c.challenge_id as string) ?? 0) + 1);
  return NextResponse.json({ challenges: (data ?? []).map((row) => toChallenge(row, counts.get(row.id as string) ?? 0)) });
}

/**
 * POST /api/owner/challenges
 *   { cafeId, title, description?, kind, target, startsOn, endsOn, rewardPoints }  creates
 *   { cafeId, id, isActive }                                                          switches one on or off
 */
export async function POST(request: NextRequest) {
  const auth = await requireOwnerContext(request);
  if (auth.response) return auth.response;
  const { ownerId, supabase } = auth.context;

  const body = await request.json().catch(() => ({}));
  const cafeId = String(body?.cafeId || "");
  if (!cafeId) return NextResponse.json({ error: "cafeId is required" }, { status: 400 });
  const accessError = await requireOwnerCafeAccess(supabase, ownerId, cafeId);
  if (accessError) return accessError;

  if (body?.id && typeof body.isActive === "boolean") {
    const { data, error } = await supabase
      .from("cafe_challenges")
      .update({ is_active: body.isActive })
      .eq("id", String(body.id))
      .eq("cafe_id", cafeId)
      .select(COLUMNS)
      .maybeSingle();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    if (!data) return NextResponse.json({ error: "Challenge not found" }, { status: 404 });
    return NextResponse.json({ challenge: toChallenge(data, 0) });
  }

  const title = String(body?.title || "").trim().slice(0, 80);
  const description = String(body?.description || "").trim().slice(0, 200) || null;
  const kind = body?.kind === "visits" ? "visits" : body?.kind === "minutes" ? "minutes" : null;
  const target = Math.floor(Number(body?.target));
  const rewardPoints = Math.floor(Number(body?.rewardPoints));
  const startsOn = String(body?.startsOn || "");
  const endsOn = String(body?.endsOn || "");

  if (!title) return NextResponse.json({ error: "Give the challenge a name" }, { status: 400 });
  if (!kind) return NextResponse.json({ error: "Choose minutes played or visits" }, { status: 400 });
  if (!(target > 0 && target <= 100000)) return NextResponse.json({ error: "The goal must be a number above 0" }, { status: 400 });
  if (!(rewardPoints > 0 && rewardPoints <= 100000)) return NextResponse.json({ error: "Points must be a number above 0" }, { status: 400 });
  if (!DATE.test(startsOn) || !DATE.test(endsOn) || endsOn < startsOn) {
    return NextResponse.json({ error: "Choose a start date and an end date on or after it" }, { status: 400 });
  }

  const { data, error } = await supabase
    .from("cafe_challenges")
    .insert({ cafe_id: cafeId, title, description, kind, target, starts_on: startsOn, ends_on: endsOn, reward_points: rewardPoints })
    .select(COLUMNS)
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ challenge: toChallenge(data, 0) });
}
