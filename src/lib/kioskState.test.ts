import { describe, expect, it } from "vitest";
import { buildKioskCustomer, cleanCoverUrl, firstNameOf, initialsOf } from "./kioskState";
import { formatClock, formatTimeLeft, parseHostMessage } from "./kioskBridge";

describe("what reaches the shared kiosk screen", () => {
  it("shows a first name only", () => {
    expect(firstNameOf("Aarav  Mehta")).toBe("Aarav");
    expect(initialsOf("Aarav Mehta")).toBe("AM");
    expect(initialsOf("Aarav")).toBe("A");
  });

  it("does not greet placeholders or phone numbers", () => {
    expect(firstNameOf("Guest")).toBeNull();
    expect(firstNameOf("walk-in")).toBeNull();
    expect(firstNameOf("9876543210")).toBeNull();
    expect(firstNameOf("   ")).toBeNull();
  });

  it("returns nothing for an anonymous walk-in with no money or plan", () => {
    expect(buildKioskCustomer({ customerName: "Guest", walletBalance: 0, plan: null })).toBeNull();
  });

  it("rounds the plan and hides hours on an unlimited plan", () => {
    const customer = buildKioskCustomer({
      customerName: "Riya Shah",
      walletBalance: 340.4,
      plan: { name: "Gold", hoursRemaining: 12.46, unlimited: false },
    });
    expect(customer).toEqual({
      firstName: "Riya",
      initials: "RS",
      walletBalance: 340,
      plan: { name: "Gold", hoursRemaining: 12.5 },
    });

    const unlimited = buildKioskCustomer({
      customerName: null,
      walletBalance: 0,
      plan: { name: null, hoursRemaining: 0, unlimited: true },
    });
    expect(unlimited?.firstName).toBe("Player");
    expect(unlimited?.plan).toEqual({ name: "Membership", hoursRemaining: null });
  });
});

describe("messages from the lock agent", () => {
  it("reads a state message and drops anything unsafe", () => {
    const message = parseHostMessage(
      JSON.stringify({
        type: "state",
        locked: false,
        connected: true,
        secondsLeft: 600,
        secondsPlayed: 30,
        scanUrl: "javascript:alert(1)",
        games: [
          { id: "cs2", name: "CS2", category: "game", plays: 4 },
          { id: 5, name: "bad" },
        ],
        prices: [{ label: "1 hour", price: "₹60" }, { label: 1 }],
      })
    );
    expect(message).toMatchObject({
      type: "state",
      locked: false,
      secondsLeft: 600,
      scanUrl: null,
      games: [{ id: "cs2", name: "CS2", category: "game", plays: 4 }],
      prices: [{ label: "1 hour", price: "₹60" }],
    });
  });

  it("only enables web confirmation when the agent explicitly accepts it", () => {
    const hello = { type: "hello", stationName: "pc-02", cafeId: "test", token: "demo" };
    expect(parseHostMessage(hello)).toMatchObject({ webEndConfirmation: false });
    expect(parseHostMessage({ ...hello, webEndConfirmation: "true" })).toMatchObject({ webEndConfirmation: false });
    expect(parseHostMessage({ ...hello, webEndConfirmation: true, screen: "menu" })).toMatchObject({
      webEndConfirmation: true, screen: "menu",
    });
  });

  it("treats a malformed state as locked", () => {
    expect(parseHostMessage({ type: "state" })).toMatchObject({ locked: true, games: [] });
    expect(parseHostMessage({ type: "nope" })).toBeNull();
    expect(parseHostMessage("not json")).toBeNull();
    expect(parseHostMessage({ type: "hello", cafeId: "c" })).toBeNull();
  });

  it("formats clocks", () => {
    expect(formatClock(3725)).toBe("1:02:05");
    expect(formatClock(125)).toBe("02:05");
    expect(formatTimeLeft(3725)).toBe("1h 02m");
    expect(formatTimeLeft(125)).toBe("2m");
    expect(formatTimeLeft(-4)).toBe("0m");
  });
});

describe("owner cover links", () => {
  it("keeps https links only", () => {
    expect(cleanCoverUrl(" https://cdn.example.com/cover.jpg ")).toBe("https://cdn.example.com/cover.jpg");
    expect(cleanCoverUrl("http://cdn.example.com/cover.jpg")).toBeNull();
    expect(cleanCoverUrl("javascript:alert(1)")).toBeNull();
    expect(cleanCoverUrl("data:image/png;base64,AA")).toBeNull();
    expect(cleanCoverUrl("")).toBeNull();
    expect(cleanCoverUrl(42)).toBeNull();
    expect(cleanCoverUrl("https://x.com/" + "a".repeat(1000))).toBeNull();
  });
});

describe("settings messages from the agent", () => {
  it("keeps values in range and drops bad outputs", () => {
    expect(
      parseHostMessage({
        type: "settings",
        outputs: [{ id: "a", name: "Speakers", isDefault: true }, { id: 3 }, null],
        volume: 140,
        muted: true,
        mouseSpeed: 0,
        pointerPrecision: "yes",
        micVolume: 55.4,
        brightness: 10,
        nightLight: null,
        swapButtons: true,
        doubleClickMs: 5000,
        scrollLines: "3",
      })
    ).toEqual({
      type: "settings",
      outputs: [{ id: "a", name: "Speakers", isDefault: true }],
      volume: 100,
      muted: true,
      mouseSpeed: 1,
      pointerPrecision: null,
      micVolume: 55,
      micMuted: false,
      brightness: 50,
      nightLight: null,
      swapButtons: true,
      doubleClickMs: 900,
      scrollLines: null,
    });
  });
});

describe("Windows station updates", () => {
  it("supports older agents and distinguishes consecutive unlocked sessions", () => {
    expect(parseHostMessage({ type: "state", locked: false })).toMatchObject({ sessionGeneration: 0 });
    expect(parseHostMessage({ type: "state", locked: false, sessionGeneration: 2 }))
      .toMatchObject({ sessionGeneration: 2, locked: false });
  });

  it("accepts a short launch failure without treating it as a lock update", () => {
    expect(parseHostMessage({ type: "launchError", message: " Not installed " }))
      .toEqual({ type: "launchError", message: "Not installed" });
    expect(parseHostMessage({ type: "launchError", message: 42 })).toBeNull();
    expect(parseHostMessage({ type: "launchError", message: " " })).toBeNull();
  });
});
