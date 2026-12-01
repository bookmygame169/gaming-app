/**
 * The public half of the key that signs owner phone alerts.
 *
 * Public by design: every browser that turns alerts on is given it, and it
 * can only be used to check a signature, not make one. The private half is
 * VAPID_PRIVATE_KEY on Vercel. Kept in its own file so the dashboard can read
 * it without pulling the server-only sending code into the browser.
 */
export const VAPID_PUBLIC_KEY =
  "BIGg_Vj-yWugLnlELN8s4G_WtvdVf8_KB7mKrXXXtwyu-0JFDjEs38Q2DKmbP4QTq5exBUo8l2z5Hwl9S5ywdHM";
