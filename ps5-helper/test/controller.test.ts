import { test } from "node:test";
import assert from "node:assert/strict";
import type { ConsoleDriver, ConsolePower, ProbeResult } from "../src/console.ts";
import { REST_ENDS_SESSION_MS, STANDBY_RETRY_MS, StationController, type SessionState, type StationReport } from "../src/controller.ts";

/** A pretend PS5: wake/standby change its power, and it can be "unplugged". */
class FakePs5 implements ConsoleDriver {
  power: ConsolePower = "standby";
  wakes = 0;
  standbys = 0;
  failStandby = false;
  async probe(): Promise<ProbeResult> {
    return { power: this.power, hostId: "04F778A005B6", type: "PS5" };
  }
  async wake(): Promise<void> {
    this.wakes++;
    if (this.power !== "unreachable") this.power = "awake";
  }
  async standby(): Promise<void> {
    this.standbys++;
    if (this.failStandby) throw new Error("connection refused");
    if (this.power !== "unreachable") this.power = "standby";
  }
}

function setup(initialSession: SessionState | null = null) {
  let now = 1_000_000;
  const ps5 = new FakePs5();
  const reports: StationReport[] = [];
  const persisted: (SessionState | null)[] = [];
  const ended = { count: 0 };
  const controller = new StationController({
    stationName: "ps5-1",
    driver: ps5,
    now: () => now,
    report: (r) => reports.push(r),
    persist: (s) => persisted.push(s),
    initialSession,
    endSessionOnServer: async () => {
      ended.count++;
    },
  });
  return {
    ps5,
    controller,
    reports,
    persisted,
    ended,
    advance: (ms: number) => {
      now += ms;
    },
    now: () => now,
  };
}

test("an unpaid PS5 that wakes up is put back to rest mode", async () => {
  const t = setup();
  t.ps5.power = "awake"; // someone pressed the PS button
  await t.controller.tick();
  assert.equal(t.ps5.standbys, 1);
  assert.equal(t.ps5.power, "standby");
});

test("unlock wakes the PS5, reports unlocked, and leaves it alone during the session", async () => {
  const t = setup();
  await t.controller.handle({ action: "unlock", duration_seconds: 3600, session_id: "s1" });
  assert.equal(t.ps5.wakes, 1);
  assert.equal(t.ps5.power, "awake");
  assert.deepEqual(t.reports.at(-1), { stationName: "ps5-1", status: "unlocked", sessionId: "s1" });
  assert.equal(t.persisted.at(-1)?.sessionId, "s1");

  t.advance(30 * 60_000);
  await t.controller.tick();
  assert.equal(t.ps5.standbys, 0);
  assert.equal(t.controller.secondsLeft, 30 * 60);
});

test("when the paid time is up the PS5 goes to rest mode and the station locks", async () => {
  const t = setup();
  await t.controller.handle({ action: "unlock", duration_seconds: 60, session_id: "s1" });
  t.advance(61_000);
  await t.controller.tick();
  assert.equal(t.ps5.power, "standby");
  assert.deepEqual(t.reports.at(-1), { stationName: "ps5-1", status: "locked", sessionId: null });
  assert.equal(t.persisted.at(-1), null);
});

test("lock from the website ends the session at once", async () => {
  const t = setup();
  await t.controller.handle({ action: "unlock", duration_seconds: 3600, session_id: "s1" });
  await t.controller.handle({ action: "lock" });
  assert.equal(t.ps5.power, "standby");
  assert.equal(t.controller.status.status, "locked");
});

test("a failed rest mode is retried, but not every tick", async () => {
  const t = setup();
  t.ps5.power = "awake";
  t.ps5.failStandby = true;
  await t.controller.tick();
  assert.equal(t.ps5.standbys, 1);
  t.advance(5_000);
  await t.controller.tick();
  assert.equal(t.ps5.standbys, 1, "should wait before retrying");
  t.advance(STANDBY_RETRY_MS);
  t.ps5.failStandby = false;
  await t.controller.tick();
  assert.equal(t.ps5.standbys, 2);
  assert.equal(t.ps5.power, "standby");
});

test("a lost first wake is retried shortly after the session starts", async () => {
  const t = setup();
  t.ps5.wake = async () => {
    t.ps5.wakes++; // the PS5 ignores it (still going to sleep from the last session)
  };
  await t.controller.handle({ action: "unlock", duration_seconds: 3600, session_id: "s1" });
  assert.equal(t.ps5.wakes, 1);
  t.advance(31_000);
  await t.controller.tick();
  assert.equal(t.ps5.wakes, 2);
  // Long after the start, rest mode mid-session is the customer's choice: no more wakes.
  t.advance(5 * 60_000);
  await t.controller.tick();
  assert.equal(t.ps5.wakes, 2);
});

test("an unplugged PS5 stops heartbeating so the dashboard shows it offline", async () => {
  const t = setup();
  t.ps5.power = "unreachable";
  await t.controller.tick();
  assert.equal(t.controller.shouldHeartbeat(), false);
  t.ps5.power = "standby";
  await t.controller.tick();
  assert.equal(t.controller.shouldHeartbeat(), true);
});

test("a session saved before a restart carries on; an expired one is dropped", async () => {
  const live = setup({ sessionId: "s9", endsAt: 1_000_000 + 600_000, openEnded: false });
  assert.equal(live.controller.status.status, "unlocked");
  live.ps5.power = "awake";
  await live.controller.tick();
  assert.equal(live.ps5.standbys, 0, "a paying customer's PS5 must not be put to sleep by a restart");

  const expired = setup({ sessionId: "s8", endsAt: 1_000_000 - 1, openEnded: false });
  assert.equal(expired.controller.status.status, "locked");
  assert.equal(expired.persisted.at(-1), null);
});

test("warn, restart and zero-length unlocks change nothing", async () => {
  const t = setup();
  await t.controller.handle({ action: "warn", remaining_seconds: 300 });
  await t.controller.handle({ action: "restart" });
  await t.controller.handle({ action: "unlock", duration_seconds: 0 });
  assert.equal(t.ps5.wakes, 0);
  assert.equal(t.controller.status.status, "locked");
});

test("a PS5 left in rest mode mid-session ends the session (a PS5 has no End session button)", async () => {
  const t = setup();
  await t.controller.handle({ action: "unlock", duration_seconds: 5 * 3600, session_id: "plan" });
  t.advance(5_000);
  await t.controller.tick(); // playing
  t.ps5.power = "standby"; // customer puts it to rest
  t.advance(5 * 60_000);
  await t.controller.tick(); // rest mode noticed
  assert.equal(t.controller.status.status, "unlocked");
  t.advance(REST_ENDS_SESSION_MS);
  await t.controller.tick();
  assert.equal(t.ended.count, 1, "the website is told so a member only pays for time played");
  assert.equal(t.controller.status.status, "locked");
});

test("a short rest (console restart) does not end the session", async () => {
  const t = setup();
  await t.controller.handle({ action: "unlock", duration_seconds: 3600, session_id: "s1" });
  await t.controller.tick();
  t.ps5.power = "standby";
  t.advance(10_000);
  await t.controller.tick();
  t.advance(60_000);
  t.ps5.power = "awake";
  await t.controller.tick();
  t.ps5.power = "standby";
  t.advance(10_000);
  await t.controller.tick();
  t.advance(REST_ENDS_SESSION_MS - 20_000);
  await t.controller.tick();
  assert.equal(t.ended.count, 0);
  assert.equal(t.controller.status.status, "unlocked");
});

test("a PS5 that never woke up is not treated as finished", async () => {
  const t = setup();
  t.ps5.wake = async () => {
    t.ps5.wakes++; // ignored
  };
  await t.controller.handle({ action: "unlock", duration_seconds: 3600, session_id: "s1" });
  for (let i = 0; i < 20; i++) {
    t.advance(30_000);
    await t.controller.tick();
  }
  assert.equal(t.ended.count, 0, "paid time must not be ended because the wake failed");
  assert.equal(t.controller.status.status, "unlocked");
});
