import { beforeEach, it, expect, vi } from "vitest";
import sharp from "sharp";
import { loadRepairs, repairMissing } from "./kioskCoverRepair";
import { buildTiles } from "./kioskLibrary";

const mock = vi.hoisted(() => ({ lookup: vi.fn(), upload: vi.fn(), download: vi.fn() }));
vi.mock("./kioskSteamArt", () => ({ steamPicture: mock.lookup }));
vi.mock("./supabaseAdmin", () => ({ getSupabaseAdmin: () => ({ storage: { from: () => mock } }) }));
const game = { name: "The Blood of Dawnwalker", steamAppId: "3751260", icon: "native" as const, cover: false };
const tile = { ...game, id: "a", category: "game", plays: 0 };
beforeEach(() => {
  vi.resetAllMocks();
  mock.download.mockResolvedValue({ data: null, error: { statusCode: "404" } });
  mock.upload.mockResolvedValue({ error: null });
});
it("stores only valid covers and keeps existing and native artwork ahead of the repair", async () => {
  const jpg = await sharp({ create: { width: 300, height: 450, channels: 3, background: "blue" } })
    .jpeg()
    .toBuffer();
  mock.lookup
    .mockResolvedValueOnce(new Response(new Uint8Array(jpg)))
    .mockResolvedValueOnce(new Response("broken"));
  await repairMissing("cafe", "pc-02", [
    game,
    { ...game, name: "Bad file" },
    { ...game, name: "OK", cover: true },
  ]);
  expect(mock.lookup).toHaveBeenCalledTimes(2);
  expect(mock.lookup).toHaveBeenCalledWith("3751260", game.name);
  const [file, payload] = mock.upload.mock.calls[0];
  mock.download.mockResolvedValue({ data: new Blob([payload]) });
  const saved = await loadRepairs("cafe", "pc-02");
  expect(mock.download).toHaveBeenLastCalledWith(file);
  const repairs = saved!.images;
  expect(Object.keys(repairs)).toEqual([game.name.toLowerCase()]);
  const recovered = repairs[game.name.toLowerCase()];
  expect(recovered).toMatch(/^data:image\/webp;base64,/);
  const media = { type: "media" as const, repairs, icons: {}, covers: {} };
  expect(buildTiles([tile], media, {})[0].cover).toBe(recovered);
  expect(buildTiles([tile], null, repairs)[0].cover).toBe(recovered);
  expect(
    buildTiles(
      [tile],
      { ...media, covers: { [game.name]: "native" } },
      { [game.name.toLowerCase()]: "owner" },
    )[0].covers?.slice(0, 3),
  ).toEqual(["owner", "native", recovered]);
  await repairMissing("cafe", "pc-02", [game]);
  expect(mock.upload).toHaveBeenCalledTimes(1);
  await loadRepairs("other", "pc-02");
  expect(mock.download).not.toHaveBeenLastCalledWith(file);
});
it("never overwrites the saved art on a storage outage", async () => {
  mock.download.mockResolvedValue({ data: null, error: { statusCode: "503" } });
  await expect(repairMissing("cafe", "pc-02", [game])).rejects.toBeTruthy();
  expect(mock.upload).not.toHaveBeenCalled();
});
