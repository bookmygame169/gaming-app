import { describe, expect, it } from "vitest";
import { getDayPassEndAt } from "./dayPass";
import { toCsv } from "./downloadCsv";
import { getIndiaDateDaysAgo, getIndiaDateString } from "./indiaTime";
import { distributeWholeRupees, toWholeCount, toWholeRupees } from "./rupees";
import { getEndTime } from "./timeUtils";

describe("India dates", () => {
  // 00:30 on 22 December in India is still 21 December in UTC.
  const justAfterMidnight = new Date("2026-12-21T19:00:00Z");

  it("counts days from India's date just after midnight", () => {
    expect(getIndiaDateString(justAfterMidnight)).toBe("2026-12-22");
    expect(getIndiaDateDaysAgo(0, justAfterMidnight)).toBe("2026-12-22");
    expect(getIndiaDateDaysAgo(1, justAfterMidnight)).toBe("2026-12-21");
    expect(getIndiaDateDaysAgo(-1, justAfterMidnight)).toBe("2026-12-23");
  });

  it("ends a day pass at 10 pm India time on the day it was sold", () => {
    expect(getDayPassEndAt(justAfterMidnight).toISOString()).toBe("2026-12-22T16:30:00.000Z");
  });

  it("wraps an end time past midnight", () => {
    expect(getEndTime("11:30 pm", 60)).toBe("12:30 am");
  });
});

describe("rupees", () => {
  it("reads anything unreadable as nothing", () => {
    expect([toWholeRupees("99.6"), toWholeRupees(-5), toWholeRupees("abc")]).toEqual([100, 0, 0]);
    expect(toWholeCount("2.9")).toBe(2);
  });

  it("splits a total so the parts always add up", () => {
    expect(distributeWholeRupees(100, [1, 1, 1])).toEqual([34, 33, 33]);
    expect(distributeWholeRupees(150, [100, 200])).toEqual([50, 100]);
    expect(distributeWholeRupees(7, [0, 0])).toEqual([4, 3]);
    expect(distributeWholeRupees(7, [])).toEqual([]);
  });
});

it("keeps commas, quotes and gaps intact in a CSV", () => {
  expect(toCsv([["Name", "Note"], ['A "B", C', null]])).toBe('"Name","Note"\n"A ""B"", C",""');
});
