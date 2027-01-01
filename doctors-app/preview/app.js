/* دليل الأطباء — معاينة المرحلة ١
   واجهة فقط: تقرأ نفس directory.json الموجود على الموقع، من غير أي بيانات جديدة. */

const DATA_URL = '../assets/assets/directory.json';

/* أرقام الطوارئ — كل رقم بمصدره الرسمي (بدون أي رقم غير متحقق منه) */
const KFS = 'https://kfs.gov.eg/directory';
const EMERGENCY = [
  { n: '123',   name: 'الإسعاف',                    src: 'دليل الهاتف والأرقام الهامة — محافظة كفر الشيخ (نطاق gov.eg)', url: KFS },
  { n: '122',   name: 'النجدة (الشرطة)',            src: 'دليل الهاتف والأرقام الهامة — محافظة كفر الشيخ (نطاق gov.eg)', url: KFS },
  { n: '180',   name: 'المطافئ (الحماية المدنية)',  src: 'دليل الهاتف والأرقام الهامة — محافظة كفر الشيخ (نطاق gov.eg)', url: KFS },
  { n: '129',   name: 'الغاز الطبيعي',              src: 'دليل الهاتف والأرقام الهامة — محافظة كفر الشيخ (نطاق gov.eg)', url: KFS },
  { n: '121',   name: 'الكهرباء',                   src: 'دليل الهاتف والأرقام الهامة — محافظة كفر الشيخ (نطاق gov.eg)', url: KFS },
  { n: '112',   name: 'الطوارئ (رقم موحّد)',        src: 'دليل الهاتف والأرقام الهامة — محافظة كفر الشيخ (نطاق gov.eg)', url: KFS },
  { n: '16528', name: 'الشكاوى الحكومية الموحدة',   src: 'بوابة منظومة الشكاوى الحكومية الموحدة — مجلس الوزراء', url: 'https://shakwa.eg/' }
];

const PAGE = 30;
const KIND_AR = { doctor: 'دكتور', center: 'مركز / معمل' };
const SORT_AR = { name: 'الاسم (أ–ي)', rating: 'الأعلى تقييمًا', city: 'المدينة', phones: 'الأكثر أرقامًا' };

const S = {
  entries: [],
  q: '', city: '', spec: '', kind: '', sort: 'name', onlyHours: false,
  tab: 'list', shown: PAGE,
  favs: new Set(),
  theme: 'system'
};

/* ------------------------------------------------------------------ helpers */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ar = n => String(n).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };

function toast(msg) {
  const t = $('#toast');
  t.textContent = msg; t.hidden = false;
  clearTimeout(toast._t);
  toast._t = setTimeout(() => { t.hidden = true; }, 2600);
}

/* رقم مصري محلي → صيغة دولية للواتساب (بدون تخمين: نفس الرقم الموجود في البيانات) */
function waNumber(raw) {
  let d = String(raw || '').replace(/\D/g, '');
  if (!d) return '';
  if (d.startsWith('00')) d = d.slice(2);
  if (d.startsWith('20')) return d;
  if (d.startsWith('0')) return '20' + d.slice(1);
  if (d.length === 10 && d.startsWith('1')) return '20' + d;
  return d;
}
const initial = name => {
  let t = String(name || '').trim()
    .replace(/^[\-–—\s]+/, '')
    .replace(/^(أ\.?\s*د\.?|د\.?|الدكتور|دكتور|أ\.|م\.|الاستشاري)\s*/u, '')
    .replace(/^[\-–—\s]+/, '')
    .trim();
  return t.charAt(0) || '؟';
};
const firstPhone = e => {
  for (const c of e.clinics || []) for (const p of c.phones || []) if (p && p.number) return p;
  return null;
};
const hasHours = e => !!(e.hours || e.hours_source_value);
const MONTHS = ['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];
function prettyDate(iso) {
  const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return iso || '';
  return `${ar(Number(m[3]))} ${MONTHS[Number(m[2]) - 1] || ''} ${ar(m[1])}`;
}
const ratingOf = e => (typeof e.rating === 'number' ? e.rating : (e.rating && typeof e.rating === 'object' ? Number(e.rating.value) || 0 : 0));

/* ------------------------------------------------------------------ theme */
function applyTheme() {
  const sys = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  const eff = S.theme === 'system' ? sys : S.theme;
  document.documentElement.setAttribute('data-theme', eff);
  document.querySelector('meta[name="theme-color"]').setAttribute('content', eff === 'dark' ? '#08110f' : '#0f6b62');
}
function cycleTheme() {
  S.theme = S.theme === 'system' ? 'light' : S.theme === 'light' ? 'dark' : 'system';
  localStorage.setItem('med.theme', S.theme);
  applyTheme();
  toast(S.theme === 'system' ? 'الثيم: حسب إعداد الجهاز' : S.theme === 'light' ? 'الثيم: فاتح' : 'الثيم: داكن');
}

/* ------------------------------------------------------------------ favorites */
function loadFavs() {
  try { S.favs = new Set(JSON.parse(localStorage.getItem('med.favs') || '[]')); } catch (e) { S.favs = new Set(); }
  updateFavBadge();
}
function saveFavs() { localStorage.setItem('med.favs', JSON.stringify([...S.favs])); updateFavBadge(); }
function toggleFav(id) {
  const k = String(id);
  if (S.favs.has(k)) { S.favs.delete(k); toast('اتشال من دكاترتي'); }
  else { S.favs.add(k); toast('اتضاف لدكاترتي'); }
  saveFavs();
  refreshStars();
  if (S.tab === 'fav') render();
  const b = $('#sheetFav');
  if (b) { const on = S.favs.has(k); b.classList.toggle('on', on); b.innerHTML = favLabel(on); }
}
function updateFavBadge() {
  const c = $('#favCnt');
  c.textContent = ar(S.favs.size);
  c.hidden = S.favs.size === 0;
}
const favLabel = on => `<svg viewBox="0 0 24 24" width="17" height="17" fill="${on ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m12 3 2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L12 17.8 6.2 20.9l1.1-6.5L2.6 9.8l6.5-.9z"/></svg>${on ? 'في دكاترتي' : 'ضيف لدكاترتي'}`;

function refreshStars() {
  $$('.star').forEach(b => {
    const on = S.favs.has(String(b.dataset.id));
    b.classList.toggle('on', on);
    b.setAttribute('aria-label', on ? 'شيل من دكاترتي' : 'ضيف لدكاترتي');
    b.innerHTML = `<svg viewBox="0 0 24 24" width="17" height="17" fill="${on ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m12 3 2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L12 17.8 6.2 20.9l1.1-6.5L2.6 9.8l6.5-.9z"/></svg>`;
  });
}

/* ------------------------------------------------------------------ data */
async function loadData() {
  const res = await fetch(DATA_URL, { cache: 'no-cache' });
  if (!res.ok) throw new Error('HTTP ' + res.status);
  const d = await res.json();
  S.entries = Array.isArray(d.entries) ? d.entries : [];
  S.updated = d.updated || '';
  buildFilters();
}

function buildFilters() {
  const cs = $('#citySel'), ss = $('#specSel');
  if (!cs || !ss) return;            // الفلاتر بتتبني بعد ما الكنترولز تتحط في الصفحة
  const cities = [...new Set(S.entries.map(e => e.city).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'ar'));
  const specs = [...new Set(S.entries.flatMap(e => e.specialties || []).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'ar'));
  cs.innerHTML = `<option value="">كل المدن</option>` + cities.map(c => `<option value="${esc(c)}">${esc(c)}</option>`).join('');
  ss.innerHTML = `<option value="">كل التخصصات</option>` + specs.map(c => `<option value="${esc(c)}">${esc(c)}</option>`).join('');
  cs.value = S.city; ss.value = S.spec;
}

function filtered() {
  const q = S.q.trim().toLowerCase();
  let out = S.entries.filter(e => {
    if (S.city && e.city !== S.city) return false;
    if (S.kind && e.kind !== S.kind) return false;
    if (S.spec && !(e.specialties || []).includes(S.spec)) return false;
    if (S.onlyHours && !hasHours(e)) return false;
    if (q) {
      const hay = (e.name + ' ' + (e.specialties || []).join(' ') + ' ' + e.city + ' ' + (KIND_AR[e.kind] || '')).toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
  const cmp = {
    name: (a, b) => String(a.name).localeCompare(String(b.name), 'ar'),
    city: (a, b) => String(a.city).localeCompare(String(b.city), 'ar') || String(a.name).localeCompare(String(b.name), 'ar'),
    rating: (a, b) => ratingOf(b) - ratingOf(a) || String(a.name).localeCompare(String(b.name), 'ar'),
    phones: (a, b) => phoneCount(b) - phoneCount(a) || String(a.name).localeCompare(String(b.name), 'ar')
  }[S.sort];
  return out.sort(cmp);
}
const phoneCount = e => (e.clinics || []).reduce((n, c) => n + ((c.phones || []).filter(p => p && p.number).length), 0);

/* ------------------------------------------------------------------ render */
function render() {
  const view = $('#view');
  view.innerHTML = '';
  if (S.tab === 'sos') return renderSos(view);
  if (S.tab === 'fav') return renderFavs(view);
  return renderList(view);
}

function renderList(view) {
  const controls = el('div', 'controls', `
    <div class="filters">
      <select class="sel" id="citySel" aria-label="المدينة"></select>
      <select class="sel" id="specSel" aria-label="التخصص"></select>
      <select class="sel" id="kindSel" aria-label="النوع">
        <option value="">الكل</option>
        <option value="doctor">دكاترة</option>
        <option value="center">مراكز ومعامل</option>
      </select>
      <select class="sel" id="sortSel" aria-label="الترتيب">
        ${Object.entries(SORT_AR).map(([k, v]) => `<option value="${k}"${k === S.sort ? ' selected' : ''}>${v}</option>`).join('')}
      </select>
      <button class="sel${S.onlyHours ? ' on' : ''}" id="hoursChip" type="button">عندها مواعيد</button>
    </div>`);
  view.appendChild(controls);
  buildFilters();
  $('#citySel').value = S.city; $('#specSel').value = S.spec; $('#kindSel').value = S.kind;

  const rows = filtered();
  const line = el('div', 'result-line', `<span>${ar(rows.length)} نتيجة</span><span>${S.updated ? 'البيانات: ' + esc(prettyDate(S.updated)) : ''}</span>`);
  view.appendChild(line);

  const list = el('div', 'list');
  const slice = rows.slice(0, S.shown);
  slice.forEach(e => list.appendChild(docCard(e)));
  view.appendChild(list);

  if (!rows.length) view.appendChild(el('div', 'empty', 'مفيش نتائج بالفلتر ده.<br>جرّب مدينة أو تخصص تاني، أو امسح البحث.'));

  if (rows.length > slice.length) {
    const w = el('div', 'more-wrap');
    const b = el('button', 'more', `اعرض ${ar(Math.min(PAGE, rows.length - slice.length))} كمان (فاضل ${ar(rows.length - slice.length)})`);
    b.onclick = () => { S.shown += PAGE; render(); };
    w.appendChild(b); view.appendChild(w);
  }

  $('#citySel').onchange = ev => { S.city = ev.target.value; S.shown = PAGE; render(); };
  $('#specSel').onchange = ev => { S.spec = ev.target.value; S.shown = PAGE; render(); };
  $('#kindSel').onchange = ev => { S.kind = ev.target.value; S.shown = PAGE; render(); };
  $('#sortSel').onchange = ev => { S.sort = ev.target.value; render(); };
  $('#hoursChip').onclick = () => { S.onlyHours = !S.onlyHours; S.shown = PAGE; render(); };

  refreshStars();
}

function docCard(e) {
  const ph = firstPhone(e);
  const specs = (e.specialties || []).slice(0, 2).map(s => `<span class="pill teal">${esc(s)}</span>`).join(' ');
  const rating = ratingOf(e);
  const card = el('article', 'doc', `
    <div class="av">${esc(initial(e.name))}</div>
    <div class="body">
      <h3 class="name">${esc(e.name)}</h3>
      <div class="meta">
        <span>${esc(e.city || '')}</span>
        <span class="pill">${esc(KIND_AR[e.kind] || e.kind || '')}</span>
        ${specs}
        ${rating ? `<span class="pill gold">★ ${esc(String(rating))}</span>` : ''}
        ${hasHours(e) ? `<span class="pill">مواعيد${e.hours_conflict ? ' (متعارضة)' : ''}</span>` : ''}
      </div>
    </div>
    <div class="acts">
      <button class="star" type="button" data-id="${esc(e.id)}" aria-label="ضيف لدكاترتي"></button>
      ${ph ? `<a class="call" href="tel:${esc(ph.number)}">اتصال</a>` : ''}
    </div>`);
  card.querySelector('.body').onclick = () => openDoc(e);
  card.querySelector('.name').style.cursor = 'pointer';
  card.querySelector('.star').onclick = ev => { ev.stopPropagation(); toggleFav(e.id); };
  return card;
}

/* ------------------------------------------------------------------ doctor sheet */
function openDoc(e) {
  const sheet = $('#sheet');
  const ph = firstPhone(e);
  const specs = (e.specialties || []).map(s => `<span class="pill teal">${esc(s)}</span>`).join(' ');
  const rating = ratingOf(e);

  const clinics = (e.clinics || []).map(c => {
    const phones = (c.phones || []).filter(p => p && p.number).map(p => {
      const flags = (p.flags || []).map(f => `<span class="tag">${esc(flagAr(f))}</span>`).join(' ');
      const st = p.status && p.status !== 'confirmed' ? `<span class="tag">${esc(statusAr(p.status))}</span>` : '';
      const wa = waNumber(p.number);
      return `<div class="ph-row">
        <span class="n">${esc(p.number)}</span>
        ${flags}${st}
        <a class="mini pri" href="tel:${esc(p.number)}">اتصال</a>
        ${wa ? `<a class="mini wa" href="https://wa.me/${esc(wa)}" target="_blank" rel="noopener">واتساب</a>` : ''}
      </div>`;
    }).join('');
    return `<div class="block">
      ${c.address ? `<p class="addr">${esc(c.address)}</p>` : ''}
      ${phones || '<p class="addr" style="color:var(--dim);margin:0">مفيش رقم متسجل للفرع ده.</p>'}
    </div>`;
  }).join('');

  let hoursBlock = '';
  if (e.hours) {
    hoursBlock = `<div class="block">
      <h3>مواعيد العمل</h3>
      <div class="hours">${esc(e.hours)}</div>
      <div class="warn-src">المصدر: ${esc(e.hours_source || 'البيانات المسجّلة')}</div>
    </div>`;
  } else if (e.hours_source_value) {
    hoursBlock = `<div class="block">
      <h3>مواعيد العمل (من المصدر)</h3>
      <span class="warn">⚠ النص متعارض بين المصادر — منعرضه زي ما هو</span>
      <div class="hours dirty">${esc(e.hours_source_value)}</div>
      ${e.hours_source_url ? `<div class="warn-src">المصدر: <a href="${esc(e.hours_source_url)}" target="_blank" rel="noopener nofollow">الصفحة الأصلية</a></div>` : ''}
    </div>`;
  }

  const contact = [];
  if (ph) {
    const wa = waNumber(ph.number);
    contact.push(`<a class="mini pri" href="tel:${esc(ph.number)}">اتصال</a>`);
    if (wa) contact.push(`<a class="mini wa" href="https://wa.me/${esc(wa)}" target="_blank" rel="noopener">واتساب</a>`);
  }
  if (e.facebook) contact.push(`<a class="mini fb" href="${esc(e.facebook)}" target="_blank" rel="noopener nofollow">فيسبوك</a>`);
  if (e.source_url) contact.push(`<a class="mini" href="${esc(e.source_url)}" target="_blank" rel="noopener nofollow">المصدر</a>`);

  sheet.innerHTML = `
    <div class="sheet-hd">
      <h2 id="sheetTitle">${esc(e.name)}</h2>
      <button class="x" id="sheetX" type="button" aria-label="إغلاق">×</button>
    </div>
    <p class="sub">${esc(e.city || '')} · ${esc(KIND_AR[e.kind] || e.kind || '')} ${rating ? `· ★ ${esc(String(rating))}` : ''}</p>
    <div class="meta" style="margin:0 0 12px;display:flex;flex-wrap:wrap;gap:6px">${specs}</div>
    <button class="fav-btn${S.favs.has(String(e.id)) ? ' on' : ''}" id="sheetFav" type="button">${favLabel(S.favs.has(String(e.id)))}</button>
    ${clinics}
    ${hoursBlock}
    ${contact.length ? `<div class="block"><h3>تواصل</h3><div class="contact-row">${contact.join('')}</div></div>` : ''}
    ${e.phone_status && e.phone_status !== 'confirmed' ? `<div class="note"><span class="ic">!</span><div>حالة الأرقام في البيانات: ${esc(statusAr(e.phone_status))}.</div></div>` : ''}
  `;
  $('#sheetWrap').hidden = false;
  $('#sheetX').onclick = closeSheet;
  $('#sheetBd').onclick = closeSheet;
  $('#sheetFav').onclick = () => toggleFav(e.id);
}
function closeSheet() { $('#sheetWrap').hidden = true; $('#sheet').innerHTML = ''; }

const FLAG_AR = { landline_untested: 'أرضي غير متجرب' };
const flagAr = f => FLAG_AR[f] || f;
const STATUS_AR = { confirmed: 'مؤكد', conflicting: 'متعارض', single_source: 'مصدر واحد', unverified: 'غير متحقق', no_phone: 'مفيش رقم' };
const statusAr = s => STATUS_AR[s] || s;

/* ------------------------------------------------------------------ favorites view */
function renderFavs(view) {
  const rows = S.entries.filter(e => S.favs.has(String(e.id)));
  if (!rows.length) {
    view.appendChild(el('div', 'empty', 'لسه مفيش حد في «دكاترتي».<br>دوس النجمة ⭐ جنب أي دكتور وهو هيتحفظ هنا على جهازك.'));
    return;
  }
  view.appendChild(el('div', 'result-line', `<span>${ar(rows.length)} في دكاترتي</span><span>محفوظ على الجهاز</span>`));
  const list = el('div', 'list');
  rows.forEach(e => list.appendChild(docCard(e)));
  view.appendChild(list);
  refreshStars();
}

/* ------------------------------------------------------------------ emergency view */
function renderSos(view) {
  view.appendChild(el('div', 'preview-flag', 'أرقام رسمية بمصادرها. مفيش أي رقم هنا من غير مصدر مذكور تحته.'));
  const grid = el('div', 'sos-grid');
  EMERGENCY.forEach(x => {
    const card = el('article', 'sos', `
      <div class="num">${esc(x.n)}</div>
      <div class="info">
        <b>${esc(x.name)}</b>
        <div class="src">المصدر: <a href="${esc(x.url)}" target="_blank" rel="noopener nofollow">${esc(x.src)}</a></div>
      </div>
      <a class="go" href="tel:${esc(x.n)}">اتصال</a>`);
    grid.appendChild(card);
  });
  view.appendChild(grid);
  view.appendChild(el('div', 'note', `<span class="ic">i</span><div>الخط الساخن لوزارة الصحة مش موجود هنا عن قصد: ملقيناش صفحة رسمية محدّثة من الوزارة تأكّده، ومش بنحط رقم طوارئ من غير مصدر رسمي حديث.</div>`));
}

/* ------------------------------------------------------------------ boot */
function wire() {
  $$('.tab').forEach(t => t.onclick = () => {
    $$('.tab').forEach(x => x.classList.toggle('on', x === t));
    S.tab = t.dataset.tab; S.shown = PAGE;
    document.querySelector('.search').style.display = S.tab === 'sos' ? 'none' : '';
    render();
    window.scrollTo({ top: 0 });
  });
  $('#themeBtn').onclick = cycleTheme;
  const q = $('#q'), clr = $('#qClear');
  q.oninput = () => {
    S.q = q.value; S.shown = PAGE; clr.hidden = !q.value;
    if (S.tab !== 'list') { $$('.tab').forEach(x => x.classList.toggle('on', x.dataset.tab === 'list')); S.tab = 'list'; }
    render();
  };
  clr.onclick = () => { q.value = ''; S.q = ''; clr.hidden = true; S.shown = PAGE; render(); q.focus(); };
  addEventListener('keydown', ev => { if (ev.key === 'Escape') closeSheet(); });
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { if (S.theme === 'system') applyTheme(); });
}

async function boot() {
  S.theme = localStorage.getItem('med.theme') || 'system';
  applyTheme();
  loadFavs();
  wire();
  $('#view').innerHTML = '<div class="loading">بنحمّل الدليل…</div>';
  try {
    await loadData();
  } catch (err) {
    $('#view').innerHTML = `<div class="empty">مش قادر أحمّل بيانات الدليل.<br><span style="font-size:12px">${esc(err.message)}</span></div>`;
    return;
  }
  document.querySelector('.search').style.display = S.tab === 'sos' ? 'none' : '';
  render();
}
boot();
