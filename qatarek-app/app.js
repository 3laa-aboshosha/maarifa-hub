/* قطارك — نسخة الويب. مطابقة لتطبيق الأندرويد 1.0.0 (نفس الشاشات والوظائف والتصميم).
   البيانات لحظة البحث من هيئة سكة حديد مصر (obs.enr.gov.eg). */
(() => {
'use strict';

/* ------------------------------------------------------------------ i18n */
const S = { en: false, theme: 0 };
const t = (ar, en) => (S.en ? en : ar);

/* ------------------------------------------------------------------ storage */
const LS = {
  get(k, d) { try { const v = localStorage.getItem('qatarek.' + k); return v === null ? d : v; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('qatarek.' + k, v); return true; } catch (e) { return false; } },
  del(k) { try { localStorage.removeItem('qatarek.' + k); } catch (e) { /* ignore */ } },
  num(k, d) { const v = LS.get(k, null); return v === null ? d : Number(v); },
  bool(k, d) { const v = LS.get(k, null); return v === null ? d : v === '1'; }
};
const Store = {
  theme() { return LS.num('theme', 0); },
  setTheme(i) { LS.set('theme', String(i)); },
  en() { return LS.bool('en', false); },
  setEn(v) { LS.set('en', v ? '1' : '0'); },
  fromId() { return LS.get('fromId', '606534187276566625'); },
  fromName() { return LS.get('fromName', t('القاهرة', 'Cairo')); },
  toId() { return LS.get('toId', '606535391364776008'); },
  toName() { return LS.get('toName', t('سوهاج', 'Sohag')); },
  route(fid, fname, tid, tname) {
    LS.set('fromId', fid); LS.set('fromName', fname); LS.set('toId', tid); LS.set('toName', tname);
  },
  saveSearch(key, raw) { LS.set('cache_' + key, raw); LS.set('cacheAt_' + key, String(Date.now())); },
  search(key) { return LS.get('cache_' + key, null); },
  at(key) { return LS.num('cacheAt_' + key, 0); },
  trips() { try { const a = JSON.parse(LS.get('saved', '[]')); return Array.isArray(a) ? a : []; } catch (e) { return []; } },
  setTrips(list) { return LS.set('saved', JSON.stringify(list)); },
  reminders() { try { const a = JSON.parse(LS.get('reminders', '[]')); return Array.isArray(a) ? a : []; } catch (e) { return []; } },
  setReminders(list) { LS.set('reminders', JSON.stringify(list)); }
};

/* ------------------------------------------------------------------ dom */
const $ = (s, r = document) => r.querySelector(s);
const el = (tag, cls, txt) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (txt != null) n.textContent = txt;
  return n;
};
const btn = (cls, txt) => el('button', cls, txt);
const page = () => $('#page');
const scrollTop = () => { const s = $('#scroll'); if (s) s.scrollTop = 0; };

/* ------------------------------------------------------------------ text normalize (Voice.norm) */
function norm(s) {
  if (s == null) return '';
  let out = '';
  const str = String(s).trim().toLowerCase();
  for (const ch of str) {
    const c = ch.codePointAt(0);
    if ((c >= 1611 && c <= 1618) || (c >= 1552 && c <= 1562) || c === 1648 || c === 1600 || c === 8207 || c === 8206) continue;
    let x = ch;
    if (c === 1571 || c === 1573 || c === 1570 || c === 1649 || c === 1650 || c === 1651) x = 'ا';
    else if (c === 1609 || c === 1610 || c === 1574) x = 'ي';
    else if (c === 1577) x = 'ه';
    else if (c === 1572) x = 'و';
    else if (c === 1711) x = 'ك';
    else if (c === 1700) x = 'ف';
    else if (c === 1662) x = 'ب';
    else if (c === 1670) x = 'ج';
    else if (c >= 1632 && c <= 1641) x = String(c - 1632 + 48);
    else if (c >= 1776 && c <= 1785) x = String(c - 1776 + 48);
    else if (c === 1548 || c === 1567 || c === 33 || c === 46 || c === 44 || c === 1563 || c === 58 ||
             c === 45 || c === 171 || c === 187 || c === 34 || c === 39) x = ' ';
    out += x;
  }
  return out.replace(/\s+/g, ' ').trim();
}
function loose(s) {
  const words = norm(s).split(' ');
  let out = '';
  for (let w of words) {
    if (!w) continue;
    if (w.length > 3 && (w.startsWith('ال') || w.startsWith('وال') || w.startsWith('بال'))) {
      w = w.startsWith('ال') ? w.slice(2) : w.slice(3);
    }
    if (w.length > 2 && w.startsWith('ل') && !w.startsWith('لا')) w = w.slice(1);
    out += w;
  }
  return out;
}
function digitsOf(s) {
  if (s == null) return '';
  let out = '';
  for (const ch of String(s)) {
    const c = ch.codePointAt(0);
    if (c >= 1632 && c <= 1641) out += String(c - 1632 + 48);
    else if (c >= 1776 && c <= 1785) out += String(c - 1776 + 48);
    else if (c >= 48 && c <= 57) out += ch;
  }
  return out;
}
function lev(a, b) {
  const n = a.length, m = b.length;
  if (!n) return m;
  if (!m) return n;
  let prev = new Array(m + 1), cur = new Array(m + 1);
  for (let j = 0; j <= m; j++) prev[j] = j;
  for (let i = 1; i <= n; i++) {
    cur[0] = i;
    const ca = a.charCodeAt(i - 1);
    for (let j = 1; j <= m; j++) {
      cur[j] = Math.min(cur[j - 1] + 1, prev[j] + 1, prev[j - 1] + (ca === b.charCodeAt(j - 1) ? 0 : 1));
    }
    const tmp = prev; prev = cur; cur = tmp;
  }
  return prev[m];
}
function sim(a, b) {
  const mx = Math.max(a.length, b.length);
  if (!mx) return 0;
  if (a === b) return 1;
  return 1 - lev(a, b) / mx;
}

/* ------------------------------------------------------------------ dates & numbers */
const AR_M = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
const EN_M = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const AR_D = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
const EN_D = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const p2 = n => (n < 10 ? '0' + n : String(n));
const iso = d => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
const parseIso = s => { const [y, m, d] = String(s).split('-').map(Number); return new Date(y, m - 1, d, 12, 0, 0); };
const addDays = (d, n) => { const x = new Date(d.getTime()); x.setDate(x.getDate() + n); return x; };
const todayIso = () => iso(new Date());
const tomorrowIso = () => iso(addDays(new Date(), 1));

function hm(ms) {
  const d = new Date(Number(ms));
  const h = d.getHours(), m = d.getMinutes();
  const h12 = h % 12 || 12;
  const suf = S.en ? (h < 12 ? 'AM' : 'PM') : (h < 12 ? 'ص' : 'م');
  return `${h12}:${p2(m)} ${suf}`;
}
function dur(min) {
  const h = Math.floor(min / 60), m = min % 60;
  if (S.en) return `${h}h ${p2(m)}m`;
  return (h === 0 ? '' : h + 'س ') + p2(m) + 'د';
}
function price(piastres) { return Math.round(piastres / 100) + (S.en ? ' EGP' : ' ج.م'); }
function prettyDate(isoDate) {
  const d = parseIso(isoDate);
  if (isNaN(d.getTime())) return isoDate;
  if (S.en) return `${EN_D[d.getDay()]}, ${d.getDate()} ${EN_M[d.getMonth()]} ${d.getFullYear()}`;
  return `${AR_D[d.getDay()]} ${d.getDate()} ${AR_M[d.getMonth()]} ${d.getFullYear()}`;
}
function away(ms) {
  const diff = Number(ms) - Date.now();
  if (diff <= 0) return t('فات', 'passed');
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return t('دلوقتي', 'now');
  if (mins < 60) return t('بعد ' + mins + 'د', 'in ' + mins + ' min');
  const h = Math.floor(mins / 60), m = mins % 60;
  if (m === 0) return t('بعد ' + h + 'س', 'in ' + h + 'h');
  return t('بعد ' + h + 'س ' + p2(m) + 'د', 'in ' + h + 'h ' + m + 'm');
}
const arrow = () => (S.en ? '→' : '←');
const chev = () => (S.en ? '›' : '‹');
const backChev = () => (S.en ? '‹' : '›');

/* ------------------------------------------------------------------ stations */
const STATIONS = window.STATIONS || [];
const ST_BY_ID = new Map(STATIONS.map(r => [String(r[0]), { id: String(r[0]), ar: r[1], en: r[2] || '' }]));
function stationName(id) { const s = ST_BY_ID.get(String(id)); return s ? (S.en && s.en ? s.en : s.ar) : ''; }
function stationList() {
  const list = Array.from(ST_BY_ID.values());
  list.sort((a, b) => a.name === b.name ? 0 : (a.ar < b.ar ? -1 : 1));
  return list;
}
const stName = s => (S.en && s.en ? s.en : s.ar);

/* ------------------------------------------------------------------ api */
const API = 'https://obs.enr.gov.eg/api/v1';

async function apiGet(url) {
  const r = await fetch(url, { headers: { Accept: 'application/json' }, cache: 'no-store' });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return r.text();
}
function searchUrl(fid, tid, date) {
  return `${API}/tickets/search?from=${encodeURIComponent(fid)}&to=${encodeURIComponent(tid)}` +
    `&transfers=false&with_reservations=true&without_reservations=true` +
    `&skip_places_information=true&departureDate=${encodeURIComponent(date)}&project=enr`;
}
const apiSearch = (fid, tid, date) => apiGet(searchUrl(fid, tid, date));
const apiTimetable = date => apiGet(`${API}/trainWorkOrders/timeTable?from=${date}&to=${date}&project=enr`);

function parseTime(s) {
  if (!s) return 0;
  const d = new Date(String(s).slice(0, 19));
  const ms = d.getTime();
  return isNaN(ms) ? 0 : ms;
}
function parseTrips(raw) {
  let arr;
  try { arr = JSON.parse(raw); } catch (e) { return []; }
  if (!Array.isArray(arr)) return [];
  const out = [];
  for (const item of arr) {
    const steps = item && item.steps;
    if (!Array.isArray(steps) || !steps.length) continue;
    const step = steps[0] || {};
    const train = step.train || {};
    const trip = {
      no: String(train.name || '').trim(),
      type: '',
      dep: parseTime(step.fromDate),
      arr: parseTime(step.finishDate),
      dur: Number(step.duration || item.duration || 0),
      km: Number(item.distance || 0),
      seats: Number(item.seatsAvailable || 0),
      standing: Number(step.standAvailableSeats || 0),
      from: stationName(step.fromId),
      to: stationName(step.toId),
      prices: {}, classAr: {}, classEn: {}, order: []
    };
    const costs = item.classesCostMap || {};
    for (const k of Object.keys(costs)) {
      const v = Number(costs[k]) || 0;
      if (v > 0) { trip.prices[k] = v; trip.order.push(Number(k)); }
    }
    for (const sp of (train.servicePoints || [])) {
      const cc = sp && sp.coachClass;
      if (!cc) continue;
      let loc = {};
      try { loc = JSON.parse(cc.localization || '{}'); } catch (e) { loc = {}; }
      const params = cc.params || {};
      let ar = loc.ar || params.ar || '';
      let en = loc.en || params.en || '';
      if (!ar && params) ar = params.ar || cc.name || '';
      if (!en && params) en = params.en || cc.name || '';
      const code = Number(cc.id);
      trip.classAr[code] = ar;
      trip.classEn[code] = en;
    }
    out.push(trip);
  }
  return out;
}
function cheapest(trip) {
  let min = Infinity;
  for (const k of Object.keys(trip.prices || {})) {
    const v = Number(trip.prices[k]);
    if (v > 0 && v < min) min = v;
  }
  return min === Infinity ? 0 : min;
}
function typesLabel(trip) {
  const seen = new Set();
  const parts = [];
  for (const code of (trip.order || Object.keys(trip.prices || {}).map(Number))) {
    const nm = (S.en ? trip.classEn : trip.classAr)[code];
    if (nm && String(nm).trim()) seen.add(String(nm).trim());
  }
  for (const s of seen) {
    if (parts.length === 2) { parts.push('+' + (seen.size - 2)); break; }
    parts.push(s);
  }
  return parts.join(' · ');
}

/* timetable: نحفظ نسخة مختصرة عشان تتحمل على المتصفح */
function trimTimetable(raw) {
  let arr;
  try { arr = JSON.parse(raw); } catch (e) { return []; }
  if (!Array.isArray(arr)) return [];
  return arr.map(w => ({
    name: String(w.name || '').trim(),
    startDate: String(w.startDate || ''),
    points: (w.points || []).map(p => ({ id: String(p.id || ''), t: Number(p.t || 0), st: Number(p.st || 0), dist: Number(p.dist || 0) }))
  }));
}
function stopsOf(list, no) {
  const found = (list || []).find(w => String(w.name || '').trim() === String(no).trim());
  if (!found) return { stops: [], start: 0 };
  const start = parseTime(found.startDate);
  let travel = 0, waited = 0, metres = 0;
  const stops = [];
  for (const p of (found.points || [])) {
    travel += Number(p.t) || 0;
    metres += Number(p.dist) || 0;
    stops.push({ name: stationName(p.id), offset: travel + waited, km: Math.round(metres / 1000), stop: Number(p.st) || 0 });
    waited += Number(p.st) || 0;
  }
  return { stops, start };
}

/* ------------------------------------------------------------------ toast */
function toast(msg, long) {
  const host = $('#toasts');
  if (!host) return;
  const n = el('div', 'toast', msg);
  host.append(n);
  const ms = long ? 3500 : 2000;
  setTimeout(() => { n.classList.add('out'); setTimeout(() => n.remove(), 220); }, ms);
}

/* ------------------------------------------------------------------ icons (NavIcon / MicView / TrashView / LogoView) */
function navIcon(kind) {
  const c = 11, R = 6.6;
  const st = 'fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"';
  if (kind === 0) {
    return `<svg viewBox="0 0 22 22" aria-hidden="true"><g ${st}>` +
      `<circle cx="${(c - 0.18 * R).toFixed(2)}" cy="${(c - 0.18 * R).toFixed(2)}" r="${R}"/>` +
      `<line x1="${(c + 0.55 * R).toFixed(2)}" y1="${(c + 0.55 * R).toFixed(2)}" x2="${(c + 1.25 * R).toFixed(2)}" y2="${(c + 1.25 * R).toFixed(2)}"/></g></svg>`;
  }
  if (kind === 1) {
    const w = 1.5 * R / 2, h = 1.9 * R / 2;
    return `<svg viewBox="0 0 22 22" aria-hidden="true"><path ${st} d="M${(c - w).toFixed(2)} ${(c - h).toFixed(2)} L${(c + w).toFixed(2)} ${(c - h).toFixed(2)} L${(c + w).toFixed(2)} ${(c + h).toFixed(2)} L${c} ${(c + h - 0.55 * R).toFixed(2)} L${(c - w).toFixed(2)} ${(c + h).toFixed(2)} Z"/></svg>`;
  }
  if (kind === 2) {
    let spokes = '';
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4;
      spokes += `<line x1="${(c + Math.cos(a) * R * 0.95).toFixed(2)}" y1="${(c + Math.sin(a) * R * 0.95).toFixed(2)}" x2="${(c + Math.cos(a) * R * 1.35).toFixed(2)}" y2="${(c + Math.sin(a) * R * 1.35).toFixed(2)}"/>`;
    }
    return `<svg viewBox="0 0 22 22" aria-hidden="true"><g ${st}><circle cx="${c}" cy="${c}" r="${(0.75 * R).toFixed(2)}"/>${spokes}</g></svg>`;
  }
  return `<svg viewBox="0 0 22 22" aria-hidden="true"><g ${st}>` +
    `<circle cx="${c}" cy="${c}" r="${(1.25 * R).toFixed(2)}"/>` +
    `<line x1="${c}" y1="${(c - 0.05 * R).toFixed(2)}" x2="${c}" y2="${(c + 0.62 * R).toFixed(2)}"/></g>` +
    `<circle cx="${c}" cy="${(c - 0.55 * R).toFixed(2)}" r="${(0.13 * R).toFixed(2)}" fill="currentColor"/></svg>`;
}
function micSVG(size) {
  const w = size || 18, h = w, cx = w / 2, cy = h / 2;
  const rw = 0.2 * w, rh = 0.34 * h;
  const sw = Math.max(1.5, 0.075 * w);
  return `<svg viewBox="0 0 ${w} ${h}" aria-hidden="true">` +
    `<rect x="${(cx - rw).toFixed(2)}" y="${(cy - rh).toFixed(2)}" width="${(2 * rw).toFixed(2)}" height="${(rh + 0.04 * h).toFixed(2)}" rx="${rw.toFixed(2)}" fill="currentColor"/>` +
    `<path d="M${(cx + 0.3 * w).toFixed(2)} ${(cy + 0.26 * h).toFixed(2)} A${(0.3 * w).toFixed(2)} ${(0.22 * h).toFixed(2)} 0 0 1 ${(cx - 0.3 * w).toFixed(2)} ${(cy + 0.26 * h).toFixed(2)}" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round"/>` +
    `<line x1="${cx}" y1="${(cy + 0.26 * h).toFixed(2)}" x2="${cx}" y2="${(cy + 0.38 * h).toFixed(2)}" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round"/>` +
    `<line x1="${(cx - 0.16 * w).toFixed(2)}" y1="${(cy + 0.38 * h).toFixed(2)}" x2="${(cx + 0.16 * w).toFixed(2)}" y2="${(cy + 0.38 * h).toFixed(2)}" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round"/></svg>`;
}
function trashSVG(size) {
  const w = size || 18, h = w;
  const sw = Math.max(1.5, 0.09 * w);
  const p = `fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"`;
  return `<svg viewBox="0 0 ${w} ${h}" aria-hidden="true"><g ${p}>` +
    `<line x1="${(0.14 * w).toFixed(2)}" y1="${(0.3 * h).toFixed(2)}" x2="${(0.86 * w).toFixed(2)}" y2="${(0.3 * h).toFixed(2)}"/>` +
    `<line x1="${(0.4 * w).toFixed(2)}" y1="${(0.2 * h).toFixed(2)}" x2="${(0.6 * w).toFixed(2)}" y2="${(0.2 * h).toFixed(2)}"/>` +
    `<path d="M${(0.24 * w).toFixed(2)} ${(0.36 * h).toFixed(2)} L${(0.29 * w).toFixed(2)} ${(0.8 * h).toFixed(2)} L${(0.71 * w).toFixed(2)} ${(0.8 * h).toFixed(2)} L${(0.76 * w).toFixed(2)} ${(0.36 * h).toFixed(2)}"/>` +
    `<line x1="${(0.43 * w).toFixed(2)}" y1="${(0.44 * h).toFixed(2)}" x2="${(0.44 * w).toFixed(2)}" y2="${(0.7 * h).toFixed(2)}"/>` +
    `<line x1="${(0.57 * w).toFixed(2)}" y1="${(0.44 * h).toFixed(2)}" x2="${(0.56 * w).toFixed(2)}" y2="${(0.7 * h).toFixed(2)}"/></g></svg>`;
}
function globeSVG(size) {
  const w = size || 26, h = w, cx = w / 2, cy = h / 2, r = Math.min(w, h) * 0.44;
  const p = `fill="none" stroke="currentColor" stroke-width="${Math.max(1.6, 0.073 * w).toFixed(2)}"`;
  return `<svg viewBox="0 0 ${w} ${h}" aria-hidden="true"><g ${p}>` +
    `<circle cx="${cx}" cy="${cy}" r="${r.toFixed(2)}"/>` +
    `<line x1="${(cx - r).toFixed(2)}" y1="${cy}" x2="${(cx + r).toFixed(2)}" y2="${cy}"/>` +
    `<ellipse cx="${cx}" cy="${cy}" rx="${(0.46 * r).toFixed(2)}" ry="${r.toFixed(2)}"/></g></svg>`;
}
/* logo: دائرة ذهبية + وش قطار (قبة) بكشاف منوّر + هالة نابضة */
function logoSVG() {
  const disc = 10.56;
  const glowR = (disc * 1.4).toFixed(2);
  return `<svg class="logo" viewBox="-12 -12 24 24" aria-hidden="true">
    <defs>
      <radialGradient id="logoGlow">
        <stop class="lg-0" offset="0"/><stop class="lg-1" offset=".6"/><stop class="lg-2" offset="1"/>
      </radialGradient>
      <radialGradient id="logoLamp">
        <stop class="lm-0" offset="0"/><stop class="lm-1" offset=".3"/><stop class="lm-2" offset=".62"/><stop class="lm-3" offset="1"/>
      </radialGradient>
    </defs>
    <circle class="glow" cx="0" cy="0" r="${glowR}" fill="url(#logoGlow)"/>
    <circle cx="0" cy="0" r="${disc}" fill="var(--logoDisc)"/>
    <g transform="scale(0.66) translate(-12 -12)">
      <line x1="9.9" y1="2.8" x2="14.1" y2="2.8" stroke="var(--logoInk)" stroke-width="1.15" stroke-linecap="round"/>
      <path d="M10.7 2.9 L12 5.5 M13.3 2.9 L12 5.5" stroke="var(--logoInk)" stroke-width="1.05" stroke-linecap="round"/>
      <path d="M6.4 16.0 V10.4 Q6.4 5.2 12 5.2 Q17.6 5.2 17.6 10.4 V16.0 Q17.6 16.9 16.7 16.9 H7.3 Q6.4 16.9 6.4 16.0 Z" fill="var(--logoInk)"/>
      <rect x="10.0" y="6.5" width="4.0" height="1.25" rx="0.62" fill="var(--logoDisc)"/>
      <rect x="7.7" y="8.7" width="8.6" height="3.6" rx="1.6" fill="var(--logoDisc)"/>
      <circle cx="12" cy="14.1" r="4.3" fill="url(#logoLamp)"/>
      <circle cx="12" cy="14.1" r="1.25" fill="var(--lampCore)"/>
      <circle cx="8.7" cy="17.2" r="1.5" fill="var(--logoInk)"/>
      <circle cx="15.3" cy="17.2" r="1.5" fill="var(--logoInk)"/>
      <circle cx="8.7" cy="17.2" r="0.45" fill="var(--logoDisc)"/>
      <circle cx="15.3" cy="17.2" r="0.45" fill="var(--logoDisc)"/>
      <path d="M4.6 19.3 H19.4 M4.6 20.3 H19.4" stroke="var(--logoInk)" stroke-width="1.1" stroke-linecap="round"/>
    </g></svg>`;
}
function orbMic() {
  const c = 70;
  return `<svg viewBox="0 0 140 140" aria-hidden="true">` +
    `<rect x="${c - 9.8}" y="${c - 32.2}" width="19.6" height="32.2" rx="9.8" fill="currentColor"/>` +
    `<path d="M${c + 21} ${c + 2.1} A21 16.1 0 0 1 ${c - 21} ${c + 2.1}" fill="none" stroke="currentColor" stroke-width="5.25" stroke-linecap="round"/>` +
    `<line x1="${c}" y1="${c + 18.2}" x2="${c}" y2="${c + 28}" stroke="currentColor" stroke-width="5.25" stroke-linecap="round"/>` +
    `<line x1="${c - 11.9}" y1="${c + 28}" x2="${c + 11.9}" y2="${c + 28}" stroke="currentColor" stroke-width="5.25" stroke-linecap="round"/></svg>`;
}
function wordmark(size) {
  const n = el('div', 'word', t('قطارك', 'Qatarek'));
  n.style.fontSize = (size || 27) + 'px';
  return n;
}

/* ------------------------------------------------------------------ chrome */
function header(title, sub) {
  if (title == null) {
    const hd = el('div', 'hd-center');
    const brand = el('div', 'brand');
    brand.innerHTML = logoSVG();
    brand.append(wordmark(27));
    hd.append(brand, el('div', 'tag', t('مواعيد قطارات مصر', 'Egypt train timetables')));
    return hd;
  }
  const hd = el('div', 'hd');
  const back = btn('back', backChev());
  back.setAttribute('aria-label', t('رجوع', 'Back'));
  back.onclick = () => go('#search');
  const col = el('div', 'hd-title');
  col.append(el('div', 't', title));
  if (sub) col.append(el('div', 's', sub));
  hd.append(back, col);
  return hd;
}

const NAV_ITEMS = [
  { hash: '#search', icon: 0, ar: 'بحث', en: 'Search' },
  { hash: '#saved', icon: 1, ar: 'محفوظة', en: 'Saved' },
  { hash: '#settings', icon: 2, ar: 'إعدادات', en: 'Settings' },
  { hash: '#about', icon: 3, ar: 'حول', en: 'About' }
];
function bottomNav(active) {
  const nav = $('#nav');
  nav.innerHTML = '';
  nav.hidden = false;
  NAV_ITEMS.forEach((it, i) => {
    const a = el('a', 'nav-item' + (i === active ? ' on' : ''));
    a.href = it.hash;
    a.innerHTML = navIcon(it.icon);
    a.append(el('span', null, t(it.ar, it.en)));
    nav.append(a);
  });
}
function hideNav() { const n = $('#nav'); n.hidden = true; n.innerHTML = ''; }

/* ------------------------------------------------------------------ router */
const ROUTES = {};
function go(hash) {
  if (location.hash === hash) render();
  else location.hash = hash;
}
function render() {
  const h = (location.hash || '#search').replace('#', '').split('?')[0];
  const fn = ROUTES[h] || ROUTES.search;
  closeOverlay();
  page().innerHTML = '';
  page().className = 'page';
  fn();
  scrollTop();
}

/* ------------------------------------------------------------------ search screen (MainActivity) */
const ST = { date: tomorrowIso(), cls: 0, period: 0, trips: [], trip: null, loadedAt: 0, lastHeard: '', lastDiag: '' };

function tabs(active) {
  const box = el('div', 'tabs mb12');
  const a = btn('chip on', t('بالمحطات', 'Stations'));
  const b = btn('chip', t('برقم القطار', 'Train no.'));
  a.onclick = () => { if (active !== 0) go('#search'); };
  b.onclick = () => go('#train');
  box.append(a, b);
  return box;
}

ROUTES.search = function () {
  const p = page();
  p.append(header(null), tabs(0));

  /* route card */
  const wrap = el('div', 'card stations');
  wrap.style.marginBottom = '12px';
  const fromRow = el('button', 'stn');
  fromRow.innerHTML = `<span class="k">${t('من', 'From')}</span><span class="v"></span>`;
  fromRow.querySelector('.v').textContent = Store.fromName();
  fromRow.onclick = () => openStationPicker(true);
  const toRow = el('button', 'stn');
  toRow.innerHTML = `<span class="k">${t('إلى', 'To')}</span><span class="v"></span>`;
  toRow.querySelector('.v').textContent = Store.toName();
  toRow.onclick = () => openStationPicker(false);
  const swap = btn('swap', '⇅');
  swap.setAttribute('aria-label', t('ابدل المحطتين', 'Swap stations'));
  swap.onclick = () => {
    const fid = Store.fromId(), fn = Store.fromName(), tid = Store.toId(), tn = Store.toName();
    if (fid === tid) { toast(t('المحطتين نفس المحطة — اختار محطة تانية', 'Both stations are the same — pick another one')); return; }
    Store.route(tid, tn, fid, fn);
    swap.style.transform = 'translateY(-50%) rotate(180deg)';
    render();
  };
  wrap.append(fromRow, el('div', 'hair'), toRow, swap);
  p.append(wrap);

  /* voice row */
  const voiceWrap = el('div');
  voiceWrap.style.marginBottom = '12px';
  const voice = btn('voice');
  voice.innerHTML = micSVG(18);
  voice.append(el('span', null, t('ابحث بالصوت · قول اسم المحطة أو رقم القطار', 'Search by voice · say a station or a train number')));
  voice.onclick = () => startVoice();
  voiceWrap.append(voice);
  if (ST.lastHeard) {
    const hl = el('div', 'heard', t('سمعت: ', 'Heard: ') + ST.lastHeard);
    voiceWrap.append(hl);
  }
  if (ST.lastDiag) voiceWrap.append(el('div', 'heard-diag', ST.lastDiag));
  p.append(voiceWrap);

  /* date card */
  const dateCard = el('div', 'card datecard');
  dateCard.style.marginBottom = '12px';
  const dRow = el('div', 'row');
  const dCol = el('div', 'col grow');
  const dl = el('div', 'lbl', t('تاريخ السفر', 'Travel date'));
  dl.style.paddingBottom = '8px';
  dCol.append(dl, el('div', null, prettyDate(ST.date)));
  dCol.lastChild.style.fontSize = '15.5px';
  dCol.lastChild.style.fontWeight = '800';
  const tomorrow = tomorrowIso();
  const chipT = btn('chip' + (ST.date === tomorrow ? ' on' : ''), t('غداً', 'Tomorrow'));
  chipT.classList.add('chip-sm');
  chipT.style.marginInlineStart = '12px';
  chipT.onclick = () => { ST.date = tomorrowIso(); render(); };
  dRow.append(dCol, chipT);
  dateCard.append(dRow);
  dateCard.onclick = e => { if (e.target === chipT || chipT.contains(e.target)) return; openDateSheet(); };
  p.append(dateCard);

  /* class card */
  const clsCard = el('div', 'card');
  clsCard.style.padding = '14px 16px';
  clsCard.style.marginBottom = '12px';
  clsCard.append(el('div', 'lbl', t('الدرجة', 'Class')));
  const clsRow = el('div', 'chipsrow');
  [['كل الدرجات', 'All classes'], ['أولى', 'First'], ['ثانية', 'Second'], ['ثالثة', 'Third']].forEach((lab, i) => {
    const c = btn('chip' + (ST.cls === i ? ' on' : ''), t(lab[0], lab[1]));
    c.style.fontSize = '12px';
    c.style.padding = '9px 6px';
    c.onclick = () => { ST.cls = i; render(); };
    clsRow.append(c);
  });
  clsCard.append(clsRow);
  p.append(clsCard);

  /* period card */
  const perCard = el('div', 'card');
  perCard.style.padding = '14px 16px';
  const perRow = el('div', 'chipsrow');
  perCard.append(el('div', 'lbl', t('وقت القيام', 'Departure')));
  [['الكل', 'All'], ['صباحاً', 'Morning'], ['مساءً', 'Evening']].forEach((lab, i) => {
    const c = btn('chip' + (ST.period === i ? ' on' : ''), t(lab[0], lab[1]));
    c.onclick = () => { ST.period = i; render(); };
    perRow.append(c);
  });
  perCard.append(perRow);
  p.append(perCard);

  const goBtn = btn('gold', t('اعرض القطارات', 'Show trains'));
  goBtn.style.marginTop = '16px';
  goBtn.onclick = () => runSearch();
  p.append(goBtn);

  const boardBtn = btn('ghost', t('لوحة المحطة — قيام ووصول كل القطارات', 'Station board — every departure and arrival'));
  boardBtn.style.marginTop = '10px';
  boardBtn.onclick = () => go('#board');
  p.append(boardBtn);

  const src = el('div', null, t('المواعيد والأسعار بتتجيب لحظة البحث من هيئة السكة الحديد', 'Times and fares are fetched live from Egyptian National Railways'));
  src.style.cssText = 'font-size:12px;font-weight:700;color:var(--txt2);padding-top:10px';
  p.append(src);

  /* popular routes */
  const pop = el('div');
  pop.append(el('div', 'pop-title', t('وجهات سريعة', 'Popular routes')));
  const dests = [
    ['606535384603557938', 'الإسكندرية', 'Alexandria'],
    ['606535391914229829', 'الأقصر', 'Luxor'],
    ['606535391364775989', 'أسيوط', 'Asyut'],
    ['606535391364776008', 'سوهاج', 'Sohag']
  ];
  for (let i = 0; i < dests.length; i += 2) {
    const row = el('div', 'pop-row');
    for (let j = i; j < i + 2 && j < dests.length; j++) {
      const [id, ar, en] = dests[j];
      const card = btn('card pop');
      card.append(el('div', 'n', t(ar, en)), el('div', 's', t('من القاهرة', 'from Cairo')));
      card.onclick = () => { Store.route(Store.fromId(), Store.fromName(), id, t(ar, en)); runSearch(); };
      row.append(card);
    }
    pop.append(row);
  }
  p.append(pop);
  bottomNav(0);
};

/* ------------------------------------------------------------------ results (ResultsActivity) */
function searchKey() { return Store.fromId() + '_' + Store.toId() + '_' + ST.date; }

async function runSearch() {
  if (!Store.fromId() || !Store.toId()) {
    toast(t('اختار المحطتين الأول', 'Pick both stations first'), true);
    return;
  }
  if (Store.fromId() === Store.toId()) {
    toast(t('المحطتين نفس المحطة — اختار محطة تانية', 'Both stations are the same — pick another one'), true);
    return;
  }
  ST.pendingSearch = true;
  go('#results');
}

function filterTrips(list) {
  return list.filter(tr => {
    if (ST.period === 1 && new Date(tr.dep).getHours() >= 12) return false;
    if (ST.period === 2 && new Date(tr.dep).getHours() < 12) return false;
    if (ST.cls > 0) {
      const words = S.en ? ['first', 'second', 'third'] : ['أولى', 'ثانية', 'ثالثة'];
      const want = words[ST.cls - 1];
      let ok = false;
      for (const code of Object.keys(tr.prices)) {
        const nm = (S.en ? tr.classEn : tr.classAr)[code];
        if (nm && String(nm).toLowerCase().includes(S.en ? want : want)) { ok = true; break; }
      }
      if (!ok) return false;
    }
    return true;
  });
}

ROUTES.results = function () {
  hideNav();
  const p = page();
  p.append(header(`${Store.fromName()} ${arrow()} ${Store.toName()}`, prettyDate(ST.date)));
  const host = el('div');
  p.append(host);
  loadResults(host);
};

function skeleton(host) {
  host.innerHTML = '';
  for (let i = 0; i < 3; i++) {
    const c = el('div', 'card skel');
    c.style.opacity = String(1 - i * 0.18);
    c.append(el('i', 'big'), el('i'), el('i'));
    host.append(c);
  }
  host.append(el('div', 'skeln', t('بنجيب المواعيد من هيئة السكة الحديد…', 'Fetching times from Egyptian National Railways…')));
}

async function loadResults(host) {
  skeleton(host);
  const key = searchKey();
  let trips = null, offline = false;
  try {
    const raw = await apiSearch(Store.fromId(), Store.toId(), ST.date);
    Store.saveSearch(key, raw);
    trips = parseTrips(raw);
  } catch (e) {
    const cached = Store.search(key);
    if (cached) {
      try { trips = parseTrips(cached); offline = true; } catch (e2) { trips = null; }
    }
  }
  if (!host.isConnected) return;
  if (!trips) { showResultsError(host); return; }
  ST.trips = filterTrips(trips).sort((a, b) => a.dep - b.dep);
  ST.loadedAt = Date.now();
  renderResults(host, offline);
}

function showResultsError(host) {
  host.innerHTML = '';
  const c = el('div', 'card');
  c.style.padding = '18px';
  c.append(el('div', null, t('مفيش اتصال بالإنترنت', 'No internet connection')));
  c.firstChild.style.cssText = 'font-size:16px;font-weight:800;color:var(--txt)';
  const sub = el('div', 'note', t('اتأكد من الشبكة وجرّب تاني. لو عندك نتايج قديمة محفوظة، هنعرضها بعلامة إنها مش محدّثة.', 'Check your connection and try again. If an older search is saved, it is shown marked as not up to date.'));
  sub.style.paddingTop = '8px';
  c.append(sub);
  const b = btn('gold', t('جرّب تاني', 'Try again'));
  b.style.marginTop = '14px';
  b.onclick = () => loadResults(host);
  c.append(b);
  host.append(c);
}

function renderResults(host, offline) {
  host.innerHTML = '';
  if (!ST.trips.length) {
    const c = el('div', 'card');
    c.style.padding = '18px';
    const ti = el('div', null, t('الواجهة مارجّعتش نتايج', 'The interface returned no results'));
    ti.style.cssText = 'font-size:16px;font-weight:800;color:var(--txt)';
    const sub = el('div', 'note', t('ده مش معناه إن مفيش قطارات — الهيئة بترجّع صفر رحلات للفترة أو الدرجة دي. جرّب وقت تاني، أو تاريخ تاني، أو شوف القطار برقمه.', 'This does not mean no trains run — the railway returned zero trips for this date or class. Try another time, another date, or look the train up by number.'));
    sub.style.paddingTop = '8px';
    const b = btn('ghost', t('ابحث برقم القطار', 'Search by train number'));
    b.style.marginTop = '14px';
    b.onclick = () => go('#train');
    c.append(ti, sub, b);
    host.append(c);
    return;
  }
  if (offline) {
    const off = el('div', 'offline');
    const col = el('div', 'col');
    col.append(el('div', 'a', t('مفيش اتصال — دي آخر نتايج محفوظة', 'Offline — showing your last saved results')));
    col.append(el('div', 'b', t('آخر تحديث: ', 'Last updated: ') + hm(Store.at(searchKey())) +
      t(' — المواعيد والأسعار والمقاعد مش مضمون إنها زي دلوقتي', ' — times, fares and seats may have changed')));
    off.append(col);
    host.append(off);
  } else {
    host.append(el('div', 'count', ST.trips.length + t(' قطار', ' trains')));
  }
  let minDur = Infinity;
  for (const tr of ST.trips) minDur = Math.min(minDur, tr.dur);
  for (const tr of ST.trips) host.append(tripCard(tr, tr.dur === minDur && ST.trips.length > 1));
}

function tripCard(tr, fastest) {
  const wrap = el('div', 'tripwrap');
  const card = el('div', 'card trip');
  if (fastest) {
    const f = el('div', 'fast');
    f.append(el('span', 'badge', t('الأسرع', 'Fastest')));
    card.append(f);
  }
  const times = el('div', 'times' + (fastest ? ' hasfast' : ''));
  const dep = el('div', 'big', hm(tr.dep));
  const mid = el('div', 'mid');
  mid.append(el('div', 'dur', dur(tr.dur)), el('div', 'midline'));
  const arr = el('div', 'big', hm(tr.arr));
  times.append(dep, mid, arr);
  card.append(times);

  const noRow = el('div', 'no');
  noRow.append(el('span', 'n', tr.no || '—'));
  const tl = typesLabel(tr);
  if (tl) {
    noRow.append(el('span', 'dot', '·'));
    noRow.append(el('span', 'types', tl));
  }
  card.append(noRow);
  const dash = el('div', 'dash dashline');
  card.append(dash);

  const meta = el('div', 'meta');
  meta.append(el('span', null, tr.km + t(' كم', ' km')));
  let seatTxt;
  if (tr.seats > 0) seatTxt = t(tr.seats + ' مقعد متاح', tr.seats + ' seats available');
  else if (tr.standing > 0) seatTxt = t('مفيش مقاعد محجوزة — فيه وقوف', 'no reserved seats — standing available');
  else seatTxt = t('المقاعد مش متاحة أونلاين', 'seats not sold online');
  const seats = el('span', 'seats', seatTxt);
  meta.append(seats);
  const ch = cheapest(tr);
  if (ch > 0) {
    meta.append(el('span', 'from', t('من', 'from') + '\u00A0'), el('span', 'price', price(ch)));
  }
  card.append(meta);
  card.onclick = () => openTrip(tr);

  const accent = el('div', 'accent');
  wrap.append(card, accent);
  return wrap;
}

/* ------------------------------------------------------------------ details (DetailsActivity) */
function toSavedTrip(tr) {
  const classes = (tr.order || Object.keys(tr.prices).map(Number)).map(code => ({
    code, price: Number(tr.prices[code]) || 0,
    ar: tr.classAr[code] || '', en: tr.classEn[code] || ''
  }));
  return { no: tr.no, type: tr.type, dep: tr.dep, arr: tr.arr, dur: tr.dur, km: tr.km, seats: tr.seats,
    standing: tr.standing, from: tr.from || Store.fromName(), to: tr.to || Store.toName(), classes };
}
function fromSavedTrip(o) {
  const prices = {}, classAr = {}, classEn = {}, order = [];
  for (const c of (o.classes || [])) {
    prices[c.code] = Number(c.price) || 0;
    classAr[c.code] = c.ar || '';
    classEn[c.code] = c.en || '';
    order.push(c.code);
  }
  return { no: o.no, type: o.type || '', dep: Number(o.dep) || 0, arr: Number(o.arr) || 0,
    dur: Number(o.dur) || 0, km: Number(o.km) || 0, seats: Number(o.seats) || 0,
    standing: Number(o.standing) || 0, from: o.from || '', to: o.to || '', prices, classAr, classEn, order };
}

function openTrip(tr) {
  ST.trip = toSavedTrip(tr);
  go('#trip');
}

ROUTES.trip = function () {
  const o = ST.trip;
  if (!o) { go('#search'); return; }
  hideNav();
  const tr = fromSavedTrip(o);
  const p = page();
  p.append(header(t('قطار ', 'Train ') + tr.no, `${tr.from} ${arrow()} ${tr.to}`));

  const hero = el('div', 'card hero');
  const times = el('div', 'times');
  const mid = el('div', 'mid');
  mid.append(el('div', 'dur', dur(tr.dur)));
  times.append(el('div', 'big', hm(tr.dep)), mid, el('div', 'big', hm(tr.arr)));
  hero.append(times);
  hero.append(el('div', 'sub', tr.km + t(' كم · ', ' km · ') + t(tr.seats + ' مقعد متاح', tr.seats + ' seats available')));
  p.append(hero);

  const stopsCard = el('div', 'card stops');
  const stopsTitle = el('div', 'title', t('الوقفات', 'Stops'));
  const stopsBody = el('div', 'body');
  stopsBody.append(el('div', 'small', t('بنجيب وقفات القطار…', 'Loading the stops…')));
  stopsCard.append(stopsTitle, stopsBody);
  p.append(stopsCard);
  loadStops(tr, stopsTitle, stopsBody);

  const fares = el('div', 'card fares');
  fares.append(el('div', 'title', t('الدرجات والأسعار', 'Classes and fares')));
  const codes = tr.order || Object.keys(tr.prices).map(Number);
  if (!codes.length) {
    const s = el('div', 'small', t('الهيئة مش راجّعة أسعار للقطار ده دلوقتي', 'The railway is not returning fares for this train right now'));
    s.style.paddingTop = '10px';
    fares.append(s);
  } else {
    codes.forEach((code, i) => {
      const row = el('div', 'fare');
      const nm = (S.en ? tr.classEn[code] : tr.classAr[code]) || (S.en ? tr.classEn[code] : tr.classAr[code]) || '';
      row.append(el('span', 'n', nm || t('درجة', 'Class')), el('span', 'p', price(tr.prices[code])));
      fares.append(row);
      if (i < codes.length - 1) fares.append(el('div', 'hair'));
    });
  }
  p.append(fares);

  const book = el('div', 'card fares');
  book.append(el('div', 'title', t('الحجز', 'Booking')));
  const note = el('div', 'note', t('الحجز وشراء التذاكر مش جوه التطبيق. بيتم على تطبيق هيئة السكة الحديد الرسمي أو موقعها.', 'Booking and payment are not inside this app. They happen on the official railway app or website.'));
  note.style.paddingTop = '8px';
  book.append(note);
  const a1 = el('a', 'gold', t('احجز من التطبيق الرسمي', 'Book on the official app'));
  a1.href = 'https://play.google.com/store/apps/details?id=enr.transit.maf';
  a1.target = '_blank'; a1.rel = 'noopener';
  a1.style.marginTop = '14px';
  const a2 = el('a', 'ghost', t('الحجز من موقع الهيئة', 'Book on the railway website'));
  a2.href = 'https://enr.gov.eg/o-city/obs/enr/railway/ar/booktickets';
  a2.target = '_blank'; a2.rel = 'noopener';
  a2.style.marginTop = '8px';
  book.append(a1, a2);
  p.append(book);

  const save = btn('ghost', t('احفظ الرحلة على الموبايل', 'Save this trip on the phone'));
  save.style.marginTop = '12px';
  save.onclick = () => saveTrip(o);
  p.append(save);

  const share = btn('ghost', t('شارك الرحلة', 'Share this trip'));
  share.style.marginTop = '10px';
  share.onclick = () => shareTrip(tr);
  p.append(share);
};

async function loadStops(tr, titleEl, bodyEl) {
  const date = iso(new Date(tr.dep || Date.now()));
  const key = 'tt_' + date;
  let list = null, savedAt = 0;
  const cached = Store.search(key);
  if (cached) {
    try { list = JSON.parse(cached); savedAt = Store.at(key); } catch (e) { list = null; }
  }
  if (!list) {
    try {
      const raw = await apiTimetable(date);
      list = trimTimetable(raw);
      if (!LS.set('cache_' + key, JSON.stringify(list))) { /* المتصفح ممتلئ: بنكمل من الذاكرة */ }
      LS.set('cacheAt_' + key, String(Date.now()));
    } catch (e) { list = null; }
  }
  if (!bodyEl.isConnected) return;
  bodyEl.innerHTML = '';
  if (!list) {
    const msg = el('div', 'small', t('مش قادرين نجيب وقفات القطار دلوقتي — محتاجين نت أول مرة عشان نحمّل جدول اليوم، وبعدها بتتحفظ على الموبايل.', "Couldn't load this train's stops — the first load needs a connection; after that the timetable is saved on the phone."));
    msg.style.lineHeight = '1.7';
    const again = btn('chip', t('جرّب تاني', 'Try again'));
    again.style.marginTop = '10px';
    again.onclick = () => loadStops(tr, titleEl, bodyEl);
    bodyEl.append(msg, again);
    return;
  }
  const { stops, start } = stopsOf(list, tr.no);
  if (!stops.length) {
    titleEl.textContent = t('الوقفات', 'Stops');
    const msg = el('div', 'small', t('مفيش وقفات متاحة للقطار ده في جدول اليوم.', "No stops for this train in today's timetable."));
    msg.style.paddingTop = '4px';
    bodyEl.append(msg);
    return;
  }
  /* نظبط التوقيت على كارت الرحلة لو الفرق دقايق */
  let base = start;
  const i0 = stops.findIndex(s => norm(s.name) === norm(tr.from));
  if (i0 >= 0 && tr.dep) {
    const delta = tr.dep - (start + stops[i0].offset * 60000);
    if (Math.abs(delta) <= 10 * 60000) base = start + delta;
  }
  titleEl.textContent = t('الوقفات · ' + stops.length + ' محطة', 'Stops · ' + stops.length + ' stations');
  stops.forEach((s, i) => {
    const row = el('div', 'stop');
    if (i === 0 || i === stops.length - 1) row.classList.add('end');
    if (norm(s.name) === norm(tr.from) || norm(s.name) === norm(tr.to)) row.classList.add('mine');
    row.append(el('div', 't', hm(base + s.offset * 60000)));
    const mid = el('div', 'nm');
    mid.append(el('div', null, s.name || t('محطة', 'Station')));
    if (i < stops.length - 1 && s.stop > 0) mid.append(el('div', 'wait', t('وقوف ' + s.stop + ' د', 'stops ' + s.stop + ' min')));
    row.append(mid, el('div', 'km', s.km + t(' كم', ' km')));
    bodyEl.append(row);
    if (i < stops.length - 1) bodyEl.append(el('div', 'hair'));
  });
  if (savedAt) {
    const n = el('div', 'small', t('مواعيد محفوظة على جهازك · آخر تحديث ', 'Saved on your device · last updated ') + new Date(savedAt).toLocaleString(S.en ? 'en-GB' : 'ar-EG'));
    n.style.paddingTop = '10px';
    bodyEl.append(n);
  }
}

async function shareTrip(tr) {
  const text = t('قطار ', 'Train ') + tr.no + ' · ' + tr.from + ' ' + arrow() + ' ' + tr.to + '\n' +
    t('القيام ', 'Departure ') + hm(tr.dep) + ' · ' + t('الوصول ', 'Arrival ') + hm(tr.arr) + ' · ' + dur(tr.dur) + '\n' +
    t('— من تطبيق قطارك (مواعيد قطارات مصر). البيانات من هيئة سكة حديد مصر، وتطبيق غير رسمي.',
      '— from Qatarek (Egypt train timetables). Data from Egyptian National Railways; unofficial app.');
  try {
    if (navigator.share) await navigator.share({ text });
    else if (navigator.clipboard) { await navigator.clipboard.writeText(text); toast(t('الرحلة اتنسخت', 'Trip copied')); }
    else toast(text, true);
  } catch (e) { /* المستخدم قفل المشاركة */ }
}

/* ------------------------------------------------------------------ board (BoardActivity) */
const BOARD = { stationId: null, stationName: '', departures: true, date: '', timer: null };

function boardInit() {
  BOARD.stationId = Store.fromId();
  BOARD.stationName = Store.fromName();
  BOARD.date = tomorrowIso();
  BOARD.departures = true;
}

ROUTES.board = function () {
  if (!BOARD.stationId) boardInit();
  hideNav();
  const p = page();
  p.classList.add('board');
  p.append(header(t('لوحة المحطة', 'Station board'), prettyDate(BOARD.date)));

  const card = el('div', 'card stationcard');
  const row = el('div', 'row');
  const col = el('div', 'col grow');
  col.append(el('div', 'lbl', t('المحطة', 'Station')), el('div', 'v', BOARD.stationName));
  const pick = st => { BOARD.stationId = st.id; BOARD.stationName = stName(st); render(); };
  const change = btn('chip', t('غيّر', 'Change'));
  change.style.marginInlineStart = '12px';
  change.onclick = e => { e.stopPropagation(); openStationPicker(null, pick); };
  row.append(col, change);
  card.append(row);
  card.onclick = () => openStationPicker(null, pick);
  p.append(card);

  const tabsBox = el('div', 'tabs');
  tabsBox.style.marginTop = '12px';
  const dep = btn('chip' + (BOARD.departures ? ' on' : ''), t('القيام', 'Departures'));
  const arr = btn('chip' + (BOARD.departures ? '' : ' on'), t('الوصول', 'Arrivals'));
  dep.onclick = () => { BOARD.departures = true; render(); };
  arr.onclick = () => { BOARD.departures = false; render(); };
  tabsBox.append(dep, arr);
  p.append(tabsBox);

  const status = el('div', 'status');
  const stamp = el('div', 'stamp');
  p.append(status, stamp);
  const host = el('div');
  host.style.paddingBottom = '16px';
  p.append(host);

  const key = 'tt_' + BOARD.date;
  let list = null;
  const cached = Store.search(key);
  if (cached) { try { list = JSON.parse(cached); } catch (e) { list = null; } }
  if (!list) {
    showBoardEmpty(host, status, stamp,
      t('جدول اليوم مش محمّل على الموبايل بعد', "Today's timetable is not on the phone yet"),
      t('اللوحة بتتبني من جدول الهيئة، وبيتحمّل مرة واحدة لليوم وبيتحفظ على الموبايل.', 'The board is built from the railway timetable, downloaded once per day and saved on the phone.'),
      t('حمّل جدول اليوم', "Download today's timetable"), () => downloadBoard(host, status, stamp));
    return;
  }
  drawBoard(host, status, stamp, list);
};

function showBoardEmpty(host, status, stamp, title, sub, actionLabel, action) {
  host.innerHTML = '';
  const card = el('div', 'card');
  card.style.padding = '16px';
  const ti = el('div', null, title);
  ti.style.cssText = 'font-size:14.5px;font-weight:800;color:var(--txt)';
  const sb = el('div', 'note', sub);
  sb.style.paddingTop = '8px';
  card.append(ti, sb);
  if (actionLabel && action) {
    const b = btn('gold', actionLabel);
    b.style.marginTop = '14px';
    b.onclick = action;
    card.append(b);
  }
  host.append(card);
  status.textContent = '';
  stamp.textContent = '';
}

async function downloadBoard(host, status, stamp) {
  showBoardEmpty(host, status, stamp,
    t('بنجيب الجدول من الهيئة…', 'Downloading the timetable…'),
    t('بياخد ثواني، وبيتحفظ على الموبايل بعدها.', 'Takes a few seconds, then it is saved on the phone.'));
  const key = 'tt_' + BOARD.date;
  try {
    const raw = await apiTimetable(BOARD.date);
    const list = trimTimetable(raw);
    const ok = LS.set('cache_' + key, JSON.stringify(list));
    LS.set('cacheAt_' + key, String(Date.now()));
    if (!ok) toast(t('المتصفح مش قادر يحفظ الجدول — هنستخدمه من الذاكرة بس', "The browser can't store the timetable — using it in memory only"), true);
    drawBoard(host, status, stamp, list);
  } catch (e) {
    showBoardEmpty(host, status, stamp,
      t('الجدول مجاش من الهيئة', 'The timetable did not come back'),
      t('اتأكد إن فيه إنترنت وجرّب تاني.', 'Check your connection and try again.'),
      t('جرّب تاني', 'Try again'), () => downloadBoard(host, status, stamp));
  }
}

function boardRows(list) {
  const rows = [];
  for (const w of (list || [])) {
    const start = parseTime(w.startDate);
    const pts = w.points || [];
    let travel = 0;
    for (let i = 0; i < pts.length; i++) {
      travel += Number(pts[i].t) || 0;
      if (String(pts[i].id) !== String(BOARD.stationId)) continue;
      if (BOARD.departures) {
        if (i >= pts.length - 1) continue;
        const off = travel + (Number(pts[i].st) || 0);
        rows.push({ no: w.name, other: stationName(pts[i + 1].id), ms: start + off * 60000 });
      } else {
        if (i === 0) continue;
        rows.push({ no: w.name, other: stationName(pts[i - 1].id), ms: start + travel * 60000 });
      }
    }
  }
  rows.sort((a, b) => a.ms - b.ms);
  return rows;
}

function drawBoard(host, status, stamp, list) {
  const rows = boardRows(list);
  if (!rows.length) {
    showBoardEmpty(host, status, stamp,
      t('الواجهة مارجّعتش نتايج', 'The interface returned no results'),
      t('مفيش قطارات ' + (BOARD.departures ? 'قايمة من' : 'واصلة لـ') + ' المحطة دي في جدول اليوم. جرّب محطة تانية أو غيّر بين القيام والوصول.',
        'No trains ' + (BOARD.departures ? 'departing from' : 'arriving at') + " this station in today's timetable."));
    return;
  }
  host.innerHTML = '';
  status.textContent = t(rows.length + (BOARD.departures ? ' قطار قايم من ' : ' قطار داخل ') + BOARD.stationName,
    rows.length + (BOARD.departures ? ' departures from ' : ' arrivals at ') + BOARD.stationName);
  const at = Store.at('tt_' + BOARD.date);
  const atTxt = at > 0 ? hm(at) : '';
  stamp.textContent = t('العدّاد محسوب على الجدول المحفوظ على الموبايل' + (atTxt ? ' · آخر تحديث ' + atTxt : '') + '، مش مواعيد لحظية. راجع الهيئة قبل ما تنزل.',
    'The countdown uses the timetable saved on the phone' + (atTxt ? ' · last updated ' + atTxt : '') + ', not live times. Check with the railway before you travel.');

  const draw = () => {
    host.innerHTML = '';
    for (const r of rows) {
      const row = el('div', 'brow');
      const time = el('div', 'time');
      time.append(el('div', 't', hm(r.ms)));
      const a = el('div', 'a', away(r.ms));
      if (r.ms - Date.now() <= 0) a.classList.add('past');
      time.append(a);
      const info = el('div', 'info');
      const r1 = el('div', 'r');
      r1.append(el('span', 'to', t(BOARD.departures ? 'إلى' : 'من', BOARD.departures ? 'to' : 'from')),
        el('span', 'st', r.other || t('محطة', 'Station')));
      info.append(r1, el('div', 'tn', t('قطار ', 'train ') + r.no));
      row.append(time, el('div', 'vr'), info, el('div', 'line'));
      host.append(row);
    }
  };
  draw();
  if (BOARD.timer) clearInterval(BOARD.timer);
  BOARD.timer = setInterval(() => { if (!host.isConnected) { clearInterval(BOARD.timer); return; } draw(); }, 30000);
}

/* ------------------------------------------------------------------ train by number (TrainActivity) */
ROUTES.train = function () {
  hideNav();
  const p = page();
  const date = tomorrowIso();
  p.append(header(t('البحث برقم القطار', 'Search by train number'), prettyDate(date)));

  const card = el('div', 'card');
  card.style.padding = '14px';
  const row = el('div', 'row');
  const input = el('input', 'input');
  input.type = 'text';
  input.inputMode = 'numeric';
  input.placeholder = t('اكتب رقم القطار للتصفية، مثال 926', 'Type a train number to filter, e.g. 926');
  const mic = btn('micbtn');
  mic.innerHTML = micSVG(18);
  mic.setAttribute('aria-label', t('بحث بالصوت', 'Voice search'));
  mic.onclick = () => startVoice({ mode: 'train', input });
  row.append(input, mic);
  card.append(row);
  p.append(card);

  const status = el('div', 'status');
  p.append(status);
  const host = el('div');
  host.style.paddingBottom = '16px';
  p.append(host);

  const key = 'tt_' + date;
  let list = null;
  const cached = Store.search(key);
  if (cached) { try { list = JSON.parse(cached); } catch (e) { list = null; } }

  const download = async () => {
    host.innerHTML = '';
    status.hidden = false;
    status.textContent = t('بنجيب جدول اليوم من الهيئة…', "Fetching today's timetable…");
    const cc = el('div', 'card');
    cc.style.padding = '16px';
    const t1 = el('div', null, t('بنجيب الجدول من الهيئة…', 'Downloading the timetable…'));
    t1.style.cssText = 'font-size:14px;font-weight:800;color:var(--txt)';
    const s1 = el('div', 'note', t('بياخد ثواني، وبيتحفظ على الموبايل بعدها.', 'Takes a few seconds, then it is saved on the phone.'));
    s1.style.paddingTop = '8px';
    cc.append(t1, s1);
    host.append(cc);
    try {
      const raw = await apiTimetable(date);
      const l = trimTimetable(raw);
      LS.set('cache_' + key, JSON.stringify(l));
      LS.set('cacheAt_' + key, String(Date.now()));
      startList(l);
    } catch (e) {
      status.textContent = t('مش عارفين نجيب الجدول دلوقتي', 'Could not load the timetable right now');
      host.innerHTML = '';
      const c2 = el('div', 'card');
      c2.style.padding = '16px';
      const t2 = el('div', null, t('الجدول مجاش من الهيئة', 'The timetable did not come back'));
      t2.style.cssText = 'font-size:14.5px;font-weight:800;color:var(--txt)';
      const s2 = el('div', 'note', t('اتأكد إن فيه إنترنت وجرّب تاني — الجدول بيتحمّل مرة واحدة بس وبيتحفظ بعدها.', 'Check your connection and try again — the timetable is downloaded once and then saved.'));
      s2.style.paddingTop = '8px';
      const b2 = btn('gold', t('جرّب تاني', 'Try again'));
      b2.style.marginTop = '14px';
      b2.onclick = download;
      c2.append(t2, s2, b2);
      host.append(c2);
    }
  };

  if (!list) {
    status.textContent = t('جدول اليوم مش محمّل على الموبايل بعد', "Today's timetable is not on the phone yet");
    const c = el('div', 'card');
    c.style.padding = '16px';
    const ti = el('div', null, t('أرقام القطارات بتيجي من جدول الهيئة', 'Train numbers come from the railway timetable'));
    ti.style.cssText = 'font-size:14.5px;font-weight:800;color:var(--txt)';
    const sb = el('div', 'note', t('الجدول بيتحمّل مرة واحدة لليوم اللي تختاره وبيتحفظ على الموبايل — بعدها بيفتح من غير إنترنت.', 'The timetable is downloaded once for the day you pick and saved on the phone; after that it opens offline.'));
    sb.style.paddingTop = '8px';
    const b = btn('gold', t('حمّل جدول اليوم', "Download today's timetable"));
    b.style.marginTop = '14px';
    b.onclick = download;
    c.append(ti, sb, b);
    host.append(c);
    return;
  }
  startList(list);

  function startList(l) {
    status.hidden = false;
    const nums = Array.from(new Set((l || []).map(w => String(w.name || '').trim()).filter(Boolean)));
    nums.sort((a, b) => {
      const na = parseInt(a, 10), nb = parseInt(b, 10);
      if (!isNaN(na) && !isNaN(nb)) return na - nb;
      return a < b ? -1 : 1;
    });
    const listHost = el('div');
    const filter = term => {
      listHost.innerHTML = '';
      const q = String(term || '').trim();
      const shown = nums.filter(n => !q || n.startsWith(q));
      if (!nums.length) status.textContent = t('الجدول فاضي لليوم ده', 'The timetable is empty for this day');
      else if (!shown.length) status.textContent = t('مفيش قطار بالرقم ده في جدول اليوم — جرّب رقم تاني أو امسح الخانة', "No train with that number in today's timetable — try another number or clear the box");
      else status.textContent = t(shown.length + ' قطار — دوس على أي رقم تشوف محطاته ومواعيده', shown.length + ' trains — tap a number to see its stops and times');
      for (const n of shown) {
        const r = btn('trainrow');
        r.append(el('span', 'n', n), el('span', 'c', chev()), el('div', 'line'));
        r.onclick = () => showTrainStops(n);
        listHost.append(r);
      }
    };
    const showTrainStops = no => {
      host.innerHTML = '';
      status.hidden = true;
      const back = btn('chip', t('› كل القطارات', '‹ All trains'));
      back.style.marginBottom = '12px';
      back.onclick = () => { status.hidden = false; host.innerHTML = ''; host.append(listHost); };
      const c = el('div', 'card tstops');
      c.append(el('div', 'title', t('قطار ', 'Train ') + no));
      const { stops, start } = stopsOf(l, no);
      if (!stops.length) {
        const s = el('div', 'small', t('مفيش محطات متاحة للقطار ده في جدول اليوم', "No stops for this train in today's timetable"));
        s.style.paddingTop = '8px';
        c.append(s);
      } else {
        stops.forEach((s, i) => {
          const row = el('div', 'tstop' + ((i === 0 || i === stops.length - 1) ? ' end' : ''));
          row.append(el('div', 't', hm(start + s.offset * 60000)),
            el('div', 'nm', s.name || t('محطة', 'Station')),
            el('div', 'km', s.km + t(' كم', ' km')));
          c.append(row);
          if (i < stops.length - 1) c.append(el('div', 'hair'));
        });
      }
      host.append(back, c);
    };
    host.innerHTML = '';
    host.append(listHost);
    filter(input.value);
    input.addEventListener('input', () => filter(input.value));
    if (ST.pendingTrain) {
      input.value = ST.pendingTrain;
      ST.pendingTrain = null;
      filter(input.value);
    }
  }
};

/* ------------------------------------------------------------------ reminders (Reminder.java) */
const LEAD_MS = 3600000;
const reminderKey = o => o.no + '@' + o.dep;
const reminderOn = o => Store.reminders().indexOf(reminderKey(o)) >= 0;
function reminderSet(o, on) {
  const list = Store.reminders().filter(k => k !== reminderKey(o));
  if (on) list.push(reminderKey(o));
  Store.setReminders(list);
}
async function askNotifications() {
  try {
    if ('Notification' in window && Notification.permission === 'default') await Notification.requestPermission();
  } catch (e) { /* ignore */ }
}
function tickReminders() {
  const fired = LS.get('fired', '').split(',').filter(Boolean);
  const now = Date.now();
  for (const o of Store.trips()) {
    if (!o || !reminderOn(o)) continue;
    const dep = Number(o.dep) || 0;
    const key = reminderKey(o);
    if (!dep || now < dep - LEAD_MS || now > dep) continue;
    if (fired.indexOf(key) >= 0) continue;
    fired.push(key);
    LS.set('fired', fired.join(','));
    const title = t('قطارك ', 'Your train ') + away(dep);
    const body = t('قطار ' + o.no + ' من ' + o.from + ' إلى ' + o.to + ' — القيام ' + hm(dep) + '.',
      'Train ' + o.no + ' from ' + o.from + ' to ' + o.to + ' — departs ' + hm(dep) + '.');
    try {
      if ('Notification' in window && Notification.permission === 'granted') new Notification(title, { body, tag: key });
    } catch (e) { /* ignore */ }
    toast(title + ' — ' + body, true);
  }
}

/* ------------------------------------------------------------------ saved (SavedActivity) */
function saveTrip(o) {
  const list = Store.trips().filter(x => !(String(x.no) === String(o.no) && Number(x.dep) === Number(o.dep)));
  list.unshift(o);
  const ok = Store.setTrips(list.slice(0, 30));
  if (!ok) { toast(t('مقدرتش أحفظ الرحلة — جرّب تاني', "Couldn't save the trip — try again"), true); return; }
  const dep = Number(o.dep) || 0;
  if (dep > Date.now()) {
    reminderSet(o, true);
    askNotifications();
    toast(t('الرحلة اتحفظت، وهنفكّرك قبل القيام بساعة. تقدر تقفل التذكير من المحفوظات.', 'Trip saved, and we will remind you an hour before departure. You can turn it off in Saved.'), true);
  } else {
    toast(t('الرحلة اتحفظت. ميعادها عدّى فمفيش تذكير.', 'Trip saved. Its time has passed, so no reminder.'), true);
  }
}

ROUTES.saved = function () {
  const p = page();
  p.append(header(t('الرحلات المحفوظة', 'Saved trips'), null));
  const trips = Store.trips();
  if (!trips.length) {
    const c = el('div', 'card');
    c.style.padding = '18px';
    const ti = el('div', null, t('مفيش رحلات محفوظة', 'No saved trips yet'));
    ti.style.cssText = 'font-size:15px;font-weight:800;color:var(--txt)';
    const sb = el('div', 'note', t('افتح أي رحلة من نتايج البحث واضغط «احفظ الرحلة» وهتلاقيها هنا، وبتشتغل من غير إنترنت.', 'Open any trip from the results and tap Save; it shows up here and works without internet.'));
    sb.style.paddingTop = '8px';
    c.append(ti, sb);
    p.append(c);
  } else {
    trips.forEach((o, idx) => {
      const card = el('div', 'card savedcard');
      const head = el('div', 'savedhead');
      head.append(el('span', 'pill', o.no), el('span', 'rt', `${o.from} ${arrow()} ${o.to}`));
      card.append(head);
      const times = el('div', 'savedtimes');
      times.append(el('span', 't', hm(o.dep) + ' ' + arrow() + ' ' + hm(o.arr)), el('span', 'd', dur(Number(o.dur) || 0)));
      card.append(times);
      const on = reminderOn(o);
      const chip = btn('chip' + (on ? ' on' : ''), on
        ? t('التذكير مفعّل · قبل القيام بساعة', 'Reminder on · 1 hour before')
        : t('ذكّرني قبل القيام بساعة', 'Remind me 1 hour before'));
      chip.onclick = e => {
        e.stopPropagation();
        if (reminderOn(o)) {
          reminderSet(o, false);
          chip.classList.remove('on');
          chip.textContent = t('ذكّرني قبل القيام بساعة', 'Remind me 1 hour before');
          toast(t('التذكير اتقفل', 'Reminder off'));
          return;
        }
        if ((Number(o.dep) || 0) <= Date.now()) {
          toast(t('ميعاد الرحلة عدّى، فالتذكير مش هيفيد', 'This trip has already left, so a reminder would not help'), true);
          return;
        }
        reminderSet(o, true);
        chip.classList.add('on');
        chip.textContent = t('التذكير مفعّل · قبل القيام بساعة', 'Reminder on · 1 hour before');
        askNotifications();
        toast(t('هنفكّرك قبل القيام بساعة من الموعد المحفوظ', 'We will remind you an hour before the saved departure time'), true);
      };
      card.append(chip);
      const delRow = el('div', 'delrow');
      const del = btn('del');
      del.innerHTML = trashSVG(18);
      del.append(el('span', null, t('حذف', 'Remove')));
      del.onclick = e => {
        e.stopPropagation();
        reminderSet(o, false);
        const list = Store.trips();
        const i = list.findIndex(x => String(x.no) === String(o.no) && Number(x.dep) === Number(o.dep));
        if (i >= 0) list.splice(i, 1);
        Store.setTrips(list);
        render();
      };
      delRow.append(del);
      card.append(delRow);
      card.onclick = () => { ST.trip = o; go('#trip'); };
      p.append(card);
    });
  }
  bottomNav(1);
};

/* ------------------------------------------------------------------ settings (SettingsActivity) */
ROUTES.settings = function () {
  const p = page();
  const ti = el('div', 'settitle', t('إعدادات', 'Settings'));
  p.append(ti);

  const look = el('div', 'card');
  look.style.padding = '16px';
  look.append(el('div', null, t('المظهر', 'Appearance')));
  look.lastChild.style.cssText = 'font-size:13px;font-weight:800;color:var(--txt)';
  const themeRow = el('div', 'chipsrow');
  [['غامق', 'Dark'], ['فاتح', 'Light'], ['أسود', 'Black']].forEach((lab, i) => {
    const c = btn('chip' + (S.theme === i ? ' on' : ''), t(lab[0], lab[1]));
    c.onclick = () => { S.theme = i; Store.setTheme(i); applyTheme(); render(); };
    themeRow.append(c);
  });
  look.append(themeRow);
  const langLab = el('div', 'lbl sublabel', t('اللغة', 'Language'));
  look.append(langLab);
  const langRow = el('div', 'chipsrow');
  const ar = btn('chip' + (!S.en ? ' on' : ''), 'العربية');
  const en = btn('chip' + (S.en ? ' on' : ''), 'English');
  ar.onclick = () => { if (S.en) { S.en = false; Store.setEn(false); applyLang(); render(); } };
  en.onclick = () => { if (!S.en) { S.en = true; Store.setEn(true); applyLang(); render(); } };
  langRow.append(ar, en);
  look.append(langRow);
  p.append(look);

  const book = el('div', 'card fares');
  book.append(el('div', 'title', t('الحجز', 'Booking')));
  const bn = el('div', 'note', t('الحجز وشراء التذاكر مش جوه التطبيق. بيتم على تطبيق هيئة السكة الحديد الرسمي أو موقعها.', 'Booking and payment are not inside this app. They happen on the official railway app or website.'));
  bn.style.paddingTop = '9px';
  book.append(bn);
  const b1 = el('a', 'gold', t('احجز من التطبيق الرسمي', 'Book on the official app'));
  b1.href = 'https://play.google.com/store/apps/details?id=enr.transit.maf';
  b1.target = '_blank'; b1.rel = 'noopener';
  b1.style.marginTop = '14px';
  const b2 = el('a', 'ghost', t('الحجز من موقع الهيئة', 'Book on the railway website'));
  b2.href = 'https://enr.gov.eg/o-city/obs/enr/railway/ar/booktickets';
  b2.target = '_blank'; b2.rel = 'noopener';
  b2.style.marginTop = '8px';
  book.append(b1, b2);
  p.append(book);

  const src = el('div', 'card fares');
  src.append(el('div', 'title', t('مصدر البيانات', 'Data source')));
  const sn = el('div', 'note', t('المواعيد والأسعار من هيئة سكة حديد مصر، والبيانات ملك الهيئة. التطبيق غير رسمي وغير تابع للهيئة ولا بيمثلها، والحجز وشراء التذاكر بيتم على تطبيق الهيئة الرسمي أو موقعها.',
    'Times and fares come from Egyptian National Railways and the data belongs to the railway. This app is unofficial, not affiliated with the railway and does not represent it. Booking happens on the official app or website.'));
  sn.style.paddingTop = '9px';
  src.append(sn);
  p.append(src);

  const shareCard = el('div', 'card fares');
  shareCard.append(el('div', 'title', t('شارك التطبيق', 'Share the app')));
  const shn = el('div', 'note', t('ابعت التطبيق لحد تعرفه محتاجه.', 'Send the app to someone who needs it.'));
  shn.style.paddingTop = '9px';
  shareCard.append(shn);
  const sh = btn('ghost', t('شارك التطبيق', 'Share the app'));
  sh.style.marginTop = '14px';
  sh.onclick = shareApp;
  shareCard.append(sh);
  p.append(shareCard);

  bottomNav(2);
};

async function shareApp() {
  const url = 'https://maarifa.rweb.site/get/qatarek/';
  const text = t('تطبيق قطارك: مواعيد وأسعار قطارات مصر في مكان واحد.\n', 'Qatarek: Egyptian train times and fares in one place.\n') + url;
  try {
    if (navigator.share) await navigator.share({ title: t('قطارك - مواعيد قطارات مصر', 'Qatarek - Egyptian train times'), text, url });
    else if (navigator.clipboard) { await navigator.clipboard.writeText(text); toast(t('لينك التطبيق اتنسخ', 'App link copied')); }
    else toast(url, true);
  } catch (e) { /* المستخدم قفل المشاركة */ }
}

/* ------------------------------------------------------------------ about (AboutActivity) */
ROUTES.about = function () {
  const p = page();
  p.classList.add('center');
  const box = el('div', 'about');
  box.append(wordmark(30));
  box.append(el('div', 'bar'));
  box.append(el('div', 'name', t('علاء أبوشوشة', 'Alaa Aboshosha')));
  box.append(el('div', 'cr', t('© 2026 · كل الحقوق محفوظة', '© 2026 · All rights reserved')));
  box.append(el('div', 'follow', t('تابعنا على', 'Follow us on')));
  const social = btn('social');
  social.innerHTML = globeSVG(26);
  social.setAttribute('aria-label', 'maarifa.rweb.site');
  social.style.color = 'var(--bg1)';
  social.onclick = () => window.open('https://maarifa.rweb.site', '_blank', 'noopener');
  box.append(social);
  box.append(el('div', 'ver', t('الإصدار 1.0.0 (1)', 'Version 1.0.0 (1)')));
  p.append(box);
  bottomNav(3);
};

/* ------------------------------------------------------------------ overlay helpers */
function closeOverlay() {
  const ov = $('#overlay');
  if (!ov) return;
  ov.hidden = true;
  ov.className = 'overlay';
  ov.innerHTML = '';
}
function openOverlay(kind) {
  const ov = $('#overlay');
  ov.className = 'overlay ' + kind;
  ov.hidden = false;
  ov.innerHTML = '';
  ov.onclick = e => { if (e.target === ov) closeOverlay(); };
  return ov;
}

/* ------------------------------------------------------------------ station picker (StationPicker) */
function openStationPicker(mode, cb) {
  const ov = openOverlay('dim');
  const dlg = el('div', 'dialog');
  const input = el('input', 'input');
  input.type = 'search';
  input.placeholder = t('اكتب اسم المحطة', 'Station name');
  input.autocomplete = 'off';
  const list = el('div', 'list');
  dlg.append(input, list);
  ov.append(dlg);

  const stations = stationList();
  const paint = () => {
    list.innerHTML = '';
    const term = input.value.trim();
    let found = [];
    if (!term) {
      found = stations.slice(0, 60);
    } else {
      const nq = norm(term), lq = loose(term);
      found = stations.filter(s => {
        if (s.ar.includes(term)) return true;
        if (s.en.toLowerCase().includes(term.toLowerCase())) return true;
        if (norm(s.ar).includes(nq)) return true;
        if (norm(s.en).includes(nq)) return true;
        if (lq.length >= 3 && loose(s.ar).includes(lq)) return true;
        return false;
      });
      if (!found.length) found = nearest(stations, term, 12);
      found = found.slice(0, 60);
    }
    if (!found.length) {
      list.append(el('div', 'sempty', t('مفيش محطة بالاسم ده', 'No station with that name')));
      return;
    }
    for (const s of found) {
      const row = btn('srow', stName(s));
      row.onclick = () => { closeOverlay(); choose(s); };
      list.append(row);
    }
  };
  const choose = s => {
    if (typeof mode === 'function') { mode(s); return; }
    if (mode === true) {
      const fid = Store.fromId(), fn = Store.fromName();
      if (s.id === Store.toId()) Store.route(s.id, stName(s), fid, fn);
      else Store.route(s.id, stName(s), Store.toId(), Store.toName());
    } else {
      const tid = Store.toId(), tn = Store.toName();
      if (s.id === Store.fromId()) Store.route(tid, tn, s.id, stName(s));
      else Store.route(Store.fromId(), Store.fromName(), s.id, stName(s));
    }
    render();
  };
  input.addEventListener('input', paint);
  paint();
  setTimeout(() => input.focus(), 60);
}

/* ------------------------------------------------------------------ date sheet (DateSheet) */
const AR_H = ['س', 'ح', 'ن', 'ث', 'ر', 'خ', 'ج'];
const EN_H = ['Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri'];

function openDateSheet() {
  const ov = openOverlay('sheet');
  const box = el('div', 'sheetbox');
  box.append(el('div', 'grip'));
  box.append(el('div', 'sheetlabel', t('تاريخ السفر', 'Travel date')));

  const today = todayIso();
  let chosen = ST.date && ST.date >= today ? ST.date : today;
  let view = parseIso(chosen);
  view.setDate(1);

  const quick = el('div', 'quickrow');
  const qToday = btn('chip', t('النهارده', 'Today'));
  const qTom = btn('chip', t('بكرة', 'Tomorrow'));
  quick.append(qToday, qTom);
  box.append(quick);

  const monthRow = el('div', 'monthrow');
  const prev = btn('nav-btn', backChev());
  const next = btn('nav-btn', chev());
  const mLabel = el('div', 'm');
  monthRow.append(prev, mLabel, next);
  box.append(monthRow);

  const week = el('div', 'weekhead');
  for (let i = 0; i < 7; i++) week.append(el('div', null, S.en ? EN_H[i] : AR_H[i]));
  box.append(week);

  const grid = el('div', 'grid');
  box.append(grid);

  const actions = el('div', 'sheetactions');
  const cancel = btn('ghost', t('إلغاء', 'Cancel'));
  const done = btn('done', t('تم', 'Done'));
  actions.append(cancel, done);
  box.append(actions);
  ov.append(box);

  const styleQuick = () => {
    const tom = tomorrowIso();
    qToday.classList.toggle('on', chosen === today);
    qTom.classList.toggle('on', chosen === tom);
  };

  const draw = () => {
    const y = view.getFullYear(), m = view.getMonth();
    mLabel.textContent = (S.en ? EN_M[m] : AR_M[m]) + ' ' + y;
    grid.innerHTML = '';
    const first = new Date(y, m, 1, 12);
    const lead = (first.getDay() + 1) % 7;          // الأسبوع يبدأ بالسبت زي التطبيق
    const days = new Date(y, m + 1, 0, 12).getDate();
    let row = null, count = 0;
    for (let i = 0; i < lead + days; i++) {
      if (count === 0) { row = el('div', 'grow-line'); grid.append(row); }
      if (i < lead) {
        row.append(el('div', 'cell blank'));
      } else {
        const day = i - lead + 1;
        const isoD = iso(new Date(y, m, day, 12));
        const cell = btn('cell');
        const wrap = el('span', 'wrap');
        wrap.append(el('span', null, String(day)));
        cell.append(wrap);
        if (isoD === today) cell.classList.add('today');
        if (isoD === chosen) cell.classList.add('sel');
        if (isoD < today) cell.classList.add('past');
        if (isoD === today) cell.append(el('span', 'dot'));
        cell.onclick = () => { if (isoD < today) return; chosen = isoD; draw(); };
        row.append(cell);
      }
      count = (count + 1) % 7;
    }
    styleQuick();
  };
  prev.onclick = () => { view.setMonth(view.getMonth() - 1); draw(); };
  next.onclick = () => { view.setMonth(view.getMonth() + 1); draw(); };
  qToday.onclick = () => { chosen = todayIso(); view = parseIso(chosen); view.setDate(1); draw(); };
  qTom.onclick = () => { chosen = tomorrowIso(); view = parseIso(chosen); view.setDate(1); draw(); };
  cancel.onclick = closeOverlay;
  done.onclick = () => { const v = chosen; closeOverlay(); ST.date = v; render(); };
  draw();
}

/* ------------------------------------------------------------------ voice (Voice + VoiceOverlay) */
const STOP_WORDS = ['من', 'الي', 'الى', 'في', 'على', 'عن', 'مع', 'ل', 'لو', 'هو', 'هي', 'انا', 'عايز', 'عاوز',
  'اروح', 'رايح', 'مسافر', 'قطار', 'محطه', 'قطر', 'بكره', 'النهارده', 'دلوقتي', 'الساعه', 'الصبح', 'بالليل',
  'يوم', 'الاسبوع', 'الرحلة', 'رحله', 'تذكره', 'ابحث', 'ادور', 'بين', 'و', 'او', 'كام', 'ايه', 'فين',
  'the', 'to', 'from', 'train', 'station', 'in', 'at', 'and', 'for', 'a', 'i', 'want', 'go'];
const isStop = w => STOP_WORDS.indexOf(w) >= 0;

function nearest(stations, str, count) {
  const lq = loose(str);
  const out = [];
  if (lq.length < 3) return out;
  const scored = [];
  for (let i = 0; i < stations.length; i++) {
    const sc = Math.max(sim(lq, loose(stations[i].ar)), sim(lq, loose(stations[i].en)));
    if (sc >= 0.55) scored.push({ s: stations[i], sc });
  }
  scored.sort((a, b) => b.sc - a.sc);
  for (const it of scored) {
    if (out.some(o => o.id === it.s.id)) continue;
    out.push(it.s);
    if (out.length >= count) break;
  }
  return out;
}

function scanStations(stations, strNorm) {
  const words = strNorm.split(' ');
  const offs = [];
  let total = 0;
  for (let i = 0; i < words.length; i++) { offs[i] = total; total += words[i].length + 1; }
  const normAr = stations.map(s => norm(s.ar));
  const normEn = stations.map(s => norm(s.en));
  const idxAr = stations.map(s => loose(s.ar));
  const idxEn = stations.map(s => loose(s.en));
  const hits = [];
  let anyFull = false;
  for (let i = 0; i < stations.length; i++) {
    const a = normAr[i], e = normEn[i];
    const cands = [a, e, a.replace(/^ال/, ''), e.replace(/^al/, '').replace(/^el/, '')];
    let pos = -1;
    for (const c of cands) {
      if (c && c.length >= 4) { const p = strNorm.indexOf(c); if (p >= 0) { pos = p; break; } }
    }
    if (pos >= 0) { hits.push([pos, i, Math.max(a.length, e.length)]); anyFull = true; }
  }
  for (let i = 0; i < words.length; i++) {
    if (!words[i] || isStop(words[i])) break;
    let w = words[i];
    if (!(w.length <= 3 || !w.startsWith('و'))) w = w.slice(1);
    for (let k = 0; k < 2; k++) {
      let sb = '';
      for (let j = i; j < words.length && j < i + 4 && words[j] && !isStop(words[j]); j++) {
        sb += (j === i ? w : words[j]);
        const ls = loose(sb);
        if (ls.length >= 3) {
          let best = -1, bestScore = 0;
          for (let x = 0; x < stations.length; x++) {
            const sc = Math.max(sim(ls, idxAr[x]), sim(ls, idxEn[x]));
            if (sc > bestScore) { bestScore = sc; best = x; }
          }
          const thr = anyFull ? (ls.length >= 6 ? 0.85 : 0.92) : (ls.length <= 4 ? 0.8 : 0.72);
          if (best >= 0 && bestScore >= thr) {
            hits.push([offs[i], best, Math.max(idxAr[best].length, idxEn[best].length)]);
          }
        }
      }
      if (w === words[i]) break;
    }
  }
  hits.sort((A, B) => (A[0] !== B[0] ? A[0] - B[0] : B[2] - A[2]));
  const out = [], spans = [];
  for (const h of hits) {
    let contained = false;
    for (const sp of spans) {
      if (sp[0] <= h[0] && sp[0] + sp[2] >= h[0] + h[2] && sp[2] > h[2]) { contained = true; break; }
    }
    if (contained) continue;
    const st = stations[h[1]];
    if (out.some(o => o.id === st.id)) continue;
    out.push(st);
    spans.push(h);
  }
  return out;
}

function voiceParse(alts) {
  const stations = stationList();
  let fallback = null;
  for (const raw of alts) {
    const n = norm(raw);
    const dg = digitsOf(raw);
    const isTrainWord = n.includes('قطار') || n.includes('train') || n.includes('قطر');
    const rest = n.replace(/[0-9 ]/g, '').trim();
    if (dg && (isTrainWord || !rest)) return { trainNo: dg, heard: raw };
    const hits = scanStations(stations, n);
    if (hits.length >= 2) return { from: hits[0], to: hits[1], heard: raw };
    if (hits.length === 1) {
      let hasFrom = false, hasTo = false;
      for (const w of n.split(' ')) {
        if (w === 'من') hasFrom = true;
        if (w === 'الي' || w === 'الى' || w === 'لـ' || (w.length > 2 && w.startsWith('ل') && w !== 'لا')) hasTo = true;
      }
      if (hasTo && !hasFrom) return { toOnlyStation: hits[0], heard: raw };
      return { fromOnly: true, from: hits[0], near: [], heard: raw };
    }
    if (!fallback) fallback = { heard: raw, near: nearest(stations, n, 3) };
  }
  return fallback || { heard: alts[0] || '' };
}

/* ------------------------------------------------------------------ voice overlay */
let voiceClose = null;

function startVoice(opts) {
  opts = opts || {};
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const secure = location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1';

  const ov = el('div', 'voice-ov');
  const title = el('div', 'vtitle', t('قول اسم المحطة أو رقم القطار', 'Say a station or a train number'));
  const wrap = el('div', 'orbwrap');
  const orb = el('div', 'orb');
  orb.innerHTML = orbMic();
  wrap.append(el('div', 'ring r1'), el('div', 'ring r2'), el('div', 'ring r3'), orb);
  const said = el('div', 'said', '');
  const hint = el('div', 'hint', '');
  const btns = el('div', 'btns');
  const cancel = btn('ghost', t('إلغاء', 'Cancel'));
  const action = btn('gold', t('إيقاف', 'Stop'));
  btns.append(cancel, action);
  const foot = el('div', 'foot', t('الصوت بيتحول لنص على الموبايل، والتطبيق مش بيحفظ أي تسجيل.', 'Speech is turned into text by your phone; this app keeps no recording.'));
  ov.append(title, wrap, said, hint, btns, foot);
  document.body.append(ov);

  let rec = null;
  let listening = false;
  let failed = false;
  let partial = '';
  let finished = false;

  const close = () => {
    if (finished) return;
    finished = true;
    listening = false;
    if (rec) { try { rec.abort(); } catch (e) { /* ignore */ } rec = null; }
    voiceClose = null;
    ov.remove();
  };
  voiceClose = close;
  cancel.onclick = close;

  const typeInstead = () => {
    close();
    if (opts.mode === 'train' && opts.input) { opts.input.focus(); return; }
    openStationPicker(true);
  };

  const fail = msg => {
    failed = true;
    listening = false;
    said.textContent = msg;
    hint.textContent = t('تقدر كمان تكتب اسم المحطة بنفسك.', 'You can type the station yourself too.');
    orb.classList.add('dim');
    action.textContent = t('جرّب تاني', 'Try again');
  };

  const unsupported = () => {
    failed = true;
    said.textContent = t('المتصفح ده مش بيدعم البحث بالصوت', 'This browser does not support voice search');
    hint.textContent = t('اكتب اسم المحطة أو رقم القطار — البحث بالكتابة شغال عادي.', 'Type the station or the train number — typing works fine.');
    orb.classList.add('dim');
    action.textContent = t('اكتبها بنفسي', 'I will type it');
    action.onclick = typeInstead;
    cancel.onclick = close;
  };

  if (!SR || !secure) { unsupported(); return; }

  const finishWith = alts => {
    if (finished) return;
    const list = (alts || []).filter(Boolean);
    close();
    if (!list.length) { toast(t('مسمعتش حاجة — جرّب تاني', "I didn't hear anything — try again")); return; }
    handleHeard(list, opts);
  };

  const listen = () => {
    try { rec = new SR(); } catch (e) { fail(t('مش قادر أشغّل المايك — جرّب تاني', "Couldn't start the microphone — try again")); return; }
    rec.lang = 'ar-EG';
    rec.continuous = false;
    rec.interimResults = true;
    rec.maxAlternatives = 5;
    failed = false;
    listening = true;
    partial = '';
    said.textContent = '';
    hint.textContent = t('بسمعك… اتكلم', 'Listening… go ahead');
    orb.classList.remove('dim');
    action.textContent = t('إيقاف', 'Stop');
    action.onclick = () => {
      if (failed) { listen(); return; }
      if (!listening || !rec) return;
      listening = false;
      hint.textContent = t('بفهم اللي قلته…', 'Working out what you said…');
      action.textContent = t('لحظة…', 'One moment…');
      try { rec.stop(); } catch (e) { /* ignore */ }
    };
    rec.onstart = () => { hint.textContent = t('بسمعك… اتكلم', 'Listening… go ahead'); };
    rec.onresult = ev => {
      const res = ev.results[ev.results.length - 1];
      if (!res) return;
      if (res.isFinal) {
        const alts = [];
        for (let i = 0; i < res.length; i++) alts.push(res[i].transcript);
        finishWith(alts);
      } else {
        partial = res[0].transcript;
        said.textContent = partial;
      }
    };
    rec.onerror = ev => {
      const code = ev.error || '';
      listening = false;
      if (code === 'aborted') return;
      if (code === 'not-allowed' || code === 'service-not-allowed') {
        fail(t('إذن المايك مقفول — اسمح بالمايك من إعدادات المتصفح', 'The microphone permission is off — allow it in your browser settings'));
        return;
      }
      if (code === 'no-speech') {
        if (partial.trim()) { finishWith([partial]); return; }
        fail(t('مسمعتش حاجة — جرّب تاني واتكلم بوضوح', "I didn't hear anything — try again and speak clearly"));
        return;
      }
      if (code === 'audio-capture') { fail(t('مش قادر أوصل للمايك', "Can't reach the microphone")); return; }
      if (code === 'network') { fail(t('خدمة الصوت محتاجة إنترنت — اتأكد من الشبكة وجرّب تاني', 'Voice needs a connection — check your network and try again')); return; }
      if (code === 'language-not-supported') {
        fail(t('خدمة الصوت مش بتدعم العربي هنا — اكتب اسم المحطة', "Voice here does not support Arabic — type the station"));
        return;
      }
      if (code === 'busy') { fail(t('خدمة الصوت مشغولة دلوقتي — جرّب تاني بعد لحظة', 'The speech service is busy — try again in a moment')); return; }
      if (partial.trim()) { finishWith([partial]); return; }
      fail(t('حصلت مشكلة وأنا بسمع — جرّب تاني', 'Something went wrong while listening — try again'));
    };
    rec.onend = () => {
      if (finished) return;
      listening = false;
      if (partial && partial.trim()) { finishWith([partial]); return; }
      if (!failed) fail(t('مسمعتش حاجة — جرّب تاني واتكلم بوضوح', "I didn't hear anything — try again and speak clearly"));
    };
    try { rec.start(); } catch (e) { fail(t('مش قادر أشغّل المايك — جرّب تاني', "Couldn't start the microphone — try again")); }
  };
  action.onclick = () => listen();
  listen();
}

function applyStationPick(st, isFrom) {
  if (isFrom) {
    if (st.id === Store.toId()) { toast(t('المحطة دي هي «إلى» أصلاً', 'That is already the to station')); return; }
    Store.route(st.id, stName(st), Store.toId(), Store.toName());
    toast(t('من: ', 'From: ') + stName(st));
  } else {
    if (st.id === Store.fromId()) { toast(t('المحطة دي هي «من» أصلاً', 'That is already the from station')); return; }
    Store.route(Store.fromId(), Store.fromName(), st.id, stName(st));
    toast(t('إلى: ', 'To: ') + stName(st));
  }
  if (location.hash === '#search') render(); else go('#search');
}

function suggest(r) {
  const ov = openOverlay('dim');
  const dlg = el('div', 'dialog');
  dlg.style.padding = '16px 16px 10px';
  const ti = el('div', null, r.nearIsFrom
    ? t('مش لاقي محطة القيام — قصدت أنهي محطة؟', "I couldn't find the from station — which did you mean?")
    : t('مش لاقي الاسم ده — قصدت أنهي محطة؟', "I couldn't find that name — which station did you mean?"));
  ti.style.cssText = 'font-size:14px;font-weight:700;color:var(--txt)';
  const heard = el('div', null, t('سمعت: ', 'Heard: ') + ((r.heard || '').trim()));
  heard.style.cssText = 'font-size:11.5px;font-weight:600;color:var(--txt3);padding:6px 0 4px';
  dlg.append(ti, heard);
  for (const st of (r.near || [])) {
    const row = el('button');
    row.style.cssText = 'display:flex;align-items:center;background:var(--s3);border:1px solid var(--line);border-radius:14px;padding:13px 14px;margin-top:8px;width:100%';
    const nm = el('span', null, stName(st));
    nm.style.cssText = 'flex:1;font-size:15px;font-weight:700;color:var(--txt);text-align:start';
    const ar = el('span', null, arrow());
    ar.style.cssText = 'font-size:14px;font-weight:700;color:var(--gold)';
    row.append(nm, ar);
    row.onclick = () => { closeOverlay(); applyStationPick(st, !!r.nearIsFrom); };
    dlg.append(row);
  }
  const none = btn('ghost', t('مش دي — هكتبها بنفسي', "None of these — I'll type it"));
  none.style.marginTop = '12px';
  none.onclick = () => { closeOverlay(); openStationPicker(true); };
  dlg.append(none);
  ov.append(dlg);
}

function handleHeard(alts, opts) {
  opts = opts || {};
  const r = voiceParse(alts);
  if (opts.mode === 'train') {
    if (r.trainNo) {
      opts.input.value = r.trainNo;
      opts.input.dispatchEvent(new Event('input'));
    } else {
      toast(t('ماعرفتش رقم قطار — قول الرقم لوحده', "I didn't catch a train number — say just the number"), true);
    }
    return;
  }
  ST.lastHeard = (r.heard || '').trim();
  ST.lastDiag = '';
  if (r.trainNo) { ST.pendingTrain = r.trainNo; go('#train'); return; }
  if (r.from && r.to) {
    Store.route(r.from.id, stName(r.from), r.to.id, stName(r.to));
    toast(stName(r.from) + ' ' + arrow() + ' ' + stName(r.to));
    if (location.hash === '#search') render(); else go('#search');
    return;
  }
  if (r.fromOnly && r.from) {
    Store.route(r.from.id, stName(r.from), Store.toId(), Store.toName());
    toast(t('من: ', 'From: ') + stName(r.from));
    if (location.hash === '#search') render(); else go('#search');
    if ((r.near || []).length) suggest(r);
    return;
  }
  if (r.toOnlyStation) {
    if (r.toOnlyStation.id === Store.fromId()) {
      toast(t('المحطة دي هي «من» أصلاً — قول محطة تانية', 'That is already the from station — say another one'), true);
      return;
    }
    Store.route(Store.fromId(), Store.fromName(), r.toOnlyStation.id, stName(r.toOnlyStation));
    toast(t('إلى: ', 'To: ') + stName(r.toOnlyStation));
    if (location.hash === '#search') render(); else go('#search');
    return;
  }
  if (!r.near || !r.near.length) {
    toast(t('مفهمتش الجملة — قول «من … لـ …» أو اسمين ورا بعض، أو اكتب الاسم بنفسك',
      "I couldn't read that sentence — say «from … to …», or two names, or type it"), true);
    if (location.hash === '#search') render();
    return;
  }
  suggest(r);
}

/* ------------------------------------------------------------------ theme / language / boot */
const META_THEME = ['#0c1330', '#f3f5fb', '#000000'];
const MANIFEST_BY_THEME = ['manifest.webmanifest', 'manifest-light.webmanifest', 'manifest-black.webmanifest'];
/* شريط الحالة/التنقل في أندرويد بياخد اللون من theme-color أو من المانيفست.
   بنعيد إنشاء الميتا (مش بس تغيير content) وبنبدّل المانيفست مع كل تغيير ثيم. */
function setThemeColor(hex) {
  const old = document.querySelectorAll('meta[name="theme-color"]');
  for (let i = 0; i < old.length; i++) old[i].parentNode.removeChild(old[i]);
  const m = document.createElement('meta');
  m.setAttribute('name', 'theme-color');
  m.setAttribute('content', hex);
  document.head.appendChild(m);
}
function setManifestForTheme(i) {
  const l = document.querySelector('link[rel="manifest"]');
  if (!l) return;
  const href = MANIFEST_BY_THEME[i] || MANIFEST_BY_THEME[0];
  if (l.getAttribute('href') !== href) l.setAttribute('href', href);
}
function applyTheme() {
  document.documentElement.dataset.theme = String(S.theme);
  setThemeColor(META_THEME[S.theme] || META_THEME[0]);
  setManifestForTheme(S.theme);
  const cs = document.querySelector('meta[name="color-scheme"]');
  if (cs) cs.setAttribute('content', S.theme === 1 ? 'light' : 'dark');
  const sb = document.querySelector('meta[name="apple-mobile-web-app-status-bar-style"]');
  if (sb) sb.setAttribute('content', S.theme === 1 ? 'default' : 'black-translucent');
}
function applyLang() {
  document.documentElement.lang = S.en ? 'en' : 'ar';
  document.documentElement.dir = S.en ? 'ltr' : 'rtl';
  document.title = S.en ? 'Qatarek — Egypt train times' : 'قطارك — مواعيد قطارات مصر';
  if (typeof Install !== 'undefined' && Install.el) Install.labels();
}

function showSplash() {
  const sp = $('#splash');
  sp.innerHTML = '';
  const holder = document.createElement('div');
  holder.innerHTML = logoSVG();
  const svg = holder.firstElementChild;
  svg.style.width = '132px';
  svg.style.height = '132px';
  sp.append(svg, wordmark(34));
  sp.append(el('div', 'tag', t('مواعيد قطارات مصر', 'Egypt train timetables')));
  sp.append(el('div', 'foot', t('البيانات من هيئة سكة حديد مصر · تطبيق غير رسمي', 'Data from Egyptian National Railways · Unofficial app')));
  sp.hidden = false;
  setTimeout(() => { sp.hidden = true; sp.innerHTML = ''; }, 1650);
}

/* ------------------------------------------------------------------ install (PWA) */
const Install = {
  evt: null,
  el: null,
  sheetEl: null,
  dismissed() { return LS.bool('install.hidden', false); },
  standalone() {
    try {
      return (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) ||
        window.navigator.standalone === true;
    } catch (e) { return false; }
  },
  isIOS() { return /iPhone|iPad|iPod/i.test(navigator.userAgent || ''); },
  isAndroid() { return /Android/i.test(navigator.userAgent || ''); },
  isMobile() { return this.isIOS() || this.isAndroid(); },
  inApp() { return /FBAN|FBAV|FB_IAB|Instagram|Line\/|WhatsApp|Twitter/i.test(navigator.userAgent || ''); },
  labels() {
    const a = $('#installTitle'), b = $('#installSub'), g = $('#installGo'), n = $('#installNo');
    if (a) a.textContent = t('ثبّت قطارك على شاشتك', 'Install Qatarek');
    if (b) b.textContent = t('يُفتح من الأيقونة زي أي تطبيق، وأسرع من المتصفح.', 'Opens from its icon like an app, and faster than the browser.');
    if (g) g.textContent = t('تثبيت', 'Install');
    if (n) n.textContent = t('لاحقًا', 'Later');
  },
  show() {
    if (!this.el || this.dismissed() || this.standalone()) return;
    this.el.hidden = false;
  },
  hide(remember) {
    if (this.el) this.el.hidden = true;
    if (remember) LS.set('install.hidden', '1');
  },
  go() {
    if (this.evt) {
      const e = this.evt;
      this.evt = null;
      try {
        e.prompt();
        Promise.resolve(e.userChoice).then(r => this.hide(!!(r && r.outcome === 'accepted')),
          () => this.hide(false));
      } catch (err) { this.hide(false); }
      return;
    }
    this.sheet();
  },
  sheet() {
    if (!this.sheetEl) {
      const wrap = document.createElement('div');
      wrap.className = 'insheet';
      wrap.hidden = true;
      wrap.innerHTML = '<div class="box"><div class="bh"><b id="insTitle"></b>' +
        '<button class="bx" type="button" aria-label="' + t('قفل', 'Close') + '">&times;</button></div>' +
        '<ol id="insSteps"></ol><a class="dl" id="insDl" href="https://maarifa.rweb.site/get/qatarek/" rel="noopener"></a>' +
        '<div class="nt" id="insNote"></div></div>';
      document.body.appendChild(wrap);
      wrap.querySelector('.bx').onclick = () => { wrap.hidden = true; };
      wrap.addEventListener('click', ev => { if (ev.target === wrap) wrap.hidden = true; });
      this.sheetEl = wrap;
    }
    const ios = this.isIOS(), andr = this.isAndroid();
    const title = this.sheetEl.querySelector('#insTitle');
    const steps = this.sheetEl.querySelector('#insSteps');
    const dl = this.sheetEl.querySelector('#insDl');
    const note = this.sheetEl.querySelector('#insNote');
    if (ios) {
      title.textContent = t('تثبيت على الآيفون والآيباد', 'Install on iPhone and iPad');
      steps.innerHTML = t('<li>افتح الصفحة في Safari.</li><li>اضغط زر المشاركة (المربع اللي فيه سهم).</li>' +
        '<li>اختار «إضافة إلى الشاشة الرئيسية» وبعدها «إضافة».</li>',
        '<li>Open this page in Safari.</li><li>Tap the Share button.</li><li>Choose “Add to Home Screen”, then “Add”.</li>');
      dl.style.display = 'none';
      note.textContent = t('بعد الإضافة بيفتح من الأيقونة زي أي تطبيق.', 'Once added, it opens from its icon like an app.');
    } else if (andr) {
      title.textContent = t('تثبيت التطبيق على أندرويد', 'Install on Android');
      steps.innerHTML = t('<li>افتح الصفحة في Chrome.</li><li>من القائمة (⋮) اختار «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية».</li>',
        '<li>Open this page in Chrome.</li><li>From the (⋮) menu choose “Install app” or “Add to Home screen”.</li>');
      dl.style.display = 'block';
      dl.textContent = t('أو نزّل تطبيق أندرويد', 'Or download the Android app');
      note.textContent = this.inApp() ? t('لو مفيش قائمة، اضغط ⋮ فوق واختار «فتح في Chrome».', 'If there is no menu, tap ⋮ above and choose “Open in Chrome”.') : '';
    } else {
      title.textContent = t('تثبيت التطبيق', 'Install the app');
      steps.innerHTML = t('<li>افتح اللينك ده على موبايلك.</li><li>من قائمة المتصفح اختار «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية».</li>',
        '<li>Open this link on your phone.</li><li>From the browser menu choose “Install app” or “Add to Home screen”.</li>');
      dl.style.display = 'block';
      dl.textContent = t('تطبيق أندرويد', 'Android app');
      note.textContent = '';
    }
    this.sheetEl.hidden = false;
  },
  init() {
    this.el = $('#install');
    if (!this.el) return;
    this.labels();
    $('#installGo').onclick = () => this.go();
    $('#installNo').onclick = () => this.hide(true);
    if (this.dismissed() || this.standalone()) return;
    if (this.evt || this.isMobile()) this.show();
  }
};
window.addEventListener('beforeinstallprompt', e => {
  e.preventDefault();
  Install.evt = e;
  if (Install.el) Install.show();
});
window.addEventListener('appinstalled', () => { Install.hide(true); });

function boot() {
  S.theme = Store.theme();
  S.en = Store.en();
  applyTheme();
  applyLang();
  Install.init();

  window.addEventListener('hashchange', render);
  if (!location.hash) { try { history.replaceState(null, '', '#search'); } catch (e) { /* ignore */ } }

  const params = new URLSearchParams(location.search);
  const skipSplash = params.has('nosplash') || (() => { try { return sessionStorage.getItem('qatarek.splash') === '1'; } catch (e) { return false; } })();
  if (!skipSplash) {
    showSplash();
    try { sessionStorage.setItem('qatarek.splash', '1'); } catch (e) { /* ignore */ }
  }

  if (params.get('from') || params.get('to')) {
    const byName = n => STATIONS.find(r => r[1] === n || r[2] === n);
    const f = byName(params.get('from') || ''), tt = byName(params.get('to') || '');
    if (f || tt) Store.route(f ? String(f[0]) : Store.fromId(), f ? f[1] : Store.fromName(),
      tt ? String(tt[0]) : Store.toId(), tt ? tt[1] : Store.toName());
    if (params.get('date')) ST.date = params.get('date');
  }
  if (ST.pendingTrain) { /* يستهلكه شاشة رقم القطار */ }

  render();
  tickReminders();
  setInterval(tickReminders, 30000);

  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('sw.js').catch(() => { /* ignore */ });
  }
}

boot();
})();
