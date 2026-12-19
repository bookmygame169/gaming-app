import { NextRequest, NextResponse } from "next/server";
import { requireOwnerContext } from "@/lib/ownerAuth";
import { hashPassword, isMissingPasswordTable, normalizeUsername, passwordProblem } from "@/lib/ownerPassword";

export const dynamic = "force-dynamic";

/**
 * The signed-in owner's username-and-password login, kept in Settings.
 *
 * GET    → { email, username }   username null when none is set
 * POST   { username, password }  makes it, or changes it
 * DELETE                         removes it; Google sign-in stays
 *
 * Tied to the Google email the owner signed in with, so the password opens
 * exactly what that Google account does.
 */
async function signedInEmail(request: NextRequest) {
  const auth = await requireOwnerContext(request);
  if (auth.response) return { response: auth.response } as const;
  const { supabase, ownerUsername } = auth.context;
  const email = ownerUsername.trim().toLowerCase();

  const { data: allowed } = await supabase
    .from("owner_allowed_emails")
    .select("active")
    .eq("email", email)
    .limit(1)
    .maybeSingle();
  if (!allowed || allowed.active === false) {
    return {
      response: NextResponse.json(
        { error: "Sign in with your café's Google account to set a password." },
        { status: 403 }
      ),
    } as const;
  }
  return { email, supabase } as const;
}

const notReady = () =>
  NextResponse.json(
    { error: "Password sign-in is not set up yet: run the owner_password_logins migration in Supabase." },
    { status: 503 }
  );

export async function GET(request: NextRequest) {
  const who = await signedInEmail(request);
  if ("response" in who) return who.response;

  const { data, error } = await who.supabase
    .from("owner_password_logins")
    .select("username, updated_at")
    .eq("email", who.email)
    .maybeSingle();
  if (error) {
    if (isMissingPasswordTable(error.message)) return notReady();
    return NextResponse.json({ error: "Could not load your login." }, { status: 500 });
  }
  return NextResponse.json({ email: who.email, username: data?.username ?? null, updatedAt: data?.updated_at ?? null });
}

export async function POST(request: NextRequest) {
  const who = await signedInEmail(request);
  if ("response" in who) return who.response;

  const body = await request.json().catch(() => ({}));
  const username = normalizeUsername(body?.username);
  if (!username) {
    return NextResponse.json(
      { error: "Usernames are 3 to 30 letters or numbers (dots, dashes and underscores are fine)." },
      { status: 400 }
    );
  }
  const problem = passwordProblem(body?.password);
  if (problem) return NextResponse.json({ error: problem }, { status: 400 });

  const { data: taken, error: takenError } = await who.supabase
    .from("owner_password_logins")
    .select("email")
    .eq("username", username)
    .maybeSingle();
  if (takenError) {
    if (isMissingPasswordTable(takenError.message)) return notReady();
    return NextResponse.json({ error: "Could not save your login." }, { status: 500 });
  }
  if (taken && taken.email !== who.email) {
    return NextResponse.json({ error: "That username is taken. Try another." }, { status: 409 });
  }

  const { error } = await who.supabase.from("owner_password_logins").upsert(
    {
      email: who.email,
      username,
      password_hash: await hashPassword(body.password),
      failed_attempts: 0,
      locked_until: null,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "email" }
  );
  if (error) {
    if (isMissingPasswordTable(error.message)) return notReady();
    if (error.code === "23505") {
      return NextResponse.json({ error: "That username is taken. Try another." }, { status: 409 });
    }
    console.error("Saving owner password failed:", error.message);
    return NextResponse.json({ error: "Could not save your login." }, { status: 500 });
  }
  return NextResponse.json({ ok: true, username });
}

export async function DELETE(request: NextRequest) {
  const who = await signedInEmail(request);
  if ("response" in who) return who.response;

  const { error } = await who.supabase.from("owner_password_logins").delete().eq("email", who.email);
  if (error) {
    if (isMissingPasswordTable(error.message)) return notReady();
    return NextResponse.json({ error: "Could not remove your login." }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
