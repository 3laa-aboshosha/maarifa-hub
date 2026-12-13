/**
 * اختبارات الإشعار التلقائي بموضوع جديد (التشغيل الدوري جوه الـWorker).
 * التشغيل: node --test worker/topics.test.mjs
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import worker from './index.js';
import { slugsFromSitemap, pageTitle, checkTopics, cronStatus, GENERIC_TITLE, TEST_TITLE } from './topics.js';

const SITE = 'https://maarifa.rweb.site';

function memoryKv() {
  const map = new Map();
  return {
    map,
    async get(k, type) { const v = map.get(k); if (v == null) return null; return type === 'json' ? JSON.parse(v) : v; },
    async put(k, v) { map.set(k, String(v)); },
    async delete(k) { map.delete(k); },
    async list({ prefix = '' } = {}) {
      return { keys: [...map.keys()].filter((k) => k.startsWith(prefix)).sort().map((name) => ({ name })), list_complete: true };
    },
  };
}

function env(extra = {}) {
  return { PUSH_SUBS: memoryKv(), ADMIN_TOKEN: 'secret-admin-token', ...extra };
}

function sitemap(slugs) {
  const topicUrls = slugs.map((s) => `<url><loc>https://maarifa.rweb.site/t/${s}/</loc></url>`).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
<url><loc>https://maarifa.rweb.site/</loc></url>
${topicUrls}
<url><loc>https://maarifa.rweb.site/get/nazzel/</loc></url>
</urlset>`;
}

/** بيحاكي النت: sitemap جاهز، وكل صفحة موضوع ليها عنوان. */
function fakeFetch(pages, state) {
  return async (url) => {
    state.fetched.push(url);
    if (url.endsWith('/sitemap.xml')) return sitemap(state.slugs);
    const m = url.match(/\/t\/([a-z0-9-]+)\/$/);
    if (m && pages[m[1]] !== undefined) return `<html><body><h1>${pages[m[1]]}</h1></body></html>`;
    throw new Error('http_404');
  };
}

function sender(state) {
  return async (_env, message) => {
    state.sent.push(message);
    return { total: 1, sent: 1, failed: 0, removed: 0 };
  };
}

test('sitemap: بيطلع مسارات المواضيع بس', () => {
  const xml = `<?xml version="1.0"?><urlset>
    <url><loc>https://maarifa.rweb.site/</loc></url>
    <url><loc>https://maarifa.rweb.site/t/secret-codes/</loc></url>
    <url><loc>https://maarifa.rweb.site/t/imei-iphone</loc></url>
    <url><loc>https://maarifa.rweb.site/get/nazzel/</loc></url>
    <url><loc>https://example.com/t/not-ours/</loc></url>
  </urlset>`;
  assert.deepEqual(slugsFromSitemap(xml).sort(), ['imei-iphone', 'secret-codes']);
  assert.deepEqual(slugsFromSitemap(''), []);
});

test('العنوان: <h1> الأول، وبعده <title> من غير اسم الموقع', () => {
  assert.equal(pageTitle('<html><head><title>أ | موسوعة المعرفة</title></head><body><h1> عنوان الموضوع </h1></body></html>'), 'عنوان الموضوع');
  assert.equal(pageTitle('<html><head><title>عنوان من التايتل | موسوعة المعرفة</title></head><body></body></html>'), 'عنوان من التايتل');
  assert.equal(pageTitle('<h1>نص &amp; رمز</h1>'), 'نص & رمز');
  assert.equal(pageTitle(''), '');
});

test('أول تشغيل: بيسجل القايمة الأساسية ومبيبعتش مواضيع، وبيبعت إشعار تجربة واحد بس', async () => {
  const e = env();
  const state = { slugs: ['a-topic', 'b-topic'], fetched: [], sent: [] };
  const status = await checkTopics(e, {
    now: Date.parse('2026-12-13T14:55:00Z'),
    fetchText: fakeFetch({ 'a-topic': 'موضوع أ', 'b-topic': 'موضوع ب' }, state),
    send: sender(state),
  });

  assert.equal(status.baseline, true);
  assert.equal(status.new, 0);
  assert.equal(status.topics, 2);
  assert.equal(state.sent.length, 1, 'إشعار واحد بس: التجربة');
  assert.equal(state.sent[0].title, TEST_TITLE);
  assert.equal(state.sent[0].url, SITE + '/');
  assert.deepEqual(JSON.parse(e.PUSH_SUBS.map.get('meta:topics-seen')), ['a-topic', 'b-topic']);
  assert.ok(e.PUSH_SUBS.map.get('meta:cron-test-sent'));
});

test('نفس الـsitemap من غير جديد: مبيبعتش أي حاجة', async () => {
  const e = env();
  const state = { slugs: ['a-topic', 'b-topic'], fetched: [], sent: [] };
  const fetchText = fakeFetch({ 'a-topic': 'موضوع أ', 'b-topic': 'موضوع ب' }, state);
  const send = sender(state);
  await checkTopics(e, { now: Date.parse('2026-12-13T14:55:00Z'), fetchText, send });

  state.sent.length = 0;
  state.fetched.length = 0;
  const second = await checkTopics(e, { now: Date.parse('2026-12-13T15:55:00Z'), fetchText, send });

  assert.equal(second.baseline, false);
  assert.equal(second.new, 0);
  assert.equal(second.test_sent, false);
  assert.equal(state.sent.length, 0, 'مفيش أي إشعار');
  assert.equal(state.fetched.length, 1, 'قرا الـsitemap بس، ومفتحش صفحات');
});

test('موضوع جديد واحد: إشعار واحد بعنوان الموضوع ولينكه', async () => {
  const e = env();
  const state = { slugs: ['a-topic'], fetched: [], sent: [] };
  const pages = { 'a-topic': 'موضوع أ', 'new-topic': 'عنوان الموضوع الجديد' };
  const fetchText = fakeFetch(pages, state);
  const send = sender(state);
  await checkTopics(e, { now: 1, fetchText, send });

  state.slugs = ['a-topic', 'new-topic'];
  state.sent.length = 0;
  const status = await checkTopics(e, { now: 2, fetchText, send });

  assert.equal(status.new, 1);
  assert.equal(state.sent.length, 1);
  assert.equal(state.sent[0].title, GENERIC_TITLE);
  assert.equal(state.sent[0].body, 'عنوان الموضوع الجديد');
  assert.equal(state.sent[0].url, SITE + '/t/new-topic/');
});

test('أكتر من 3 مواضيع في تشغيل واحد: إشعار عام واحد على الصفحة الرئيسية', async () => {
  const e = env();
  const state = { slugs: ['a-topic'], fetched: [], sent: [] };
  const fetchText = fakeFetch({ 'a-topic': 'أ', b: 'ب', c: 'ج', d: 'د', f: 'ه' }, state);
  const send = sender(state);
  await checkTopics(e, { now: 1, fetchText, send });

  state.slugs = ['a-topic', 'b', 'c', 'd', 'f'];
  state.sent.length = 0;
  const status = await checkTopics(e, { now: 2, fetchText, send });

  assert.equal(status.new, 4);
  assert.equal(state.sent.length, 1);
  assert.equal(state.sent[0].url, SITE + '/');
});

test('لو الصفحة نفسها مش موجودة: لسه بيبعت، والنص بيرجع للعام', async () => {
  const e = env();
  const state = { slugs: ['a-topic'], fetched: [], sent: [] };
  const fetchText = fakeFetch({}, state);
  const send = sender(state);
  await checkTopics(e, { now: 1, fetchText, send });
  state.slugs = ['a-topic', 'brand-new'];
  state.sent.length = 0;
  const status = await checkTopics(e, { now: 2, fetchText, send });
  assert.equal(status.new, 1);
  assert.equal(state.sent[0].url, SITE + '/t/brand-new/');
  assert.equal(state.sent[0].body, 'فيه موضوع جديد على الموقع. افتح موسوعة المعرفة واقرأه.');
});

test('sitemap فاضي أو مش متاح: بيرمي خطأ ومش بيمسح القايمة القديمة', async () => {
  const e = env();
  const state = { slugs: ['a-topic'], fetched: [], sent: [] };
  const fetchText = fakeFetch({ 'a-topic': 'أ' }, state);
  const send = sender(state);
  await checkTopics(e, { now: 1, fetchText, send });
  const before = e.PUSH_SUBS.map.get('meta:topics-seen');

  state.slugs = [];
  await assert.rejects(() => checkTopics(e, { now: 2, fetchText, send }), /empty_sitemap/);
  assert.equal(e.PUSH_SUBS.map.get('meta:topics-seen'), before);
  assert.equal(JSON.parse(e.PUSH_SUBS.map.get('meta:cron-status')).error, 'empty_sitemap');

  await assert.rejects(
    () => checkTopics(e, { now: 3, fetchText: async () => { throw new Error('http_500'); }, send }),
    /http_500/,
  );
});

test('حالة التشغيل: never_ran قبل أول تشغيل، وبعدها بترجع آخر تشغيل', async () => {
  const e = env();
  assert.deepEqual(await cronStatus(e), { status: 'never_ran' });

  const state = { slugs: ['a-topic'], fetched: [], sent: [] };
  await checkTopics(e, {
    now: Date.parse('2026-12-13T14:55:00Z'),
    fetchText: fakeFetch({ 'a-topic': 'أ' }, state),
    send: sender(state),
  });
  const s = await cronStatus(e);
  assert.equal(s.last_run, '2026-12-13T14:55:00.000Z');
  assert.equal(s.topics, 1);
  assert.equal(s.baseline, true);
  assert.equal(typeof s.minutes_ago, 'number');
});

test('GET /push/cron: مسار عام بيرجع الحالة من غير توكن', async () => {
  const e = env();
  const res = await worker.fetch(new Request(SITE + '/push/cron', { headers: { Origin: SITE } }), e);
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { status: 'never_ran' });
});

test('GET /push/stats: عقد المصادقة زي ما هو (401 من غير توكن)', async () => {
  const e = env();
  const res = await worker.fetch(new Request(SITE + '/push/stats', { headers: { Origin: SITE } }), e);
  assert.equal(res.status, 401);
  assert.deepEqual(await res.json(), { error: 'unauthorized' });
});

test('POST /push/send: لسه بيرفض من غير Origin (403) وبتوكن غلط (401)', async () => {
  const e = env();
  const body = JSON.stringify({ title: 'x', body: 'y', url: '/' });
  const noOrigin = await worker.fetch(new Request(SITE + '/push/send', { method: 'POST', body, headers: { 'content-type': 'application/json' } }), e);
  assert.equal(noOrigin.status, 403);
  const wrongToken = await worker.fetch(
    new Request(SITE + '/push/send', { method: 'POST', body, headers: { 'content-type': 'application/json', Origin: SITE, authorization: 'Bearer nope' } }),
    e,
  );
  assert.equal(wrongToken.status, 401);
});
