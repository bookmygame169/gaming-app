import type { HelperConfig } from "./config.ts";
import type { StationReport } from "./controller.ts";
import { log } from "./log.ts";

export const HELPER_VERSION = "ps5-helper 0.1.0";

/**
 * POST /api/stations/heartbeat, as the PC agent does: every 30 seconds per
 * station and at once on lock/unlock. Each PS5 station has its own token.
 */
export async function sendHeartbeat(config: HelperConfig, report: StationReport): Promise<void> {
  const entry = config.consoles.find((c) => c.stationName === report.stationName);
  if (!entry) return;

  try {
    const response = await fetch(entry.heartbeatUrl, {
      method: "POST",
      // A redirect to another host would drop the token header; refuse it instead.
      redirect: "manual",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${entry.heartbeatToken}`,
      },
      body: JSON.stringify({
        cafeId: config.cafeId,
        stationName: report.stationName,
        status: report.status,
        sessionId: report.sessionId,
        version: HELPER_VERSION,
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) {
      const text = await response.text().catch(() => "");
      log.warn(`[${report.stationName}] Heartbeat refused (${response.status}): ${text.slice(0, 200)}`);
    }
  } catch (err) {
    log.warn(`[${report.stationName}] Heartbeat failed: ${(err as Error).message}`);
  }
}

/**
 * POST /api/stations/end-session: the customer has finished (the PS5 was left
 * in rest mode). Settles a member's plan for the minutes actually played and
 * completes the booking, as the PC lock app's End session button does.
 * Throws if the website did not accept it.
 */
export async function sendEndSession(config: HelperConfig, stationName: string): Promise<void> {
  const entry = config.consoles.find((c) => c.stationName === stationName);
  if (!entry) return;

  const url = new URL("/api/stations/end-session", entry.heartbeatUrl).toString();
  const response = await fetch(url, {
    method: "POST",
    redirect: "manual",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${entry.heartbeatToken}`,
    },
    body: JSON.stringify({ cafeId: config.cafeId, stationName }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) {
    const text = await response.text().catch(() => "");
    throw new Error(`refused (${response.status}): ${text.slice(0, 200)}`);
  }
  const body = (await response.json().catch(() => ({}))) as { settled?: boolean; hoursUsed?: number };
  log.info(
    `[${stationName}] Session ended on the website` +
      (body.settled ? ` (plan: ${body.hoursUsed ?? 0}h used).` : ".")
  );
}
