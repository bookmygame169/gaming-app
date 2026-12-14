import { describe, expect, it } from "vitest";
import { buildKioskCustomer, firstNameOf, initialsOf } from "./kioskState";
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
          { id: "cs2", name: "CS2", category: "game", icon: "data:image/png;base64,AAAA", art: "http://x/a.png" },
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
      games: [{ id: "cs2", name: "CS2", icon: "data:image/png;base64,AAAA", art: null }],
      prices: [{ label: "1 hour", price: "₹60" }],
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
