import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin, createOwnerSession, applyOwnerSessionCookie } from "@/lib/ownerAuth";
import {
  clearOAuthState,
  exchangeGoogleOAuthCode,
  fetchGoogleUserInfo,
  getOAuthCallbackOrigin,
  isValidOAuthState,
} from "@/lib/googleOAuth";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  // The same origin the start route gave Google. request.url can be the host's
  // internal address, which Google rejects and browsers cannot open.
  const siteUrl = getOAuthCallbackOrigin(request);
  const redirectUri = `${siteUrl}/api/owner/auth/callback`;
  const { searchParams } = request.nextUrl;
  const code = searchParams.get("code");

  const loginRedirect = (error: string) =>
    clearOAuthState(NextResponse.redirect(`${siteUrl}/owner/login?error=${error}`), "owner");

  if (!code || searchParams.get("error")) {
    return loginRedirect("oauth_cancelled");
  }

  // The code must come back with the state this browser was given at the
  // start route, or it could be someone else's sign-in replayed here.
  if (!isValidOAuthState(request, "owner")) {
    return loginRedirect("invalid_state");
  }

  try {
    const tokens = await exchangeGoogleOAuthCode(code, redirectUri);
    if (!tokens.access_token) {
      console.error("Owner Google token exchange failed:", tokens.error);
      return loginRedirect("token_exchange_failed");
    }

    const userInfo = await fetchGoogleUserInfo(tokens.access_token);
    if (!userInfo.email) {
      return loginRedirect("no_email");
    }

    const email = userInfo.email.toLowerCase();
    const supabase = getSupabaseAdmin();

    const { data: allowed, error: dbError } = await supabase
      .from("owner_allowed_emails")
      .select("cafe_id, active")
      .eq("email", email)
      .limit(1)
      .single();

    if (dbError || !allowed?.cafe_id || allowed.active === false) {
      console.error(
        "owner_allowed_emails lookup failed:",
        dbError?.message,
        "email:",
        email,
        "row:",
        allowed
      );
      return loginRedirect("not_authorized");
    }

    const { data: cafe } = await supabase
      .from("cafes")
      .select("owner_id")
      .eq("id", allowed.cafe_id)
      .maybeSingle();

    if (!cafe?.owner_id) {
      return loginRedirect("cafe_not_found");
    }

    const response = clearOAuthState(NextResponse.redirect(`${siteUrl}/owner`), "owner");
    applyOwnerSessionCookie(response, createOwnerSession(cafe.owner_id, email));
    return response;
  } catch (err) {
    console.error("OAuth callback error:", err);
    return loginRedirect("server_error");
  }
}
