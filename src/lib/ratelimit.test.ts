import { describe, expect, it } from "vitest";
import { enforceRateLimit, getClientIp } from "./ratelimit";

const request = (path: string, headers: Record<string, string>) =>
  new Request(`https://www.bookmygame.co.in${path}`, { headers });

describe("rate limit", () => {
  it("uses Cloudflare's address, not one the visitor made up", () => {
    expect(getClientIp(request("/", { "cf-connecting-ip": "203.0.113.5", "x-forwarded-for": "1.1.1.1" }))).toBe("203.0.113.5");
    expect(getClientIp(request("/", { "x-forwarded-for": "198.51.100.7, 10.0.0.1" }))).toBe("198.51.100.7");
  });

  it("does not let a café's PCs use up the owner's login attempts", async () => {
    const from = { "cf-connecting-ip": "203.0.113.9" };
    expect(await enforceRateLimit(request("/api/stations/kiosk-shop", from), null, 1)).toBeNull();
    expect((await enforceRateLimit(request("/api/stations/kiosk-shop", from), null, 1))?.status).toBe(429);
    expect(await enforceRateLimit(request("/api/owner/login", from), null, 1)).toBeNull();
  });
});
