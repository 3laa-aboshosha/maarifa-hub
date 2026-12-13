/**
 * إشعارات الويب (Web Push) لموقع موسوعة المعرفة.
 *
 * كل حاجة بتتنفذ على الـWorker: تشفير الرسالة (aes128gcm)، توقيع VAPID (ES256)،
 * وتخزين الاشتراكات في KV. مفيش أي مفتاح خاص في المستودع: مفتاح VAPID بيتولّد
 * جوه الـWorker أول مرة ويخزن في KV نفسه.
 */

const VAPID_KEY = 'meta:vapid';
const SUB_PREFIX = 'sub:';
const VAPID_SUBJECT = 'https://maarifa.rweb.site/';
const RECORD_SIZE = 4096;

/* ---------- أدوات ترميز ---------- */

export function b64urlEncode(bytes) {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let s = '';
  for (let i = 0; i < arr.length; i++) s += String.fromCharCode(arr[i]);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function b64urlDecode(str) {
  const s = String(str).replace(/-/g, '+').replace(/_/g, '/');
  const pad = s.length % 4 ? '='.repeat(4 - (s.length % 4)) : '';
  const bin = atob(s + pad);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

const utf8 = (s) => new TextEncoder().encode(s);
const text = (b) => new TextDecoder().decode(b);
const concat = (...parts) => {
  const total = parts.reduce((n, p) => n + p.length, 0);
  const out = new Uint8Array(total);
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
};

async function sha256Hex(str) {
  const d = await crypto.subtle.digest('SHA-256', utf8(str));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/* ---------- مفاتيح VAPID ---------- */

/** يولّد زوج مفاتيح VAPID (P-256) بصيغة JWK، ويخزنه في KV أول مرة. */
export async function getVapid(env) {
  if (!env.PUSH_SUBS) throw new Error('no_kv');
  const stored = await env.PUSH_SUBS.get(VAPID_KEY, 'json');
  if (stored && stored.d && stored.x && stored.y) return { jwk: stored, publicKey: vapidPublicKey(stored) };

  const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const jwk = await crypto.subtle.exportKey('jwk', pair.privateKey);
  const record = { kty: jwk.kty, crv: jwk.crv, x: jwk.x, y: jwk.y, d: jwk.d };
  await env.PUSH_SUBS.put(VAPID_KEY, JSON.stringify(record));
  return { jwk: record, publicKey: vapidPublicKey(record) };
}

/** المفتاح العام بصيغة غير مضغوطة (65 بايت) اللي المتصفح محتاجها. */
export function vapidPublicKey(jwk) {
  const x = b64urlDecode(jwk.x);
  const y = b64urlDecode(jwk.y);
  return concat(new Uint8Array([4]), x, y);
}

async function vapidPrivateKey(jwk) {
  return crypto.subtle.importKey(
    'jwk',
    { kty: jwk.kty || 'EC', crv: jwk.crv || 'P-256', x: jwk.x, y: jwk.y, d: jwk.d, ext: true },
    { name: 'ECDSA', namedCurve: 'P-256' },
    false,
    ['sign'],
  );
}

/** توقيع JWT بصيغة VAPID (ES256) للـpush service. */
export async function vapidJwt(endpoint, jwk, now = Date.now()) {
  const aud = new URL(endpoint).origin;
  const header = b64urlEncode(utf8(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const payload = b64urlEncode(utf8(JSON.stringify({
    aud,
    exp: Math.floor(now / 1000) + 12 * 3600,
    sub: VAPID_SUBJECT,
  })));
  const signingInput = utf8(`${header}.${payload}`);
  const key = await vapidPrivateKey(jwk);
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, signingInput);
  return `${header}.${payload}.${b64urlEncode(new Uint8Array(sig))}`;
}

/* ---------- تشفير الرسالة (RFC 8291 / aes128gcm) ---------- */

async function hkdf(ikm, salt, info, length) {
  const key = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, key, length * 8);
  return new Uint8Array(bits);
}

/**
 * يبني جسم الطلب المشفّر لمشترك واحد.
 * subscription: { endpoint, keys: { p256dh, auth } }
 */
export async function encryptPayload(subscription, payload, saltOverride) {
  const uaPublic = b64urlDecode(subscription.keys.p256dh);
  const authSecret = b64urlDecode(subscription.keys.auth);

  const asPair = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const asPublic = new Uint8Array(await crypto.subtle.exportKey('raw', asPair.publicKey));

  const uaKey = await crypto.subtle.importKey('raw', uaPublic, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const ecdh = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: uaKey }, asPair.privateKey, 256));

  const salt = saltOverride || crypto.getRandomValues(new Uint8Array(16));
  const keyInfo = concat(utf8('WebPush: info\0'), uaPublic, asPublic);
  const ikm = await hkdf(ecdh, authSecret, keyInfo, 32);
  const cek = await hkdf(ikm, salt, utf8('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(ikm, salt, utf8('Content-Encoding: nonce\0'), 12);

  const plaintext = concat(typeof payload === 'string' ? utf8(payload) : payload, new Uint8Array([2]));
  const aesKey = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, aesKey, plaintext));

  const rs = new Uint8Array(4);
  new DataView(rs.buffer).setUint32(0, RECORD_SIZE);
  return concat(salt, rs, new Uint8Array([asPublic.length]), asPublic, cipher);
}

/* ---------- الإرسال ---------- */

/** يبعت إشعار لمشترك واحد. بيرجّع { ok, status, gone } */
export async function sendPush(subscription, payload, jwk, now = Date.now()) {
  const body = await encryptPayload(subscription, payload);
  const jwt = await vapidJwt(subscription.endpoint, jwk, now);
  const res = await fetch(subscription.endpoint, {
    method: 'POST',
    headers: {
      'content-type': 'application/octet-stream',
      'content-encoding': 'aes128gcm',
      'ttl': '86400',
      'urgency': 'normal',
      'authorization': `vapid t=${jwt}, k=${b64urlEncode(vapidPublicKey(jwk))}`,
    },
    body,
  });
  return { ok: res.ok, status: res.status, gone: res.status === 404 || res.status === 410 };
}

/* ---------- التخزين ---------- */

export async function saveSubscription(env, subscription) {
  if (!env.PUSH_SUBS) throw new Error('no_kv');
  if (!subscription || typeof subscription.endpoint !== 'string') throw new Error('bad_subscription');
  if (!subscription.keys || !subscription.keys.p256dh || !subscription.keys.auth) throw new Error('bad_subscription');
  const key = SUB_PREFIX + (await sha256Hex(subscription.endpoint)).slice(0, 40);
  const value = JSON.stringify({ endpoint: subscription.endpoint, keys: { p256dh: subscription.keys.p256dh, auth: subscription.keys.auth } });
  await env.PUSH_SUBS.put(key, value);
  return key;
}

export async function removeSubscription(env, endpoint) {
  if (!env.PUSH_SUBS) throw new Error('no_kv');
  const key = SUB_PREFIX + (await sha256Hex(String(endpoint))).slice(0, 40);
  await env.PUSH_SUBS.delete(key);
  return key;
}

export async function listSubscriptions(env) {
  if (!env.PUSH_SUBS) throw new Error('no_kv');
  const out = [];
  let cursor;
  do {
    const page = await env.PUSH_SUBS.list({ prefix: SUB_PREFIX, cursor });
    for (const k of page.keys) {
      const v = await env.PUSH_SUBS.get(k.name, 'json');
      if (v && v.endpoint) out.push({ key: k.name, subscription: v });
    }
    cursor = page.list_complete ? undefined : page.cursor;
  } while (cursor);
  return out;
}

/** يبعت إعلان لكل المشتركين، ويشيل الاشتراكات الميتة. */
export async function broadcast(env, message, now = Date.now()) {
  const { jwk } = await getVapid(env);
  const subs = await listSubscriptions(env);
  const payload = JSON.stringify(message);
  let sent = 0, failed = 0, removed = 0;
  for (const { key, subscription } of subs) {
    try {
      const r = await sendPush(subscription, payload, jwk, now);
      if (r.ok) sent++;
      else {
        failed++;
        if (r.gone) { await env.PUSH_SUBS.delete(key); removed++; }
      }
    } catch {
      failed++;
    }
  }
  return { total: subs.length, sent, failed, removed };
}
