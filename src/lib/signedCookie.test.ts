import { createHmac } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { resolveSessionSecret } from "./signedCookie";

describe("resolveSessionSecret", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("uses the dedicated secret when it is set", () => {
    vi.stubEnv("OWNER_SESSION_SECRET", "dedicated-secret");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "service-key");

    expect(resolveSessionSecret("OWNER_SESSION_SECRET", "owner")).toBe("dedicated-secret");
  });

  it("derives from the service-role key exactly as before, so existing logins survive", () => {
    vi.stubEnv("OWNER_SESSION_SECRET", "");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "service-key");
    vi.spyOn(console, "error").mockImplementation(() => {});

    const expected = createHmac("sha256", "service-key").update("session-secret:owner").digest("hex");
    expect(resolveSessionSecret("OWNER_SESSION_SECRET", "owner")).toBe(expected);
  });

  it("refuses to sign with the public anon key", () => {
    // The anon key is in every browser. A secret derived from it would let
    // anyone forge an owner or admin cookie.
    vi.stubEnv("ADMIN_SESSION_SECRET", "");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "public-anon-key");

    expect(() => resolveSessionSecret("ADMIN_SESSION_SECRET", "admin")).toThrow(/ADMIN_SESSION_SECRET/);
  });
});
