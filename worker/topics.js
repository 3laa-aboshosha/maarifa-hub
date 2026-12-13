/**
 * كشف المواضيع الجديدة على الموقع وبعت إشعار ويب للمشتركين.
 *
 * بيشتغل من cron trigger جوه الـWorker نفسه (triggers.crons في wrangler.jsonc)،
 * مش من GitHub Actions، ومحتاجش أي توكن: الإرسال بيحصل جوه الـWorker على نفس
 * مخزن الاشتراكات PUSH_SUBS.
 *
 * كل تشغيل:
 *   1. بيقرا sitemap.xml ويطلع منه مسارات t/<slug>/.
 *   2. بيقارنهم بالقايمة المتخزنة في KV تحت meta:topics-seen.
 *   3. لو فيه مواضيع جديدة: بيبعت إشعار لكل المشتركين، والعنوان من <h1> بتاع
 *      صفحة الموضوع. أكتر من 3 مواضيع جديدة في تشغيل واحد = إشعار عام واحد على
 *      الصفحة الرئيسية بدل ما نغرق المشتركين.
 *   4. بيحفظ القايمة الجديدة، وبيحفظ حالة آخر تشغيل تحت meta:cron-status اللي
 *      بيقراها GET /push/cron.
 *
 * أول تشغيل على الإطلاق: بيحفظ القايمة الأساسية من غير ما يبعت أي موضوع (عشان
 * ما يتبعتش 60 إشعار مرة واحدة)، وبيبعت إشعار تجربة واحد بس (meta:cron-test-sent)
 * عشان نتأكد إن الإشعارات شغالة.
 *
 * ملاحظة: sitemap.xml هو اللي بيقول إن فيه موضوع جديد، فلازم يتحدّث مع كل موضوع.
 */

import { broadcast } from './push.js';

const SITE = 'https://maarifa.rweb.site';
const SITEMAP_URL = SITE + '/sitemap.xml';

const SEEN_KEY = 'meta:topics-seen';
const STATUS_KEY = 'meta:cron-status';
const TEST_KEY = 'meta:cron-test-sent';

const MAX_PER_RUN = 3;
const TITLE_LIMIT = 110;

export const GENERIC_TITLE = 'موضوع جديد على موسوعة المعرفة';
export const GENERIC_BODY = 'فيه موضوع جديد على الموقع. افتح موسوعة المعرفة واقرأه.';
export const TEST_TITLE = 'اختبار: الإشعار التلقائي شغال';
export const TEST_BODY = 'لو وصلك الإشعار ده، يبقى الإشعارات التلقائية شغالة. أول موضوع جديد هيوصلك لوحده.';

/** مسارات المواضيع (t/<slug>/) اللي في sitemap.xml. */
export function slugsFromSitemap(xml) {
  const out = new Set();
  const re = /<loc>\s*https?:\/\/maarifa\.rweb\.site\/t\/([a-z0-9-]+)\/?\s*<\/loc>/gi;
  let m;
  const src = String(xml || '');
  while ((m = re.exec(src))) out.add(m[1]);
  return [...out];
}

/** عنوان الموضوع من <h1>، ولو مفيش من <title> بعد شيل اسم الموقع. */
export function pageTitle(html) {
  const src = String(html || '');
  const clean = (s) =>
    s
      .replace(/<[^>]*>/g, ' ')
      .replace(/&nbsp;/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/\s+/g, ' ')
      .trim();

  const h1 = src.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
  let title = h1 ? clean(h1[1]) : '';
  if (!title) {
    const t = src.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    if (t) title = clean(t[1]).replace(/\s*[|\-–—]\s*موسوعة المعرفة\s*$/, '').trim();
  }
  if (title.length > TITLE_LIMIT) title = title.slice(0, TITLE_LIMIT - 1).trim() + '…';
  return title;
}

async function fetchText(url) {
  const res = await fetch(url, { headers: { 'user-agent': 'maarifa-cron' } });
  if (!res.ok) throw new Error('http_' + res.status);
  return res.text();
}

/**
 * التشغيل الدوري نفسه. بيرجّع الحالة اللي بتتخزن في meta:cron-status.
 * opts.send بتستبدل الإرسال في الاختبارات بس.
 */
export async function checkTopics(env, opts = {}) {
  const now = opts.now || Date.now();
  try {
    return await runOnce(env, now, opts);
  } catch (e) {
    // نسجل الفشل في نفس الحالة عشان GET /push/cron يوضح إيه اللي حصل.
    const msg = String((e && e.message) || e).slice(0, 200);
    if (env && env.PUSH_SUBS) {
      try {
        await env.PUSH_SUBS.put(
          STATUS_KEY,
          JSON.stringify({ last_run: new Date(now).toISOString(), error: msg }),
        );
      } catch {
        /* المخزن نفسه مش شغال، مفيش حاجة نعملها */
      }
    }
    throw e;
  }
}

async function runOnce(env, now, opts) {
  const send = opts.send || broadcast;
  const fetchPage = opts.fetchText || fetchText;

  if (!env || !env.PUSH_SUBS) throw new Error('no_kv');

  const slugs = slugsFromSitemap(await fetchPage(SITEMAP_URL));
  if (slugs.length === 0) throw new Error('empty_sitemap');

  const status = {
    last_run: new Date(now).toISOString(),
    topics: slugs.length,
    new: 0,
    baseline: false,
    test_sent: false,
    sent: 0,
    failed: 0,
    removed: 0,
  };

  const stored = await env.PUSH_SUBS.get(SEEN_KEY, 'json');
  const isBaseline = !Array.isArray(stored);
  const seen = new Set(Array.isArray(stored) ? stored : []);
  const fresh = isBaseline ? [] : slugs.filter((s) => !seen.has(s));

  status.baseline = isBaseline;
  status.new = fresh.length;

  const messages = [];
  if (fresh.length > MAX_PER_RUN) {
    messages.push({ title: GENERIC_TITLE, body: GENERIC_BODY, url: SITE + '/' });
  } else {
    for (const slug of fresh) {
      let title = '';
      try {
        title = pageTitle(await fetchPage(`${SITE}/t/${slug}/`));
      } catch {
        title = '';
      }
      messages.push({ title: GENERIC_TITLE, body: title || GENERIC_BODY, url: `${SITE}/t/${slug}/` });
    }
  }

  for (const m of messages) {
    const r = await send(env, { title: m.title, body: m.body, url: m.url, tag: 'maarifa' }, now);
    status.sent += Number(r && r.sent) || 0;
    status.failed += Number(r && r.failed) || 0;
    status.removed += Number(r && r.removed) || 0;
  }

  // إشعار تجربة واحد بس في العمر، بعد ما القايمة الأساسية تتسجل.
  if (!(await env.PUSH_SUBS.get(TEST_KEY))) {
    const r = await send(env, { title: TEST_TITLE, body: TEST_BODY, url: SITE + '/', tag: 'maarifa' }, now);
    status.sent += Number(r && r.sent) || 0;
    status.failed += Number(r && r.failed) || 0;
    status.test_sent = true;
    await env.PUSH_SUBS.put(TEST_KEY, String(now));
  }

  const merged = [...new Set([...seen, ...slugs])].sort();
  await env.PUSH_SUBS.put(SEEN_KEY, JSON.stringify(merged));
  await env.PUSH_SUBS.put(STATUS_KEY, JSON.stringify(status));

  return status;
}

/** حالة آخر تشغيل، لـGET /push/cron. مفيش أي بيانات شخصية ولا أسرار. */
export async function cronStatus(env) {
  if (!env || !env.PUSH_SUBS) return { error: 'no_kv' };
  const s = await env.PUSH_SUBS.get(STATUS_KEY, 'json');
  if (!s) return { status: 'never_ran' };
  const minutes = Math.max(0, Math.round((Date.now() - Date.parse(s.last_run)) / 60000));
  return { ...s, minutes_ago: minutes };
}
