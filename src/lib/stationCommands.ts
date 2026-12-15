import { randomUUID } from "crypto";
import mqtt from "mqtt";
import { loadSigningKey, signCommand, type SignableCommand } from "@/lib/stationCommandSigning";

/**
 * Sends lock/unlock commands to the station agents (the app running on each
 * gaming PC and PS5 station).
 *
 * All broker-specific code lives here so swapping provider or library later
 * touches nothing else.
 *
 * Note this only ever *publishes*. Receiving heartbeats needs a connection that
 * stays open, which a serverless deployment cannot hold — that will need a small
 * always-on listener alongside the broker.
 */

export type StationCommand =
  | {
      action: "unlock";
      duration_seconds: number;
      session_id: string;

      // An unlimited membership: the seconds above are a backstop against
      // somebody walking out, not time the customer is spending. A station
      // told this shows no countdown and gives no time warnings, because
      // there is no time to run out of.
      open_ended?: boolean;
    }
  | { action: "lock" }
  | { action: "warn"; remaining_seconds: number }

  // Asked for so a PC picks up a new version of the lock: the updater runs at
  // startup and refuses to replace a running agent, so a machine signed in all
  // day never gives it the chance. The agent decides for itself whether obeying
  // is safe - it is the only thing that knows for certain whether somebody is
  // playing.
  | { action: "restart" }

  // PC management from the dashboard. The agent refuses the power ones while
  // a customer is playing: it is the only part that knows for certain.
  | { action: "reboot" }
  | { action: "shutdown" }

  // Moves the running session's end by this many seconds. Only for sessions
  // staff started by hand: a booked session's length is the booking's, and
  // changes there go through billing so the bill grows with it.
  | { action: "add_time"; duration_seconds: number; session_id: string }
  | { action: "remove_time"; duration_seconds: number; session_id: string }

  // Looks for installed games now, rather than at the next idle moment.
  | { action: "scan_apps" }

  // Only on a locked PC (the agent checks too): a two-second CPU test with the
  // PC's specs, and signing Windows out for a clean desktop.
  | { action: "benchmark" }
  | { action: "logout" }

  // Sent to a PC that is on, asking it to wake another on the same network.
  // The target's network card address rides in session_id because that field
  // is signed: nobody can redirect the packet without breaking the signature.
  | { action: "wake"; session_id: string };

export type SendStationCommandOptions = {
  cafeId?: string | null;
};

const CONNECT_TIMEOUT_MS = 8000;
const PUBLISH_ATTEMPTS = 3;

async function sleep(ms: number): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

function getBrokerUrl(): string {
  const url = process.env.MQTT_BROKER_URL;
  if (!url) {
    throw new Error(
      "MQTT_BROKER_URL is not set. Add it to .env.local, e.g. mqtt://127.0.0.1:1883"
    );
  }
  return url;
}

/**
 * Rounds the second counts to whole numbers.
 *
 * The agent reads them as integers, and a duration worked out from fractional
 * minutes (90.5 * 60) used to make it throw the whole command away. It is also
 * what gets signed, so both sides have to agree on exactly one number.
 */
function wholeSeconds(command: StationCommand): StationCommand {
  if (command.action === "unlock") {
    return { ...command, duration_seconds: Math.round(command.duration_seconds) };
  }
  if (command.action === "add_time" || command.action === "remove_time") {
    return { ...command, duration_seconds: Math.round(command.duration_seconds) };
  }
  if (command.action === "warn") {
    return { ...command, remaining_seconds: Math.round(command.remaining_seconds) };
  }
  return command;
}

export function stationCommandTopics(stationName: string, cafeId?: string | null): string[] {
  const legacy = `cafe/station/${stationName}/command`;
  if (!cafeId) return [legacy];
  return [legacy, `cafe/${cafeId}/station/${stationName}/command`];
}

/**
 * Publishes one command to each station, then closes the connection.
 *
 * Connecting per request rather than holding a shared client: serverless
 * functions are frozen between invocations, so a long-lived client would be
 * silently dead by the time the next request arrived.
 */
export async function sendStationCommands(
  stationNames: string[],
  buildCommand: (stationName: string) => StationCommand,
  options: SendStationCommandOptions = {}
): Promise<void> {
  if (stationNames.length === 0) {
    return;
  }

  const issuedAt = Math.floor(Date.now() / 1000);

  // Every command is signed, so a PC can tell the website from anybody else
  // holding a broker password. See stationCommandSigning.ts for why.
  //
  // A missing key sends the command unsigned rather than failing: agents older
  // than signing still obey it, which keeps a café running while the key is
  // being set up. Agents that check signatures will refuse it, so this is
  // logged loudly - it is a misconfiguration, not a supported mode.
  const signingKey = loadSigningKey();
  if (!signingKey) {
    console.error(
      "STATION_COMMAND_SIGNING_KEY is not set. Station commands are going out UNSIGNED, " +
        "and PCs on the current lock app will ignore them."
    );
  }

  const publishes = stationNames.flatMap((stationName) => {
    const command: SignableCommand = {
      ...wholeSeconds(buildCommand(stationName)),
      command_id: randomUUID(),
      issued_at: issuedAt,
      cafe_id: options.cafeId || undefined,
    };

    const payload = JSON.stringify({
      ...command,
      sig: signingKey ? signCommand(stationName, command, signingKey) : undefined,
    });

    return stationCommandTopics(stationName, options.cafeId).map((topic) => ({
      topic,
      payload,
    }));
  });

  let lastError: unknown;

  for (let attempt = 1; attempt <= PUBLISH_ATTEMPTS; attempt += 1) {
    const client = await mqtt.connectAsync(getBrokerUrl(), {
      username: process.env.MQTT_USERNAME || undefined,
      password: process.env.MQTT_PASSWORD || undefined,
      connectTimeout: CONNECT_TIMEOUT_MS,
      clientId: `bookmygame-web-${randomUUID()}`,
      clean: true,
    }).catch((error: unknown) => {
      lastError = error;
      return null;
    });

    if (!client) {
      if (attempt < PUBLISH_ATTEMPTS) await sleep(400 * attempt);
      continue;
    }

    try {
      await Promise.all(
        publishes.map(({ topic, payload }) =>
          client.publishAsync(topic, payload, { qos: 1, retain: false })
        )
      );
      return;
    } catch (error) {
      lastError = error;
      if (attempt < PUBLISH_ATTEMPTS) await sleep(400 * attempt);
    } finally {
      await client.endAsync().catch(() => undefined);
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error("Could not publish station commands.");
}
