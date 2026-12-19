import { afterEach, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { GET } from "./route";
import { buildTiles } from "@/lib/kioskLibrary";

const get = (query: string) => GET(new NextRequest("https://example.com/api/kiosk/cover?" + query));
afterEach(() => vi.unstubAllGlobals());

it.each([
  ["Chain Together", 2567870],
  ["ChainedTogether.exe - Shortcut (2)", 2567870],
  ["SilentHill2", 2124490],
  ["Silent Hill 2 Remake", 2124490],
])("resolves %s on PCs without local artwork", (name, id) => {
  const [tile] = buildTiles([{ name, id: "x", category: "game", plays: 0 }], null, {});
  expect(tile.cover).toBe(`/api/kiosk/cover?appId=${id}`);
  expect(tile.icon).toBe(tile.cover + "&kind=icon");
});

it("finds a new title, a hashed portrait and the community icon", async () => {
  const fetcher = vi.fn(async (url: string) => {
    if (url.includes("storesearch")) {
      expect(new URL(url).searchParams.get("term")).toBe("New Game 3");
      return Response.json({ items: [{ type: "app", name: "New Game 3", id: 444 }] });
    }
    if (url.includes("GetItems"))
      return Response.json({
        response: {
          store_items: [
            {
              assets: {
                asset_url_format: "steam/apps/444/${FILENAME}",
                library_capsule: "hash/art.jpg",
                community_icon: "a".repeat(40),
              },
            },
          ],
        },
      });
    return new Response(url, { headers: { "content-type": "image/jpeg" } });
  });
  vi.stubGlobal("fetch", fetcher);
  expect(await (await get("name=NewGame3.exe")).text()).toContain("/444/hash/art.jpg");
  expect(await (await get("name=NewGame3.exe&kind=icon")).text()).toContain("/community_assets/images/apps/444/");
});

it("will not use a sequel for a franchise name or cache a miss for a day", async () => {
  vi.stubGlobal("fetch", async () =>
    Response.json({ items: [{ type: "app", name: "Silent Hill 2", id: 2124490 }] }),
  );
  const response = await get("name=Silent%20Hill");
  expect(response.status).toBe(404);
  expect(response.headers.get("cache-control")).toContain("s-maxage=60");
});

it("tries legacy artwork when the exact file fails", async () => {
  vi.stubGlobal("fetch", async (url: string) => {
    if (url.includes("GetItems"))
      return Response.json({
        response: {
          store_items: [
            {
              assets: {
                asset_url_format: "steam/apps/444/${FILENAME}",
                library_capsule: "missing.jpg",
              },
            },
          ],
        },
      });
    return url.endsWith("/library_600x900.jpg")
      ? new Response("ok", { headers: { "content-type": "image/jpeg" } })
      : new Response(null, { status: 404 });
  });
  expect((await get("appId=444")).status).toBe(200);
});

it("shares dashboard art across shortcut spellings without assigning a sequel", () => {
  const tiles = buildTiles(
    ["BlueMoon.exe", "Blue Moon - Shortcut", "Silent Hill"].map((name) => ({
      id: name,
      name,
      category: "game",
      plays: 0,
    })),
    null,
    { "blue moon": "uploaded.jpg", "silent hill 2": "sequel.jpg" },
  );
  expect(tiles.map((tile) => tile.cover)).toEqual([
    "uploaded.jpg",
    "uploaded.jpg",
    "/api/kiosk/cover?name=Silent%20Hill",
  ]);
});
