import { describe, expect, it } from "vitest";
import { pcStationName } from "./stationEnrollment";

describe("pcStationName", () => {
  it("pads the PC number into a station name", () => {
    expect(pcStationName(5)).toBe("pc-05");
    expect(pcStationName("12")).toBe("pc-12");
  });
  it("refuses anything but 1 to 99", () => {
    for (const bad of [0, 100, 2.5, -1, "", "five", null, undefined]) expect(pcStationName(bad)).toBeNull();
  });
});
