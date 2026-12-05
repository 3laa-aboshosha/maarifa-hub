"use strict";
const CACHE = "doctors-web-v26-1";
const CORE = ["./", "index.html", "main.dart.js", "flutter.js", "flutter_bootstrap.js", "manifest.json", "version.json", "favicon.png", "icons/Icon-192.png", "icons/Icon-512.png", "icons/apple-touch-icon.png", "assets/AssetManifest.bin.json", "assets/FontManifest.json", "assets/assets/directory.json", "assets/assets/config.json", "assets/AssetManifest.bin", "assets/packages/material_ui/shaders/ink_sparkle.frag", "assets/shaders/stretch_effect.frag", "assets/shaders/ink_sparkle.frag", "assets/fonts/MaterialIcons-Regular.otf", "assets/fonts/fallback/Roboto-Regular.ttf", "assets/assets/fonts/Tajawal-Medium.ttf", "assets/assets/fonts/Tajawal-Bold.ttf", "assets/assets/fonts/AmiriQuran-Regular.ttf", "assets/assets/fonts/Tajawal-Regular.ttf"];
const FRESH = /(\/|index\.html|main\.dart\.js|flutter_bootstrap\.js|flutter\.js|version\.json|manifest\.json|AssetManifest\.bin\.json|FontManifest\.json|directory\.json|config\.json)$/;
const UA = self.navigator.userAgent;
const CHROMIUM = /Chrome\/|Chromium|Edg\//.test(UA) && !/CriOS|FxiOS/.test(UA);
const ENGINE = CHROMIUM ? ["canvaskit/chromium/canvaskit.js", "canvaskit/chromium/canvaskit.wasm"] : ["canvaskit/canvaskit.js", "canvaskit/canvaskit.wasm"];
self.addEventListener("install", (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then((c) => Promise.all(CORE.concat(ENGINE).map((u) => c.add(new Request(u)).catch(() => {})))));
});
self.addEventListener("activate", (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});
self.addEventListener("fetch", (e) => {
  const r = e.request;
  if (r.method !== "GET") return;
  const u = new URL(r.url);
  if (u.origin !== location.origin) return;
  const path = u.pathname;
  if (r.mode === "navigate" || FRESH.test(path)) {
    e.respondWith((async () => {
      const c = await caches.open(CACHE);
      try {
        const res = await fetch(r, {cache: "no-cache"});
        if (res && res.ok) c.put(r.mode === "navigate" ? "./" : r, res.clone());
        return res;
      } catch (_) {
        return (await c.match(r.mode === "navigate" ? "./" : r, {ignoreSearch: true})) || (await c.match("index.html")) || Response.error();
      }
    })());
    return;
  }
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    const hit = await c.match(r, {ignoreSearch: true});
    if (hit) return hit;
    const res = await fetch(r);
    if (res && res.ok) c.put(r, res.clone());
    return res;
  })());
});
