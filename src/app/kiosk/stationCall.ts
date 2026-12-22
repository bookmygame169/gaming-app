import type { KioskHello } from "@/lib/kioskBridge";

/** Calls one of the website's routes for this PC, signed with the PC's own token. */
export function callStation(hello: KioskHello, route: string, body: Record<string, unknown> = {}): Promise<Response> {
  return fetch(`/api/stations/${route}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${hello.token}` },
    body: JSON.stringify({ ...body, cafeId: hello.cafeId, stationName: hello.stationName }),
    cache: "no-store",
  });
}
