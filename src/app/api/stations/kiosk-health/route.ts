import { repairMissing } from "@/lib/kioskCoverRepair";
import { after, NextRequest, NextResponse } from "next/server";
import { readStationIdentity, requireKnownStation, requireStationToken } from "@/lib/stationAgentAuth";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import { parseReport } from "@/lib/kioskHealth";
import { saveReport } from "@/lib/kioskReports";

export async function POST(req: NextRequest) {
  if (Number(req.headers.get("content-length")) > 128000) return new NextResponse(null, { status: 413 });
  const body = await req.json().catch(() => null);
  const id = readStationIdentity(body);
  if (!id) return new NextResponse(null, { status: 400 });
  const denied = requireStationToken(req, id.cafeId, id.stationName);
  if (denied) return denied;
  const report = parseReport(body.report, Date.now());
  if (!report) return new NextResponse(null, { status: 400 });
  const unknown = await requireKnownStation(getSupabaseAdmin(), id);
  if (unknown) return unknown;
  const { error } = await saveReport(id.cafeId, id.stationName, report);
  if (report.games.some((game) => !game.cover)) {
    after(async () => {
      try {
        await repairMissing(id.cafeId, id.stationName, report.games);
      } catch {
        console.warn("Kiosk artwork recovery deferred until the next scan.");
      }
    });
  }
  return new NextResponse(null, { status: error ? 503 : 204 });
}
