import { describe, expect, it } from "vitest";
import { fetchAllRows } from "./pagination";

function source(total: number, failAt?: number) {
  const calls: number[] = [];
  const build = () => ({
    range: (from: number, to: number) => {
      calls.push(from);
      if (failAt !== undefined && from === failAt) {
        return Promise.resolve({ data: null, error: { message: "boom" } });
      }
      const data = Array.from({ length: Math.max(0, Math.min(to, total - 1) - from + 1) }, (_, i) => from + i);
      return Promise.resolve({ data, error: null });
    },
  });
  return { build, calls };
}

describe("fetchAllRows", () => {
  it.each([0, 1, 999, 1000, 1001, 2500, 4000, 4001, 9000])("returns all %i rows in order", async (total) => {
    const { build } = source(total);
    const { rows, error, truncated } = await fetchAllRows(build);
    expect(error).toBeNull();
    expect(truncated).toBe(false);
    expect(rows).toEqual(Array.from({ length: total }, (_, i) => i));
  });

  it("asks for later pages together", async () => {
    const { build, calls } = source(4500);
    await fetchAllRows(build);
    expect(calls.slice(0, 5)).toEqual([0, 1000, 2000, 3000, 4000]);
  });

  it("reports an error with the rows read before it", async () => {
    const { build } = source(5000, 2000);
    const { rows, error } = await fetchAllRows(build);
    expect(error).toBe("boom");
    expect(rows).toHaveLength(2000);
  });

  it("stops at maxRows and says so", async () => {
    const { build } = source(10_000);
    const { rows, truncated } = await fetchAllRows(build, { maxRows: 2500 });
    expect(rows).toHaveLength(2500);
    expect(truncated).toBe(true);
  });
});
