/**
 * Shared Google OAuth helpers for owner and admin sign-in callbacks.
 */
import { randomBytes } from "node:crypto";
import type { NextRequest, NextResponse } from "next/server";
import { applyHttpOnlyCookie, timingSafeEqualString } from "@/lib/signedCookie";

function getGoogleClientId(): string {
  const id = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID?.trim();
  if (!id) {
    throw new Error("NEXT_PUBLIC_GOOGLE_CLIENT_ID is not set");
  }
  return id;
}

function getGoogleClientSecret(): string {
  // Never a NEXT_PUBLIC_ variable: those are bundled into every browser.
  const secret = process.env.GOOGLE_CLIENT_SECRET?.trim();
  if (!secret) {
    throw new Error("GOOGLE_CLIENT_SECRET is not set");
  }
  return secret;
}

export type GoogleTokenResponse = {
  access_token?: string;
  error?: string;
};

export type GoogleUserInfo = {
  email?: string;
  given_name?: string;
  family_name?: string;
};

export async function exchangeGoogleOAuthCode(
  code: string,
  redirectUri: string
): Promise<GoogleTokenResponse> {
  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: getGoogleClientId(),
      client_secret: getGoogleClientSecret(),
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
    }),
  });

  return tokenRes.json() as Promise<GoogleTokenResponse>;
}

export async function fetchGoogleUserInfo(accessToken: string): Promise<GoogleUserInfo> {
  const userRes = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  return userRes.json() as Promise<GoogleUserInfo>;
}

// ------------------------------------------------------------ CSRF state
//
// Without a state value, a link to the callback carrying the attacker's own
// Google code signs the victim into the attacker's account. The start route
// puts a random value in an httpOnly cookie and in the Google URL; the
// callback accepts only a code that comes back with the same value.

export type OAuthPortal = "owner" | "admin";

const STATE_TTL_MS = 10 * 60 * 1000;

function stateCookieName(portal: OAuthPortal): string {
  return `bmg_${portal}_oauth_state`;
}

export function getOAuthCallbackOrigin(request: NextRequest): string {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (configured) {
    try {
      return new URL(configured).origin;
    } catch {
      // fall through to the request's own origin
    }
  }
  return request.nextUrl.origin;
}

export function startGoogleOAuth(
  request: NextRequest,
  portal: OAuthPortal,
  redirect: (url: string) => NextResponse
): NextResponse {
  const state = randomBytes(32).toString("base64url");
  const redirectUri = `${getOAuthCallbackOrigin(request)}/api/${portal}/auth/callback`;
  const params = new URLSearchParams({
    client_id: getGoogleClientId(),
    redirect_uri: redirectUri,
    response_type: "code",
    scope: "email profile",
    access_type: "offline",
    prompt: "select_account",
    state,
  });

  const response = redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params}`);
  applyHttpOnlyCookie(response, {
    name: stateCookieName(portal),
    value: state,
    expires: new Date(Date.now() + STATE_TTL_MS),
  });
  return response;
}

export function isValidOAuthState(request: NextRequest, portal: OAuthPortal): boolean {
  const expected = request.cookies.get(stateCookieName(portal))?.value;
  const returned = request.nextUrl.searchParams.get("state");
  if (!expected || !returned) return false;
  return timingSafeEqualString(expected, returned);
}

export function clearOAuthState(response: NextResponse, portal: OAuthPortal): NextResponse {
  applyHttpOnlyCookie(response, { name: stateCookieName(portal), value: "", expires: new Date(0) });
  return response;
}
