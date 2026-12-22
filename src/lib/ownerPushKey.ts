/**
 * The public half of the key that signs owner phone alerts.
 *
 * Public by design: every browser that turns alerts on is given it, and it
 * can only be used to check a signature, not make one. The private half is
 * VAPID_PRIVATE_KEY on Render. Kept in its own file so the dashboard can read
 * it without pulling the server-only sending code into the browser.
 */
export const VAPID_PUBLIC_KEY =
  "BAGZ8duQFqvH3WnhU3ccCL3JxBE_uuD8wryTIl6Ka6XmWGD7YTUwQXb-5zpUyIUZXLZ8YHw0ZOQSpqIoGe2Qv38";
