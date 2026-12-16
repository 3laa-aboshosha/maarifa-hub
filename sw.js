const V='maarifa-v4',CORE=['./','./quiz/','assets/1-site-font.css'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(V).then(c=>c.addAll(CORE)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==V).map(x=>caches.delete(x)))).then(()=>self.clients.claim()))});
const OFFLINE='<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>مش متصل | موسوعة المعرفة</title><style>body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:radial-gradient(1100px 420px at 70% -160px,#122a63 0%,#070d20 55%,#050a18 100%);color:#e8eefc;font-family:"Segoe UI",Tahoma,Arial,sans-serif;line-height:1.9;padding:22px;text-align:center}main{max-width:420px}a{display:inline-block;margin-top:14px;padding:10px 18px;border-radius:8px;background:linear-gradient(135deg,#2563eb,#7c3aed);color:#fff;text-decoration:none;font-weight:700}button{margin-top:10px;margin-inline-start:8px;padding:10px 18px;border:1px solid #24376a;border-radius:12px;background:#0b1330;color:#cfe0ff;font:inherit;font-weight:700;cursor:pointer}p{color:#93a3c9;font-size:14px}</style><main><h1>مش متصل بالنت</h1><p>الصفحة اللي طلبتها مش محفوظة على جهازك، والاتصال واقف دلوقتي. جرّب تاني لما الشبكة ترجع.</p><a href="./">ارجع للرئيسية</a><button onclick="location.reload()">جرّب تاني</button></main></html>';
self.addEventListener('fetch',e=>{
  const r=e.request;
  if(r.method!=='GET'||new URL(r.url).origin!==location.origin)return;
  e.respondWith(fetch(r).then(res=>{
    if(res.ok){const cp=res.clone();caches.open(V).then(c=>c.put(r,cp))}
    return res;
  }).catch(()=>caches.match(r,{ignoreSearch:true}).then(m=>{
    if(m)return m;
    if(r.mode==='navigate')return new Response(OFFLINE,{status:200,headers:{'Content-Type':'text/html; charset=utf-8'}});
  })));
});

// إشعارات الويب: بتوصل من الـWorker، والضغط عليها بيفتح الصفحة اللي في الإشعار.
self.addEventListener('push', function (e) {
  var d = {};
  try { d = e.data ? e.data.json() : {}; } catch (_) { d = { body: e.data ? e.data.text() : '' }; }
  e.waitUntil(self.registration.showNotification(d.title || 'موسوعة المعرفة', {
    body: d.body || '',
    icon: '/assets/1-appicon192.png',
    badge: '/assets/1-appicon192.png',
    dir: 'rtl',
    lang: 'ar',
    tag: d.tag || 'maarifa',
    data: { url: d.url || '/' }
  }));
});

self.addEventListener('notificationclick', function (e) {
  e.notification.close();
  var url = (e.notification.data && e.notification.data.url) || '/';
  var full = new URL(url, self.location.origin).href;
  e.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (list) {
    for (var i = 0; i < list.length; i++) {
      if (list[i].url === full && 'focus' in list[i]) return list[i].focus();
    }
    return clients.openWindow(full);
  }));
});
