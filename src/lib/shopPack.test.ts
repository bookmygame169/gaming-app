import { describe, expect, it, vi } from "vitest";
import { checkoutPack } from "./shopPack";

const packs = [{ label: "2 hours", minutes: 120, price: 110 }];

describe("shop time pack checkout", () => {
  it("uses the server duration, only charges the pack portion and preserves the request key", async () => {
    const api = vi.fn().mockResolvedValue({ packs, walletBalance: 209 });
    await checkoutPack(api, "2 HOURS", 110, 209, "pack-key");
    expect(api).toHaveBeenLastCalledWith("buy", { minutes: 120, expectedTotal: 110, requestId: "pack-key" });
  });

  it.each([
    { packs, walletBalance: 208 },
    { packs, walletBalance: null },
    { packs: [], walletBalance: 340 },
    { packs: [{ ...packs[0], price: 120 }], walletBalance: 340 },
  ])("stops before spending for an invalid cart %o", async (options) => {
    const api = vi.fn().mockResolvedValue(options);
    await expect(checkoutPack(api, "2 hours", 110, 209, "pack-key")).rejects.toThrow();
    expect(api).toHaveBeenCalledTimes(1);
  });
});
