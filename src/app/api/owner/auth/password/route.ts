import { NextRequest, NextResponse } from "next/server";
import { applyOwnerSessionCookie, createOwnerSession, getSupabaseAdmin } from "@/lib/ownerAuth";
import {
  MAX_PASSWORD_TRIES,
  PASSWORD_LOCK_MINUTES,
  isMissingPasswordTable,
  normalizeUsername,
  passwordDecoy,
  passwordMatches,
} from "@/lib/ownerPassword";

export const dynamic = "force-dynamic";

type LoginRow = {
  email: string;
  password_hash: string;
  failed_attempts: number;
  locked_until: string | null;
};

/**
 * POST /api/owner/auth/password
 *
 * Signs an owner in with the username and password they made in Settings.
 * Ends in the same session Sign in with Google gives, for the same Google
 * email, and only while that email is still allowed in.
 *
 * Body: { username, password }
 */
export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => ({}));
  const username = normalizeUsername(body?.username);
  const password = typeof body?.password === "string" ? body.password : "";

  // One answer for an unknown username and a wrong password, so guessing
  // learns nothing about which usernames exist.
  const wrong = () => NextResponse.json({ error: "Wrong username or password." }, { status: 401 });

  if (!username || !password || password.length > 128) return wrong();

  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from("owner_password_logins")
    .select("email, password_hash, failed_attempts, locked_until")
    .eq("username", username)
    .maybeSingle();

  if (error) {
    if (isMissingPasswordTable(error.message)) {
      return NextResponse.json({ error: "Password sign-in is not set up yet. Sign in with Google." }, { status: 503 });
    }
    console.error("Owner password lookup failed:", error.message);
    return NextResponse.json({ error: "Could not sign in. Please try again." }, { status: 500 });
  }

  const login = data as LoginRow | null;
  if (!login) {
    await passwordDecoy(password);
    return wrong();
  }

  const lockedFor = login.locked_until ? new Date(login.locked_until).getTime() - Date.now() : 0;
  if (lockedFor > 0) {
    const minutes = Math.max(1, Math.ceil(lockedFor / 60_000));
    return NextResponse.json(
      { error: `Too many wrong passwords. Try again in ${minutes} min, or sign in with Google.` },
      { status: 429 }
    );
  }

  if (!(await passwordMatches(password, login.password_hash))) {
    const tries = (login.failed_attempts ?? 0) + 1;
    const lock = tries >= MAX_PASSWORD_TRIES;
    await supabase
      .from("owner_password_logins")
      .update({
        failed_attempts: lock ? 0 : tries,
        locked_until: lock ? new Date(Date.now() + PASSWORD_LOCK_MINUTES * 60_000).toISOString() : null,
      })
      .eq("email", login.email);
    if (lock) {
      return NextResponse.json(
        { error: `Too many wrong passwords. Try again in ${PASSWORD_LOCK_MINUTES} min, or sign in with Google.` },
        { status: 429 }
      );
    }
    return wrong();
  }

  if (login.failed_attempts || login.locked_until) {
    await supabase
      .from("owner_password_logins")
      .update({ failed_attempts: 0, locked_until: null })
      .eq("email", login.email);
  }

  // The same doors as Google: the email still allowed, its café still owned.
  const { data: allowed } = await supabase
    .from("owner_allowed_emails")
    .select("cafe_id, active")
    .eq("email", login.email)
    .limit(1)
    .maybeSingle();

  if (!allowed?.cafe_id || allowed.active === false) {
    return NextResponse.json({ error: "This account no longer has access. Contact your admin." }, { status: 403 });
  }

  const { data: cafe } = await supabase.from("cafes").select("owner_id").eq("id", allowed.cafe_id).maybeSingle();
  if (!cafe?.owner_id) {
    return NextResponse.json({ error: "No café is linked to this account. Contact your admin." }, { status: 403 });
  }

  const response = NextResponse.json({ ok: true });
  applyOwnerSessionCookie(response, createOwnerSession(cafe.owner_id, login.email));
  return response;
}
