/* يحفظ هيكل الصفحة عشان تفتح من غير إنترنت. المواعيد نفسها ما بتتحفظش هنا: بتتجيب من الهيئة لحظة البحث. */
const CACHE = 'qatarek-v8';
const SHELL = ['./', './index.html', './app.css', './app.js', './stations.js', './manifest.webmanifest', './manifest-light.webmanifest', './manifest-black.webmanifest',
               './icon-192.png', './icon-512.png', './apple-touch-icon.png', './favicon-32.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (url.origin !== location.origin) return;          // بيانات الهيئة ما بتتقاطعش أبدًا
  if (e.request.method !== 'GET') return;

  /* التنقل (فتح الصفحة): من الشبكة الأول عشان الزائر يشوف آخر نسخة على طول،
     ولو مفيش نت يرجع للنسخة المحفوظة. */
  const isNav = e.request.mode === 'navigate' ||
    (e.request.headers.get('accept') || '').indexOf('text/html') !== -1;
  if (isNav) {
    e.respondWith(fetch(e.request).then(res => {
      const copy = res.clone();
      caches.open(CACHE).then(c => c.put(e.request, copy)).catch(() => {});
      return res;
    }).catch(() => caches.match(e.request).then(hit => hit || caches.match('./index.html'))));
    return;
  }

  /* باقي الملفات: من الكاش فورًا مع تحديث في الخلفية. */
  e.respondWith(caches.match(e.request).then(hit => {
    const fresh = fetch(e.request).then(res => {
      const copy = res.clone();
      caches.open(CACHE).then(c => c.put(e.request, copy)).catch(() => {});
      return res;
    }).catch(() => hit || caches.match('./index.html'));
    return hit || fresh;
  }));
});
