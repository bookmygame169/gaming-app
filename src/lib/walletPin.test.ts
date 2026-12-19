import { describe, expect, it } from "vitest";
import { checkWalletPin, hashPin, isValidPin, pinMatches } from "./walletPin";

type Row = { pin_hash: string; failed_attempts: number; locked_until: string | null };

/** Just enough of the Supabase client for one wallet_pins row. */
function fakeSupabase(initial: Row | null = null) {
  const state = { row: initial };
  const chain = (result: () => unknown) => {
    const c: Record<string, unknown> = {};
    c.eq = () => c;
    c.maybeSingle = async () => result();
    c.then = (resolve: (v: unknown) => void) => resolve(result());
    return c;
  };
  const client = {
    from: () => ({
      select: () => chain(() => ({ data: state.row, error: null })),
      insert: async (values: { pin_hash: string }) => {
        state.row = { pin_hash: values.pin_hash, failed_attempts: 0, locked_until: null };
        return { error: null };
      },
      update: (values: Partial<Row>) =>
        chain(() => {
          if (state.row) state.row = { ...state.row, ...values };
          return { error: null };
        }),
    }),
  };
  return { client: client as never, state };
}

describe("wallet PIN", () => {
  it("accepts only four digits", () => {
    expect(isValidPin("1234")).toBe(true);
    expect(isValidPin("123")).toBe(false);
    expect(isValidPin("12a4")).toBe(false);
    expect(isValidPin(1234)).toBe(false);
  });

  it("hashes with a salt and matches only the right PIN", async () => {
    const a = await hashPin("4321");
    const b = await hashPin("4321");
    expect(a).not.toBe(b);
    expect(a).not.toContain("4321");
    expect(await pinMatches("4321", a)).toBe(true);
    expect(await pinMatches("4322", a)).toBe(false);
  });

  it("asks a customer without a PIN to set one, then sets it", async () => {
    const { client, state } = fakeSupabase();
    expect(await checkWalletPin(client, "c", "9999999999", {})).toMatchObject({ ok: false, status: 428, pin: "create" });
    expect(await checkWalletPin(client, "c", "9999999999", { newPin: "2580" })).toEqual({ ok: true });
    expect(await pinMatches("2580", state.row!.pin_hash)).toBe(true);
  });

  it("asks for the PIN, refuses a wrong one and locks after five", async () => {
    const { client, state } = fakeSupabase({ pin_hash: await hashPin("2580"), failed_attempts: 0, locked_until: null });
    const now = new Date("2026-12-15T10:00:00Z");
    expect(await checkWalletPin(client, "c", "p", {}, now)).toMatchObject({ status: 428, pin: "enter" });
    // A new PIN sent where one exists does not replace it.
    expect(await checkWalletPin(client, "c", "p", { newPin: "1111" }, now)).toMatchObject({ status: 428, pin: "enter" });
    for (let i = 1; i <= 4; i++) {
      expect(await checkWalletPin(client, "c", "p", { pin: "0000" }, now)).toMatchObject({ status: 403, error: expect.stringContaining(`${5 - i}`) });
    }
    expect(await checkWalletPin(client, "c", "p", { pin: "0000" }, now)).toMatchObject({ status: 423, pin: "locked" });
    // Even the right PIN waits out the lock.
    expect(await checkWalletPin(client, "c", "p", { pin: "2580" }, new Date(now.getTime() + 60_000))).toMatchObject({ status: 423 });
    expect(await checkWalletPin(client, "c", "p", { pin: "2580" }, new Date(now.getTime() + 16 * 60_000))).toEqual({ ok: true });
    expect(state.row).toMatchObject({ failed_attempts: 0, locked_until: null });
  });
});
