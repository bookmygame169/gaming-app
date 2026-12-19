import type { TimeApi } from "@/app/kiosk/AddTimeSheet";
import type { TimePackOption } from "./kioskTime";

// Only the station time endpoint can quote and extend a running booking.
export async function checkoutPack(api: TimeApi, label: string, price: number, total: number, requestId: string) {
  const options = (await api("options")) as { packs: TimePackOption[]; walletBalance: number | null };
  const pack = options.packs.find((p) => p.label.toLowerCase() === label.trim().toLowerCase());
  if (!pack || pack.price !== price || price <= 0) {
    throw new Error("Time pack unavailable or price changed. Check Add Time for current prices.");
  }
  if (options.walletBalance === null || options.walletBalance < total) {
    throw new Error("Your wallet no longer covers this checkout.");
  }
  await api("buy", { minutes: pack.minutes, expectedTotal: pack.price, requestId });
}
