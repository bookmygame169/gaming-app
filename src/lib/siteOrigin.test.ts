import { describe, expect, it } from "vitest";
import { siteOrigin } from "./siteOrigin";

describe("siteOrigin", () => {
  const internal = "https://localhost:10000/api/stations/enroll";

  it("uses the configured site, not the address behind the host's proxy", () => {
    expect(siteOrigin(internal, "https://www.bookmygame.co.in/")).toBe("https://www.bookmygame.co.in");
  });

  it("falls back to the request when nothing usable is configured", () => {
    expect(siteOrigin(internal, "")).toBe("https://localhost:10000");
    expect(siteOrigin(internal, "not a url")).toBe("https://localhost:10000");
  });
});
