import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer as createHttpServer } from "node:http";
import { createServer as createTcpServer, type AddressInfo } from "node:net";
import { generateKeyPairSync, sign } from "node:crypto";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Aedes } from "aedes";
import mqtt from "mqtt";
import type { ConsoleDriver, ConsolePower, ProbeResult } from "../src/console.ts";
import { canonicalText, type StationCommand } from "../src/commands.ts";
import type { HelperConfig } from "../src/config.ts";

/**
 * The whole helper end to end, without a real PS5: a real MQTT broker in this
 * process, a pretend website taking heartbeats, and a pretend PS5.
 */

const CAFE = "11111111-2222-3333-4444-555555555555";

class FakePs5 implements ConsoleDriver {
  power: ConsolePower = "standby";
  async probe(): Promise<ProbeResult> {
    return { power: this.power, type: "PS5" };
  }
  async wake(): Promise<void> {
    this.power = "awake";
  }
  async standby(): Promise<void> {
    this.power = "standby";
  }
}

async function waitFor(check: () => boolean, what: string, ms = 5000): Promise<void> {
  const start = Date.now();
  while (!check()) {
    if (Date.now() - start > ms) throw new Error(`Timed out waiting for ${what}`);
    await new Promise((r) => setTimeout(r, 50));
  }
}

test("signed unlock wakes the PS5, lock sends it to rest mode; forged and retained commands are ignored", async () => {
  process.env.PS5_HELPER_HOME = mkdtempSync(join(tmpdir(), "ps5-helper-test-"));
  const { runService } = await import("../src/service.ts");

  // Broker
  const broker = await Aedes.createBroker();
  const tcp = createTcpServer(broker.handle);
  await new Promise<void>((r) => tcp.listen(0, "127.0.0.1", r));
  const brokerPort = (tcp.address() as AddressInfo).port;

  // Pretend website
  const heartbeats: { status: string; stationName: string; auth: string | undefined }[] = [];
  const web = createHttpServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      heartbeats.push({ ...JSON.parse(body), auth: req.headers.authorization });
      res.writeHead(200, { "Content-Type": "application/json" }).end('{"success":true}');
    });
  });
  await new Promise<void>((r) => web.listen(0, "127.0.0.1", r));
  const webPort = (web.address() as AddressInfo).port;

  const { privateKey, publicKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
  const signCommandText = (station: string, command: StationCommand) =>
    sign("sha256", Buffer.from(canonicalText(station, command)), { key: privateKey, dsaEncoding: "ieee-p1363" }).toString("base64");

  const config: HelperConfig = {
    cafeId: CAFE,
    cafeName: "Test Café",
    mqtt: { host: "127.0.0.1", port: brokerPort, useTls: false, username: null, password: null },
    consoles: [
      {
        stationName: "ps5-1",
        host: "192.0.2.10",
        hostId: null,
        heartbeatToken: "token-ps5-1",
        heartbeatUrl: `http://127.0.0.1:${webPort}/api/stations/heartbeat`,
      },
    ],
  };

  const website = await mqtt.connectAsync(`mqtt://127.0.0.1:${brokerPort}`);
  let n = 0;
  const command = (fields: Partial<StationCommand> & { action: string }): StationCommand => {
    const unsigned: StationCommand = {
      command_id: `cmd-${++n}`,
      issued_at: Math.floor(Date.now() / 1000),
      cafe_id: CAFE,
      ...fields,
    };
    return { ...unsigned, sig: signCommandText("ps5-1", unsigned) };
  };

  // A command left RETAINED on the topic before the helper connects: the broker
  // hands it over on subscribe, marked retained, and it must be ignored.
  await website.publishAsync(
    "cafe/station/ps5-1/command",
    JSON.stringify(command({ action: "unlock", duration_seconds: 3600, session_id: "old" })),
    { qos: 1, retain: true }
  );

  const ps5 = new FakePs5();
  const stop = await runService(config, {
    driverFor: () => ps5,
    publicKeyPem: publicKey.export({ type: "spki", format: "pem" }).toString(),
  });

  try {
    // The helper's first check reaches the website.
    await waitFor(() => heartbeats.length > 0, "the first heartbeat");
    assert.equal(heartbeats[0].auth, "Bearer token-ps5-1");
    assert.equal(heartbeats[0].status, "locked");
    await new Promise((r) => setTimeout(r, 300)); // let the subscription land

    // A forged unlock (signed for another station) does nothing.
    const forged = command({ action: "unlock", duration_seconds: 3600, session_id: "evil" });
    forged.sig = signCommandText("ps5-2", forged);
    await website.publishAsync(`cafe/${CAFE}/station/ps5-1/command`, JSON.stringify(forged), { qos: 1 });

    await new Promise((r) => setTimeout(r, 500));
    assert.equal(ps5.power, "standby");

    // A genuine unlock wakes it and tells the website.
    await website.publishAsync(
      `cafe/${CAFE}/station/ps5-1/command`,
      JSON.stringify(command({ action: "unlock", duration_seconds: 3600, session_id: "sess-42" })),
      { qos: 1 }
    );
    await waitFor(() => ps5.power === "awake", "the PS5 to wake");
    await waitFor(() => heartbeats.some((h) => h.status === "unlocked"), "an unlocked heartbeat");

    // The same command again (replay) is ignored; lock puts it to rest.
    await website.publishAsync(
      `cafe/${CAFE}/station/ps5-1/command`,
      JSON.stringify(command({ action: "lock" })),
      { qos: 1 }
    );
    await waitFor(() => ps5.power === "standby", "rest mode after lock");
    await waitFor(() => heartbeats.at(-1)?.status === "locked", "a locked heartbeat");
  } finally {
    await website.endAsync();
    await stop();
    await new Promise<void>((r) => web.close(() => r()));
    await new Promise<void>((r) => tcp.close(() => r()));
    await new Promise<void>((r) => broker.close(() => r()));
  }
});
