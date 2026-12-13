/**
 * اختبارات مسارات الـWorker نفسها: /push/key و/push/subscribe و/push/send و/push/stats،
 * والتأكد إن مسار الفحص القديم لسه شغال زي ما هو.
 * التشغيل: node --test worker/routes.test.mjs
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import worker from './index.js';
import { b64urlEncode } from './push.js';

const SITE = 'https://maarifa.rweb.site';

function memoryKv() {
  const map = new Map();
  return {
    map,
    async get(k, type) { const v = map.get(k); if (v == null) return null; return type === 'json' ? JSON.parse(v) : v; },
    async put(k, v) { map.set(k, v); },
    async delete(k) { map.delete(k); },
    async list({ prefix = '' } = {}) {
      return { keys: [...map.keys()].filter((k) => k.startsWith(prefix)).sort().map((name) => ({ name })), list_complete: true };
    },
  };
}

function env(extra = {}) {
  return { PUSH_SUBS: memoryKv(), ADMIN_TOKEN: 'secret-admin-token', MOCK: '1', ...extra };
}

function req(method, path, { body, origin = SITE, headers = {} } = {}) {
  const h = { ...headers };
  if (origin) h.origin = origin;
  if (body !== undefined) h['content-type'] = 'application/json';
  return new Request('https://maarifa-post-check.example.workers.dev' + path, {
    method,
    headers: h,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function fakeBrowser() {
  const pair = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const raw = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey));
  const auth = crypto.getRandomValues(new Uint8Array(16));
  return {
    pair,
    auth,
    subscription: {
      endpoint: `https://push.example.test/send/${b64urlEncode(crypto.getRandomValues(new Uint8Array(9)))}`,
      keys: { p256dh: b64urlEncode(raw), auth: b64urlEncode(auth) },
    },
  };
}

async function hkdf(ikm, salt, info, length) {
  const key = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, key, length * 8);
  return new Uint8Array(bits);
}

async function decryptAsBrowser(browser, body) {
  const salt = body.slice(0, 16);
  const idlen = body[20];
  const asPublic = body.slice(21, 21 + idlen);
  const cipher = body.slice(21 + idlen);
  const asKey = await crypto.subtle.importKey('raw', asPublic, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const ecdh = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: asKey }, browser.pair.privateKey, 256));
  const info = new Uint8Array([...new TextEncoder().encode('WebPush: info\0'), ...b64urlDecode(browser.subscription.keys.p256dh), ...asPublic]);
  const ikm = await hkdf(ecdh, browser.auth, info, 32);
  const cek = await hkdf(ikm, salt, new TextEncoder().encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(ikm, salt, new TextEncoder().encode('Content-Encoding: nonce\0'), 12);
  const aesKey = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['decrypt']);
  const plain = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: nonce }, aesKey, cipher));
  return new TextDecoder().decode(plain.slice(0, -1));
}

const b64urlDecode = (str) => {
  const s = String(str).replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(s + '='.repeat(s.length % 4 ? 4 - (s.length % 4) : 0));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
};

test('GET /push/key بيرجّع المفتاح العام', async () => {
  const res = await worker.fetch(req('GET', '/push/key'), env());
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(b64urlDecode(body.publicKey).length, 65);
  assert.equal(res.headers.get('access-control-allow-origin'), SITE);
});

test('الاشتراك بيتحفظ، والإحصاء بيتقرا بالتوكن', async () => {
  const e = env();
  const browser = await fakeBrowser();
  const sub = await worker.fetch(req('POST', '/push/subscribe', { body: { subscription: browser.subscription } }), e);
  assert.equal(sub.status, 200);
  assert.deepEqual(await sub.json(), { ok: true });

  const noAuth = await worker.fetch(req('GET', '/push/stats'), e);
  assert.equal(noAuth.status, 401);

  const stats = await worker.fetch(req('GET', '/push/stats', { headers: { authorization: 'Bearer secret-admin-token' } }), e);
  assert.deepEqual(await stats.json(), { count: 1 });
});

test('الإرسال محتاج توكن، وبعد كده بيوصل مشفّر', async () => {
  const e = env();
  const browser = await fakeBrowser();
  await worker.fetch(req('POST', '/push/subscribe', { body: { subscription: browser.subscription } }), e);

  const denied = await worker.fetch(req('POST', '/push/send', { body: { title: 'أ', body: 'ب' } }), e);
  assert.equal(denied.status, 401);
  const wrong = await worker.fetch(req('POST', '/push/send', { body: { title: 'أ', body: 'ب' }, headers: { authorization: 'Bearer nope' } }), e);
  assert.equal(wrong.status, 401);

  const calls = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => { calls.push({ url, init }); return new Response(null, { status: 201 }); };
  try {
    const res = await worker.fetch(req('POST', '/push/send', {
      body: { title: 'جديد على الموقع', body: 'شرح جديد اتضاف', url: '/t/new/' },
      headers: { authorization: 'Bearer secret-admin-token' },
    }), e);
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { total: 1, sent: 1, failed: 0, removed: 0 });
    const got = JSON.parse(await decryptAsBrowser(browser, new Uint8Array(calls[0].init.body)));
    assert.equal(got.title, 'جديد على الموقع');
    assert.equal(got.url, '/t/new/');
  } finally {
    globalThis.fetch = realFetch;
  }
});

test('إلغاء الاشتراك بيشيله', async () => {
  const e = env();
  const browser = await fakeBrowser();
  await worker.fetch(req('POST', '/push/subscribe', { body: { subscription: browser.subscription } }), e);
  const off = await worker.fetch(req('POST', '/push/unsubscribe', { body: { endpoint: browser.subscription.endpoint } }), e);
  assert.deepEqual(await off.json(), { ok: true });
  const stats = await worker.fetch(req('GET', '/push/stats', { headers: { authorization: 'Bearer secret-admin-token' } }), e);
  assert.deepEqual(await stats.json(), { count: 0 });
});

test('من غير KV المسارات بترجع خطأ واضح', async () => {
  const res = await worker.fetch(req('GET', '/push/key'), {});
  assert.equal(res.status, 503);
  assert.equal((await res.json()).error, 'no_kv');
});

test('الأصل الغريب مرفوض على مسارات الإشعارات', async () => {
  const res = await worker.fetch(req('POST', '/push/subscribe', { body: {}, origin: 'https://evil.example' }), env());
  assert.equal(res.status, 403);
});

test('مسار فحص المنشور لسه شغال زي الأول', async () => {
  const res = await worker.fetch(req('POST', '/check', { body: { post: 'ده منشور تجريبي طويل شوية للاختبار.' } }), env());
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.verdict, 'violating');
  assert.ok(body.disclaimer_ar);
});

test('صفحة التجربة على الجذر زي ما هي، والمسار الغريب 404', async () => {
  const page = await worker.fetch(req('GET', '/', { origin: null }), env());
  assert.equal(page.status, 200);
  assert.match(await page.text(), /تجربة فحص المنشور/);
  const missing = await worker.fetch(req('GET', '/nope', { origin: null }), env());
  assert.equal(missing.status, 404);
});
