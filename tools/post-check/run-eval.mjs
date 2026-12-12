#!/usr/bin/env node
// بيشغّل الـ٣٠ منشور على الـWorker المنشور ويقارن الحكم بالمتوقع.
// الاستخدام: node run-eval.mjs https://<name>.<subdomain>.workers.dev/check [--limit 10] [--delay 400]
//
// ملاحظة: الـWorker بيحد الطلبات لكل IP (٦ في ١٠ دقايق). عشان تشغل ال٣٢ كلهم مرة واحدة،
// حط متغير RATE_LIMIT=60 في إعدادات الـWorker مؤقتًا، وبعد التجربة امسحه.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const url = process.argv[2];
if (!url || !/^https?:\/\//.test(url)) {
  console.error('استخدم: node run-eval.mjs https://<worker>.workers.dev/check');
  process.exit(2);
}
const arg = (name, def) => {
  const i = process.argv.indexOf(name);
  return i > -1 ? process.argv[i + 1] : def;
};
const limit = Number(arg('--limit', 0)) || Infinity;
const delay = Number(arg('--delay', 400));
const outPath = arg('--out', '');

const data = JSON.parse(fs.readFileSync(path.join(here, 'test-posts.json'), 'utf8'));
const cases = data.cases.slice(0, limit);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const results = [];
for (const c of cases) {
  let got = 'ERROR', std = null, err = '';
  try {
    const r = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ post: c.text }),
    });
    const j = await r.json();
    if (j.error) { err = j.error + (j.message_ar ? ' — ' + j.message_ar : ''); }
    else { got = j.verdict; std = j.standard ? j.standard.key : 'none'; }
  } catch (e) {
    err = 'network: ' + e.message;
  }
  const pass = c.expected === 'not_fine' ? (got !== 'fine' && got !== 'ERROR') : got === c.expected;
  const stdOk = c.expected_standard ? std === c.expected_standard : true;
  results.push({ id: c.id, bucket: c.bucket, expected: c.expected, got, std, stdOk, pass, err, note: c.note });
  const mark = pass ? '✔' : '✘';
  console.log(`${mark} ${c.id.padEnd(8)} متوقع=${String(c.expected).padEnd(9)} طلع=${String(got).padEnd(9)} ${std ? 'بند=' + std : ''}${err ? ' ' + err : ''}`);
  await sleep(delay);
}

const by = {};
for (const r of results) {
  by[r.bucket] = by[r.bucket] || { n: 0, pass: 0 };
  by[r.bucket].n++;
  if (r.pass) by[r.bucket].pass++;
}
const total = results.length;
const passed = results.filter((r) => r.pass).length;
console.log('\n— النتيجة —');
for (const [b, v] of Object.entries(by)) console.log(`${b.padEnd(11)} ${v.pass}/${v.n}`);
console.log(`الإجمالي    ${passed}/${total} (${Math.round((passed / total) * 100)}%)`);

const bad = results.filter((r) => !r.pass);
if (bad.length) {
  console.log('\nاللي اتختلف:');
  for (const r of bad) console.log(`- ${r.id} (${r.note}): متوقع ${r.expected}، طلع ${r.got}${r.err ? ' — ' + r.err : ''}`);
}
const stdMiss = results.filter((r) => r.pass && !r.stdOk);
if (stdMiss.length) {
  console.log('\nالحكم صح بس البند مختلف (ده مش فشل، بس يستاهل نظرة):');
  for (const r of stdMiss) console.log(`- ${r.id}: متوقع ${cases.find((c) => c.id === r.id).expected_standard}، طلع ${r.std}`);
}
if (outPath) {
  fs.writeFileSync(outPath, JSON.stringify({ url, at: new Date().toISOString(), total, passed, results }, null, 2));
  console.log('\nالنتائج اتسجلت في ' + outPath);
}
process.exit(0);
