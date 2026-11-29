import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import {
  cafeStationToken,
  ownStationToken,
  requireStationToken,
} from "@/lib/stationAgentAuth";

const MASTER = "test-master-secret";

function withToken(token: string): NextRequest {
  return new NextRequest("https://www.example.test/api/stations/heartbeat", {
    headers: { authorization: `Bearer ${token}` },
  });
}

describe("requireStationToken", () => {
  beforeEach(() => {
    process.env.STATION_HEARTBEAT_TOKEN = MASTER;
    delete process.env.STATION_REQUIRE_OWN_TOKEN;
  });

  afterEach(() => {
    delete process.env.STATION_HEARTBEAT_TOKEN;
    delete process.env.STATION_REQUIRE_OWN_TOKEN;
  });

  it("accepts a station's own token for that station", () => {
    const token = ownStationToken("cafe-a", "pc-01")!;
    expect(requireStationToken(withToken(token), "cafe-a", "pc-01")).toBeNull();
  });

  it("treats the station name case-insensitively, as bookings store it lower case", () => {
    const token = ownStationToken("cafe-a", "PC-01")!;
    expect(requireStationToken(withToken(token), "cafe-a", "pc-01")).toBeNull();
  });

  it("refuses a station's token when it names another station", () => {
    const token = ownStationToken("cafe-a", "pc-01")!;
    expect(requireStationToken(withToken(token), "cafe-a", "pc-02")?.status).toBe(401);
  });

  it("refuses a station's token when it names another café", () => {
    const token = ownStationToken("cafe-a", "pc-01")!;
    expect(requireStationToken(withToken(token), "cafe-b", "pc-01")?.status).toBe(401);
  });

  it("still accepts the older shared tokens until they are switched off", () => {
    expect(requireStationToken(withToken(MASTER), "cafe-a", "pc-02")).toBeNull();
    expect(
      requireStationToken(withToken(cafeStationToken("cafe-a")!), "cafe-a", "pc-02")
    ).toBeNull();
  });

  it("refuses the shared tokens once STATION_REQUIRE_OWN_TOKEN is on", () => {
    process.env.STATION_REQUIRE_OWN_TOKEN = "true";

    expect(requireStationToken(withToken(MASTER), "cafe-a", "pc-02")?.status).toBe(401);
    expect(
      requireStationToken(withToken(cafeStationToken("cafe-a")!), "cafe-a", "pc-02")?.status
    ).toBe(401);

    const own = ownStationToken("cafe-a", "pc-02")!;
    expect(requireStationToken(withToken(own), "cafe-a", "pc-02")).toBeNull();
  });

  it("does not let a station token stand in for the café-wide one", () => {
    expect(ownStationToken("cafe-a", "pc-01")).not.toBe(cafeStationToken("cafe-a"));
  });

  it("refuses everything when the server has no master secret", () => {
    const token = ownStationToken("cafe-a", "pc-01")!;
    delete process.env.STATION_HEARTBEAT_TOKEN;
    expect(requireStationToken(withToken(token), "cafe-a", "pc-01")?.status).toBe(503);
  });
});
