import { describe, expect, it } from "vitest";
import {
  exitPasswordProblem,
  hashExitPassword,
  verifyExitPassword,
} from "@/lib/stationExitPassword";

describe("exitPasswordProblem", () => {
  it("accepts five digits", () => {
    expect(exitPasswordProblem("48203")).toBeNull();
    expect(exitPasswordProblem("00715")).toBeNull();
  });

  it("refuses letters, spaces and other characters", () => {
    expect(exitPasswordProblem("4820a")).toBe("Use numbers only.");
    expect(exitPasswordProblem("48 03")).toBe("Use numbers only.");
  });

  it("refuses anything but exactly five digits", () => {
    expect(exitPasswordProblem("4820")).toMatch(/exactly 5 digits/);
    expect(exitPasswordProblem("482031")).toMatch(/exactly 5 digits/);
  });

  it("refuses the codes anyone would try first", () => {
    expect(exitPasswordProblem("11111")).not.toBeNull();
    expect(exitPasswordProblem("12345")).not.toBeNull();
    expect(exitPasswordProblem("54321")).not.toBeNull();
  });
});

describe("hashExitPassword", () => {
  it("stores something the same code verifies against, and nothing else does", () => {
    const stored = hashExitPassword("48203");
    expect(stored).not.toContain("48203");
    expect(verifyExitPassword("48203", stored)).toBe(true);
    expect(verifyExitPassword("48204", stored)).toBe(false);
  });
});
