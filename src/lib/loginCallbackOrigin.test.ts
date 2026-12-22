import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { GET as adminCallback } from "@/app/api/admin/auth/callback/route";
import { GET as ownerCallback } from "@/app/api/owner/auth/callback/route";
import { GET as customerCallback } from "@/app/auth/callback/route";

// Behind Render's proxy the app sees its own internal address, not the site's.
const internal = "https://0.0.0.0:10000";
const site = "https://www.bookmygame.co.in";

describe("Google login callbacks behind a proxy", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", site);
    vi.stubEnv("NEXT_PUBLIC_GOOGLE_CLIENT_ID", "test-client");
    vi.stubEnv("GOOGLE_CLIENT_SECRET", "test-secret");
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it.each([
    ["owner", ownerCallback],
    ["admin", adminCallback],
  ] as const)("%s: gives Google and the browser the public address", async (portal, callback) => {
    const fetchMock = vi.fn<(url: string, init: RequestInit) => Promise<Response>>(async () =>
      Response.json({ error: "invalid_grant" })
    );
    vi.stubGlobal("fetch", fetchMock);

    const response = await callback(
      new NextRequest(`${internal}/api/${portal}/auth/callback?code=abc&state=s1`, {
        headers: { cookie: `bmg_${portal}_oauth_state=s1` },
      })
    );

    const body = fetchMock.mock.calls[0][1].body as URLSearchParams;
    expect(body.get("redirect_uri")).toBe(`${site}/api/${portal}/auth/callback`);
    expect(response.headers.get("location")).toBe(`${site}/${portal}/login?error=token_exchange_failed`);
  });

  it("customer: finishes on the public address", async () => {
    const response = await customerCallback(new NextRequest(`${internal}/auth/callback`));
    expect(response.headers.get("location")).toBe(`${site}/auth/callback/finish`);
  });
});
