import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import { steamPicture } from "@/lib/kioskSteamArt";
import type { ArtCheck } from "./kioskHealth";
import type { CoverRepairs } from "./kioskState";

const store = () => getSupabaseAdmin().storage.from("kiosk-artwork");
function file(cafe: string, station: string) {
  return [cafe, station].map((s) => Buffer.from(s).toString("base64url")).join("/") + ".json";
}

// Image failures must never hold up session, payment or customer state.
export async function loadRepairs(cafe: string, station: string): Promise<CoverRepairs | null> {
  const { data, error } = await store().download(file(cafe, station));
  if (!data) {
    if (error) {
      const original = "originalError" in error ? error.originalError : null;
      const reason = original instanceof Response ? await original.json().catch(() => null) : error;
      if (String(reason?.statusCode) !== "404" && reason?.code !== "NoSuchKey") throw error;
    }
    return null;
  }
  const value = JSON.parse(await data.text());
  if (!value?.version || !value.images) throw Error("Invalid artwork backup");
  return value;
}

// Re-encode only store pictures selected on the server. No arbitrary URLs,
// file paths, customer data or image bytes are accepted from a station.
export async function repairPicture(game: ArtCheck) {
  const response = await steamPicture(game.steamAppId ?? "", game.name);
  if (!response) return null;
  const input = Buffer.from(await response.arrayBuffer());
  const encoded = await sharp(input, { limitInputPixels: 16000000 })
    .resize(300, 450, { fit: "cover" })
    .webp({ quality: 78 })
    .toBuffer();
  return "data:image/webp;base64," + encoded.toString("base64");
}

export async function repairMissing(cafe: string, station: string, games: ArtCheck[]) {
  const previous = await loadRepairs(cafe, station);
  const images = new Map(Object.entries(previous?.images ?? {}));
  const missing = games.filter((g) => !g.cover && !images.has(g.name.toLowerCase()));
  if (!missing.length) return;
  // Limit work per report. Retry other missing titles on subsequent scans.
  const offset = (Math.floor(Date.now() / 120000) * 6) % missing.length;
  const batch = missing.slice(offset).concat(missing.slice(0, offset)).slice(0, 6);
  const results = await Promise.allSettled(batch.map(repairPicture));
  let changed = false;
  for (const [i, result] of results.entries()) {
    if (result.status !== "fulfilled" || !result.value) continue;
    const name = batch[i].name.toLowerCase();
    images.set(name, result.value);
    if (Buffer.byteLength(JSON.stringify(Object.fromEntries(images))) > 2000000) {
      images.delete(name);
      continue;
    }
    changed = true;
  }
  if (!changed) return;
  const payload: CoverRepairs = { version: randomUUID(), images: Object.fromEntries(images) };
  const { error } = await store().upload(file(cafe, station), JSON.stringify(payload), {
    contentType: "application/json",
    upsert: true,
    cacheControl: "0",
  });
  if (error) throw error;
}
