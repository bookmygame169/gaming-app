import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { POST } from "./route";

const state = vi.hoisted(() => ({
  subs: { data: [] as unknown[], error: null as { message: string } | null },
  updates: [] as { table: string; values: Record<string, unknown> }[],
  tables: [] as string[],
}));

vi.mock("@/lib/stationAgentAuth", () => ({
  readStationIdentity: () => ({ cafeId: "cafe", stationName: "pc-01" }),
  requireStationToken: () => null,
  requireKnownStation: () => null,
}));
vi.mock("@/lib/supabaseAdmin", () => ({
  getSupabaseAdmin: () => ({
    from(table: string) {
      state.tables.push(table);
      let writing = false;
      const result = () => (table === "subscriptions" && !writing ? state.subs : { data: [], error: null });
      const query: Record<string, unknown> = {
        update(values: Record<string, unknown>) { writing = true; state.updates.push({ table, values }); return query; },
        insert: async () => ({ error: null }),
        then: (done: (value: unknown) => unknown) => Promise.resolve(result()).then(done),
      };
      for (const name of ["select", "eq", "or", "is", "lte", "contains", "order", "limit"]) query[name] = () => query;
      return query;
    },
  }),
}));

const end = (endedSecondsAgo?: number) =>
  POST(new NextRequest("http://localhost/", { method: "POST", body: JSON.stringify({ endedSecondsAgo }) }));

describe("ending a session the PC reports late", () => {
  beforeEach(() => {
    state.updates = [];
    state.tables = [];
    state.subs = { data: [], error: null };
  });

  it("charges the member to the real end, not until the PC came back", async () => {
    state.subs.data = [{ id: "s", hours_remaining: 5, timer_start_time: new Date(Date.now() - 10 * 3600_000).toISOString(), membership_plans: null }];
    await end(8 * 3600);
    expect(state.updates[0].values.timer_active).toBe(false);
    expect(state.updates[0].values.hours_remaining).toBeCloseTo(3, 2);
  });

  it("leaves the next customer's booking alone", async () => {
    expect((await end(600)).status).toBe(200);
    expect(state.tables).toEqual(["subscriptions"]);
    await end();
    expect(state.tables).toContain("booking_items");
  });

  it("does not answer OK when it could not read the timer, so the PC asks again", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    state.subs = { data: [], error: { message: "connection reset" } };
    expect((await end()).status).toBe(503);
  });
});
