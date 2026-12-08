'use strict';
const VERSION = 'fc12ac1f6f3d';
const CACHE = 'doctors-app-' + VERSION + '-n1';
const ASSETS = [
  "assets/AssetManifest.bin",
  "assets/AssetManifest.bin.json",
  "assets/FontManifest.json",
  "assets/NOTICES",
  "assets/assets/avatars/doctor_round.png",
  "assets/assets/config.json",
  "assets/assets/directory.json",
  "assets/assets/fonts/AmiriQuran-Regular.ttf",
  "assets/assets/fonts/Tajawal-Bold.ttf",
  "assets/assets/fonts/Tajawal-Medium.ttf",
  "assets/assets/fonts/Tajawal-Regular.ttf",
  "assets/fonts/MaterialIcons-Regular.otf",
  "assets/packages/flutter_local_notifications_web/web/notifications_service_worker.js",
  "assets/packages/material_ui/shaders/ink_sparkle.frag",
  "assets/shaders/ink_sparkle.frag",
  "assets/shaders/stretch_effect.frag",
  "canvaskit/canvaskit.js",
  "canvaskit/canvaskit.js.symbols",
  "canvaskit/canvaskit.wasm",
  "canvaskit/chromium/canvaskit.js",
  "canvaskit/chromium/canvaskit.js.symbols",
  "canvaskit/chromium/canvaskit.wasm",
  "canvaskit/skwasm.js",
  "canvaskit/skwasm.js.symbols",
  "canvaskit/skwasm.wasm",
  "canvaskit/skwasm_heavy.js",
  "canvaskit/skwasm_heavy.js.symbols",
  "canvaskit/skwasm_heavy.wasm",
  "canvaskit/webparagraph/canvaskit.js",
  "canvaskit/webparagraph/canvaskit.js.symbols",
  "canvaskit/webparagraph/canvaskit.wasm",
  "canvaskit/wimp.js",
  "canvaskit/wimp.js.symbols",
  "canvaskit/wimp.wasm",
  "favicon.png",
  "flutter.js",
  "flutter.js.map",
  "flutter_bootstrap.js",
  "flutter_service_worker.js",
  "icons/Icon-192.png",
  "icons/Icon-512.png",
  "icons/Icon-maskable-192.png",
  "icons/Icon-maskable-512.png",
  "index.html",
  "main.dart.js",
  "manifest.json",
  "version.json"
];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    // addAll fails the whole install if one file 404s; add them one by one.
    await Promise.all(ASSETS.map(async (url) => {
      try { await cache.add(new Request(url, { cache: 'reload' })); } catch (e) {}
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    const stale = keys.filter((k) => k !== CACHE);
    const upgrading = stale.some((k) => k.startsWith('doctors-app-'));
    await Promise.all(stale.map((k) => caches.delete(k)));
    await self.clients.claim();
    // First load after an upgrade may already have been served from the old
    // cache. Reload those windows once so they get the new HTML immediately.
    if (upgrading) {
      const list = await self.clients.matchAll({ type: 'window' });
      await Promise.all(list.map((c) => { try { return c.navigate(c.url); } catch (e) { return null; } }));
    }
  })());
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  const isHtml = req.mode === 'navigate' || /\/index\.html$/.test(url.pathname) || /\/$/.test(url.pathname);

  if (isHtml) {
    // Network first: a returning visitor must always get fresh HTML. Cache is
    // only the offline fallback.
    event.respondWith((async () => {
      const cache = await caches.open(CACHE);
      try {
        const res = await fetch(req, { cache: 'no-store' });
        if (res && res.status === 200 && res.type === 'basic') {
          const copy = res.clone();
          cache.put(req.mode === 'navigate' ? 'index.html' : req, copy).catch(() => {});
        }
        return res;
      } catch (e) {
        const hit = (await cache.match('index.html')) || (await cache.match(req, { ignoreSearch: true }));
        if (hit) return hit;
        return new Response('offline', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
      }
    })());
    return;
  }

  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(req, { ignoreSearch: false });
    if (hit) return hit;
    try {
      const res = await fetch(req);
      if (res && res.status === 200 && res.type === 'basic') cache.put(req, res.clone());
      return res;
    } catch (e) {
      return new Response('', { status: 504 });
    }
  })());
});
