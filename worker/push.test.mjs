/**
 * اختبارات إشعارات الويب: تشفير الرسالة، توقيع VAPID، والتخزين والإرسال.
 * التشغيل: node --test worker/push.test.mjs
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  b64urlEncode, b64urlDecode, getVapid, vapidPublicKey, vapidJwt,
  encryptPayload, saveSubscription, removeSubscription, listSubscriptions, broadcast,
} from './push.js';

/** KV وهمي في الذاكرة بنفس واجهة Cloudflare KV اللي بنستخدمها. */
function memoryKv() {
  const map = new Map();
  return {
    map,
    async get(k, type) {
      const v = map.get(k);
      if (v == null) return null;
      return type === 'json' ? JSON.parse(v) : v;
    },
    async put(k, v) { map.set(k, v); },
    async delete(k) { map.delete(k); },
    async list({ prefix = '', cursor } = {}) {
      const keys = [...map.keys()].filter((k) => k.startsWith(prefix)).sort().map((name) => ({ name }));
      return { keys, list_complete: true, cursor: undefined };
    },
  };
}

/** متصفح وهمي: بيولّد مفاتيحه ويفك تشفير اللي بيوصله. */
async function fakeBrowser() {
  const pair = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const raw = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey));
  const auth = crypto.getRandomValues(new Uint8Array(16));
  return {
    pair,
    subscription: { endpoint: `https://push.example.test/send/${b64urlEncode(crypto.getRandomValues(new Uint8Array(9)))}`, keys: { p256dh: b64urlEncode(raw), auth: b64urlEncode(auth) } },
    auth,
  };
}

async function hkdf(ikm, salt, info, length) {
  const key = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, key, length * 8);
  return new Uint8Array(bits);
}

/** فك تشفير جسم الرسالة زي ما المتصفح بيعمل بالظبط. */
async function decryptAsBrowser(browser, body) {
  const salt = body.slice(0, 16);
  const rs = new DataView(body.buffer, body.byteOffset + 16, 4).getUint32(0);
  const idlen = body[20];
  const asPublic = body.slice(21, 21 + idlen);
  const cipher = body.slice(21 + idlen);
  assert.equal(rs, 4096);
  assert.equal(idlen, 65);

  const asKey = await crypto.subtle.importKey('raw', asPublic, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const ecdh = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: asKey }, browser.pair.privateKey, 256));

  const keyInfo = new Uint8Array([...new TextEncoder().encode('WebPush: info\0'), ...b64urlDecode(browser.subscription.keys.p256dh), ...asPublic]);
  const ikm = await hkdf(ecdh, browser.auth, keyInfo, 32);
  const cek = await hkdf(ikm, salt, new TextEncoder().encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(ikm, salt, new TextEncoder().encode('Content-Encoding: nonce\0'), 12);

  const aesKey = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['decrypt']);
  const plain = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: nonce }, aesKey, cipher));
  assert.equal(plain[plain.length - 1], 2, 'آخر بايت لازم يكون 0x02');
  return new TextDecoder().decode(plain.slice(0, -1));
}

test('التشفير يرجع للمتصفح نفس النص اللي اتبعت', async () => {
  const browser = await fakeBrowser();
  const payload = JSON.stringify({ title: 'جديد على الموقع', body: 'ششرح جديد اتضاف النهاردة.', url: '/t/new/' });
  const body = await encryptPayload(browser.subscription, payload);
  assert.equal(await decryptAsBrowser(browser, body), payload);
});

test('كل رسالة بتاخد salt مختلف', async () => {
  const browser = await fakeBrowser();
  const a = await encryptPayload(browser.subscription, 'x');
  const b = await encryptPayload(browser.subscription, 'x');
  assert.notDeepEqual(a.slice(0, 16), b.slice(0, 16));
});

test('توقيع VAPID سليم ومحتواه صح', async () => {
  const env = { PUSH_SUBS: memoryKv() };
  const { jwk, publicKey } = await getVapid(env);
  const endpoint = 'https://fcm.googleapis.com/fcm/send/xyz';
  const now = 1_700_000_000_000;
  const jwt = await vapidJwt(endpoint, jwk, now);
  const [h, p, s] = jwt.split('.');
  const header = JSON.parse(new TextDecoder().decode(b64urlDecode(h)));
  const claims = JSON.parse(new TextDecoder().decode(b64urlDecode(p)));
  assert.deepEqual(header, { typ: 'JWT', alg: 'ES256' });
  assert.equal(claims.aud, 'https://fcm.googleapis.com');
  assert.equal(claims.exp, Math.floor(now / 1000) + 12 * 3600);
  assert.equal(claims.sub, 'https://maarifa.rweb.site/');

  const key = await crypto.subtle.importKey('raw', publicKey, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
  const ok = await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, b64urlDecode(s), new TextEncoder().encode(`${h}.${p}`));
  assert.equal(ok, true);
});

test('مفتاح VAPID بيتولّد مرة واحدة ويفضل ثابت', async () => {
  const env = { PUSH_SUBS: memoryKv() };
  const first = await getVapid(env);
  const second = await getVapid(env);
  assert.equal(b64urlEncode(first.publicKey), b64urlEncode(second.publicKey));
  assert.equal(first.publicKey.length, 65);
  assert.ok(!JSON.stringify([...env.PUSH_SUBS.map.keys()]).includes('private'));
});

test('حفظ الاشتراك وقراءته وشيله', async () => {
  const env = { PUSH_SUBS: memoryKv() };
  const browser = await fakeBrowser();
  const key = await saveSubscription(env, browser.subscription);
  assert.match(key, /^sub:[0-9a-f]{40}$/);
  const list = await listSubscriptions(env);
  assert.equal(list.length, 1);
  assert.equal(list[0].subscription.endpoint, browser.subscription.endpoint);
  await removeSubscription(env, browser.subscription.endpoint);
  assert.equal((await listSubscriptions(env)).length, 0);
});

test('الإرسال بيوصل لكل المشتركين بالشكل الصح', async () => {
  const env = { PUSH_SUBS: memoryKv() };
  const a = await fakeBrowser();
  const b = await fakeBrowser();
  await saveSubscription(env, a.subscription);
  await saveSubscription(env, b.subscription);

  const calls = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    calls.push({ url, init });
    return new Response(null, { status: 201 });
  };
  try {
    const res = await broadcast(env, { title: 'جديد', body: 'منشور جديد', url: '/t/x/' });
    assert.deepEqual(res, { total: 2, sent: 2, failed: 0, removed: 0 });
    assert.equal(calls.length, 2);
    const auth = calls[0].init.headers.authorization;
    assert.match(auth, /^vapid t=[\w-]+\.[\w-]+\.[\w-]+, k=[\w-]+$/);
    assert.equal(calls[0].init.headers['content-encoding'], 'aes128gcm');
    const which = calls[0].url === a.subscription.endpoint ? a : b;
    const got = await decryptAsBrowser(which, new Uint8Array(calls[0].init.body));
    assert.equal(JSON.parse(got).title, 'جديد');
  } finally {
    globalThis.fetch = realFetch;
  }
});

test('الاشتراك الميت (410) بيتشال تلقائيًا', async () => {
  const env = { PUSH_SUBS: memoryKv() };
  const a = await fakeBrowser();
  const b = await fakeBrowser();
  await saveSubscription(env, a.subscription);
  await saveSubscription(env, b.subscription);

  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url) => new Response(null, { status: url === a.subscription.endpoint ? 410 : 201 });
  try {
    const res = await broadcast(env, { title: 't', body: 'b' });
    assert.equal(res.sent, 1);
    assert.equal(res.failed, 1);
    assert.equal(res.removed, 1);
    assert.equal((await listSubscriptions(env)).length, 1);
  } finally {
    globalThis.fetch = realFetch;
  }
});

test('من غير KV بيرجع خطأ واضح', async () => {
  await assert.rejects(() => getVapid({}), /no_kv/);
  await assert.rejects(() => saveSubscription({}, { endpoint: 'x', keys: { p256dh: 'a', auth: 'b' } }), /no_kv/);
});
