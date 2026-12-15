import { describe, expect, it } from "vitest";
import { inMinutes, summariseFloor, type FloorPc } from "./floorStatus";

const pc = (over: Partial<FloorPc>): FloorPc => ({ station_name: "pc-01", status: "locked", online: true, ...over });

describe("summariseFloor", () => {
  it("counts in use, free and off, and lists the free ones in order", () => {
    const s = summariseFloor([
      pc({ station_name: "pc-10" }),
      pc({ station_name: "pc-2", display_name: "Window 2" }),
      pc({ station_name: "pc-3", status: "unlocked", seconds_left: 900 }),
      pc({ station_name: "pc-4", online: false }),
    ]);
    expect(s).toMatchObject({ total: 4, online: 3, inUse: 1, free: 2, offline: 1 });
    expect(s.freeNow).toEqual(["pc-10", "Window 2"]);
  });

  it("picks the soonest finish within the window, skipping open-ended sessions", () => {
    const s = summariseFloor([
      pc({ station_name: "a", status: "unlocked", seconds_left: 1500 }),
      pc({ station_name: "b", status: "unlocked", seconds_left: 300 }),
      pc({ station_name: "c", status: "unlocked", seconds_left: null }),
      pc({ station_name: "d", status: "unlocked", seconds_left: 5000 }),
    ]);
    expect(s.nextFree).toEqual({ name: "b", seconds: 300 });
    expect(summariseFloor([pc({ status: "unlocked", seconds_left: 5000 })]).nextFree).toBeNull();
  });

  it("words the wait", () => {
    expect(inMinutes(30)).toBe("in under a minute");
    expect(inMinutes(299)).toBe("in 5 min");
  });
});
