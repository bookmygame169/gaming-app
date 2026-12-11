// proxy.ts - Global request layer for security headers and CORS.
//
// Named proxy rather than middleware because Next 16 renamed the convention;
// the file does exactly what it did before.
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

function siteOriginOrNull(): string | null {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (!configured) return null;
  try {
    return new URL(configured).origin;
  } catch {
    return null;
  }
}

export function proxy(request: NextRequest) {
  const response = NextResponse.next();
  const isDev = process.env.NODE_ENV !== "production";

  // Security Headers
  response.headers.set("X-Frame-Options", "DENY");
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  response.headers.set("X-XSS-Protection", "1; mode=block");

  // Content Security Policy
  response.headers.set(
    "Content-Security-Policy",
    "default-src 'self'; " +
    // eval is only needed by the dev server's hot reload, never in production.
    `script-src 'self'${isDev ? " 'unsafe-eval'" : ""} 'unsafe-inline' https://accounts.google.com; ` +
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; " +
    "font-src 'self' https://fonts.gstatic.com; " +
    "img-src 'self' data: https: blob:; " +
    "connect-src 'self' https://*.supabase.co wss://*.supabase.co https://accounts.google.com https://fonts.googleapis.com https://fonts.gstatic.com; " +
    "frame-src 'self' https://accounts.google.com https://www.google.com https://maps.google.com;"
  );

  // CORS headers for API routes
  if (request.nextUrl.pathname.startsWith("/api/")) {
    // Only our own site may make credentialed calls. With no site URL set,
    // send no CORS headers at all: browsers then allow same-origin only,
    // where a "*" fallback would have opened the API to every website.
    const siteOrigin = siteOriginOrNull();
    if (siteOrigin) {
      response.headers.set("Access-Control-Allow-Credentials", "true");
      response.headers.set("Access-Control-Allow-Origin", siteOrigin);
      response.headers.set("Vary", "Origin");
    }
    response.headers.set("Access-Control-Allow-Methods", "GET,DELETE,PATCH,POST,PUT");
    response.headers.set(
      "Access-Control-Allow-Headers",
      "X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version"
    );
  }

  return response;
}

export const config = {
  matcher: [
    /*
     * Match all request paths except:
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     * - public folder
     */
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
