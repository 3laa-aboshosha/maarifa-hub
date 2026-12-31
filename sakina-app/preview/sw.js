/* سكينة — بيحفظ هيكل الصفحة عشان تفتح من غير إنترنت. الصوت بيتجاب من الشبكة لحظة التشغيل. */
const CACHE = 'sakina-v5f-preview';
const SHELL = ['./', './index.html', './app.css', './app.js', './photos.js', './quran.json.gz', './catalog.json', './manifest.webmanifest', './site-logo.png',
               './icon-192.png', './icon-512.png', './apple-touch-icon.png', './favicon-32.png',
               './ReadexPro.ttf', './ArefRuqaa-Bold.ttf'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).catch(() => {}).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (url.origin !== location.origin) return;      // الصوت والكتالوج من بره ما بيتقاطعوش
  if (e.request.method !== 'GET') return;
  const isNav = e.request.mode === 'navigate' || (e.request.headers.get('accept') || '').includes('text/html');
  if (isNav) {
    e.respondWith(fetch(e.request).then(res => {
      const copy = res.clone();
      caches.open(CACHE).then(c => c.put(e.request, copy)).catch(() => {});
      return res;
    }).catch(() => caches.match(e.request).then(hit => hit || caches.match('./index.html'))));
    return;
  }
  e.respondWith(caches.match(e.request).then(hit => {
    const fresh = fetch(e.request).then(res => {
      const copy = res.clone();
      caches.open(CACHE).then(c => c.put(e.request, copy)).catch(() => {});
      return res;
    }).catch(() => hit || caches.match('./index.html'));
    return hit || fresh;
  }));
});
