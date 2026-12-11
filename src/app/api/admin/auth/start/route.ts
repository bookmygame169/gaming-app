import { NextRequest, NextResponse } from "next/server";
import { startGoogleOAuth } from "@/lib/googleOAuth";

export const dynamic = "force-dynamic";

// Begins Google sign-in with a one-time state value; see googleOAuth.ts.
export function GET(request: NextRequest) {
  return startGoogleOAuth(request, "admin", (url) => NextResponse.redirect(url));
}
