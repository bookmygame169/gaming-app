import { hostname } from "node:os";
import mqtt from "mqtt";
import { paths, readJsonOr, writePrivateJson, type HelperConfig } from "./config.ts";
import { PlayactorConsole, type ConsoleDriver } from "./console.ts";
import { ReplayGuard, parseCommand, signatureProblem } from "./commands.ts";
import { StationController, type SessionState, type StationReport } from "./controller.ts";
import { sendEndSession, sendHeartbeat } from "./heartbeat.ts";
import { log } from "./log.ts";

const TICK_MS = 5_000;
const HEARTBEAT_MS = 30_000;

type SavedSessions = Record<string, SessionState>;

export function commandTopics(cafeId: string, stationName: string): string[] {
  return [`cafe/station/${stationName}/command`, `cafe/${cafeId}/station/${stationName}/command`];
}

/** Which station a command topic is for, or null if it is not one of ours. */
export function stationFromTopic(topic: string): string | null {
  const match = topic.match(/^cafe\/(?:[^/]+\/)?station\/([^/]+)\/command$/);
  return match ? match[1] : null;
}

export type ServiceOptions = {
  driverFor?: (host: string) => ConsoleDriver;
  /** Tests only: verify against a test key. In use, always the website's built-in key. */
  publicKeyPem?: string;
};

/**
 * The long-running helper: one MQTT connection for every PS5 this PC looks
 * after, one controller per PS5, a guard tick every 5 seconds and a heartbeat
 * every 30.
 */
export async function runService(config: HelperConfig, options: ServiceOptions = {}): Promise<() => Promise<void>> {
  if (config.consoles.length === 0) {
    throw new Error("No PS5 is set up yet. Run `enroll` first.");
  }

  const driverFor = options.driverFor ?? ((host: string) => new PlayactorConsole(host, paths.credentials()));
  const saved = readJsonOr<SavedSessions>(paths.state(), {});

  const persistSession = (stationName: string, session: SessionState | null) => {
    const current = readJsonOr<SavedSessions>(paths.state(), {});
    if (session) current[stationName] = session;
    else delete current[stationName];
    writePrivateJson(paths.state(), current);
  };

  const scheme = config.mqtt.useTls ? "mqtts" : "mqtt";
  const client = mqtt.connect(`${scheme}://${config.mqtt.host}:${config.mqtt.port}`, {
    clientId: `ps5-helper-${config.cafeId}-${hostname()}`.slice(0, 120),
    username: config.mqtt.username ?? undefined,
    password: config.mqtt.password ?? undefined,
    clean: true,
    reconnectPeriod: 5_000,
    connectTimeout: 15_000,
  });

  const publishStatus = (report: StationReport) => {
    if (!client.connected) return;
    client.publish(
      `cafe/station/${report.stationName}/status`,
      JSON.stringify({
        station_id: report.stationName,
        status: report.status,
        session_id: report.sessionId,
        timestamp: new Date().toISOString(),
      }),
      { qos: 1, retain: false }
    );
  };

  const controllers = new Map<string, StationController>();
  const guards = new Map<string, ReplayGuard>();

  for (const entry of config.consoles) {
    const controller = new StationController({
      stationName: entry.stationName,
      driver: driverFor(entry.host),
      initialSession: saved[entry.stationName] ?? null,
      persist: (session) => persistSession(entry.stationName, session),
      report: (report) => {
        publishStatus(report);
        void sendHeartbeat(config, report);
      },
      endSessionOnServer: () => sendEndSession(config, entry.stationName),
    });
    controllers.set(entry.stationName, controller);
    guards.set(entry.stationName, new ReplayGuard());
  }

  const topics = config.consoles.flatMap((c) => commandTopics(config.cafeId, c.stationName));

  client.on("connect", () => {
    client.subscribe(topics, { qos: 1 }, (err) => {
      if (err) log.error(`Subscribe failed: ${err.message}`);
      else log.info(`Connected to the broker; listening for ${config.consoles.map((c) => c.stationName).join(", ")}.`);
    });
  });
  client.on("reconnect", () => log.info("Reconnecting to the broker..."));
  client.on("error", (err) => log.warn(`Broker error: ${err.message}`));

  client.on("message", (topic, payload, packet) => {
    const stationName = stationFromTopic(topic);
    const controller = stationName ? controllers.get(stationName) : undefined;
    if (!stationName || !controller) return;

    const text = payload.toString("utf8");
    if (packet.retain) {
      log.warn(`[${stationName}] Ignoring a RETAINED command; nothing should be retained on a command topic.`);
      return;
    }
    const command = parseCommand(text);
    if (!command) {
      log.warn(`[${stationName}] Ignoring an unreadable command.`);
      return;
    }
    const badSignature = signatureProblem(command, stationName, config.cafeId, options.publicKeyPem);
    if (badSignature) {
      log.warn(`[${stationName}] Ignoring a '${command.action}' command: ${badSignature}.`);
      return;
    }
    const replay = guards.get(stationName)!.problem(command);
    if (replay) {
      log.warn(`[${stationName}] Ignoring a '${command.action}' command: ${replay}.`);
      return;
    }
    void controller.handle(command).catch((err) => log.error(`[${stationName}] ${(err as Error).message}`));
  });

  const tickTimer = setInterval(() => {
    for (const controller of controllers.values()) {
      void controller.tick().catch((err) => log.error(`[${controller.stationName}] ${(err as Error).message}`));
    }
  }, TICK_MS);

  const heartbeatTimer = setInterval(() => {
    for (const controller of controllers.values()) {
      if (controller.shouldHeartbeat()) void sendHeartbeat(config, controller.status);
    }
  }, HEARTBEAT_MS);

  // First check straight away rather than after the first interval.
  for (const controller of controllers.values()) {
    void controller.tick().then(() => {
      if (controller.shouldHeartbeat()) void sendHeartbeat(config, controller.status);
    });
  }

  log.info(`PS5 helper running for ${config.cafeName ?? config.cafeId}.`);

  return async () => {
    clearInterval(tickTimer);
    clearInterval(heartbeatTimer);
    await client.endAsync();
  };
}
