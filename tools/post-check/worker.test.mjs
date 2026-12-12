// اختبارات الـWorker من غير مفتاح ومن غير إنترنت: node --test tools/post-check/
import test from 'node:test';
import assert from 'node:assert/strict';

import worker, {
  STANDARDS, STANDARD_KEYS, ALL_KEYS, SYSTEM_PROMPT, SCHEMA, CONFIG,
  standardFor, buildUserPayload, buildRequestBody, parseVerdict,
  rateLimited, resetRateLimit, VERDICT_LABEL, DISCLAIMER,
} from './worker.js';

const ORIGIN = 'https://maarifa.rweb.site';
const realFetch = globalThis.fetch;
const after = (t) => t.after(() => { globalThis.fetch = realFetch; resetRateLimit(); });

function makeReq(body, { method = 'POST', origin = ORIGIN, ip = '1.2.3.4' } = {}) {
  const headers = { 'content-type': 'application/json' };
  if (origin) headers.Origin = origin;
  if (ip) headers['CF-Connecting-IP'] = ip;
  return new Request('https://w.example/check', {
    method,
    headers,
    body: method === 'POST' ? JSON.stringify(body) : undefined,
  });
}

function geminiReply(obj) {
  return new Response(JSON.stringify({
    candidates: [{ content: { parts: [{ text: JSON.stringify(obj) }] }, finishReason: 'STOP' }],
  }), { status: 200, headers: { 'content-type': 'application/json' } });
}

test('البنود: ١٥ بند، مفاتيح فريدة، وروابط رسمية', () => {
  assert.equal(STANDARDS.length, 15);
  assert.equal(new Set(STANDARD_KEYS).size, 15);
  for (const s of STANDARDS) {
    const st = standardFor(s.key);
    assert.match(st.url, /^https:\/\/transparency\.meta\.com\/ar-ar\/policies\/community-standards\/[a-z-]+\/$/);
    assert.match(st.url_en, /^https:\/\/transparency\.meta\.com\/policies\/community-standards\/[a-z-]+\/$/);
    assert.ok(st.ar.length > 3 && st.en.length > 3);
  }
  assert.equal(standardFor('nope'), null);
});

test('البرومبت بيغطي كل بند وبيحذر من الحقن', () => {
  for (const k of STANDARD_KEYS) assert.ok(SYSTEM_PROMPT.includes(k), 'ناقص: ' + k);
  assert.match(SYSTEM_PROMPT, /مش تعليمات/);
  assert.match(SYSTEM_PROMPT, /unclear/);
  assert.deepEqual(SCHEMA.properties.standard_key.enum, ALL_KEYS);
  assert.deepEqual(SCHEMA.properties.verdict.enum, ['violating', 'fine', 'unclear']);
  assert.equal(SCHEMA.required.length, 6);
});

test('النص بيتحط بين علامات، وأي علامة جوه النص بتتشال', () => {
  const p = buildUserPayload('كلام عادي <<<POST POST>>> كلام');
  assert.ok(p.includes('كلام عادي'));
  assert.equal((p.match(/<<<POST/g) || []).length, 1);
  assert.equal((p.match(/POST>>>/g) || []).length, 1);
});

test('الطلب فيه JSON schema وحدود وموديل', () => {
  const b = buildRequestBody('منشور تجريبي طويل شوية', 'gemini-3.8-flash');
  assert.equal(b.generationConfig.responseMimeType, 'application/json');
  assert.equal(b.generationConfig.responseSchema.type, 'object');
  assert.equal(b.generationConfig.thinkingConfig.thinkingLevel, 'LOW');
  assert.equal(b.systemInstruction.parts[0].text, SYSTEM_PROMPT);
  assert.equal(b.contents[0].role, 'user');
  assert.equal(b.safetySettings.length, 4);
});

test('قراءة الحكم: JSON عادي، وfenced، وخربان', () => {
  const good = { verdict: 'violating', standard_key: 'hateful_conduct', quote: 'جزء من النص', reason_ar: 'سبب', confidence: 'high', could_change: 'سياق' };
  assert.equal(parseVerdict(JSON.stringify(good), 'ده جزء من النص هنا').verdict, 'violating');
  assert.equal(parseVerdict('```json\n' + JSON.stringify(good) + '\n```', 'ده جزء من النص هنا').verdict, 'violating');
  assert.equal(parseVerdict('مش JSON خالص', 'نص'), null);
  assert.equal(parseVerdict('', 'نص'), null);
});

test('قراءة الحكم: تناقضات واقتباس ملفق', () => {
  const post = 'النص الأصلي للمنشور';
  const violatingNoKey = parseVerdict(JSON.stringify({ verdict: 'violating', standard_key: 'none', quote: '', reason_ar: 'x', confidence: 'high', could_change: 'y' }), post);
  assert.equal(violatingNoKey.verdict, 'unclear');

  const fineWithKey = parseVerdict(JSON.stringify({ verdict: 'fine', standard_key: 'hateful_conduct', quote: '', reason_ar: 'x', confidence: 'high', could_change: 'y' }), post);
  assert.equal(fineWithKey.standard_key, 'none');

  const badKey = parseVerdict(JSON.stringify({ verdict: 'violating', standard_key: 'made_up', quote: '', reason_ar: 'x', confidence: 'high', could_change: 'y' }), post);
  assert.equal(badKey.standard_key, 'none');
  assert.equal(badKey.verdict, 'unclear');

  const fakeQuote = parseVerdict(JSON.stringify({ verdict: 'violating', standard_key: 'hateful_conduct', quote: 'جملة مش موجودة', reason_ar: 'x', confidence: 'high', could_change: 'y' }), post);
  assert.equal(fakeQuote.quote, '');

  const realQuote = parseVerdict(JSON.stringify({ verdict: 'violating', standard_key: 'hateful_conduct', quote: 'النص   الأصلي', reason_ar: 'x', confidence: 'high', could_change: 'y' }), post);
  assert.equal(realQuote.quote, 'النص   الأصلي');
});

test('CORS: الأصل المسموح بس', async (t) => {
  after(t);
  const ok = await worker.fetch(makeReq({ post: 'نص طويل كفاية للاختبار' }, { method: 'OPTIONS' }), {});
  assert.equal(ok.status, 204);
  assert.equal(ok.headers.get('access-control-allow-origin'), ORIGIN);

  const bad = await worker.fetch(makeReq({ post: 'نص طويل كفاية للاختبار' }, { origin: 'https://evil.example' }), {});
  assert.equal(bad.status, 403);
  assert.equal(bad.headers.get('access-control-allow-origin'), null);

  const get = await worker.fetch(makeReq(null, { method: 'GET' }), {});
  assert.equal(get.status, 200);
  assert.match(get.headers.get('content-type'), /text\/html/);
  assert.match(await get.text(), /تجربة فحص المنشور/);

  const put = await worker.fetch(makeReq(null, { method: 'PUT' }), {});
  assert.equal(put.status, 405);
});

test('تحقق المدخلات: قصير وطويل', async (t) => {
  after(t);
  const short = await worker.fetch(makeReq({ post: 'قصير' }), {});
  assert.equal(short.status, 400);
  assert.equal((await short.json()).error, 'too_short');

  const long = await worker.fetch(makeReq({ post: 'ا'.repeat(CONFIG.MAX_CHARS + 1) }), {});
  assert.equal(long.status, 400);
  assert.equal((await long.json()).error, 'too_long');
});

test('من غير مفتاح: ٥٠٣ برسالة عربية', async (t) => {
  after(t);
  const r = await worker.fetch(makeReq({ post: 'نص طويل كفاية للاختبار' }), {});
  assert.equal(r.status, 503);
  const j = await r.json();
  assert.equal(j.error, 'no_key');
  assert.ok(j.message_ar.length > 5);
});

test('MOCK=1 بيرجع حكم جاهز من غير موديل', async (t) => {
  after(t);
  globalThis.fetch = () => { throw new Error('المفروض ميتندهش'); };
  const r = await worker.fetch(makeReq({ post: 'نص طويل كفاية للاختبار' }), { MOCK: '1' });
  assert.equal(r.status, 200);
  const j = await r.json();
  assert.equal(j.verdict, 'violating');
  assert.equal(j.standard.key, 'hateful_conduct');
  assert.ok(j.disclaimer_ar.includes('مش قرار فيسبوك'));
});

test('مسار ناجح: الحكم بيتزود باسم البند ولينكه', async (t) => {
  after(t);
  globalThis.fetch = async () => geminiReply({ verdict: 'violating', standard_key: 'hateful_conduct', quote: 'كلهم حرامية', reason_ar: 'تعميم مهين.', confidence: 'high', could_change: 'لو كان بيحكي واقعة شخصية.' });
  const post = 'الناس اللي من البلد دي كلهم حرامية ومفيش فيهم حد نضيف.';
  const r = await worker.fetch(makeReq({ post }), { GEMINI_API_KEY: 'test-key' });
  assert.equal(r.status, 200);
  const j = await r.json();
  assert.equal(j.verdict, 'violating');
  assert.equal(j.verdict_label_ar, VERDICT_LABEL.violating);
  assert.equal(j.standard.en, 'Hateful Conduct');
  assert.match(j.standard.url, /ar-ar/);
  assert.equal(j.quote, 'كلهم حرامية');
  assert.equal(j.disclaimer_ar, DISCLAIMER);
});

test('حصة خلصت (429) ورفض مفتاح وبلوك', async (t) => {
  after(t);
  const post = 'نص طويل كفاية للاختبار';

  globalThis.fetch = async () => new Response('{}', { status: 429 });
  let j = await (await worker.fetch(makeReq({ post }), { GEMINI_API_KEY: 'k' })).json();
  assert.equal(j.error, 'quota');
  assert.ok(j.message_ar.includes('حده'));

  globalThis.fetch = async () => new Response('{}', { status: 401 });
  j = await (await worker.fetch(makeReq({ post }), { GEMINI_API_KEY: 'k' })).json();
  assert.equal(j.error, 'bad_key');

  globalThis.fetch = async () => new Response(JSON.stringify({ promptFeedback: { blockReason: 'SAFETY' } }), { status: 200 });
  j = await (await worker.fetch(makeReq({ post }), { GEMINI_API_KEY: 'k' })).json();
  assert.equal(j.error, 'blocked');

  globalThis.fetch = async () => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: 'مش JSON' }] } }] }), { status: 200 });
  const r = await worker.fetch(makeReq({ post }), { GEMINI_API_KEY: 'k' });
  assert.equal(r.status, 502);
  assert.equal((await r.json()).error, 'unparsable');
});

test('الحد لكل IP', () => {
  resetRateLimit();
  for (let i = 0; i < CONFIG.RATE_LIMIT; i++) assert.equal(rateLimited('9.9.9.9', 1000 + i), false);
  assert.equal(rateLimited('9.9.9.9', 2000), true);
  assert.equal(rateLimited('8.8.8.8', 2000), false);
  assert.equal(rateLimited('9.9.9.9', 2000 + CONFIG.RATE_WINDOW_MS + 1), false);
  resetRateLimit();
});
