import { describe, expect, it } from "vitest";
import { DEMO_SETTINGS, SETUPS, setupIsOn, setupMessages } from "./SettingsTab";

const setup = (id: string) => SETUPS.find((s) => s.id === id)!;

describe("quick setups", () => {
  it("the demo PC starts on the café default, not competitive", () => {
    expect(setupIsOn(setup("default"), DEMO_SETTINGS)).toBe(true);
    expect(setupIsOn(setup("aim"), DEMO_SETTINGS)).toBe(false);
  });

  it("sends only what the setup changes", () => {
    expect(setupMessages(setup("aim"), DEMO_SETTINGS)).toEqual([
      { type: "setBrightness", value: 100 },
      { type: "setNightLight", value: 0 },
      { type: "setMouseSpeed", value: 10 },
      { type: "setPointerPrecision", flag: false },
    ]);
  });

  it("skips what this PC cannot change", () => {
    const noDisplay = { ...DEMO_SETTINGS, brightness: null, nightLight: null };
    const sent = setupMessages(setup("night"), noDisplay).map((m) => m.type);
    expect(sent).toEqual(["setVolume"]);
    // Only volume is compared, so it reads as on once volume matches.
    expect(setupIsOn(setup("night"), { ...noDisplay, volume: 35 })).toBe(true);
  });
});
