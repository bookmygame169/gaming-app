import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { hashPassword } from "@/lib/ownerPassword";

const db: {
  login: Record<string, unknown> | null;
  allowed: Record<string, unknown> | null;
  updates: Record<string, unknown>[];
} = { login: null, allowed: null, updates: [] };

vi.mock("@/lib/ownerAuth", () => ({
  createOwnerSession: (userId: string, username: string) => ({ userId, username }),
  applyOwnerSessionCookie: (res: { headers: Headers }, session: { userId: string; username: string }) =>
    res.headers.set("x-session", `${session.userId}|${session.username}`),
  getSupabaseAdmin: () => ({
    from(table: string) {
      const q = {
        select: () => q,
        eq: () => q,
        limit: () => q,
        update(values: Record<string, unknown>) {
          db.updates.push(values);
          return q;
        },
        maybeSingle: () => ({
          data: table === "owner_password_logins" ? db.login : table === "owner_allowed_emails" ? db.allowed : { owner_id: "owner-1" },
          error: null,
        }),
      };
      return q;
    },
  }),
}));

const { POST: signIn } = await import("./route");
const call = (username: string, password: string) =>
  signIn(new NextRequest("http://localhost/", { method: "POST", body: JSON.stringify({ username, password }) }));

let hash = "";
beforeAll(async () => {
  hash = await hashPassword("cafe2026x");
});

describe("owner password sign-in", () => {
  beforeEach(() => {
    db.login = { email: "owner@example.com", password_hash: hash, failed_attempts: 0, locked_until: null };
    db.allowed = { cafe_id: "cafe-1", active: true };
    db.updates = [];
  });

  it("signs in with the right password, as the Google email it belongs to", async () => {
    const res = await call("PlayTime", "cafe2026x");
    expect(res.status).toBe(200);
    expect(res.headers.get("x-session")).toBe("owner-1|owner@example.com");
  });

  it("gives one answer for a wrong password and an unknown username", async () => {
    const wrong = await call("playtime", "nope2026x");
    db.login = null;
    const unknown = await call("someone", "nope2026x");
    expect(wrong.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect((await wrong.json()).error).toBe((await unknown.json()).error);
    expect(db.updates[0]).toMatchObject({ failed_attempts: 1, locked_until: null });
  });

  it("pauses password sign-in after the fifth wrong try", async () => {
    db.login = { ...db.login, failed_attempts: 4 };
    const res = await call("playtime", "nope2026x");
    expect(res.status).toBe(429);
    expect(db.updates[0].locked_until).toBeTruthy();
  });

  it("refuses even the right password while paused", async () => {
    db.login = { ...db.login, locked_until: new Date(Date.now() + 60_000).toISOString() };
    const res = await call("playtime", "cafe2026x");
    expect(res.status).toBe(429);
  });

  it("closes when the Google email is switched off", async () => {
    db.allowed = { cafe_id: "cafe-1", active: false };
    const res = await call("playtime", "cafe2026x");
    expect(res.status).toBe(403);
    expect(res.headers.get("x-session")).toBeNull();
  });
});
