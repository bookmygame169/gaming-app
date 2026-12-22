import { afterEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { runHousekeepingIfDue, runHousekeepingJobs } from "./housekeeping";

function fakeDatabase(failing?: string) {
  const rpc = vi.fn(async (job: string) => ({ error: job === failing ? { message: "broken" } : null }));
  return { rpc, client: { rpc } as unknown as SupabaseClient };
}

describe("housekeeping", () => {
  afterEach(() => vi.restoreAllMocks());

  it("carries on after one job fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { client } = fakeDatabase("a");
    expect(await runHousekeepingJobs(client, ["a", "b"])).toEqual([
      { job: "a", ok: false, detail: "broken" },
      { job: "b", ok: true },
    ]);
  });

  it("runs at most every six hours, without the job that is only safe at night", async () => {
    const { rpc, client } = fakeDatabase();
    const start = Date.now();
    await runHousekeepingIfDue(client, start);
    await runHousekeepingIfDue(client, start + 60_000);
    expect(rpc.mock.calls.map(([job]) => job)).toEqual(["check_subscription_expiry", "purge_expired_unlock_tokens"]);

    await runHousekeepingIfDue(client, start + 6 * 60 * 60 * 1000);
    expect(rpc).toHaveBeenCalledTimes(4);
  });
});
