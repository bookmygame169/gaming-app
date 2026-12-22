/**
 * The website's public origin, such as https://www.bookmygame.co.in.
 *
 * Falls back to the request's own address when NEXT_PUBLIC_SITE_URL is missing
 * or not a URL, which is what local development wants.
 */
export function siteOrigin(requestUrl: string, configured = process.env.NEXT_PUBLIC_SITE_URL): string {
  try {
    return new URL(configured?.trim() ?? "").origin;
  } catch {
    return new URL(requestUrl).origin;
  }
}
