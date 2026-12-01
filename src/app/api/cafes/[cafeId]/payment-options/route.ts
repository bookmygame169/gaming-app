import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import { getCafePayee } from "@/lib/upi";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ cafeId: string }> };

/**
 * GET /api/cafes/:cafeId/payment-options
 *
 * Whether checkout can offer "Pay now with UPI" for this café: it can when the
 * owner has saved a valid UPI id in Settings. Only a yes/no and the name the
 * payment goes to - the UPI id itself is shown on the booking's own page,
 * after a booking exists.
 */
export async function GET(_request: NextRequest, { params }: RouteContext) {
  const { cafeId } = await params;
  if (!cafeId) return NextResponse.json({ error: "cafeId is required" }, { status: 400 });

  const { data } = await getSupabaseAdmin()
    .from("cafes")
    .select("name, upi_id, upi_display_name")
    .eq("id", cafeId)
    .maybeSingle();

  const payee = data ? getCafePayee(data) : null;

  return NextResponse.json(
    { upi: Boolean(payee), payeeName: payee?.displayName ?? null },
    { headers: { "Cache-Control": "no-store" } }
  );
}
