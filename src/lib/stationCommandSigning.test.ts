import { generateKeyPairSync } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  canonicalCommandText,
  loadSigningKey,
  signCommand,
  verifyCommandSignature,
  type SignableCommand,
} from "@/lib/stationCommandSigning";

const { privateKey, publicKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });

const unlock: SignableCommand = {
  action: "unlock",
  duration_seconds: 3600,
  session_id: "booking-1",
  command_id: "cmd-1",
  issued_at: 1_700_000_000,
  cafe_id: "cafe-a",
};

describe("canonicalCommandText", () => {
  it("lays the fields out in the fixed order the agent rebuilds", () => {
    expect(canonicalCommandText("PC-01", unlock)).toBe(
      "v1|pc-01|cafe-a|unlock|3600|booking-1|0||cmd-1|1700000000"
    );
  });

  it("writes absent fields as empty, so a lock has nothing to guess", () => {
    expect(
      canonicalCommandText("pc-01", { action: "lock", command_id: "c", issued_at: 5 })
    ).toBe("v1|pc-01||lock|||0||c|5");
  });

  it("refuses a fractional duration rather than signing something the PC cannot match", () => {
    expect(() => canonicalCommandText("pc-01", { ...unlock, duration_seconds: 10.5 })).toThrow();
  });
});

describe("signCommand", () => {
  it("produces a signature the public key accepts", () => {
    const sig = signCommand("pc-01", unlock, privateKey);
    expect(Buffer.from(sig, "base64")).toHaveLength(64);
    expect(verifyCommandSignature("pc-01", unlock, sig, publicKey)).toBe(true);
  });

  it("does not carry over to another station", () => {
    const sig = signCommand("pc-02", unlock, privateKey);
    expect(verifyCommandSignature("pc-01", unlock, sig, publicKey)).toBe(false);
  });

  it("does not survive a longer duration being written in", () => {
    const sig = signCommand("pc-01", unlock, privateKey);
    expect(
      verifyCommandSignature("pc-01", { ...unlock, duration_seconds: 86_400 }, sig, publicKey)
    ).toBe(false);
  });

  it("does not carry over to another café's PC of the same name", () => {
    const sig = signCommand("pc-01", unlock, privateKey);
    expect(
      verifyCommandSignature("pc-01", { ...unlock, cafe_id: "cafe-b" }, sig, publicKey)
    ).toBe(false);
  });
});

describe("loadSigningKey", () => {
  it("reads a one-line base64 key", () => {
    const der = privateKey.export({ format: "der", type: "pkcs8" }).toString("base64");
    const key = loadSigningKey(der);
    expect(key).not.toBeNull();
    const sig = signCommand("pc-01", unlock, key!);
    expect(verifyCommandSignature("pc-01", unlock, sig, publicKey)).toBe(true);
  });

  it("reads a PEM key whose newlines were flattened to \\n", () => {
    const pem = (privateKey.export({ format: "pem", type: "pkcs8" }) as string).replace(
      /\n/g,
      "\\n"
    );
    expect(loadSigningKey(pem)).not.toBeNull();
  });

  it("returns null when nothing is set", () => {
    expect(loadSigningKey("")).toBeNull();
  });
});
