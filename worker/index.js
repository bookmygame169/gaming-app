/**
 * Extra service-worker code, bundled by next-pwa into the site's service
 * worker (public/sw.js imports the built copy).
 *
 * Owner booking alerts: the server sends a Web Push message (see
 * src/lib/ownerPush.ts) and this shows it as a phone notification, even with
 * the dashboard closed. Tapping it opens the owner dashboard, reusing an open
 * tab when there is one.
 */

self.addEventListener("push", (event) => {
  let alert = {};
  try {
    alert = event.data ? event.data.json() : {};
  } catch {
    alert = { body: event.data ? event.data.text() : "" };
  }

  const title = alert.title || "BookMyGame";
  event.waitUntil(
    self.registration.showNotification(title, {
      body: alert.body || "",
      tag: alert.tag || undefined,
      renotify: Boolean(alert.tag),
      icon: "/icons/owner-icon-192x192.png",
      badge: "/icons/owner-icon-192x192.png",
      vibrate: [200, 100, 200],
      data: { url: alert.url || "/owner" },
    })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();

  // Same-site paths only: the address comes from our own server, but a
  // notification is never allowed to send the owner somewhere else.
  const raw = (event.notification.data && event.notification.data.url) || "/owner";
  let target = new URL("/owner", self.location.origin);
  try {
    const wanted = new URL(raw, self.location.origin);
    if (wanted.origin === self.location.origin) target = wanted;
  } catch {
    // Keeps /owner.
  }

  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((windows) => {
      for (const client of windows) {
        if (new URL(client.url).pathname.startsWith("/owner") && "focus" in client) {
          if ("navigate" in client) client.navigate(target.href);
          return client.focus();
        }
      }
      return self.clients.openWindow(target.href);
    })
  );
});

// next-pwa loads this listener before Workbox. Keep Steam library artwork
// on the browser's normal image path (img-src). Re-fetching it from the
// worker uses connect-src and fails under the production policy.
self.addEventListener("fetch", (event) => {
  if (event.request.destination !== "image") return;
  const url = new URL(event.request.url);
  if (
    url.origin === "https://shared.akamai.steamstatic.com" &&
    url.pathname.startsWith("/store_item_assets/steam/apps/")
  ) {
    event.stopImmediatePropagation();
  }
});
