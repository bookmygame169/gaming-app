import { expect, it } from "vitest";
import { legacyFocusDelay } from "./kioskBridge";

it("allows a legacy kiosk time to yield the foreground", () => {
  expect(legacyFocusDelay("1.1.128", "GTA", "GTA", 500)).toBe(3500);
  expect(legacyFocusDelay("1.1.135", "GTA", "GTA", 5000)).toBe(0);
});

it("leaves native focus, unknown agents, unrelated games and stale launches alone", () => {
  for (const version of ["1.1.136", "1.1.138", "1.1.139", "unknown", "1.1.97"]) {
    expect(legacyFocusDelay(version, "GTA", "GTA", 5000)).toBeNull();
  }
  for (const running of [null, "Other"]) expect(legacyFocusDelay("1.1.128", "GTA", running, 5000)).toBeNull();
  expect(legacyFocusDelay("1.1.128", "GTA", "GTA", 20000)).toBeNull();
});
