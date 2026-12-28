/* سكينة — نسخة الويب. مطابقة لتطبيق الأندرويد 1.0.0 (نفس الهوية والشاشات والوظائف).
   الكتالوج من mp3quran.net API v3 (سحب ٢٠٢٦-١٢-٢٨)، والبث المباشر من محطات القرآن العامة. */
(() => {
'use strict';

/* ---------------------------------------------------------------- constants */
const APK = 'https://maarifa.rweb.site/get/sakina/sakina-1.0.1-release-arm64.apk';
const APK_SIZE = '٢٤٫٤ ميجا';
const SUWAR = ['الفاتحة','البقرة','آل عمران','النساء','المائدة','الأنعام','الأعراف','الأنفال','التوبة','يونس','هود','يوسف','الرعد','إبراهيم','الحجر','النحل','الإسراء','الكهف','مريم','طه','الأنبياء','الحج','المؤمنون','النور','الفرقان','الشعراء','النمل','القصص','العنكبوت','الروم','لقمان','السجدة','الأحزاب','سبأ','فاطر','يس','الصافات','ص','الزمر','غافر','فصلت','الشورى','الزخرف','الدخان','الجاثية','الأحقاف','محمد','الفتح','الحجرات','ق','الذاريات','الطور','النجم','القمر','الرحمن','الواقعة','الحديد','المجادلة','الحشر','الممتحنة','الصف','الجمعة','المنافقون','التغابن','الطلاق','التحريم','الملك','القلم','الحاقة','المعارج','نوح','الجن','المزمل','المدثر','القيامة','الإنسان','المرسلات','النبأ','النازعات','عبس','التكوير','الإنفطار','المطففين','الإنشقاق','البروج','الطارق','الأعلى','الغاشية','الفجر','البلد','الشمس','الليل','الضحى','الشرح','التين','العلق','القدر','البينة','الزلزلة','العاديات','القارعة','التكاثر','العصر','الهمزة','الفيل','قريش','الماعون','الكوثر','الكافرون','النصر','المسد','الإخلاص','الفلق','الناس'];
const THEMES = ['داكن ذهبي', 'داكن تركوازي', 'أبيض', 'كريمي'];
const THEME_BG = ['#120d07', '#07120f', '#ffffff', '#f6efe1'];
const SPEEDS = [1, 1.25, 1.5, 2];
const AR = ['٠','١','٢','٣','٤','٥','٦','٧','٨','٩'];
const ar = n => String(n).replace(/\d/g, d => AR[+d]);

/* ---------------------------------------------------------------- storage */
const LS = {
  get(k, d) { try { const v = localStorage.getItem('sakina.' + k); return v === null ? d : v; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('sakina.' + k, v); return true; } catch (e) { return false; } },
  del(k) { try { localStorage.removeItem('sakina.' + k); } catch (e) {} },
  num(k, d) { const v = LS.get(k, null); return v === null ? d : Number(v); },
  json(k, d) { try { const v = JSON.parse(LS.get(k, 'null')); return v == null ? d : v; } catch (e) { return d; } }
};
const Store = {
  theme() { return LS.num('theme', 0); },
  setTheme(i) { LS.set('theme', String(i)); },
  speed() { return LS.num('speed', 1); },
  setSpeed(s) { LS.set('speed', String(s)); },
  last() { return LS.json('last', null); },
  setLast(o) { LS.set('last', JSON.stringify(o)); },
  favs() { const a = LS.json('favs', []); return Array.isArray(a) ? a : []; },
  isFav(rid, s) { return Store.favs().some(f => f.r === rid && f.s === s); },
  toggleFav(rid, s) {
    const a = Store.favs(), i = a.findIndex(f => f.r === rid && f.s === s);
    if (i >= 0) a.splice(i, 1); else a.push({ r: rid, s });
    LS.set('favs', JSON.stringify(a));
    return i < 0;
  },
  hiddenInstall() { return LS.get('installHidden', '0') === '1'; },
  hideInstall() { LS.set('installHidden', '1'); }
};

/* ---------------------------------------------------------------- dom helpers */
const $ = (s, r = document) => r.querySelector(s);
const el = (tag, cls, txt) => { const n = document.createElement(tag); if (cls) n.className = cls; if (txt != null) n.textContent = txt; return n; };
const page = () => $('#page');
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function toast(msg) {
  const box = $('#toasts');
  const t = el('div', 'toast', msg);
  box.appendChild(t);
  setTimeout(() => { t.style.opacity = '0'; t.style.transition = 'opacity .25s'; }, 1900);
  setTimeout(() => t.remove(), 2300);
}
function fmt(sec) {
  if (!isFinite(sec) || sec < 0) sec = 0;
  const m = Math.floor(sec / 60), s = Math.floor(sec % 60);
  return ar(m) + ':' + ar(String(s).padStart(2, '0'));
}
function initials(name) { return (name || '؟').replace(/^ال/, '').trim().charAt(0); }

/* ---------------------------------------------------------------- catalog */
let CAT = null;
const R = { byId: new Map() };
function surahList(rec) {
  if (!rec) return [];
  const v = rec.surah_numbers;
  if (typeof v === 'string') {
    const m = /^(\d+)\.\.(\d+)$/.exec(v.trim());
    if (m) { const a = [], from = +m[1], to = +m[2]; for (let i = from; i <= to; i++) a.push(i); return a; }
    return v.split(',').map(x => parseInt(x, 10)).filter(Boolean);
  }
  return Array.isArray(v) ? v.slice() : [];
}
function audioUrl(rec, surah) { return rec.server + String(surah).padStart(3, '0') + '.mp3'; }

async function loadCatalog() {
  if (CAT) return CAT;
  const res = await fetch('catalog.json', { cache: 'force-cache' });
  if (!res.ok) throw new Error('catalog ' + res.status);
  CAT = await res.json();
  CAT.reciters.forEach(r => R.byId.set(r.id, r));
  return CAT;
}

/* ---------------------------------------------------------------- player state */
const P = {
  audio: null,
  kind: 'surah',        // surah | station
  rid: null, surah: null, station: null,
  playing: false,
  sleep: { mode: null, until: 0, timer: null },
  hls: null
};
const au = () => $('#au');

function setDiscSpinning(on) {
  const d = $('#pDisc'), m = $('#miniDisc');
  if (d) d.classList.toggle('spin', !!on);
  if (m) m.classList.toggle('spin', !!on);
}

function savePos() {
  const a = au();
  if (P.kind !== 'surah' || !P.rid || !P.surah || !a) return;
  if (!a.duration || !isFinite(a.duration)) return;
  Store.setLast({ r: P.rid, s: P.surah, pos: Math.floor(a.currentTime || 0), at: Date.now() });
}

function currentLabel() {
  if (P.kind === 'station') {
    const st = (CAT.radios || []).find(x => x.id === P.station);
    return { title: st ? st.name_ar : 'بث مباشر', sub: st ? st.subtitle_ar : '', rec: null };
  }
  const rec = R.byId.get(P.rid);
  return {
    title: P.surah ? (SUWAR[P.surah - 1] || ('سورة ' + P.surah)) : '—',
    sub: rec ? rec.name_ar : '',
    rec
  };
}

function renderPlayerMeta() {
  const { title, sub } = currentLabel();
  $('#pTitle').textContent = title;
  $('#pSub').textContent = sub || '—';
  $('#pKind').textContent = P.kind === 'station' ? 'بث مباشر' : 'قارئ';
  const lbl = $('#pDiscTxt');
  if (lbl) lbl.textContent = P.kind === 'station' ? 'على الهواء' : (P.surah ? (SUWAR[P.surah - 1] || '') : 'سكينة');
  $('#pFav').classList.toggle('on', P.kind === 'surah' && Store.isFav(P.rid, P.surah));
  $('#pFav').textContent = (P.kind === 'surah' && Store.isFav(P.rid, P.surah)) ? '★ في المفضلة' : '☆ مفضلة';
  $('#pSpeed').textContent = ar(Store.speed()) + '×';
  $('#pSeek').disabled = P.kind === 'station';
  renderMini();
}

function renderMini() {
  const mini = $('#mini');
  const show = P.rid || P.station;
  mini.hidden = !show;
  if (!show) return;
  const { title, sub } = currentLabel();
  $('#miniTitle').textContent = title;
  $('#miniSub').textContent = sub || '';
  $('#miniPlay').innerHTML = P.playing
    ? '<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor"><path d="M7 5h4v14H7zM13 5h4v14h-4z"/></svg>'
    : '<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor"><path d="M8 5.5v13l11-6.5z"/></svg>';
}

function renderPlayIcon() {
  $('#pPlay').innerHTML = P.playing
    ? '<svg viewBox="0 0 24 24" width="30" height="30" fill="currentColor"><path d="M7 5h4v14H7zM13 5h4v14h-4z"/></svg>'
    : '<svg viewBox="0 0 24 24" width="30" height="30" fill="currentColor"><path d="M8 5.5v13l11-6.5z"/></svg>';
}

/* ---------------------------------------------------------------- audio wiring */
function setupAudio() {
  const a = au();
  P.audio = a;
  a.addEventListener('timeupdate', () => {
    if (!a.duration || !isFinite(a.duration)) return;
    const pct = (a.currentTime / a.duration) * 100;
    $('#miniProg').style.width = pct.toFixed(2) + '%';
    if (!$('#player').hidden && !$('#pSeek').matches(':active')) {
      $('#pSeek').value = String(Math.round(pct * 10));
    }
    $('#pCur').textContent = fmt(a.currentTime);
    if (Math.floor(a.currentTime) % 5 === 0) savePos();
  });
  a.addEventListener('loadedmetadata', () => {
    $('#pDur').textContent = fmt(a.duration || 0);
    $('#pSeek').value = '0';
    a.playbackRate = Store.speed();
  });
  a.addEventListener('play', () => { P.playing = true; setDiscSpinning(true); renderPlayIcon(); renderMini(); });
  a.addEventListener('pause', () => { P.playing = false; setDiscSpinning(false); renderPlayIcon(); renderMini(); savePos(); });
  a.addEventListener('ended', () => {
    if (P.sleep.mode === 'surah') { clearSleep(true); toast('انتهت السورة — المؤقت خلص'); return; }
    if (P.kind === 'surah') nextSurah(1);
  });
  a.addEventListener('error', () => {
    if (P.kind === 'surah') toast('مش قادر أشغّل «' + (SUWAR[P.surah - 1] || 'السورة') + '». جرّب تاني.');
    else toast('المحطة مش بترد دلوقتي. جرّب محطة تانية.');
  });
  $('#pSeek').addEventListener('input', e => {
    const a2 = au();
    if (!a2.duration || !isFinite(a2.duration)) return;
    a2.currentTime = (Number(e.target.value) / 1000) * a2.duration;
  });
  $('#pPlay').addEventListener('click', togglePlay);
  $('#miniPlay').addEventListener('click', e => { e.stopPropagation(); togglePlay(); });
  $('#miniOpen').addEventListener('click', () => openPlayer());
  $('#miniClose').addEventListener('click', () => {
    au().pause();
    P.rid = null; P.surah = null; P.station = null;
    $('#mini').hidden = true;
  });
  $('#pDown').addEventListener('click', () => { $('#player').hidden = true; });
  $('#pPrev').addEventListener('click', () => nextSurah(-1));
  $('#pNext').addEventListener('click', () => nextSurah(1));
  $('#pFav').addEventListener('click', () => {
    if (P.kind !== 'surah') { toast('المفضلة للسور بس'); return; }
    const added = Store.toggleFav(P.rid, P.surah);
    toast(added ? 'اتضافت للمفضلة' : 'اتشالت من المفضلة');
    renderPlayerMeta();
    if (state.screen === 'library') render();
  });
  $('#pSpeed').addEventListener('click', () => {
    const i = SPEEDS.indexOf(Store.speed());
    const next = SPEEDS[(i + 1) % SPEEDS.length];
    Store.setSpeed(next);
    au().playbackRate = next;
    $('#pSpeed').textContent = ar(next) + '×';
    toast('السرعة ' + ar(next) + '×');
  });
  $('#pSleep').addEventListener('click', openSleepSheet);
  $('#pShare').addEventListener('click', async () => {
    const { title, sub } = currentLabel();
    const text = title + (sub ? ' — ' + sub : '') + ' · من تطبيق سكينة';
    try {
      if (navigator.share) await navigator.share({ title: 'سكينة', text, url: location.href });
      else { await navigator.clipboard.writeText(text + ' ' + location.href); toast('اتنسخ اللينك'); }
    } catch (e) { /* المستخدم قفل المشاركة */ }
  });
}

function openPlayer() {
  if (!P.rid && !P.station) return;
  $('#player').hidden = false;
  renderPlayerMeta();
  renderPlayIcon();
  if (P.kind === 'station') { $('#pCur').textContent = 'مباشر'; $('#pDur').textContent = '—'; }
}

function togglePlay() {
  const a = au();
  if (!P.rid && !P.station) return;
  if (a.paused) a.play().catch(() => toast('مش قادر أشغّل. اتأكد من الاتصال.'));
  else a.pause();
}

/* ---------------------------------------------------------------- playback actions */
function playSurah(rid, surah, opts = {}) {
  const rec = R.byId.get(rid);
  if (!rec) { toast('مش لاقي القارئ في القائمة.'); return; }
  P.kind = 'surah'; P.rid = rid; P.surah = surah; P.station = null;
  const a = au();
  a.src = audioUrl(rec, surah);
  a.playbackRate = Store.speed();
  if (opts.at) a.addEventListener('loadedmetadata', () => { a.currentTime = opts.at; }, { once: true });
  a.play().then(() => {
    Store.setLast({ r: rid, s: surah, pos: opts.at || 0, at: Date.now() });
    renderPlayerMeta(); renderPlayIcon();
    if (opts.open !== false) openPlayer();
    if (state.screen === 'surahs' || state.screen === 'home' || state.screen === 'library') render();
  }).catch(() => toast('مش قادر أشغّل «' + (SUWAR[surah - 1] || 'السورة') + '». جرّب تاني.'));
}

function nextSurah(dir) {
  if (P.kind !== 'surah') return;
  const rec = R.byId.get(P.rid);
  if (!rec) return;
  const list = surahList(rec);
  const i = list.indexOf(P.surah);
  const j = i + dir;
  if (j < 0) { toast('دي أول سورة عند القارئ'); return; }
  if (j >= list.length) { toast('دي آخر سورة عند القارئ'); return; }
  playSurah(P.rid, list[j]);
}

function playStation(id) {
  const st = (CAT.radios || []).find(x => x.id === id);
  if (!st) return;
  P.kind = 'station'; P.station = id; P.rid = null; P.surah = null;
  const a = au();
  destroyHls();
  const src = st.urls[0];
  if (st.type === 'hls' && !a.canPlayType('application/vnd.apple.mpegurl')) {
    if (window.Hls && window.Hls.isSupported()) {
      const hls = new window.Hls({ lowLatencyMode: false });
      P.hls = hls;
      hls.loadSource(src);
      hls.attachMedia(a);
      hls.on(window.Hls.Events.ERROR, (evt, data) => {
        if (data && data.fatal) { toast('المحطة مش بترد دلوقتي. جرّب محطة تانية.'); }
      });
    } else {
      toast('المحطة دي محتاجة مشغل HLS. جرّب على سفاري أو أندرويد.');
      return;
    }
  } else {
    a.src = src;
  }
  a.play().then(() => { renderPlayerMeta(); renderPlayIcon(); openPlayer(); }).catch(() => toast('المحطة مش بترد دلوقتي. جرّب محطة تانية.'));
}
function destroyHls() { if (P.hls) { try { P.hls.destroy(); } catch (e) {} P.hls = null; } }

/* ---------------------------------------------------------------- sleep timer */
function openSleepSheet() {
  const opts = [['off', 'بدون مؤقت'], ['15', '١٥ دقيقة'], ['30', '٣٠ دقيقة'], ['60', '٦٠ دقيقة'], ['surah', 'نهاية السورة']];
  openSheet('مؤقت النوم', opts.map(([v, label]) =>
    `<button class="opt${String(P.sleep.mode) === v ? ' on' : ''}" data-sleep="${v}">${label}</button>`).join(''),
    root => {
      root.querySelectorAll('[data-sleep]').forEach(b => b.addEventListener('click', () => {
        setSleep(b.dataset.sleep); closeSheet();
      }));
    });
}
function setSleep(mode) {
  clearSleep(false);
  if (mode === 'off') { toast('اتقفل المؤقت'); return; }
  if (mode === 'surah') { P.sleep = { mode: 'surah', until: 0, timer: null }; $('#pSleep').classList.add('on'); $('#pNote').hidden = false; $('#pNote').textContent = 'المؤقت: نهاية السورة'; toast('هيقف في نهاية السورة'); return; }
  const mins = Number(mode);
  P.sleep = { mode: mins, until: Date.now() + mins * 60000, timer: setTimeout(() => {
    au().pause(); clearSleep(true); toast('المؤقت خلص — وقف التشغيل');
  }, mins * 60000) };
  $('#pSleep').classList.add('on');
  $('#pNote').hidden = false;
  $('#pNote').textContent = 'المؤقت: ' + ar(mins) + ' دقيقة';
  toast('المؤقت ' + ar(mins) + ' دقيقة');
}
function clearSleep(updateUi) {
  if (P.sleep && P.sleep.timer) clearTimeout(P.sleep.timer);
  P.sleep = { mode: null, until: 0, timer: null };
  if (updateUi) { $('#pSleep').classList.remove('on'); $('#pNote').hidden = true; }
}

/* ---------------------------------------------------------------- sheet */
function openSheet(title, bodyHtml, wire) {
  const root = $('#sheetIn');
  root.innerHTML = `<h3>${esc(title)}</h3>${bodyHtml}`;
  $('#sheet').hidden = false;
  if (wire) wire(root);
  $('#sheet').onclick = e => { if (e.target.id === 'sheet') closeSheet(); };
}
function closeSheet() { $('#sheet').hidden = true; $('#sheetIn').innerHTML = ''; }

/* ---------------------------------------------------------------- screens */
const state = { screen: 'home', reciter: null, chunk: 40, q: '', surahChunk: 60 };

const NAV = [
  ['home', 'الرئيسية', '<path d="M4 11.5 12 4l8 7.5"/><path d="M6.5 10.5V20h11v-9.5"/>'],
  ['reciters', 'القراء', '<circle cx="12" cy="8" r="3.4"/><path d="M5 20c0-3.3 3.1-6 7-6s7 2.7 7 6"/>'],
  ['library', 'المكتبة', '<path d="M4 5h4v14H4zM10 5h4v14h-4z"/><path d="m16.5 6 3.2.9-3.4 12-3.2-.9z"/>'],
  ['settings', 'الإعدادات', '<circle cx="12" cy="12" r="3"/><path d="M12 3v2.2M12 18.8V21M3 12h2.2M18.8 12H21M5.6 5.6l1.6 1.6M16.8 16.8l1.6 1.6M18.4 5.6l-1.6 1.6M7.2 16.8l-1.6 1.6"/>']
];

function renderNav() {
  const nav = $('#nav');
  nav.innerHTML = '';
  NAV.forEach(([id, label, path]) => {
    const b = el('button');
    b.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${path}</svg><span>${label}</span>`;
    if (state.screen === id) b.classList.add('on');
    b.addEventListener('click', () => go(id));
    nav.appendChild(b);
  });
}

function header({ back, title, sub, right }) {
  const hd = el('div', 'hd');
  if (back) {
    const b = el('button', 'ic');
    b.setAttribute('aria-label', 'رجوع');
    b.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 6 6 6-6 6"/></svg>';
    b.addEventListener('click', () => go(back));
    hd.appendChild(b);
  }
  const brand = el('div', 'brand');
  brand.innerHTML = `<img src="icon-512.png" alt=""><div><b>${esc(title)}</b><br><span>${esc(sub || '')}</span></div>`;
  hd.appendChild(brand);
  if (right) hd.appendChild(right);
  return hd;
}

function screenHome() {
  const p = page(); p.innerHTML = '';
  p.appendChild(header({ title: 'سكينة', sub: 'إذاعة القرآن والقراء' }));

  const cairo = (CAT.radios || []).find(r => r.id === 'cairo') || (CAT.radios || [])[0];
  if (cairo) {
    const hero = el('div', 'hero');
    hero.innerHTML = `<span class="live"><i class="dot"></i>على الهواء</span>
      <h1>${esc(cairo.name_ar)}</h1>
      <p>${esc(cairo.subtitle_ar)}</p>
      <button class="play" type="button">
        <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><path d="M8 5.5v13l11-6.5z"/></svg>
        استمع الآن</button>`;
    hero.querySelector('.play').addEventListener('click', () => playStation(cairo.id));
    p.appendChild(hero);
  }

  const last = Store.last();
  if (last && R.byId.get(last.r)) {
    const rec = R.byId.get(last.r);
    const c = el('div', 'card cont');
    c.innerHTML = `<div class="disc"><div class="disc-lbl">استكمال</div></div>
      <div class="tx"><b>${esc(SUWAR[last.s - 1] || '')}</b><span>${esc(rec.name_ar)} · ${fmt(last.pos || 0)}</span></div>
      <button class="go" type="button">كمّل</button>`;
    c.querySelector('.go').addEventListener('click', () => playSurah(last.r, last.s, { at: last.pos || 0 }));
    p.appendChild(c);
  }

  const classics = ['عبد الباسط عبد الصمد', 'محمد صديق المنشاوي', 'محمود خليل الحصري', 'مصطفى إسماعيل'];
  const picked = classics.map(n => CAT.reciters.find(r => r.name_ar.includes(n))).filter(Boolean);
  if (picked.length) {
    const sec = el('div', 'sec'); sec.innerHTML = '<h2>المصاحف الأصلية</h2>';
    const more = el('button', 'more', 'كل القراء');
    more.addEventListener('click', () => go('reciters'));
    sec.appendChild(more); p.appendChild(sec);
    const row = el('div', 'hrow');
    picked.forEach(rec => {
      const b = el('button', 'chip-rec');
      b.innerHTML = `<div class="av">${esc(initials(rec.name_ar))}</div><span>${esc(rec.name_ar)}</span>`;
      b.addEventListener('click', () => go('surahs', rec.id));
      row.appendChild(b);
    });
    p.appendChild(row);
  }

  const st = el('div', 'sec'); st.innerHTML = '<h2>المحطات</h2>';
  const stMore = el('button', 'more', ar((CAT.radios || []).length) + ' محطات');
  stMore.addEventListener('click', () => go('stations'));
  st.appendChild(stMore); p.appendChild(st);

  const rows = el('div', 'rows');
  (CAT.radios || []).forEach(s => rows.appendChild(stationRow(s)));
  p.appendChild(rows);

  const rs = el('div', 'sec'); rs.innerHTML = '<h2>القراء</h2>';
  const rsMore = el('button', 'more', 'عرض الكل');
  rsMore.addEventListener('click', () => go('reciters'));
  rs.appendChild(rsMore); p.appendChild(rs);

  const list = el('div', 'rows');
  CAT.reciters.slice(0, 10).forEach(r => list.appendChild(reciterRow(r)));
  p.appendChild(list);

  p.appendChild(installCard());
  p.appendChild(footNote());
}

function reciterRow(rec) {
  const row = el('div', 'row');
  const full = rec.surah_count >= 114;
  row.innerHTML = `<div class="av">${esc(initials(rec.name_ar))}</div>
    <div class="tx"><b>${esc(rec.name_ar)}</b><span>${ar(rec.surah_count)} سورة${full ? ' · مصحف كامل' : ''}</span></div>
    <span class="act" aria-hidden="true"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 6 6 6-6 6"/></svg></span>`;
  row.addEventListener('click', () => go('surahs', rec.id));
  return row;
}

function stationRow(s) {
  const row = el('div', 'row');
  row.innerHTML = `<div class="av"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="2.2" fill="currentColor" stroke="none"/><path d="M7.8 7.8a6 6 0 0 0 0 8.4M16.2 16.2a6 6 0 0 0 0-8.4"/><path d="M5 5a10 10 0 0 0 0 14M19 19a10 10 0 0 0 0-14"/></svg></div>
    <div class="tx"><b>${esc(s.name_ar)}</b><span>${esc(s.subtitle_ar)}</span></div>
    <span class="act"><svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><path d="M8 5.5v13l11-6.5z"/></svg></span>`;
  row.addEventListener('click', () => playStation(s.id));
  return row;
}

function installCard() {
  const c = el('div', 'card');
  c.style.marginTop = '18px';
  c.innerHTML = `<div style="display:flex;align-items:center;gap:12px">
      <img src="icon-512.png" alt="" width="44" height="44" style="border-radius:12px">
      <div style="flex:1;min-width:0">
        <b style="font-size:13.5px">عايز سكينة على تليفونك؟</b>
        <div class="muted small" style="margin-top:2px">نزّل التطبيق، أو ثبّت النسخة دي على شاشتك.</div>
      </div>
    </div>
    <div style="display:flex;gap:8px;margin-top:12px">
      <a class="in-go" style="flex:1;text-align:center;text-decoration:none;padding:11px" href="${APK}" download="sakina-1.0.0-release-arm64.apk">ثبّت التطبيق — ${APK_SIZE}</a>
      <button class="in-no" id="pwaBtn" type="button" style="border:1px solid var(--line);border-radius:12px;padding:11px 14px">تثبيت سريع</button>
    </div>`;
  setTimeout(() => {
    const b = c.querySelector('#pwaBtn');
    if (b) b.addEventListener('click', () => doInstall(true));
  }, 0);
  return c;
}

function footNote() {
  const f = el('div', 'foot');
  f.innerHTML = `الإصدار ${ar('1.0.0')} · تطوير وتصميم: علاء أبوشوشة<br>
    التلاوات من mp3quran.net وquranicaudio.com وarchive.org، والبث المباشر من محطات القرآن العامة.<br>
    <a href="https://maarifa.rweb.site">موسوعة المعرفة</a> · © ٢٠٢٦ جميع الحقوق محفوظة`;
  return f;
}

function screenReciters() {
  const p = page(); p.innerHTML = '';
  const back = el('button', 'ic');
  back.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 6 6 6-6 6"/></svg>';
  back.setAttribute('aria-label', 'رجوع');
  back.addEventListener('click', () => go('home'));
  p.appendChild(header({ back, title: 'القراء', sub: ar(CAT.reciters.length) + ' قارئًا · ' + ar(CAT.full_mushaf_count || 174) + ' بمصحف كامل' }));

  const s = el('div', 'search');
  s.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4 4"/></svg>';
  const inp = el('input');
  inp.type = 'search'; inp.placeholder = 'دوّر على قارئ'; inp.value = state.q;
  s.appendChild(inp); p.appendChild(s);

  const rows = el('div', 'rows'); p.appendChild(rows);
  const more = el('button', 'go');
  more.style.cssText = 'display:block;width:100%;margin-top:12px;padding:12px;border-radius:14px;border:1px solid var(--line);color:var(--gold);background:var(--card)';
  p.appendChild(more);

  function paint() {
    const q = state.q.trim();
    const list = q ? CAT.reciters.filter(r => r.name_ar.includes(q)) : CAT.reciters;
    rows.innerHTML = '';
    if (!list.length) { rows.innerHTML = '<div class="card muted small">مفيش قارئ بالاسم ده. جرّب حروف تانية.</div>'; more.hidden = true; return; }
    list.slice(0, state.chunk).forEach(r => rows.appendChild(reciterRow(r)));
    more.hidden = list.length <= state.chunk;
    more.textContent = 'عرض المزيد (' + ar(list.length - state.chunk) + ')';
  }
  inp.addEventListener('input', () => { state.q = inp.value; state.chunk = 40; paint(); });
  more.addEventListener('click', () => { state.chunk += 40; paint(); });
  paint();
}

function screenSurahs() {
  const rec = R.byId.get(state.reciter);
  if (!rec) { go('reciters'); return; }
  const p = page(); p.innerHTML = '';
  const back = el('button', 'ic');
  back.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 6 6 6-6 6"/></svg>';
  back.setAttribute('aria-label', 'رجوع');
  back.addEventListener('click', () => go('reciters'));
  p.appendChild(header({ back, title: rec.name_ar, sub: ar(rec.surah_count) + ' سورة · ' + (rec.surah_count >= 114 ? 'مصحف كامل' : 'مصحف جزئي') }));

  const list = surahList(rec);
  const g = el('div', 'sgrid');
  list.slice(0, state.surahChunk).forEach(n => {
    const b = el('button', 'sitem' + (P.rid === rec.id && P.surah === n ? ' on' : ''));
    b.innerHTML = `<b>${esc(SUWAR[n - 1] || ('سورة ' + n))}</b><span>${ar(n)}</span>`;
    b.addEventListener('click', () => playSurah(rec.id, n));
    g.appendChild(b);
  });
  p.appendChild(g);
  if (list.length > state.surahChunk) {
    const more = el('button', 'go');
    more.style.cssText = 'display:block;width:100%;margin-top:12px;padding:12px;border-radius:14px;border:1px solid var(--line);color:var(--gold);background:var(--card)';
    more.textContent = 'عرض باقي السور (' + ar(list.length - state.surahChunk) + ')';
    more.addEventListener('click', () => { state.surahChunk += 60; render(); });
    p.appendChild(more);
  }
  p.appendChild(footNote());
}

function screenLibrary() {
  const p = page(); p.innerHTML = '';
  p.appendChild(header({ title: 'المكتبة', sub: 'آخر موضع والمفضلة' }));

  const last = Store.last();
  const sec1 = el('div', 'sec'); sec1.innerHTML = '<h2>استكمال آخر موضع</h2>'; p.appendChild(sec1);
  if (last && R.byId.get(last.r)) {
    const rec = R.byId.get(last.r);
    const c = el('div', 'card cont');
    c.innerHTML = `<div class="disc"><div class="disc-lbl">كمّل</div></div>
      <div class="tx"><b>${esc(SUWAR[last.s - 1] || '')}</b><span>${esc(rec.name_ar)} · وقفت عند ${fmt(last.pos || 0)}</span></div>
      <button class="go" type="button">تشغيل</button>`;
    c.querySelector('.go').addEventListener('click', () => playSurah(last.r, last.s, { at: last.pos || 0 }));
    p.appendChild(c);
  } else {
    p.appendChild(el('div', 'card muted small', 'مفيش حاجة شغالة دلوقتي. اختار قارئ أو محطة من الرئيسية.'));
  }

  const sec2 = el('div', 'sec'); sec2.innerHTML = '<h2>المفضلة</h2>'; p.appendChild(sec2);
  const favs = Store.favs();
  if (!favs.length) {
    p.appendChild(el('div', 'card muted small', 'مفيش حاجة في المفضلة لسه. اضغط ☆ في المشغل عشان تضيف سورة.'));
  } else {
    const rows = el('div', 'rows');
    favs.slice().reverse().forEach(f => {
      const rec = R.byId.get(f.r);
      if (!rec) return;
      const row = el('div', 'row');
      row.innerHTML = `<div class="av">${esc(initials(rec.name_ar))}</div>
        <div class="tx"><b>${esc(SUWAR[f.s - 1] || '')}</b><span>${esc(rec.name_ar)}</span></div>
        <button class="act" type="button" aria-label="شيل"><svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg></button>`;
      row.addEventListener('click', e => {
        if (e.target.closest('button')) { Store.toggleFav(f.r, f.s); toast('اتشالت من المفضلة'); render(); return; }
        playSurah(f.r, f.s);
      });
      rows.appendChild(row);
    });
    p.appendChild(rows);
  }
  p.appendChild(footNote());
}

function screenStations() {
  const p = page(); p.innerHTML = '';
  const back = el('button', 'ic');
  back.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 6 6 6-6 6"/></svg>';
  back.setAttribute('aria-label', 'رجوع');
  back.addEventListener('click', () => go('home'));
  p.appendChild(header({ back, title: 'المحطات', sub: ar((CAT.radios || []).length) + ' محطات · بث مباشر' }));
  const rows = el('div', 'rows');
  (CAT.radios || []).forEach(s => rows.appendChild(stationRow(s)));
  p.appendChild(rows);
  p.appendChild(footNote());
}

function screenSettings() {
  const p = page(); p.innerHTML = '';
  p.appendChild(header({ title: 'الإعدادات', sub: 'الشكل والصوت والتطبيق' }));

  const sec1 = el('div', 'sec'); sec1.innerHTML = '<h2>الثيم</h2>'; p.appendChild(sec1);
  const th = el('div', 'themes');
  THEMES.forEach((name, i) => {
    const b = el('button', Store.theme() === i ? 'on' : '');
    b.innerHTML = `<i style="background:${['linear-gradient(135deg,#e3c07b,#1c1509)','linear-gradient(135deg,#6fd6c0,#0d1f1a)','linear-gradient(135deg,#fff,#e8e2d4)','linear-gradient(135deg,#f6efe1,#d9c8a6)'][i]}"></i><span>${name}</span>`;
    b.addEventListener('click', () => setTheme(i));
    th.appendChild(b);
  });
  p.appendChild(th);

  const sec2 = el('div', 'sec'); sec2.innerHTML = '<h2>التطبيق</h2>'; p.appendChild(sec2);
  const set = el('div', 'set');
  set.innerHTML = `<div class="item"><span>الإصدار</span><span class="v">${ar('1.0.0')}</span></div>
    <div class="item"><span>قائمة القراء</span><span class="v">${ar(CAT.reciters.length)}</span></div>
    <div class="item"><span>السرعة الحالية</span><span class="v">${ar(Store.speed())}×</span></div>
    <div class="item"><span>التلاوات</span><span class="v">mp3quran.net</span></div>
    <div class="item"><span>الموقع</span><span class="v"><a href="https://maarifa.rweb.site" style="color:inherit">maarifa.rweb.site</a></span></div>
    <div class="item"><span>جيت هاب</span><span class="v"><a href="https://github.com/3laa-aboshosha" style="color:inherit">3laa-aboshosha</a></span></div>`;
  p.appendChild(set);

  const sec3 = el('div', 'sec'); sec3.innerHTML = '<h2>التطبيق على تليفونك</h2>'; p.appendChild(sec3);
  p.appendChild(installCard());

  p.appendChild(footNote());
}

/* ---------------------------------------------------------------- theme */
function setTheme(i) {
  Store.setTheme(i);
  document.documentElement.setAttribute('data-theme', String(i));
  const m = document.querySelector('meta[name="theme-color"]');
  if (m) m.setAttribute('content', THEME_BG[i]);
  toast('الثيم: ' + THEMES[i]);
  if (state.screen === 'settings') render();
}

/* ---------------------------------------------------------------- install */
let deferredPrompt = null;
window.addEventListener('beforeinstallprompt', e => {
  e.preventDefault(); deferredPrompt = e;
  if (!Store.hiddenInstall()) $('#install').hidden = false;
});
window.addEventListener('appinstalled', () => { deferredPrompt = null; $('#install').hidden = true; toast('اتثبتت — افتحها من الأيقونة'); });

function isStandalone() {
  return (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone === true;
}
async function doInstall(fromButton) {
  if (deferredPrompt) {
    try { deferredPrompt.prompt(); await deferredPrompt.userChoice; deferredPrompt = null; $('#install').hidden = true; return; } catch (e) {}
  }
  openSheet('ثبّت التطبيق على أندرويد', `
    <ol>
      <li>نزّل ملف الـAPK من الزر اللي تحت.</li>
      <li>افتح الملف، ولو أندرويد سألك، فعّل «السماح من هذا المصدر».</li>
      <li>دوس «تثبيت» — التطبيق بيشتغل من غير إنترنت بعد التثبيت.</li>
    </ol>
    <a class="go" href="${APK}" download="sakina-1.0.0-release-arm64.apk">تحميل APK — ${APK_SIZE}</a>
    <div class="note">الملف من موقع موسوعة المعرفة · الإصدار ${ar('1.0.0')} · arm64</div>
    <div class="note">على الآيفون: شارك ← «إضافة إلى الشاشة الرئيسية».</div>`);
}

/* ---------------------------------------------------------------- router */
function go(screen, arg) {
  if (screen === 'surahs') { state.reciter = arg; state.surahChunk = 60; }
  state.screen = screen;
  renderNav();
  $('#scroll').scrollTop = 0;
  render();
}
function render() {
  if (!CAT) return;
  switch (state.screen) {
    case 'home': screenHome(); break;
    case 'reciters': screenReciters(); break;
    case 'surahs': screenSurahs(); break;
    case 'library': screenLibrary(); break;
    case 'stations': screenStations(); break;
    case 'settings': screenSettings(); break;
  }
}

/* ---------------------------------------------------------------- boot */
async function boot() {
  setupAudio();
  try {
    await loadCatalog();
  } catch (e) {
    page().innerHTML = '<div class="card muted small">مش قادر أوصل لقائمة القراء. اتأكد من الاتصال وجرب تاني.</div>';
    return;
  }
  renderNav();
  render();
  if (P.audio) P.audio.playbackRate = Store.speed();
  if (!Store.hiddenInstall() && !isStandalone()) {
    $('#install').hidden = false;
    $('#installNo').addEventListener('click', () => { Store.hideInstall(); $('#install').hidden = true; });
    $('#installGo').addEventListener('click', () => doInstall(true));
  }
  // HLS للأجهزة اللي مش بتدعم m3u8 مباشرة (كروم على أندرويد/ديسكتوب)
  const a = au();
  if (!a.canPlayType('application/vnd.apple.mpegurl')) {
    const s = document.createElement('script');
    s.src = 'https://cdn.jsdelivr.net/npm/hls.js@1.5.17/dist/hls.min.js';
    s.defer = true;
    document.head.appendChild(s);
  }
  window.addEventListener('beforeunload', savePos);
  document.addEventListener('visibilitychange', () => { if (document.hidden) savePos(); });
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
}
boot();
})();
