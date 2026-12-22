import { describe, expect, it } from "vitest";
import type { CafeGame } from "@/lib/gamePricing";
import { getAvailableStationsForConsole } from "@/lib/ownerStationAssignments";
import { changeLine, chargedPrices, indiaClock, linePrice, longestDuration, planLength, sessionEnd, sessionProblem, type BillLine } from "./billing";

const gta: CafeGame = { id: "g", name: "GTA 6", consoleType: "ps5", halfHourPrice: 200, hourPrice: 300, perPlayer: true };
const line: BillLine = { id: "1", console: "ps5", quantity: 1, duration: 60, station: "ps5-01", game: "GTA 6" };

describe("a session bill", () => {
  it("drops a game or machine that no longer fits the line", () => {
    expect(changeLine(line, { duration: 90 }, [gta])).toMatchObject({ duration: 90, station: "ps5-01", game: "GTA 6" });
    expect(changeLine(line, { quantity: 2 }, [gta])).toMatchObject({ station: undefined, game: "GTA 6" });
    expect(changeLine(line, { console: "pc" }, [gta])).toMatchObject({ station: undefined, game: undefined });
  });

  it("charges the game's price when there is one, the console's otherwise", () => {
    expect(linePrice({ ...line, quantity: 2, duration: 90 }, [gta], () => 100)).toBe(1000);
    expect(linePrice({ ...line, game: undefined }, [gta], () => 100)).toBe(100);
  });

  it("ends with its longest line, past midnight too", () => {
    const lines = [line, { ...line, id: "2", duration: 150 }];
    expect(longestDuration(lines)).toBe(150);
    expect(sessionEnd("22:00", lines)).toBe("12:30 am");
    expect(sessionEnd("", lines)).toBe("—");
    expect(sessionEnd("22:00", [])).toBe("—");
  });

  it("says what is missing", () => {
    const bill = { advance: false, name: "Asha", phone: "", date: "2026-12-22", today: "2026-12-22", startTime: "10:00", lines: [line], charge: 300, snackTotal: 80 };
    expect(sessionProblem(bill)).toBeNull();
    expect(sessionProblem({ ...bill, lines: [] })).toContain("at least one console");
    expect(sessionProblem({ ...bill, advance: true })).toContain("phone");
    expect(sessionProblem({ ...bill, advance: true, phone: "9", date: "2026-12-21" })).toContain("past");
    expect(sessionProblem({ ...bill, charge: 80 })).toContain("more than the snacks");
    expect(sessionProblem({ ...bill, charge: 0, snackTotal: 0 })).toBeNull();
  });

  it("puts a discount on the consoles, never on the snacks", () => {
    const lines = [{ ...line, price: 300 }, { ...line, id: "2", price: 60 }];
    expect(chargedPrices(lines, 440, 80)).toEqual([300, 60]);
    expect(chargedPrices(lines, 400, 80)).toEqual([267, 53]);
    expect(chargedPrices(lines, 0, 0)).toEqual([0, 0]);
  });
});

it("offers every machine that is on, priced or not", () => {
  const priced = [
    { station_name: "pc-02", station_type: "pc", station_number: 2, is_active: true },
    { station_name: "pc-03", station_type: "pc", station_number: 3, is_active: false },
  ];
  expect(getAvailableStationsForConsole({ pc_count: 4 }, priced, "pc").sort()).toEqual(["pc-01", "pc-02", "pc-04"]);
});

it("writes India's time for a time box", () => {
  expect(indiaClock(new Date("2026-12-22T18:35:00Z"))).toBe("00:05");
});

it("names a plan's length", () => {
  expect(planLength({ plan_type: "hourly_package", hours: 20 })).toBe("20h");
  expect(planLength({ plan_type: "hourly_package", hours: null })).toBe("Unlimited");
  expect(planLength({ plan_type: "day_pass", hours: null })).toBe("Day pass");
});
