import { beforeEach, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { POST } from "./route";
import { release } from "@/lib/kioskHealth";

const mocks = vi.hoisted(() => ({
  send: vi.fn(),
  from: vi.fn(),
  booking: vi.fn(),
  reports: vi.fn(),
  auth: vi.fn(),
}));
vi.mock("@/lib/ownerAuth", () => ({
  requireOwnerContext: () => ({ context: { ownerId: "owner", supabase: { from: mocks.from } } }),
  requireOwnerCafeAccess: mocks.auth,
}));
vi.mock("@/lib/stationCommands", () => ({ sendStationCommands: mocks.send }));
vi.mock("@/lib/stationLiveSession", () => ({ findLiveBookingForStation: mocks.booking }));
vi.mock("@/lib/kioskReports", () => ({ readReports: mocks.reports }));
vi.mock("@/lib/agentVersion", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/agentVersion")>()),
  fetchLatestAgentVersion: async () => "1.1.131",
}));

const station = { status: "locked", session_id: "", agent_version: "1.1.128", last_seen_at: "" };
const post = () =>
  POST(
    new NextRequest("https://example.org/api/owner/stations/update", {
      method: "POST",
      body: JSON.stringify({ cafeId: "test", stationName: "PC-02", force: true }),
    }),
  );
let blockedTable = "";
beforeEach(() => {
  vi.resetAllMocks();
  Object.assign(station, {
    status: "locked",
    session_id: "",
    agent_version: "1.1.128",
    last_seen_at: new Date().toISOString(),
  });
  blockedTable = "";
  mocks.reports.mockResolvedValue([]);
  mocks.from.mockImplementation((name: string) => ({
    select() {
      return this;
    },
    eq() {
      return this;
    },
    gte() {
      return this;
    },
    maybeSingle: async () => ({ data: station }),
    limit: async () => ({ data: blockedTable === name ? [{}] : [] }),
    insert: async () => ({}),
  }));
});
it("targets only the requested PC", async () => {
  expect((await post()).status).toBe(200);
  expect(mocks.send).toHaveBeenCalledOnce();
  const [targets, command, options] = mocks.send.mock.calls[0];
  expect([targets, command(), options]).toEqual([["pc-02"], { action: "restart" }, { cafeId: "test" }]);
});
it.each([
  { status: "unlocked" },
  { session_id: "active" },
  { last_seen_at: "invalid" },
  { last_seen_at: new Date(0).toISOString() },
])("blocks unsafe heartbeats %j", async (change) => {
  Object.assign(station, change);
  expect((await post()).status).toBe(409);
  expect(mocks.send).not.toHaveBeenCalled();
});
it.each(["subscriptions", "station_play_requests", "station_unlock_log"])("blocks pending %s", async (name) => {
  blockedTable = name;
  expect((await post()).status).toBe(409);
  expect(mocks.send).not.toHaveBeenCalled();
});
it("checks access and refuses an active booking", async () => {
  mocks.auth.mockResolvedValueOnce(new Response(null, { status: 403 }));
  expect((await post()).status).toBe(403);
  mocks.booking.mockResolvedValue({});
  expect((await post()).status).toBe(409);
  expect(mocks.send).not.toHaveBeenCalled();
});
it("accepts stale web screens but skips a fully current kiosk", async () => {
  station.agent_version = "1.1.131";
  mocks.reports.mockResolvedValueOnce(
    ["lock", "menu"].map((screen) => ({ release, screen, checkedAt: Date.now() })),
  );
  expect((await post()).status).toBe(409);
  expect((await post()).status).toBe(200);
  expect(mocks.send).toHaveBeenCalledOnce();
});
