import { test } from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync } from "node:crypto";
import { readFileSync } from "node:fs";
import { ReplayGuard, parseCommand, signatureProblem, type StationCommand } from "../src/commands.ts";
import { commandTopics, stationFromTopic } from "../src/service.ts";
import type { KeyObject } from "node:crypto";

// The website's own signing code: the helper must accept exactly what it
// produces. Loaded by path so this package's type check stays self-contained.
const websiteSigning = new URL("../../src/lib/stationCommandSigning.ts", import.meta.url).href;
const { signCommand } = (await import(websiteSigning)) as {
  signCommand: (station: string, command: object, key: KeyObject) => string;
};

const CAFE = "11111111-2222-3333-4444-555555555555";
const { privateKey, publicKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
const publicPem = publicKey.export({ type: "spki", format: "pem" }).toString();

function signed(station: string, command: Omit<StationCommand, "sig">): StationCommand {
  const sig = signCommand(station, command, privateKey);
  return { ...command, sig };
}

const unlock = (overrides: Partial<StationCommand> = {}): Omit<StationCommand, "sig"> => ({
  action: "unlock",
  duration_seconds: 3600,
  session_id: "sess-1",
  command_id: "cmd-1",
  issued_at: Math.floor(Date.now() / 1000),
  cafe_id: CAFE,
  ...overrides,
});

test("accepts a command signed the way the website signs it", () => {
  const command = signed("ps5-1", unlock());
  assert.equal(signatureProblem(command, "ps5-1", CAFE, publicPem), null);
});

test("refuses a command meant for another station", () => {
  const command = signed("ps5-2", unlock());
  assert.match(signatureProblem(command, "ps5-1", CAFE, publicPem) ?? "", /does not match/);
});

test("refuses a command with a changed duration", () => {
  const command = { ...signed("ps5-1", unlock()), duration_seconds: 99999 };
  assert.match(signatureProblem(command, "ps5-1", CAFE, publicPem) ?? "", /does not match/);
});

test("refuses another café's command and unsigned commands", () => {
  const other = signed("ps5-1", unlock({ cafe_id: "someone-else" }));
  assert.match(signatureProblem(other, "ps5-1", CAFE, publicPem) ?? "", /not this one/);
  assert.match(signatureProblem(unlock() as StationCommand, "ps5-1", CAFE, publicPem) ?? "", /not signed/);
});

test("refuses a real-key check for a test-key signature (the built-in key is the website's)", () => {
  const command = signed("ps5-1", unlock());
  assert.notEqual(signatureProblem(command, "ps5-1", CAFE), null);
});

test("uses the same public key as the PC agent", () => {
  const cs = readFileSync(new URL("../../pc-lock-agent/PcLockAgent/CommandSignature.cs", import.meta.url), "utf8");
  const ts = readFileSync(new URL("../src/commands.ts", import.meta.url), "utf8");
  const keyLines = (text: string) => [...text.matchAll(/"([A-Za-z0-9+/=]{40,})\\n"/g)].map((m) => m[1]).join("");
  assert.ok(keyLines(cs).length > 80);
  assert.equal(keyLines(ts), keyLines(cs));
});

test("parses commands and rejects malformed ones", () => {
  assert.equal(parseCommand("not json"), null);
  assert.equal(parseCommand(JSON.stringify({ duration_seconds: 5 })), null);
  assert.equal(parseCommand(JSON.stringify({ action: "unlock", duration_seconds: 90.5 })), null);
  assert.equal(parseCommand(JSON.stringify({ action: "lock" }))?.action, "lock");
});

test("replay guard refuses repeats and old commands", () => {
  const now = Date.now();
  const guard = new ReplayGuard(() => now);
  const fresh = unlock({ issued_at: Math.floor(now / 1000) }) as StationCommand;
  assert.equal(guard.problem(fresh), null);
  assert.match(guard.problem(fresh) ?? "", /already/);
  const old = unlock({ command_id: "cmd-old", issued_at: Math.floor(now / 1000) - 600 }) as StationCommand;
  assert.match(guard.problem(old) ?? "", /minutes ago/);
});

test("command topics match what the website publishes", () => {
  assert.deepEqual(commandTopics(CAFE, "ps5-1"), ["cafe/station/ps5-1/command", `cafe/${CAFE}/station/ps5-1/command`]);
  assert.equal(stationFromTopic("cafe/station/ps5-1/command"), "ps5-1");
  assert.equal(stationFromTopic(`cafe/${CAFE}/station/ps5-2/command`), "ps5-2");
  assert.equal(stationFromTopic("cafe/station/ps5-1/status"), null);
});
