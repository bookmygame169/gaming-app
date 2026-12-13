#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import { hostname } from "node:os";
import { parseArgs } from "node:util";
import { loadConfig, paths, saveConfig, type ConsoleEntry, type HelperConfig } from "./config.ts";
import { PlayactorConsole, playactorCliPath } from "./console.ts";
import { logToFile, log } from "./log.ts";
import { runService } from "./service.ts";
import { HELPER_VERSION } from "./heartbeat.ts";

const DEFAULT_SERVER = "https://www.bookmygame.co.in";

const HELP = `BookMyGame PS5 helper (${HELPER_VERSION})

Keeps each PS5 in rest mode until the website starts a paid session, wakes it
for the session, and puts it back to rest mode when the time is up.

Setup, once per PS5 (on the helper PC, same network as the PS5):
  enroll --code <SETUP-CODE> --ip <PS5 IP>   Link the PS5 to its station on the website
                                             (setup code from Owner dashboard → Stations → ⌘)
  pair --station <ps5-1>                     Pair with the PS5 (PSN sign-in + 8-digit code
                                             from PS5 Settings → System → Remote Play → Link Device)

Everyday:
  run                                        Start the helper (normally started by Windows at boot)
  status                                     Show each PS5: awake, rest mode or not answering
  wake --station <ps5-1>                     Wake a PS5 by hand (testing)
  standby --station <ps5-1>                  Put a PS5 in rest mode by hand (testing)
  remove --station <ps5-1>                   Stop looking after a PS5

Options: --server <url> (default ${DEFAULT_SERVER}) for enroll.
Files are kept in: ${paths.config().replace(/config\.json$/, "")}
`;

function fail(message: string): never {
  console.error(`\n${message}\n`);
  process.exit(1);
}

function requireConfig(): HelperConfig {
  const config = loadConfig();
  if (!config || config.consoles.length === 0) fail("No PS5 is set up yet. Run `enroll` first.");
  return config;
}

function findConsole(config: HelperConfig, station: string | undefined): ConsoleEntry {
  if (!station) fail("Say which PS5 with --station, e.g. --station ps5-1");
  const entry = config.consoles.find((c) => c.stationName === station.trim().toLowerCase());
  if (!entry) fail(`No PS5 called '${station}' is set up here. Set up: ${config.consoles.map((c) => c.stationName).join(", ")}`);
  return entry;
}

async function enroll(code: string | undefined, ip: string | undefined, server: string): Promise<void> {
  if (!code) fail("The setup code is missing: --code <SETUP-CODE>");
  if (!ip) fail("The PS5's IP address is missing: --ip <address> (PS5 Settings → Network → Connection Status)");

  console.log(`Looking for a PS5 at ${ip}...`);
  const probe = await new PlayactorConsole(ip, paths.credentials()).probe();
  if (probe.power === "unreachable") {
    fail(
      `Nothing answered at ${ip}. Check the address, that this PC is on the same network as the PS5, ` +
        `and that the PS5 is on or in rest mode with "Enable turning on PS5 from network" switched on.`
    );
  }
  if (probe.type && probe.type !== "PS5") fail(`The console at ${ip} is a ${probe.type}, not a PS5.`);
  console.log(`Found ${probe.name ?? "a PS5"} (${probe.power === "awake" ? "on" : "rest mode"}).`);

  const origin = new URL(server).origin;
  const response = await fetch(`${origin}/api/stations/enroll`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code: code.trim().toUpperCase(), machineName: `${hostname()} (PS5 helper)` }),
  });
  const body = (await response.json().catch(() => ({}))) as {
    error?: string;
    stationId?: string;
    cafeName?: string | null;
    mqtt?: HelperConfig["mqtt"];
    heartbeat?: { url: string; token: string; cafeId: string } | null;
  };
  if (!response.ok || !body.stationId || !body.mqtt || !body.heartbeat) {
    fail(body.error || `The website refused the code (${response.status}).`);
  }

  const existing = loadConfig();
  if (existing && existing.cafeId !== body.heartbeat.cafeId) {
    fail("That code is for a different café than the PS5s already set up on this PC.");
  }

  const entry: ConsoleEntry = {
    stationName: body.stationId,
    host: ip,
    hostId: probe.hostId ?? null,
    heartbeatToken: body.heartbeat.token,
    heartbeatUrl: body.heartbeat.url,
  };
  const config: HelperConfig = {
    cafeId: body.heartbeat.cafeId,
    cafeName: body.cafeName ?? existing?.cafeName ?? null,
    mqtt: body.mqtt,
    consoles: [...(existing?.consoles ?? []).filter((c) => c.stationName !== entry.stationName), entry],
  };
  saveConfig(config);

  console.log(`\nLinked ${ip} to station ${entry.stationName} at ${config.cafeName ?? "your café"}.`);
  console.log(`Next: pair with it so the helper can wake it and put it to sleep:\n  pair --station ${entry.stationName}\n`);
}

function pair(station: string | undefined): void {
  const config = requireConfig();
  const entry = findConsole(config, station);

  console.log(`
Pairing with ${entry.stationName} at ${entry.host}.

1. The PS5 must be ON (not in rest mode) for pairing.
2. You will be asked to sign in to a PlayStation Network account in the browser,
   then to paste back the address the browser ends on. Any PSN account works;
   a café account is best.
3. Then you will be asked for an 8-digit code. On the PS5 go to
   Settings → System → Remote Play → Link Device, and type the code shown.
`);

  const result = spawnSync(
    process.execPath,
    [playactorCliPath(), "login", "--ip", entry.host, "--ps5", "--credentials", paths.credentials(), "--force-auth"],
    { stdio: "inherit" }
  );
  if (result.status !== 0) fail("Pairing did not finish. Run `pair` again to retry.");
  console.log(`\nPaired. Check it with: status   then start the helper with: run\n`);
}

async function status(): Promise<void> {
  const config = requireConfig();
  console.log(`${config.cafeName ?? config.cafeId}\n`);
  for (const entry of config.consoles) {
    const probe = await new PlayactorConsole(entry.host, paths.credentials()).probe();
    const label =
      probe.power === "awake" ? "ON" : probe.power === "standby" ? "rest mode" : "NOT ANSWERING";
    const swapped = entry.hostId && probe.hostId && entry.hostId !== probe.hostId ? "  ⚠ a different PS5 answered at this address" : "";
    console.log(`  ${entry.stationName.padEnd(10)} ${entry.host.padEnd(16)} ${label}${swapped}`);
  }
  console.log("");
}

async function manual(station: string | undefined, action: "wake" | "standby"): Promise<void> {
  const config = requireConfig();
  const entry = findConsole(config, station);
  const driver = new PlayactorConsole(entry.host, paths.credentials());
  try {
    if (action === "wake") await driver.wake();
    else await driver.standby();
    console.log(action === "wake" ? `Sent wake to ${entry.stationName}.` : `${entry.stationName} is going to rest mode.`);
    console.log("Note: while the helper is running it will put an unpaid PS5 back to rest mode within seconds.");
  } catch (err) {
    fail(`${action} failed: ${(err as Error).message}. Has this PS5 been paired? (pair --station ${entry.stationName})`);
  }
}

function remove(station: string | undefined): void {
  const config = requireConfig();
  const entry = findConsole(config, station);
  saveConfig({ ...config, consoles: config.consoles.filter((c) => c !== entry) });
  console.log(`${entry.stationName} removed from this helper. Restart the helper for it to take effect.`);
}

async function main(): Promise<void> {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: {
      code: { type: "string" },
      ip: { type: "string" },
      station: { type: "string" },
      server: { type: "string", default: DEFAULT_SERVER },
      help: { type: "boolean", short: "h" },
    },
  });
  const command = positionals[0];

  switch (command) {
    case "enroll":
      return enroll(values.code, values.ip, values.server!);
    case "pair":
      return pair(values.station);
    case "status":
      return status();
    case "wake":
    case "standby":
      return manual(values.station, command);
    case "remove":
      return remove(values.station);
    case "run": {
      logToFile(paths.log());
      const stop = await runService(requireConfig());
      const shutdown = () => {
        log.info("Stopping.");
        void stop().finally(() => process.exit(0));
      };
      process.on("SIGINT", shutdown);
      process.on("SIGTERM", shutdown);
      return;
    }
    default:
      console.log(HELP);
      if (command && !values.help) process.exit(1);
  }
}

main().catch((err) => fail((err as Error).message));
