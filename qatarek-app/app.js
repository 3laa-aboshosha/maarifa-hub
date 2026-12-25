/* قطارك — نسخة الويب. البيانات لحظة البحث من هيئة سكة حديد مصر (obs.enr.gov.eg). */
(() => {
'use strict';

const API = 'https://obs.enr.gov.eg/api/v1';
const AR_M = ['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];
const AR_D = ['الأحد','الاثنين','الثلاثاء','الأربعاء','الخميس','الجمعة','السبت'];
const CLASS_AR = {1:'أولى', 2:'ثانية', 3:'ثالثة'};

const ST = {
  from: null, to: null, date: '', cls: 0, period: 0,
  trips: [], loadedAt: 0, trip: null, stops: null, stopsNote: ''
};

/* ---------------------------------------------------------------- helpers */

const $ = (s, r = document) => r.querySelector(s);
const el = (tag, cls, txt) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (txt != null) n.textContent = txt;
  return n;
};
const esc = s => String(s == null ? '' : s);

function norm(s) {
  return String(s || '').toLowerCase()
    .replace(/[\u064B-\u0652\u0670\u0640\u200e\u200f]/g, '')
    .replace(/[أإآٱٲٳ]/g, 'ا').replace(/[ىئ]/g, 'ي').replace(/ة/g, 'ه').replace(/ؤ/g, 'و')
    .replace(/[٠-٩]/g, d => String(d.charCodeAt(0) - 0x0660))
    .replace(/[،؟!.,;:\-«»"']/g, ' ')
    .replace(/\s+/g, ' ').trim();
}
function loose(s) {
  return norm(s).split(' ').filter(Boolean).map(w => {
    if (w.length > 3 && (w.startsWith('ال') || w.startsWith('وال'))) w = w.startsWith('ال') ? w.slice(2) : w.slice(3);
    return w;
  }).join('');
}
const iso = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const parseIso = s => { const [y,m,d] = s.split('-').map(Number); return new Date(y, m-1, d, 12, 0, 0); };
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate()+n); return x; };

function hm(ms) {
  const d = new Date(ms);
  let h = d.getHours();
  const m = d.getMinutes();
  const h12 = h % 12 || 12;
  const suf = h < 12 ? 'ص' : 'م';
  return `${h12}:${String(m).padStart(2,'0')} ${suf}`;
}
function dur(min) {
  const h = Math.floor(min/60), m = min % 60;
  const mm = String(m).padStart(2,'0');
  return h === 0 ? `${mm}د` : `${h}س ${mm}د`;
}
function price(piastres) { return `${Math.round(piastres/100)} ج.م`; }
function prettyDate(isoDate) {
  const d = parseIso(isoDate);
  return `${AR_D[d.getDay()]} ${d.getDate()} ${AR_M[d.getMonth()]} ${d.getFullYear()}`;
}
function stationName(id) {
  const row = (window.STATIONS || []).find(r => r[0] === String(id));
  return row ? row[1] : '';
}
const nowLabel = () => hm(Date.now());

/* ---------------------------------------------------------------- ENR API */

async function getJSON(url) {
  const r = await fetch(url, { headers: { 'Accept': 'application/json' } });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return r.json();
}

async function searchTrips(fromId, toId, date) {
  const url = `${API}/tickets/search?from=${encodeURIComponent(fromId)}&to=${encodeURIComponent(toId)}`
    + `&transfers=false&with_reservations=true&without_reservations=true`
    + `&skip_places_information=true&departureDate=${date}&project=enr`;
  const raw = await getJSON(url);
  const out = [];
  for (const t of raw) {
    const step = (t.steps || [])[0];
    if (!step) continue;
    const train = step.train || {};
    const trip = {
      no: String(train.name || '').trim(),
      type: '',
      dep: Date.parse(step.fromDate),
      arr: Date.parse(step.finishDate),
      dur: step.duration || t.duration || 0,
      km: t.distance || 0,
      seats: t.seatsAvailable || 0,
      from: stationName(step.fromId),
      to: stationName(step.toId),
      fares: [], prices: {}
    };
    const costs = t.classesCostMap || {};
    const names = {};
    for (const sp of (train.servicePoints || [])) {
      const cc = sp.coachClass; if (!cc) continue;
      let loc = {};
      try { loc = JSON.parse(cc.localization || '{}'); } catch (e) { loc = {}; }
      const ar = loc.ar || (cc.params && cc.params.ar) || cc.name || '';
      names[String(cc.id)] = ar;
    }
    for (const k of Object.keys(costs)) {
      const v = Number(costs[k]) || 0;
      if (v > 0) {
        trip.prices[k] = v;
        trip.fares.push({ code: Number(k), name: names[k] || ('درجة ' + k), price: v });
      }
    }
    trip.fares.sort((a,b) => a.price - b.price);
    out.push(trip);
  }
  return out;
}

const ttCache = new Map();
async function timetable(date) {
  if (ttCache.has(date)) return ttCache.get(date);
  const url = `${API}/trainWorkOrders/timeTable?from=${date}&to=${date}&project=enr`;
  const raw = await getJSON(url);
  ttCache.set(date, raw);
  try {
    localStorage.setItem('qatarek.tt.' + date, JSON.stringify({ at: Date.now(), raw }));
  } catch (e) { /* storage full: keep it in memory only */ }
  return raw;
}
function cachedTimetable(date) {
  try {
    const s = localStorage.getItem('qatarek.tt.' + date);
    if (!s) return null;
    const o = JSON.parse(s);
    if (!o || !o.raw) return null;
    ttCache.set(date, o.raw);
    return { raw: o.raw, at: o.at };
  } catch (e) { return null; }
}

function stopsOf(raw, number) {
  const list = Array.isArray(raw) ? raw : [];
  const w = list.find(x => String(x.name || '').trim() === String(number).trim());
  if (!w) return { stops: [], start: 0 };
  const start = Date.parse(w.startDate);
  let travel = 0, waited = 0, metres = 0;
  const stops = [];
  for (const p of (w.points || [])) {
    travel += Number(p.t) || 0;
    metres += Number(p.dist) || 0;
    stops.push({
      name: stationName(p.id), offset: travel + waited, km: Math.round(metres/1000), wait: Number(p.st) || 0
    });
    waited += Number(p.st) || 0;
  }
  return { stops, start };
}

/* ---------------------------------------------------------------- views */

const view = () => $('#view');

function renderSearch() {
  const v = view();
  v.innerHTML = '';

  const route = el('div', 'card route');
  const from = el('button', 'stn');
  from.innerHTML = `<span class="k">من</span><span class="v ${ST.from ? '' : 'empty'}">${ST.from ? esc(ST.from[1]) : 'اختار محطة القيام'}</span>`;
  from.onclick = () => openSheet('محطة القيام', s => { ST.from = s; renderSearch(); });
  const to = el('button', 'stn');
  to.innerHTML = `<span class="k">إلى</span><span class="v ${ST.to ? '' : 'empty'}">${ST.to ? esc(ST.to[1]) : 'اختار محطة الوصول'}</span>`;
  to.onclick = () => openSheet('محطة الوصول', s => { ST.to = s; renderSearch(); });
  const swap = el('button', 'swap');
  swap.setAttribute('aria-label', 'ابدل المحطتين');
  swap.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 4v13M7 4L4 7.5M7 4l3 3.5M17 20V7M17 20l3-3.5M17 20l-3-3.5"/></svg>`;
  swap.onclick = () => { const t = ST.from; ST.from = ST.to; ST.to = t; renderSearch(); };
  route.append(from, el('div','hair'), to, swap);
  v.append(route);

  // date
  const dateCard = el('div', 'card tight');
  dateCard.append(el('div','lbl','تاريخ السفر'));
  const dval = el('div','val', prettyDate(ST.date));
  dval.style.whiteSpace = 'nowrap';
  dval.style.fontSize = '15.5px';
  dateCard.append(dval);
  const today = iso(new Date());
  const tomorrow = iso(addDays(new Date(), 1));
  const dchips = el('div','chips');
  dchips.style.marginTop = '10px';
  const chipToday = el('button', 'chip' + (ST.date === today ? ' on' : ''), 'النهارده');
  chipToday.onclick = () => { ST.date = today; renderSearch(); };
  const chipTomorrow = el('button', 'chip' + (ST.date === tomorrow ? ' on' : ''), 'بكرة');
  chipTomorrow.onclick = () => { ST.date = tomorrow; renderSearch(); };
  dchips.append(chipToday, chipTomorrow);
  dateCard.append(dchips);
  const picker = el('input', 'input');
  picker.type = 'date';
  picker.value = ST.date;
  picker.min = today;
  picker.style.marginTop = '12px';
  picker.onchange = () => { if (picker.value) { ST.date = picker.value; renderSearch(); } };
  dateCard.append(picker);
  v.append(dateCard);

  // class
  const clsCard = el('div', 'card tight');
  clsCard.append(el('div','lbl','الدرجة'));
  const clsChips = el('div','chips');
  [['كل الدرجات',0],['أولى',1],['ثانية',2],['ثالثة',3]].forEach(([label, code]) => {
    const c = el('button', 'chip' + (ST.cls === code ? ' on' : ''), label);
    c.onclick = () => { ST.cls = code; renderSearch(); };
    clsChips.append(c);
  });
  clsCard.append(clsChips);
  v.append(clsCard);

  // period
  const perCard = el('div', 'card tight');
  perCard.append(el('div','lbl','وقت القيام'));
  const perChips = el('div','chips');
  [['الكل',0],['صباحاً',1],['مساءً',2]].forEach(([label, code]) => {
    const c = el('button', 'chip' + (ST.period === code ? ' on' : ''), label);
    c.onclick = () => { ST.period = code; renderSearch(); };
    perChips.append(c);
  });
  perCard.append(perChips);
  v.append(perCard);

  const go = el('button', 'btn gold', 'اعرض القطارات');
  go.onclick = () => runSearch();
  v.append(go);

  const src = el('div', 'small center', 'المواعيد والأسعار بتتجيب لحظة البحث من هيئة سكة حديد مصر.');
  src.style.padding = '2px 0 6px';
  v.append(src);
}

function renderLoading() {
  const v = view();
  v.innerHTML = '';
  for (let i = 0; i < 4; i++) {
    const s = el('div', 'skel');
    s.style.opacity = String(1 - i * 0.15);
    v.append(s);
  }
}

function renderState(title, sub, retry) {
  const v = view();
  v.innerHTML = '';
  const box = el('div', 'card state');
  box.append(el('div','big', title));
  if (sub) box.append(el('div','sub', sub));
  if (retry) {
    const b = el('button', 'btn ghost', 'جرّب تاني');
    b.style.marginTop = '14px';
    b.onclick = retry;
    box.append(b);
  }
  v.append(box);
}

function renderResults() {
  const v = view();
  v.innerHTML = '';
  const back = el('button', 'back');
  back.innerHTML = '<span>›</span> بحث جديد';
  back.onclick = () => { history.back(); };
  v.append(back);

  const head = el('div', 'card tight');
  const title = el('div', 'rowc');
  const tcol = el('div', 'grow');
  tcol.append(el('div','lbl','الرحلة'), el('div','val',
    `${ST.from ? ST.from[1] : ''} ← ${ST.to ? ST.to[1] : ''}`));
  title.append(tcol);
  head.append(title);
  const sub = el('div', 'small', `${prettyDate(ST.date)} · ${ST.trips.length} قطار`);
  sub.style.marginTop = '8px';
  head.append(sub);
  v.append(head);

  if (!ST.trips.length) {
    renderState('الواجهة مارجّعتش نتايج',
      'الهيئة مارجّعتش قطارات للرحلة دي في اليوم ده. جرّب يوم تاني أو محطة قريبة.', () => runSearch());
    return;
  }

  for (const t of ST.trips) {
    const card = el('button', 'trip');
    const head = el('div', 'head');
    head.append(el('span','badge', t.no || '—'));
    if (t.type) head.append(el('span','type', t.type));
    const priceEl = el('span','price', t.fares.length ? 'من ' + price(t.fares[0].price) : '');
    head.append(priceEl);
    card.append(head);

    const times = el('div', 'times');
    times.append(el('span','t', hm(t.dep)));
    times.append(el('span','arrow','←'));
    times.append(el('span','t', hm(t.arr)));
    times.append(el('span','dur', dur(t.dur)));
    card.append(times);

    const meta = el('div','meta');
    meta.append(el('span', null, `${t.km} كم`));
    if (t.seats) meta.append(el('span', null, `${t.seats} مقعد متاح`));
    if (t.fares.length > 1) meta.append(el('span', null, `${t.fares.length} درجات`));
    card.append(meta);

    card.onclick = () => openTrip(t);
    v.append(card);
  }

  const note = el('div','small center', 'آخر تحديث ' + nowLabel() + ' · البيانات من هيئة سكة حديد مصر');
  note.style.padding = '4px 0 8px';
  v.append(note);
}

function openTrip(t) {
  ST.trip = t;
  location.hash = '#trip';
  renderTrip();
  loadStops();
}

function renderTrip() {
  const t = ST.trip;
  if (!t) { location.hash = ''; return; }
  const v = view();
  v.innerHTML = '';

  const back = el('button', 'back');
  back.innerHTML = '<span>›</span> القطارات';
  back.onclick = () => history.back();
  v.append(back);

  const hero = el('div', 'card hero');
  const times = el('div','times');
  times.append(el('div','big', hm(t.dep)));
  times.append(el('div','mid', dur(t.dur)));
  times.append(el('div','big', hm(t.arr)));
  hero.append(times);
  const meta = el('div','small', `${t.km} كم` + (t.seats ? ` · ${t.seats} مقعد متاح` : ''));
  meta.style.marginTop = '10px';
  hero.append(meta);
  v.append(hero);

  // stops
  const stopsCard = el('div','card');
  const stopsTitle = el('h2','title', 'الوقفات');
  stopsCard.append(stopsTitle);
  const stopsBox = el('div','stops');
  stopsBox.id = 'stopsBox';
  stopsBox.append(el('div','small','بنجيب وقفات القطار…'));
  stopsCard.append(stopsBox);
  v.append(stopsCard);

  // fares
  const faresCard = el('div','card');
  faresCard.append(el('h2','title','الدرجات والأسعار'));
  if (!t.fares.length) {
    const s = el('div','small','الهيئة مش راجّعة أسعار للقطار ده دلوقتي.');
    s.style.marginTop = '10px';
    faresCard.append(s);
  } else {
    t.fares.forEach((f, i) => {
      const row = el('div','fare');
      row.append(el('span','n', f.name || ('درجة ' + f.code)));
      row.append(el('span','p', price(f.price)));
      faresCard.append(row);
      if (i < t.fares.length - 1) faresCard.append(el('div','hair'));
    });
  }
  v.append(faresCard);

  // booking
  const book = el('div','card');
  book.append(el('h2','title','الحجز'));
  const note = el('div','note', 'الحجز وشراء التذاكر مش جوه الصفحة دي. بيتم على تطبيق هيئة السكة الحديد الرسمي أو موقعها.');
  note.style.marginTop = '8px';
  book.append(note);
  const a1 = el('a','btn gold','احجز من التطبيق الرسمي');
  a1.href = 'https://play.google.com/store/apps/details?id=enr.transit.maf';
  a1.target = '_blank'; a1.rel = 'noopener';
  a1.style.marginTop = '14px'; a1.style.textAlign = 'center'; a1.style.textDecoration = 'none';
  const a2 = el('a','btn ghost','الحجز من موقع الهيئة');
  a2.href = 'https://enr.gov.eg/o-city/obs/enr/railway/ar/booktickets';
  a2.target = '_blank'; a2.rel = 'noopener';
  a2.style.marginTop = '8px'; a2.style.textAlign = 'center'; a2.style.textDecoration = 'none';
  book.append(a1, a2);
  v.append(book);

  const share = el('button','btn ghost','شارك الرحلة');
  share.onclick = async () => {
    const text = `قطار ${t.no} · ${t.from} ← ${t.to}\nالقيام ${hm(t.dep)} · الوصول ${hm(t.arr)} · ${dur(t.dur)}\n— من قطارك (مواعيد قطارات مصر). البيانات من هيئة سكة حديد مصر، وتطبيق غير رسمي.`;
    try {
      if (navigator.share) await navigator.share({ text });
      else { await navigator.clipboard.writeText(text); }
    } catch (e) { /* the user cancelled */ }
  };
  v.append(share);

  const src = el('div','small center','المواعيد من جدول هيئة السكة الحديد لهذا اليوم.');
  src.style.padding = '2px 0 8px';
  v.append(src);
}

async function loadStops() {
  const t = ST.trip;
  const box = $('#stopsBox');
  if (!t || !box) return;
  const date = iso(new Date(t.dep));
  let raw = null, saved = null;
  try {
    raw = await timetable(date);
  } catch (e) {
    saved = cachedTimetable(date);
    if (saved) { raw = saved.raw; }
  }
  if (!box.isConnected) return;
  box.innerHTML = '';
  if (!raw) {
    box.append(el('div','small','مش قادرين نجيب وقفات القطار دلوقتي — محتاجين اتصال بالإنترنت أول مرة.'));
    return;
  }
  const { stops, start } = stopsOf(raw, t.no);
  if (!stops.length) {
    box.append(el('div','small','مفيش وقفات متاحة للقطار ده في جدول اليوم.'));
    return;
  }
  // the search and the timetable can differ by a minute or two: line the list up with the trip card
  let base = start;
  const i0 = stops.findIndex(s => norm(s.name) === norm(t.from));
  if (i0 >= 0 && t.dep) {
    const delta = t.dep - (start + stops[i0].offset * 60000);
    if (Math.abs(delta) <= 10 * 60000) base = start + delta;
  }
  const title = box.parentElement.querySelector('h2');
  if (title) title.textContent = `الوقفات · ${stops.length} محطة`;

  stops.forEach((s, i) => {
    const row = el('div','stop');
    if (i === 0 || i === stops.length - 1) row.classList.add('end');
    if (norm(s.name) === norm(t.from) || norm(s.name) === norm(t.to)) row.classList.add('mine');
    const time = el('div','t', hm(base + s.offset * 60000));
    const mid = el('div','nm');
    mid.append(el('div', null, s.name || 'محطة'));
    if (i < stops.length - 1 && s.wait > 0) mid.append(el('div','wait', `وقوف ${s.wait} د`));
    row.append(time, mid, el('div','km', `${s.km} كم`));
    box.append(row);
    if (i < stops.length - 1) box.append(el('div','hair'));
  });

  if (saved) {
    const n = el('div','small', 'مواعيد محفوظة على جهازك · آخر تحديث ' + new Date(saved.at).toLocaleString('ar-EG'));
    n.style.paddingTop = '10px';
    box.append(n);
  }
}

/* ---------------------------------------------------------------- station sheet */

let sheetPick = null;
function openSheet(title, pick) {
  sheetPick = pick;
  $('#sheetTitle').textContent = title;
  $('#sheetSearch').value = '';
  fillSheet('');
  $('#sheetBack').hidden = false;
  setTimeout(() => $('#sheetSearch').focus(), 60);
}
function closeSheet() { $('#sheetBack').hidden = true; sheetPick = null; }

function fillSheet(term) {
  const list = $('#sheetList');
  list.innerHTML = '';
  const q = norm(term), lq = loose(term);
  let shown = 0;
  for (const row of (window.STATIONS || [])) {
    const ar = row[1], en = row[2];
    const hit = !term || norm(ar).includes(q) || norm(en).includes(q) || (lq.length >= 3 && loose(ar).includes(lq));
    if (!hit) continue;
    const item = el('div','srow', ar + (en ? ` · ${en}` : ''));
    item.onclick = () => { const p = sheetPick; closeSheet(); if (p) p(row); };
    list.append(item);
    if (++shown >= 60) break;
  }
  if (!shown) {
    const empty = el('div','srow','مفيش محطة بالاسم ده');
    empty.style.color = 'var(--txt3)';
    list.append(empty);
  }
}

/* ---------------------------------------------------------------- actions */

let searching = false;
async function runSearch() {
  if (searching) return;
  if (!ST.from || !ST.to) {
    renderState('اختار المحطتين', 'محتاجين محطة القيام ومحطة الوصول قبل البحث.');
    return;
  }
  if (ST.from[0] === ST.to[0]) {
    renderState('المحطتين نفس المحطة', 'اختار محطة تانية عشان الرحلة تبقى ليها معنى.');
    return;
  }
  searching = true;
  if (location.hash !== '#results') location.replace('#results');
  renderLoading();
  try {
    let trips = await searchTrips(ST.from[0], ST.to[0], ST.date);
    if (ST.cls) trips = trips.filter(t => t.prices[String(ST.cls)] > 0);
    if (ST.period === 1) trips = trips.filter(t => new Date(t.dep).getHours() < 12);
    if (ST.period === 2) trips = trips.filter(t => new Date(t.dep).getHours() >= 12);
    trips.sort((a, b) => a.dep - b.dep);
    ST.trips = trips;
    ST.loadedAt = Date.now();
    renderResults();
  } catch (e) {
    renderState('مش عارفين نوصل لهيئة السكة الحديد دلوقتي',
      'اتأكد من الاتصال بالإنترنت وجرّب تاني. الصفحة بتجيب المواعيد لحظة البحث ومش بتحتفظ بمواعيد قديمة.', () => runSearch());
  } finally {
    searching = false;
  }
}

function route() {
  const h = location.hash.replace('#','');
  if (h === 'results') renderResults();
  else if (h === 'trip') renderTrip();
  else renderSearch();
}

/* ---------------------------------------------------------------- install */

const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent) && !window.MSStream;
const isStandalone = window.navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;

let deferredPrompt = null;
window.addEventListener('beforeinstallprompt', e => {
  e.preventDefault();
  deferredPrompt = e;
  $('#installBtn').hidden = false;
});
if (isIOS && !isStandalone) {
  const btn = $('#installBtn');
  btn.hidden = false;
  btn.textContent = 'أضف للشاشة الرئيسية: زر المشاركة ← إضافة إلى الشاشة الرئيسية';
  btn.style.fontSize = '10.5px';
  btn.onclick = e => e.preventDefault();
}

$('#installBtn').onclick = async e => {
  e.preventDefault();
  if (!deferredPrompt) return;
  deferredPrompt.prompt();
  await deferredPrompt.userChoice;
  deferredPrompt = null;
  $('#installBtn').hidden = true;
};

/* ---------------------------------------------------------------- boot */

window.addEventListener('hashchange', () => {
  const h = location.hash.replace('#','');
  if (h === 'results') { if (ST.trips.length) renderResults(); else renderSearch(); }
  else if (h === 'trip') { if (ST.trip) { renderTrip(); loadStops(); } else renderSearch(); }
  else renderSearch();
});
$('#sheetBack').addEventListener('click', e => { if (e.target.id === 'sheetBack') closeSheet(); });
$('#sheetSearch').addEventListener('input', e => fillSheet(e.target.value));

function boot() {
  const params = new URLSearchParams(location.search);
  const byName = n => (window.STATIONS || []).find(r => r[1] === n || r[2] === n);
  ST.date = params.get('date') || iso(addDays(new Date(), 1));
  ST.from = byName(params.get('from') || '') || null;
  ST.to = byName(params.get('to') || '') || null;
  if (!ST.from) ST.from = byName('القاهره');
  if (!ST.to) ST.to = byName('سوهاج');
  route();
  if (params.get('from') && params.get('to')) {
    runSearch().then(() => {
      if (params.get('open') === '1' && ST.trips.length) openTrip(ST.trips[0]);
    });
  }
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
}
boot();

})();
