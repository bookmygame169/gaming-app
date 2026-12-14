import { describe, expect, it } from "vitest";
import { cleanDisplayName, normalizeMac, pickWakeHelpers, planPcAction, type PcState } from "./pcActions";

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
