import { describe, expect, it } from "vitest";
import { cleanDisplayName, cleanPcReport, guestSessionId, guestStartedAt, normalizeMac, pickWakeHelpers, planPcAction, type PcState } from "./pcActions";

const pc = (over: Partial<PcState> = {}): PcState => ({
  stationName: "pc-01",
  online: true,
  status: "locked",
  sessionId: null,
  macAddress: null,
  ...over,
});

describe("planPcAction", () => {
  it("reboots and shuts down only a locked PC that is on", () => {
    expect(planPcAction("reboot", pc())).toEqual({ ok: true, command: { action: "reboot" } });
    expect(planPcAction("shutdown", pc())).toEqual({ ok: true, command: { action: "shutdown" } });
    expect(planPcAction("reboot", pc({ status: "unlocked", sessionId: "b1" })).ok).toBe(false);
    expect(planPcAction("shutdown", pc({ online: false })).ok).toBe(false);
  });

  it("changes time only on a session staff started by hand", () => {
    const manual = pc({ status: "unlocked", sessionId: "manual-abc-1" });
    expect(planPcAction("add_time", manual, { minutes: 15 })).toEqual({
      ok: true,
      command: { action: "add_time", duration_seconds: 900, session_id: "manual-abc-1" },
    });
    expect(planPcAction("remove_time", manual, { minutes: 5 })).toEqual({
      ok: true,
      command: { action: "remove_time", duration_seconds: 300, session_id: "manual-abc-1" },
    });

    const booked = planPcAction("add_time", pc({ status: "unlocked", sessionId: "booking-1" }), { minutes: 15 });
    expect(booked.ok).toBe(false);
    expect(!booked.ok && booked.error).toMatch(/Billing/);

    expect(planPcAction("add_time", pc(), { minutes: 15 }).ok).toBe(false);
    expect(planPcAction("add_time", manual, { minutes: 0 }).ok).toBe(false);
    expect(planPcAction("add_time", manual, { minutes: 999 }).ok).toBe(false);
  });

  it("wakes only a PC that is off and has told us its address", () => {
    expect(planPcAction("wake", pc({ online: false, macAddress: "aa-bb-cc-dd-ee-ff" }))).toEqual({
      ok: true,
      command: { action: "wake", session_id: "AA:BB:CC:DD:EE:FF" },
    });
    expect(planPcAction("wake", pc({ online: false })).ok).toBe(false);
    expect(planPcAction("wake", pc({ macAddress: "aa-bb-cc-dd-ee-ff" })).ok).toBe(false);
  });

  it("scans only a PC that is on", () => {
    expect(planPcAction("scan_apps", pc()).ok).toBe(true);
    expect(planPcAction("scan_apps", pc({ online: false })).ok).toBe(false);
  });

  it("sends nothing for rename, remove and restore", () => {
    expect(planPcAction("rename", pc())).toEqual({ ok: true, command: null });
    expect(planPcAction("remove", pc({ online: false }))).toEqual({ ok: true, command: null });
  });
});

describe("normalizeMac", () => {
  it("accepts the usual spellings and refuses the rest", () => {
    expect(normalizeMac("aa:bb:cc:dd:ee:ff")).toBe("AA:BB:CC:DD:EE:FF");
    expect(normalizeMac("AABB.CCDD.EEFF")).toBe("AA:BB:CC:DD:EE:FF");
    expect(normalizeMac("00:00:00:00:00:00")).toBeNull();
    expect(normalizeMac("FF-FF-FF-FF-FF-FF")).toBeNull();
    expect(normalizeMac("12:34")).toBeNull();
    expect(normalizeMac(null)).toBeNull();
  });
});

describe("pickWakeHelpers", () => {
  it("prefers idle PCs that are on, never the target, at most two", () => {
    const helpers = pickWakeHelpers("pc-01", [
      pc({ stationName: "pc-01", online: false }),
      pc({ stationName: "pc-02", status: "unlocked" }),
      pc({ stationName: "pc-03" }),
      pc({ stationName: "pc-04", online: false }),
      pc({ stationName: "pc-05" }),
    ]);
    expect(helpers).toEqual(["pc-03", "pc-05"]);
    expect(pickWakeHelpers("pc-01", [pc({ stationName: "pc-01" })])).toEqual([]);
  });
});

describe("cleanDisplayName", () => {
  it("tidies spaces, drops control characters and clears when empty", () => {
    expect(cleanDisplayName("  Window   seat 1 ")).toBe("Window seat 1");
    expect(cleanDisplayName("a\u0007b")).toBe("ab");
    expect(cleanDisplayName("   ")).toBeNull();
    expect(cleanDisplayName("x".repeat(50))).toHaveLength(32);
  });
});

describe("benchmark, logout and guest", () => {
  it("benchmarks and signs out only a locked PC that is on", () => {
    expect(planPcAction("benchmark", pc())).toEqual({ ok: true, command: { action: "benchmark" } });
    expect(planPcAction("logout", pc())).toEqual({ ok: true, command: { action: "logout" } });
    expect(planPcAction("logout", pc({ status: "unlocked", sessionId: "x" })).ok).toBe(false);
    expect(planPcAction("benchmark", pc({ online: false })).ok).toBe(false);
  });

  it("starts a guest session with no end on a free PC", () => {
    expect(planPcAction("guest", pc(), { sessionId: "guest-abcd1234-1797000000000" })).toEqual({
      ok: true,
      command: { action: "unlock", duration_seconds: 43200, session_id: "guest-abcd1234-1797000000000", open_ended: true },
    });
    expect(planPcAction("guest", pc({ status: "unlocked", sessionId: "x" })).ok).toBe(false);
  });

  it("reads a guest session's start from its id", () => {
    const id = guestSessionId("abcd1234ffff", 1797000000000);
    expect(id).toBe("guest-abcd1234-1797000000000");
    expect(guestStartedAt(id)).toBe(1797000000000);
    expect(guestStartedAt("manual-abcd-1797000000000")).toBeNull();
    expect(guestStartedAt(null)).toBeNull();
  });
});

describe("cleanPcReport", () => {
  it("keeps the known fields, bounds strings and drops the rest", () => {
    const out = cleanPcReport({
      specs: { cpu: "Ryzen 5 5600", gpu: "RTX 3060", ramGb: 16, cpuScore: "1234", evil: "x", drives: [{ name: "C:", freeGb: 120, totalGb: 500 }] },
      launcherAccounts: [{ launcher: "Steam", account: "cafe_pc_02", name: "Café 2", current: true, password: "nope" }],
      downloads: [{ launcher: "Steam", appId: "730", name: "Counter-Strike 2", downloadedMb: 500, totalMb: 2000 }],
    });
    expect(out.specs).toMatchObject({ cpu: "Ryzen 5 5600", gpu: "RTX 3060", ramGb: 16, cpuScore: 1234 });
    expect(out.specs).not.toHaveProperty("evil");
    expect(out.launcher_accounts).toEqual([{ launcher: "Steam", account: "cafe_pc_02", name: "Café 2", current: true }]);
    expect(out.downloads).toEqual([{ launcher: "Steam", appId: "730", name: "Counter-Strike 2", downloadedMb: 500, totalMb: 2000 }]);
    expect(cleanPcReport({ specs: { cpu: "x".repeat(500) } }).specs).toMatchObject({ cpu: "x".repeat(80) });
    expect(cleanPcReport({})).toEqual({});
  });
});
