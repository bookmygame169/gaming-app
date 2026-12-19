import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import { parseReport, type HealthReport } from "./kioskHealth";

const store = () => getSupabaseAdmin().storage.from("kiosk-health");
function path(cafe: string, station: string, screen: HealthReport["screen"]) {
  return [cafe, station].map((s) => Buffer.from(s).toString("base64url")).join("/") + "/" + screen + ".json";
}
export async function saveReport(cafe: string, station: string, report: HealthReport) {
  return store().upload(path(cafe, station, report.screen), JSON.stringify(report), {
    upsert: true,
    contentType: "application/json",
    cacheControl: "0",
  });
}
export async function readReports(cafe: string, station: string) {
  const reports = await Promise.all(
    (["lock", "menu", "legacy"] as const).map(async (screen) => {
      try {
        const { data } = await store().download(path(cafe, station, screen));
        if (!data) return null;
        const raw = JSON.parse(await data.text());
        return Number.isSafeInteger(raw?.checkedAt) ? parseReport(raw, raw.checkedAt) : null;
      } catch {
        return null;
      }
    }),
  );
  return reports.filter((r): r is HealthReport => !!r);
}
