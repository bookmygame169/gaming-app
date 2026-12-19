import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { POST as enroll } from "./route";

// One fake table store, enough for the queries this route makes.
const db: {
  enrollment: Record<string, unknown> | null;
  seenAt: string | null;
  pcCount: number;
  updates: { table: string; values: Record<string, unknown> }[];
} = { enrollment: null, seenAt: null, pcCount: 5, updates: [] };

vi.mock("@/lib/stationBroker", () => ({
  stationBrokerSettings: () => ({ ok: true, settings: { host: "b", port: 8883, useTls: true, username: "u", password: "p" } }),
}));
vi.mock("@/lib/stationAgentAuth", () => ({ ownStationToken: (cafe: string, station: string) => `${cafe}:${station}` }));
vi.mock("@/lib/supabaseAdmin", () => ({
  getSupabaseAdmin: () => ({
    from(table: string) {
      const q = {
        select: () => q,
        eq: () => q,
        is: () => q,
        order: () => ({ data: [] }),
        update(values: Record<string, unknown>) {
          db.updates.push({ table, values });
          return q;
        },
        maybeSingle: () => ({
          data:
            table === "station_enrollments"
              ? db.updates.some((u) => u.table === table) ? { id: "e1" } : db.enrollment
              : table === "station_status"
                ? db.seenAt ? { last_seen_at: db.seenAt } : null
                : table === "cafes"
                  ? { pc_count: db.pcCount, name: "Café" }
                  : null,
        }),
      };
      return q;
    },
  }),
}));

const call = (body: Record<string, unknown>) =>
  enroll(new NextRequest("http://localhost/api/stations/enroll", { method: "POST", body: JSON.stringify(body) }));
const cafeCode = { id: "e1", cafe_id: "cafe", station_name: "*", expires_at: "2999-01-01", redeemed_at: null };

describe("enrolling with a café-wide code", () => {
  beforeEach(() => {
    db.enrollment = { ...cafeCode };
    db.seenAt = null;
    db.pcCount = 5;
    db.updates = [];
  });

  it("makes the PC the station its number names, and leaves the code usable", async () => {
    const res = await call({ code: "abcd-2345", pcNumber: 3 });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.stationId).toBe("pc-03");
    expect(body.heartbeat.token).toBe("cafe:pc-03");
    expect(db.updates.find((u) => u.table === "station_enrollments")).toBeUndefined();
    expect(db.updates.find((u) => u.table === "cafes")).toBeUndefined();
  });

  it("raises the café's PC count for a new PC so it shows in Stations", async () => {
    const res = await call({ code: "ABCD-2345", pcNumber: 7 });
    expect(res.status).toBe(200);
    expect(db.updates.find((u) => u.table === "cafes")?.values).toEqual({ pc_count: 7 });
  });

  it("asks for a number when none is given", async () => {
    const res = await call({ code: "ABCD-2345" });
    expect(res.status).toBe(400);
  });

  it("refuses a number another running PC already has", async () => {
    db.seenAt = new Date().toISOString();
    const res = await call({ code: "ABCD-2345", pcNumber: 3 });
    expect(res.status).toBe(409);
    expect((await res.json()).error).toMatch(/already running/);
  });

  it("still uses up a code made for one station", async () => {
    db.enrollment = { ...cafeCode, station_name: "pc-02" };
    const res = await call({ code: "ABCD-2345", pcNumber: 9 });
    expect((await res.json()).stationId).toBe("pc-02");
    expect(db.updates.find((u) => u.table === "station_enrollments")?.values).toMatchObject({ redeemed_machine: null });
  });
});
