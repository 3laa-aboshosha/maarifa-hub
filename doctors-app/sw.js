"use strict";
/* One-time cleanup worker for the old /doctors-app/ build (was doctors-web-v26-2).
   The new build registers no service worker. Old visitors get this on the browser's
   next update check: it drops every stale cache and unregisters itself. */
self.addEventListener("install", () => { self.skipWaiting(); });
self.addEventListener("activate", (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) { await caches.delete(k); }
    try { await self.registration.unregister(); } catch (_) {}
    try { await self.clients.claim(); } catch (_) {}
  })());
});
