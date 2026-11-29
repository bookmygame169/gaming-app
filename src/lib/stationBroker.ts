/**
 * Where the PCs should connect for their commands, as the PCs need it.
 *
 * One place, read by both enrolment and the agents' own periodic check, so
 * that moving to another MQTT broker is a change to the Vercel settings and a
 * redeploy - not a visit to every PC. Until 2026-11 the broker was written into
 * each PC once, at enrolment, and a broker shutting down would have meant
 * reinstalling every machine.
 */

export type StationBrokerSettings = {
  host: string;
  port: number;
  useTls: boolean;
  username: string;
  password: string;
};

/**
 * Splits MQTT_BROKER_URL into the parts the agent's config needs.
 *
 * The website stores one URL because its MQTT library takes one; the agent takes
 * host, port and a TLS flag separately. Converting here keeps that difference
 * out of the agent.
 */
export function parseBrokerUrl(
  url: string
): { host: string; port: number; useTls: boolean } | null {
  try {
    const parsed = new URL(url);
    const useTls = parsed.protocol === "mqtts:" || parsed.protocol === "wss:";
    const port = parsed.port ? Number(parsed.port) : useTls ? 8883 : 1883;

    if (!parsed.hostname || !Number.isFinite(port)) {
      return null;
    }

    return { host: parsed.hostname, port, useTls };
  } catch {
    return null;
  }
}

/**
 * The broker and the PCs' own login, or why there is none.
 *
 * The same broker the website publishes to (MQTT_BROKER_URL), with the PCs'
 * login rather than the website's.
 */
export function stationBrokerSettings(
  env: NodeJS.ProcessEnv = process.env
):
  | { ok: true; settings: StationBrokerSettings }
  | { ok: false; problem: string } {
  const url = env.MQTT_BROKER_URL?.trim();
  if (!url) {
    return { ok: false, problem: "MQTT_BROKER_URL is not set" };
  }

  const broker = parseBrokerUrl(url);
  if (!broker) {
    return { ok: false, problem: "MQTT_BROKER_URL is not a valid URL" };
  }

  const username = env.MQTT_STATION_USERNAME?.trim();
  const password = env.MQTT_STATION_PASSWORD?.trim();

  if (!username || !password) {
    return {
      ok: false,
      problem:
        "MQTT_STATION_USERNAME / MQTT_STATION_PASSWORD are not set. The PCs need a " +
        "broker login of their own rather than the website's.",
    };
  }

  return { ok: true, settings: { ...broker, username, password } };
}
