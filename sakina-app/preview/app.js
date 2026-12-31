/* سكينة — نسخة الويب. مطابقة لتطبيق الأندرويد 1.0.0 (نفس الهوية والشاشات والوظائف).
   الكتالوج من mp3quran.net API v3 (سحب ٢٠٢٦-١٢-٢٨)، والبث المباشر من محطات القرآن العامة. */
(() => {
'use strict';

/* ---------------------------------------------------------------- constants */
const APK = 'https://maarifa.rweb.site/get/sakina/sakina-1.0.1-release-arm64.apk';
const APK_SIZE = '٢٤٫٤ ميجا';
const SUWAR = ['الفاتحة','البقرة','آل عمران','النساء','المائدة','الأنعام','الأعراف','الأنفال','التوبة','يونس','هود','يوسف','الرعد','إبراهيم','الحجر','النحل','الإسراء','الكهف','مريم','طه','الأنبياء','الحج','المؤمنون','النور','الفرقان','الشعراء','النمل','القصص','العنكبوت','الروم','لقمان','السجدة','الأحزاب','سبأ','فاطر','يس','الصافات','ص','الزمر','غافر','فصلت','الشورى','الزخرف','الدخان','الجاثية','الأحقاف','محمد','الفتح','الحجرات','ق','الذاريات','الطور','النجم','القمر','الرحمن','الواقعة','الحديد','المجادلة','الحشر','الممتحنة','الصف','الجمعة','المنافقون','التغابن','الطلاق','التحريم','الملك','القلم','الحاقة','المعارج','نوح','الجن','المزمل','المدثر','القيامة','الإنسان','المرسلات','النبأ','النازعات','عبس','التكوير','الإنفطار','المطففين','الإنشقاق','البروج','الطارق','الأعلى','الغاشية','الفجر','البلد','الشمس','الليل','الضحى','الشرح','التين','العلق','القدر','البينة','الزلزلة','العاديات','القارعة','التكاثر','العصر','الهمزة','الفيل','قريش','الماعون','الكوثر','الكافرون','النصر','المسد','الإخلاص','الفلق','الناس'];
const THEMES = ['داكن ذهبي', 'داكن تركوازي', 'أبيض', 'كريمي', 'أسود'];
const THEME_BG = ['#120d07', '#07120f', '#ffffff', '#f6efe1', '#000000'];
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
  station() { return LS.get('station', 'cairo'); },
  setStation(id) { LS.set('station', String(id)); },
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

/* صورة القارئ: لو ليه صورة حقيقية بتظهر، ولو مش لاقيها أو التحميل فشل
   بيفضل الحرف الأول زي ما كان. */
function normName(s) {
  return (s || '')
    .replace(/[\u064B-\u0652\u0670\u06D6-\u06ED\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ئ/g, 'ي')
    .replace(/ؤ/g, 'و').replace(/ة/g, 'ه')
    .replace(/[^\u0600-\u06FF0-9a-zA-Z]+/g, ' ')
    .trim();
}

/* صورة القارئ: لو ليه صورة حقيقية بتظهر، ولو مش لاقيها أو التحميل فشل
   بيفضل الحرف الأول زي ما كان. */
function avatarHTML(rec, cls) {
  const box = cls || 'av';
  const src = (typeof PHOTOS !== 'undefined' && PHOTOS[normName(rec.name_ar)]) || '';
  const letter = esc(initials(rec.name_ar));
  if (!src) return `<div class="${box}">${letter}</div>`;
  return `<div class="${box} ph"><span>${letter}</span>`
    + `<img src="${esc(src)}" alt="" loading="lazy" decoding="async" `
    + `onload="this.parentNode.classList.add('ok')" `
    + `onerror="this.remove()"></div>`;
}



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
/* عنصر الصوت: بيتشال من الصفحة عند الإيقاف النهائي وبيرجع جديد عند التشغيل (كروم بيمسح إشعار الوسائط لما العنصر يختفي) */
function ensureAudio() {
  let a = document.getElementById('au');
  if (!a) {
    a = document.createElement('audio');
    a.id = 'au';
    a.preload = 'auto';
    a.setAttribute('playsinline', '');
    document.body.appendChild(a);
  }
  if (!a.__wired) { a.__wired = true; wireAudio(a); }
  P.audio = a;
  return a;
}
const au = () => ensureAudio();

function setDiscSpinning(on) {
  const d = $('#pDisc'), m = $('#miniDisc');
  if (d) d.classList.toggle('spin', !!on);
  if (m) m.classList.toggle('spin', !!on);
}

function savePos() {
  const a = P.audio || document.getElementById('au');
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
  updateMediaSession();
  renderMini();
}

function renderMini() {
  const mini = $('#mini');
  // على الرئيسية الكارت نفسه هو مشغل الراديو، فمش محتاجين شريط تحته يغطي المحتوى
  const onCard = state.screen === 'home' && P.kind === 'station' && P.station === Store.station();
  const show = (P.rid || P.station) && !onCard;
  mini.hidden = !show;
  const app = document.querySelector('.app');
  if (app) app.classList.toggle('has-mini', !!show);
  renderHeroState();
  if (!show) return;
  const { title, sub } = currentLabel();
  $('#miniTitle').textContent = title;
  $('#miniSub').textContent = sub || '';
  $('#miniPlay').innerHTML = P.playing
    ? '<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor"><path d="M7 5h4v14H7zM13 5h4v14h-4z"/></svg>'
    : '<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor"><path d="M8 5.5v13l11-6.5z"/></svg>';
}

function renderHeroState() {
  const btn = document.querySelector('#heroBtn');
  if (!btn) return;
  const tx = btn.querySelector('#heroBtnTx');
  const id = Store.station();
  const busy = P.loadStation === id;
  const live = P.kind === 'station' && P.station === id;
  const on = live && P.playing;
  btn.disabled = busy;
  btn.classList.toggle('on', on);
  const ic = btn.querySelector('svg');
  if (busy) {
    tx.textContent = 'جارٍ التشغيل…';
    ic.innerHTML = '<circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="2.5" stroke-dasharray="34 14"><animateTransform attributeName="transform" type="rotate" from="0 12 12" to="360 12 12" dur="0.9s" repeatCount="indefinite"/></circle>';
    return;
  }
  if (on) {
    tx.textContent = 'إيقاف';
    ic.innerHTML = '<path d="M7 5h4v14H7zM13 5h4v14h-4z"/>';
  } else {
    tx.textContent = live ? 'كمّل الاستماع' : 'استمع الآن';
    ic.innerHTML = '<path d="M8 5.5v13l11-6.5z"/>';
  }
}

function renderPlayIcon() {
  $('#pPlay').innerHTML = P.playing
    ? '<svg viewBox="0 0 24 24" width="30" height="30" fill="currentColor"><path d="M7 5h4v14H7zM13 5h4v14h-4z"/></svg>'
    : '<svg viewBox="0 0 24 24" width="30" height="30" fill="currentColor"><path d="M8 5.5v13l11-6.5z"/></svg>';
}

/* ---------------------------------------------------------------- audio wiring */
function updateMediaSession() {
  if (!('mediaSession' in navigator) || !P.audio) return;
  const { title, sub } = currentLabel();
  try {
    navigator.mediaSession.metadata = new MediaMetadata({
      title: title || 'سكينة',
      artist: sub || 'سكينة',
      album: 'سكينة',
      artwork: [
        { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
        { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
      ],
    });
    navigator.mediaSession.playbackState = P.playing ? 'playing' : 'paused';
  } catch (e) {}
  try {
    const a = P.audio;
    if (P.kind === 'surah' && a.duration && isFinite(a.duration)) {
      navigator.mediaSession.setPositionState({ duration: a.duration, position: Math.min(a.currentTime, a.duration), playbackRate: a.playbackRate || 1 });
    }
  } catch (e) {}
}

function setupMediaSession() {
  if (!('mediaSession' in navigator)) return;
  const ms = navigator.mediaSession;
  const act = (name, fn) => { try { ms.setActionHandler(name, fn); } catch (e) {} };
  act('play', () => {
    if (!P.rid && !P.station) return;
    const a = au();
    if (P.kind === 'station' && a.error) { reconnectStation(); return; }
    a.play().then(() => syncMediaUI()).catch(() => { if (P.kind === 'station') reconnectStation(); });
  });
  act('pause', () => { au().pause(); syncMediaUI(); });
  act('stop', () => { stopPlayback(); });
  act('previoustrack', () => { if (P.kind === 'station') shiftStation(-1); else nextSurah(-1); });
  act('nexttrack', () => { if (P.kind === 'station') shiftStation(1); else nextSurah(1); });
  act('seekto', d => {
    if (P.kind !== 'surah' || !d || typeof d.seekTime !== 'number') return;
    const a = au(); a.currentTime = d.seekTime; syncMediaUI();
  });
  act('seekbackward', d => {
    if (P.kind !== 'surah') return;
    const a = au(); a.currentTime = Math.max(0, a.currentTime - ((d && d.seekOffset) || 10)); syncMediaUI();
  });
  act('seekforward', d => {
    if (P.kind !== 'surah') return;
    const a = au(); a.currentTime = Math.min(a.duration || 1e9, a.currentTime + ((d && d.seekOffset) || 10)); syncMediaUI();
  });
}

/* إيقاف نهائي: بيقفل الصوت وبيشيل إشعار الوسائط من الشريط خلاص */
const MS_ACTIONS = ['play', 'pause', 'stop', 'previoustrack', 'nexttrack', 'seekto', 'seekbackward', 'seekforward'];
function stopPlayback(opts = {}) {
  stopStationWatch();
  if (P.sleep && P.sleep.timer) clearSleep(true);
  // الحالة الأول عشان مفيش أي مراقب يعيد التشغيل وهو شايف إن فيه محطة شغالة
  P.playing = false; P.rid = null; P.surah = null; P.station = null; P.loadStation = null;
  // 1) وقف 2) فضي المصدر 3) شيل العنصر من الصفحة — كده كروم بيشيل الإشعار فوراً
  const els = Array.prototype.slice.call(document.querySelectorAll('audio'));
  if (P.audio && els.indexOf(P.audio) < 0) els.push(P.audio);
  els.forEach(el => {
    try { el.pause(); } catch (e) {}
    try { el.removeAttribute('src'); el.src = ''; el.load(); } catch (e) {}
    try { el.remove(); } catch (e) {}
  });
  P.audio = null;
  destroyHls();
  try {
    if ('mediaSession' in navigator) {
      navigator.mediaSession.playbackState = 'none';
      navigator.mediaSession.metadata = null;
      MS_ACTIONS.forEach(n => { try { navigator.mediaSession.setActionHandler(n, null); } catch (e) {} });
    }
  } catch (e) {}
  const mini = $('#mini'); if (mini) mini.hidden = true;
  const app = document.querySelector('.app'); if (app) app.classList.remove('has-mini');
  const pl = $('#player');
  const wasOpen = pl && !pl.hidden;
  if (pl) pl.hidden = true;
  syncPlayerChrome(false);
  setDiscSpinning(false);
  $('#pCur').textContent = '٠:٠٠'; $('#pDur').textContent = '٠:٠٠';
  const sk = $('#pSeek'); if (sk) sk.value = '0';
  renderHeroState(); renderNav(); renderMini();
  if (state.screen === 'home' || state.screen === 'stations' || state.screen === 'library') render();
  if (wasOpen) { try { if (history.state && history.state.p) history.back(); } catch (e) {} }
  if (!opts.silent) toast('اتوقف التشغيل');
}

/* حالة الإشعار (أيقونة التشغيل/الإيقاف) تتبع المشغل الحقيقي في كل مرة */
function syncMediaUI() {
  updateMediaSession();
  renderPlayIcon();
  renderMini();
  renderHeroState();
}

/* تبديل المحطة من أزرار الإشعار (التالي/السابق) */
function shiftStation(dir) {
  const list = CAT.radios || [];
  if (!list.length) return;
  let i = list.findIndex(r => r.id === P.station);
  if (i < 0) i = 0;
  const j = (i + dir + list.length) % list.length;
  const st = list[j];
  Store.setStation(st.id);
  LIVE.tries = 0; LIVE.noted = false;
  playStation(st.id, { open: false });
  toast('المحطة: ' + st.name_ar);
}

function wireAudio(a) {
  a.addEventListener('timeupdate', () => {
    if (P.audio && 'mediaSession' in navigator && P.kind === 'surah') {
      try {
        if (a.duration && isFinite(a.duration)) {
          navigator.mediaSession.setPositionState({ duration: a.duration, position: Math.min(a.currentTime, a.duration), playbackRate: a.playbackRate || 1 });
        }
      } catch (e) {}
    }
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
  a.addEventListener('play', () => {
    P.playing = true; setDiscSpinning(true); renderPlayIcon(); renderMini();
    setupMediaSession();
    updateMediaSession();
    if (P.kind === 'station') { LIVE.tries = 0; LIVE.lastT = a.currentTime; LIVE.last = Date.now(); startStationWatch(); }
    else stopStationWatch();
  });
  a.addEventListener('pause', () => {
    P.playing = false; setDiscSpinning(false); renderPlayIcon(); renderMini(); savePos();
    updateMediaSession(); stopStationWatch();
  });
  a.addEventListener('ended', () => {
    if (P.sleep.mode === 'surah') { clearSleep(true); toast('انتهت السورة — المؤقت خلص'); return; }
    if (P.kind === 'station') { reconnectStation(); return; }
    if (P.kind === 'surah') nextSurah(1);
  });
  a.addEventListener('error', () => {
    if (P.kind === 'surah') { toast('مش قادر أشغّل «' + (SUWAR[P.surah - 1] || 'السورة') + '». جرّب تاني.'); return; }
    // البث المباشر بيروح ويتيجي — بنعيد الاتصال لوحده بدل ما يعلّق
    reconnectStation();
  });
  a.addEventListener('stalled', () => { if (P.kind === 'station') scheduleStallCheck(); });
  a.addEventListener('waiting', () => { if (P.kind === 'station') scheduleStallCheck(); });
}

function setupAudio() {
  ensureAudio();
  $('#pSeek').addEventListener('input', e => {
    const a2 = au();
    if (!a2.duration || !isFinite(a2.duration)) return;
    a2.currentTime = (Number(e.target.value) / 1000) * a2.duration;
  });
  $('#pPlay').addEventListener('click', togglePlay);
  $('#miniPlay').addEventListener('click', e => { e.stopPropagation(); togglePlay(); });
  $('#miniOpen').addEventListener('click', () => openPlayer());
  $('#miniClose').addEventListener('click', () => { stopPlayback(); });
  $('#pDown').addEventListener('click', () => {
    $('#player').hidden = true;
    syncPlayerChrome(false);
    try { if (history.state && history.state.p) history.back(); } catch (e) {}
  });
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
  $('#pStop').addEventListener('click', () => stopPlayback());
  const stopChip = $('#pStopChip');
  if (stopChip) stopChip.addEventListener('click', () => stopPlayback());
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
  const wasHidden = $('#player').hidden;
  $('#player').hidden = false;
  syncPlayerChrome(true);
  if (wasHidden) {
    try { history.pushState({ s: state.screen, a: state.reciter == null ? null : state.reciter, p: 1 }, '', location.hash || '#' + state.screen); } catch (e) {}
  }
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

function playStation(id, opts = {}) {
  const st = (CAT.radios || []).find(x => x.id === id);
  if (!st) return;
  P.kind = 'station'; P.station = id; P.rid = null; P.surah = null;
  const a = au();
  destroyHls();
  P.loadStation = id; renderHeroState();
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
  a.play().then(() => { P.loadStation = null; renderPlayerMeta(); renderPlayIcon(); renderHeroState(); if (opts.open !== false) openPlayer(); }).catch(() => { P.loadStation = null; renderHeroState(); toast('المحطة مش بترد دلوقتي. جرّب محطة تانية.'); });
}
function destroyHls() { if (P.hls) { try { P.hls.destroy(); } catch (e) {} P.hls = null; } }

/* ---------------------------------------------------------------- live station watch */
/* البث المباشر بيروح ويتيجي (قفل الشاشة / النت / سيرفر المحطة) — بنراقبه وبنعيد الاتصال لوحده */
const LIVE = { tries: 0, timer: null, last: 0, lastT: 0, noted: false, stall: null };

function stationSrc() {
  const st = (CAT.radios || []).find(x => x.id === P.station);
  return st ? ((st.urls && st.urls[0]) || '') : '';
}
function stopStationWatch() {
  if (LIVE.timer) { clearInterval(LIVE.timer); LIVE.timer = null; }
  if (LIVE.stall) { clearTimeout(LIVE.stall); LIVE.stall = null; }
}
function startStationWatch() {
  stopStationWatch();
  const a = au();
  LIVE.lastT = a.currentTime; LIVE.last = Date.now();
  LIVE.timer = setInterval(() => {
    if (P.kind !== 'station') { stopStationWatch(); return; }
    const el = au();
    if (el.paused || el.seeking) return;
    if (el.currentTime !== LIVE.lastT) { LIVE.lastT = el.currentTime; LIVE.last = Date.now(); return; }
    if (Date.now() - LIVE.last > 12000) reconnectStation();
  }, 4000);
}
function scheduleStallCheck() {
  if (LIVE.stall) clearTimeout(LIVE.stall);
  LIVE.stall = setTimeout(() => {
    LIVE.stall = null;
    if (P.kind !== 'station') return;
    const el = au();
    if (!el.paused && el.readyState < 3) reconnectStation();
  }, 7000);
}
function reconnectStation() {
  if (P.kind !== 'station' || !P.station) return;
  const a = au();
  if (LIVE.tries >= 6) { toast('المحطة مش بترد. جرّب محطة تانية.'); return; }
  LIVE.tries++;
  if (!LIVE.noted) { LIVE.noted = true; toast('بنعيد الاتصال بالمحطة…'); }
  const st = (CAT.radios || []).find(x => x.id === P.station);
  if (st && st.type === 'hls') { playStation(st.id, { open: false }); return; }
  const src = stationSrc();
  if (!src) return;
  destroyHls();
  a.src = src + (src.indexOf('?') >= 0 ? '&' : '?') + '_r=' + Date.now();
  try { a.load(); } catch (e) {}
  a.play().then(() => {
    LIVE.tries = 0; LIVE.lastT = a.currentTime; LIVE.last = Date.now();
    if (LIVE.noted) { LIVE.noted = false; toast('رجعت تعمل'); }
    syncMediaUI();
  }).catch(() => {
    setTimeout(() => { if (P.kind === 'station' && !au().paused) reconnectStation(); }, Math.min(3000 * LIVE.tries, 20000));
  });
}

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
    if (P.audio) P.audio.pause(); clearSleep(true); toast('المؤقت خلص — وقف التشغيل');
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

const AR_MONTHS_H = ['محرم','صفر','ربيع الأول','ربيع الآخر','جمادى الأولى','جمادى الآخرة','رجب','شعبان','رمضان','شوال','ذو القعدة','ذو الحجة'];
const AR_MONTHS_G = ['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];
const AR_DAYS = ['الأحد','الاثنين','الثلاثاء','الأربعاء','الخميس','الجمعة','السبت'];

function hijriToday(d) {
  // أم القرى من تقويم المتصفح نفسه — بيشتغل من غير إنترنت
  try {
    const f = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', { day: 'numeric', month: 'numeric', year: 'numeric' });
    const parts = f.formatToParts(d);
    const get = t => { const x = parts.find(p => p.type === t); return x ? x.value : ''; };
    const y = parseInt(get('year'), 10), m = parseInt(get('month'), 10), day = parseInt(get('day'), 10);
    if (y > 1300 && m >= 1 && m <= 12 && day >= 1 && day <= 30) return { y, m, d: day };
  } catch (e) {}
  // احتياطي: تقويم حسابي لو المتصفح مش بيدعم أم القرى
  const jd = Math.floor((d.getTime() - d.getTimezoneOffset() * 60000) / 86400000) + 2440588;
  const l = jd - 1948440 + 10632;
  const n = Math.floor((l - 1) / 10631);
  let l2 = l - 10631 * n + 354;
  const j = Math.floor((10985 - l2) / 5316) * Math.floor((50 * l2) / 17719) + Math.floor(l2 / 5670) * Math.floor((43 * l2) / 15238);
  l2 = l2 - Math.floor((30 - j) / 15) * Math.floor((17719 * j) / 50) - Math.floor(j / 16) * Math.floor((15238 * j) / 43) + 29;
  const m = Math.floor((24 * l2) / 709);
  const day = l2 - Math.floor((709 * m) / 24);
  const y = 30 * n + j - 30;
  if (y > 1300 && m >= 1 && m <= 12) return { y, m, d: day };
  return null;
}

function dateLineHTML() {
  const now = new Date();
  const h = hijriToday(now);
  const hj = h ? `${ar(h.d)} ${AR_MONTHS_H[h.m - 1]} ${ar(h.y)}هـ` : '';
  const gr = `${AR_DAYS[now.getDay()]} ${ar(now.getDate())} ${AR_MONTHS_G[now.getMonth()]} ${ar(now.getFullYear())}م`;
  return `<span class="dl-h">${hj}</span><span class="dl-dot">·</span><span class="dl-g">${gr}</span>`;
}

let LAST_DAY = '';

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
  const dl = el('div', 'dateline');
  dl.innerHTML = dateLineHTML();
  p.appendChild(dl);
  LAST_DAY = new Date().toDateString();

  const radios = CAT.radios || [];
  if (radios.length) {
    const CHIP = { cairo: 'القاهرة', makkah: 'مكة', madinah: 'المدينة' };
    const chipName = r => CHIP[r.id] || (r.subtitle_ar || '').split('·')[0].trim() || r.name_ar;
    const cur = radios.find(r => r.id === Store.station()) || radios[0];
    const hero = el('div', 'hero');
    hero.innerHTML = `<span class="live"><i class="dot"></i>على الهواء</span>
      <h1 id="heroName">${esc(cur.name_ar)}</h1>
      <p id="heroSub">${esc(cur.subtitle_ar)}</p>
      <div class="hchips" role="group" aria-label="المحطات">
        ${radios.map(r => `<button class="hchip${r.id === cur.id ? ' on' : ''}" type="button" data-st="${esc(r.id)}" aria-pressed="${r.id === cur.id}">${esc(chipName(r))}</button>`).join('')}
      </div>
      <button class="play" id="heroBtn" type="button">
        <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><path d="M8 5.5v13l11-6.5z"/></svg>
        <span id="heroBtnTx">استمع الآن</span></button>`;
    const pick = (r) => {
      Store.setStation(r.id);
      hero.querySelector('#heroName').textContent = r.name_ar;
      hero.querySelector('#heroSub').textContent = r.subtitle_ar;
      hero.querySelectorAll('.hchip').forEach(b => {
        const on = b.dataset.st === r.id;
        b.classList.toggle('on', on);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
      playStation(r.id, { open: false });
    };
    hero.querySelectorAll('.hchip').forEach(b => b.addEventListener('click', () => {
      const r = radios.find(x => x.id === b.dataset.st);
      if (r) pick(r);
    }));
    hero.querySelector('#heroBtn').addEventListener('click', () => {
      const id = Store.station();
      if (P.kind === 'station' && P.station === id && P.playing) { const a = P.audio; if (a) a.pause(); return; }
      playStation(id, { open: false });
    });
    p.appendChild(hero);
    setTimeout(renderHeroState, 0);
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
  // نكمّل الشريط بقراء ليهم صور حقيقية عشان اللفة تبقى مليانة
  const withPhoto = CAT.reciters.filter(r => PHOTOS[normName(r.name_ar)] && !picked.some(x => x.id === r.id));
  for (const r of withPhoto) { if (picked.length >= 14) break; picked.push(r); }
  if (picked.length) {
    const sec = el('div', 'sec'); sec.innerHTML = '<h2>المصاحف الأصلية</h2>';
    const more = el('button', 'more', 'كل القراء');
    more.addEventListener('click', () => go('reciters'));
    sec.appendChild(more); p.appendChild(sec);
    const row = el('div', 'hrow marq');
    const fill = () => {
      row.innerHTML = '';
      picked.forEach(rec => {
        const b = el('button', 'chip-rec');
        b.dataset.rid = String(rec.id);
        b.innerHTML = avatarHTML(rec) + `<span>${esc(rec.name_ar)}</span>`;
        row.appendChild(b);
      });
    };
    fill();
    // شريط بيتحرك لوحده لحد ما المستخدم يلمسه أو يختار
    const inner = el('div', 'marq-in');
    while (row.firstChild) inner.appendChild(row.firstChild);
    inner.innerHTML += inner.innerHTML;      // نسخة تانية عشان اللفة تبقى سلسة
    row.appendChild(inner);
    const stop = () => { inner.style.animationPlayState = 'paused'; };
    row.addEventListener('pointerdown', stop);
    row.addEventListener('mouseenter', stop);
    // التفويض على الشريط نفسه: المحتوى بيتكرر وبالتالي مستمعات العناصر بتضيع
    row.addEventListener('click', (e) => {
      const b = e.target.closest('.chip-rec');
      if (!b || !b.dataset.rid) return;
      const rec = picked.find(x => String(x.id) === b.dataset.rid);
      if (rec) go('surahs', rec.id);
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

  const rc = el('div', 'card reel-entry');
  rc.innerHTML = `<div class="re-ic" aria-hidden="true">🎬</div>
    <div class="tx"><b>ريلز التلاوة</b><span>مقطع من التلاوة على خلفية، جاهز للمشاركة</span></div>
    <button class="go" type="button">اصنع ريل</button>`;
  rc.querySelector('.go').addEventListener('click', () => go('reel'));
  p.appendChild(rc);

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
  row.innerHTML = avatarHTML(rec) + `
    <div class="tx"><b>${esc(rec.name_ar)}</b><span>${ar(rec.surah_count)} سورة${full ? ' · مصحف كامل' : ''}</span></div>
    <span class="act" aria-hidden="true"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 6 6 6-6 6"/></svg></span>`;
  row.addEventListener('click', () => go('surahs', rec.id));
  return row;
}

function stationRow(s) {
  const row = el('div', 'row st');
  row.innerHTML = `<div class="av"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="2.2" fill="currentColor" stroke="none"/><path d="M7.8 7.8a6 6 0 0 0 0 8.4M16.2 16.2a6 6 0 0 0 0-8.4"/><path d="M5 5a10 10 0 0 0 0 14M19 19a10 10 0 0 0 0-14"/></svg></div>
    <div class="tx"><b>${esc(s.name_ar)}</b><span>${esc(s.subtitle_ar)}</span></div>
    <span class="act"><svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><path d="M8 5.5v13l11-6.5z"/></svg></span>`;
  row.addEventListener('click', () => playStation(s.id, { open: false }));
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
  back.addEventListener('click', () => { try { if (history.state && history.state.s === 'surahs') { history.back(); return; } } catch (e) {} go('reciters'); });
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
      row.innerHTML = avatarHTML(rec) + `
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
    b.innerHTML = `<i style="background:${['linear-gradient(135deg,#e3c07b,#1c1509)','linear-gradient(135deg,#6fd6c0,#0d1f1a)','linear-gradient(135deg,#fff,#e8e2d4)','linear-gradient(135deg,#f6efe1,#d9c8a6)','linear-gradient(135deg,#3a3a3a,#000)'][i]}"></i><span>${name}</span>`;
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
    <div class="item"><span>الموقع</span><span class="v"><a class="site-logo" href="https://maarifa.rweb.site" target="_blank" rel="noopener" aria-label="موسوعة المعرفة"><img src="site-logo.png" alt="موسوعة المعرفة"></a></span></div>`;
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

/* ---------------------------------------------------------------- player chrome */
/* شريط حالة الموبايل ياخد لون المشغل وهو مفتوح، ويرجع للون الصفحة لما يتقفل */
const THEME_GOLD = ['#e3c07b', '#6fd6c0', '#a9812f', '#8a6a2f', '#e3c07b'];
function mixHex(a, b, k) {
  const h = x => { const v = (x || '').replace('#', ''); return [parseInt(v.slice(0, 2), 16) || 0, parseInt(v.slice(2, 4), 16) || 0, parseInt(v.slice(4, 6), 16) || 0]; };
  const [r1, g1, b1] = h(a), [r2, g2, b2] = h(b);
  const m = (x, y) => Math.round(x * k + y * (1 - k)).toString(16).padStart(2, '0');
  return '#' + m(r1, r2) + m(g1, g2) + m(b1, b2);
}
function playerMetaColor(i) { return mixHex(THEME_GOLD[i] || THEME_GOLD[0], THEME_BG[i] || THEME_BG[0], 0.16); }
function syncPlayerChrome(open) {
  const m = document.querySelector('meta[name="theme-color"]');
  if (!m) return;
  const i = Store.theme() | 0;
  m.setAttribute('content', THEME_BG[i] || THEME_BG[0]);
  document.documentElement.classList.toggle('in-player', !!open);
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
  if (state.screen !== screen) {
    try { history.pushState({ s: screen, a: arg == null ? null : arg }, '', '#' + screen); } catch (e) {}
  }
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
    case 'reel': screenReel(); break;
    case 'settings': screenSettings(); break;
  }
  renderMini();
}


/* ---------------------------------------------------------------- ريلز التلاوة */
const REEL_THEMES = [
  { id: 'gold',  name: 'ذهبي',  bg: ['#5E4732', '#35271C', '#1D150F'], text: '#FDF6E8', accent: '#F0D49B' },
  { id: 'teal',  name: 'تركوازي', bg: ['#3A4A44', '#24302C', '#141C19'], text: '#F6FBF8', accent: '#A8EEDF' },
  { id: 'night', name: 'ليلي',  bg: ['#2A2C45', '#1B1D30', '#0F1019'], text: '#F2F0FC', accent: '#B3A9F0' },
];
const REEL = { surah: 18, from: 1, to: 4, theme: 'gold', photo: null, scrim: 0.6, busy: false, lastUrl: null, lastBlob: null };

let QURAN = null;
async function loadQuran() {
  if (QURAN) return QURAN;
  const res = await fetch('quran.json.gz');
  if (!res.ok) throw new Error('quran ' + res.status);
  if (typeof DecompressionStream === 'undefined') throw new Error('no-gzip');
  const txt = await new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).text();
  QURAN = JSON.parse(txt);
  return QURAN;
}

function reelCtx() {
  if (!REEL.ctx) REEL.ctx = new (window.AudioContext || window.webkitAudioContext)();
  return REEL.ctx;
}

/* مدة صوت بادئة من الملف (بنطلب جزء صغير بدل السورة كلها) */
async function reelAudioBuffer(rec, surah, endMs, onStep) {
  const url = rec.server + String(surah).padStart(3, '0') + '.mp3';
  const ctx = reelCtx();
  let bytes = 384 * 1024;
  for (let i = 0; i < 7; i++) {
    onStep && onStep('تحميل الصوت… ' + Math.round(bytes / 1024) + ' ك.ب');
    const r = await fetch(url, { headers: { Range: 'bytes=0-' + (bytes - 1) } });
    const ab = await r.arrayBuffer();
    let buf = null;
    try { buf = await ctx.decodeAudioData(ab.slice(0)); } catch (e) { buf = null; }
    if (buf && buf.duration * 1000 >= endMs + 400) return buf;
    if (r.status === 200) break;
    bytes = Math.round(bytes * 1.5);
  }
  onStep && onStep('تحميل الصوت… الملف كامل');
  const r = await fetch(url);
  return await ctx.decodeAudioData(await r.arrayBuffer());
}

function sliceBuffer(ctx, buf, startMs, endMs) {
  const sr = buf.sampleRate, ch = buf.numberOfChannels;
  const a = Math.max(0, Math.floor((startMs / 1000) * sr));
  const b = Math.min(buf.length, Math.ceil((endMs / 1000) * sr));
  const out = ctx.createBuffer(ch, Math.max(1, b - a), sr);
  for (let c = 0; c < ch; c++) out.getChannelData(c).set(buf.getChannelData(c).subarray(a, b));
  return out;
}

function wrapLines(ctx, text, maxW) {
  const words = String(text).split(/\s+/);
  const lines = [];
  let line = '';
  for (const w of words) {
    const t = line ? line + ' ' + w : w;
    if (ctx.measureText(t).width > maxW && line) { lines.push(line); line = w; }
    else line = t;
  }
  if (line) lines.push(line);
  return lines;
}

function drawReelFrame(canvas, o, tMs, durMs) {
  const g = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  const th = REEL_THEMES.find(x => x.id === o.theme) || REEL_THEMES[0];
  if (o.photo && o.photo.complete && o.photo.naturalWidth) {
    const s = Math.max(W / o.photo.naturalWidth, H / o.photo.naturalHeight);
    const w = o.photo.naturalWidth * s, h = o.photo.naturalHeight * s;
    g.drawImage(o.photo, (W - w) / 2, (H - h) / 2, w, h);
    const grad = g.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, 'rgba(0,0,0,' + (o.scrim * 0.75) + ')');
    grad.addColorStop(0.45, 'rgba(0,0,0,' + o.scrim + ')');
    grad.addColorStop(1, 'rgba(0,0,0,' + (o.scrim * 0.85) + ')');
    g.fillStyle = grad;
    g.fillRect(0, 0, W, H);
  } else {
    const grad = g.createLinearGradient(0, 0, W * 0.4, H);
    grad.addColorStop(0, th.bg[0]); grad.addColorStop(0.55, th.bg[1]); grad.addColorStop(1, th.bg[2]);
    g.fillStyle = grad; g.fillRect(0, 0, W, H);
    const glow = g.createRadialGradient(W * 0.5, H * 0.22, 40, W * 0.5, H * 0.22, W * 0.9);
    glow.addColorStop(0, 'rgba(255,255,255,0.10)'); glow.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = glow; g.fillRect(0, 0, W, H);
  }

  // السورة أعلى
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = th.accent;
  g.font = '600 40px "Readex Pro", system-ui, sans-serif';
  g.fillText(o.surahName, W / 2, 150);
  g.globalAlpha = 0.55;
  g.fillRect(W / 2 - 70, 200, 140, 3);
  g.globalAlpha = 1;

  // نص الآية في الوسط — بنصغّر الخط لحد ما يدخل في المساحة
  const maxW = W - 170;
  let fs = 64, lines = [], lh = 96;
  for (; fs >= 30; fs -= 3) {
    g.font = '700 ' + fs + 'px "Readex Pro", "Aref Ruqaa", system-ui, sans-serif';
    lines = wrapLines(g, o.text, maxW);
    lh = Math.round(fs * 1.55);
    if (lines.length * lh <= H * 0.58) break;
  }
  const totalH = lines.length * lh;
  let y = H / 2 - totalH / 2 + lh / 2 - 20;
  g.fillStyle = th.text;
  g.shadowColor = 'rgba(0,0,0,0.55)';
  g.shadowBlur = 24;
  for (const ln of lines) { g.fillText(ln, W / 2, y); y += lh; }
  g.shadowBlur = 0;

  // علامة نهاية الآية: دايرة برقم الآية في آخر السطر
  if (o.ayahNumber) {
    const lastLine = lines[lines.length - 1] || '';
    const lw = g.measureText(lastLine).width;
    const by = y - lh;
    const bx = Math.min(W - 80, W / 2 + lw / 2 + 66);
    g.beginPath();
    g.arc(bx, by, 33, 0, Math.PI * 2);
    g.strokeStyle = th.accent;
    g.globalAlpha = 0.85;
    g.lineWidth = 3;
    g.stroke();
    g.globalAlpha = 1;
    g.fillStyle = th.accent;
    g.font = '600 30px "Readex Pro", "Aref Ruqaa", system-ui, sans-serif';
    g.fillText(ar(o.ayahNumber), bx, by + 2);
  }

  // القارئ أسفل
  g.font = '500 38px "Readex Pro", system-ui, sans-serif';
  g.fillStyle = th.accent;
  g.globalAlpha = 0.9;
  g.fillText(o.reciterName, W / 2, H - 190);
  g.globalAlpha = 1;
  g.font = '500 30px "Readex Pro", system-ui, sans-serif';
  g.fillStyle = th.text;
  g.globalAlpha = 0.6;
  g.fillText(o.footer || 'سكينة', W / 2, H - 130);
  g.globalAlpha = 1;

  // شريط التقدم
  if (durMs > 0) {
    g.fillStyle = 'rgba(255,255,255,0.18)';
    g.fillRect(0, H - 8, W, 8);
    g.fillStyle = th.accent;
    g.fillRect(0, H - 8, W * Math.min(1, tMs / durMs), 8);
  }
}

function pickReelMime() {
  const cands = [
    'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm',
  ];
  for (const c of cands) if (window.MediaRecorder && MediaRecorder.isTypeSupported(c)) return c;
  return '';
}

async function makeReel(o, onStep, onProgress) {
  const quran = await loadQuran();
  onStep('تجهيز المقطع…');
  const times = await fetch('https://mp3quran.net/api/v3/ayat_timing?surah=' + o.surah + '&read=' + o.reciter.id)
    .then(r => r.json());
  const segs = times.filter(t => t.ayah >= o.from && t.ayah <= o.to);
  if (!segs.length) throw new Error('timing');
  const startMs = segs[0].start_time;
  const endMs = segs[segs.length - 1].end_time;
  const durMs = endMs - startMs;

  const full = await reelAudioBuffer(o.reciter, o.surah, endMs, onStep);
  const ctx = reelCtx();
  const sliced = sliceBuffer(ctx, full, startMs, endMs);

  const canvas = document.createElement('canvas');
  canvas.width = 1080; canvas.height = 1920;
  // علامات الوقف والزخارف (U+06D6–U+06ED) مش موجودة في خطوط المتصفح،
  // وبتطلع حروف لوحدها زي «س» — فبنشيلها وبنرسم علامة نهاية الآية بنفسنا.
  const clean = s => String(s || '')
    .replace(/[\u06D6-\u06ED\u0640]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  const ayahText = i => clean((quran[String(o.surah)] || [])[i - 1] || '');
  const paint = (tMs) => {
    const abs = startMs + tMs;
    let seg = segs.find(s => abs >= s.start_time && abs < s.end_time) || segs[segs.length - 1];
    drawReelFrame(canvas, {
      theme: o.theme,
      photo: o.photo,
      scrim: o.scrim,
      text: ayahText(seg.ayah),
      surahName: (SUWAR[o.surah - 1] || '') + ' · آية ' + ar(seg.ayah),
      reciterName: o.reciter.name_ar,
      ayahNumber: seg.ayah,
      ayahLabel: '',
    }, tMs, durMs);
  };
  paint(0);

  const stream = canvas.captureStream(30);
  const dest = ctx.createMediaStreamDestination();
  const src = ctx.createBufferSource();
  src.buffer = sliced;
  src.connect(dest);
  const at = dest.stream.getAudioTracks()[0];
  if (at) stream.addTrack(at);

  const mime = pickReelMime();
  const rec = new MediaRecorder(stream, mime ? { mimeType: mime, videoBitsPerSecond: 6000000 } : undefined);
  const chunks = [];
  rec.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
  const done = new Promise(res => { rec.onstop = () => res(new Blob(chunks, { type: mime || 'video/webm' })); });

  onStep('الترميز…');
  rec.start(250);
  const t0 = performance.now();
  src.start();
  await new Promise(resolve => {
    const tick = () => {
      const t = performance.now() - t0;
      paint(t);
      onProgress && onProgress(Math.min(1, t / durMs));
      if (t < durMs + 120) requestAnimationFrame(tick);
      else resolve();
    };
    requestAnimationFrame(tick);
  });
  rec.stop();
  const blob = await done;
  return { blob, durMs, mime };
}

function screenReel() {
  const p = page(); p.innerHTML = '';
  p.appendChild(header({ title: 'ريلز التلاوة', sub: 'مقطع من التلاوة جاهز للمشاركة' }));

  const card = el('div', 'card reel-card');
  card.innerHTML = `
    <div class="rf"><label>القارئ <b class="hint">اختر القارئ</b></label><select id="rRec"></select></div>
    <div class="rf"><label>السورة <b class="hint">اختر السورة</b></label><select id="rSurah"></select></div>
    <div class="rf two">
      <div><label>من آية <b class="hint">رقم البداية</b></label><input id="rFrom" type="number" min="1" value="${REEL.from}"></div>
      <div><label>إلى آية <b class="hint">رقم النهاية</b></label><input id="rTo" type="number" min="1" value="${REEL.to}"></div>
    </div>
    <div class="rf"><label>الخلفية <b class="hint">لون أو صورة</b></label>
      <div class="thumbs" id="rThemes"></div>
      <label class="up">ارفع صورة خلفية من جهازك<input id="rPhoto" type="file" accept="image/*" hidden></label>
      <div class="scrim"><span>قوة التعتيم</span><input id="rScrim" type="range" min="0" max="90" value="${Math.round(REEL.scrim * 100)}"></div>
    </div>
    <button class="play" id="rGo" type="button">اصنع الريل</button>
    <div class="rstat" id="rStat"></div>
    <div class="rbar"><i id="rBar"></i></div>
    <div id="rOut"></div>`;
  p.appendChild(card);
  p.appendChild(el('div', 'reel-pad'));

  const recSel = card.querySelector('#rRec');
  CAT.reciters.slice(0, 60).forEach(r => {
    const o = document.createElement('option');
    o.value = r.id; o.textContent = r.name_ar;
    recSel.appendChild(o);
  });
  recSel.value = String((CAT.reciters.find(r => r.name_ar.includes('المعيقلي')) || CAT.reciters[0]).id);
  const surahSel = card.querySelector('#rSurah');
  SUWAR.forEach((n, i) => {
    const o = document.createElement('option');
    o.value = String(i + 1); o.textContent = ar(i + 1) + ' · ' + n;
    surahSel.appendChild(o);
  });
  surahSel.value = String(REEL.surah);

  const themes = card.querySelector('#rThemes');
  REEL_THEMES.forEach(t => {
    const b = el('button', 'th' + (REEL.theme === t.id ? ' on' : ''));
    b.type = 'button';
    b.style.background = 'linear-gradient(160deg,' + t.bg[0] + ',' + t.bg[2] + ')';
    b.innerHTML = '<span style="color:' + t.accent + '">' + t.name + '</span>';
    b.addEventListener('click', () => {
      REEL.theme = t.id;
      themes.querySelectorAll('.th').forEach(x => x.classList.remove('on'));
      b.classList.add('on');
    });
    themes.appendChild(b);
  });

  card.querySelector('#rPhoto').addEventListener('change', e => {
    const f = e.target.files && e.target.files[0];
    if (!f) return;
    const img = new Image();
    img.onload = () => { REEL.photo = img; toast('الصورة اتظبطت'); };
    img.src = URL.createObjectURL(f);
  });
  card.querySelector('#rScrim').addEventListener('input', e => { REEL.scrim = (+e.target.value) / 100; });

  const stat = card.querySelector('#rStat');
  const bar = card.querySelector('#rBar');
  card.querySelector('#rGo').addEventListener('click', async () => {
    if (REEL.busy) return;
    const reciter = R.byId.get(+recSel.value);
    const surah = +surahSel.value;
    const from = Math.max(1, +card.querySelector('#rFrom').value || 1);
    const to = Math.max(from, +card.querySelector('#rTo').value || from);
    REEL.busy = true;
    const btn = card.querySelector('#rGo');
    btn.disabled = true; btn.textContent = 'جاري التصنيع…';
    stat.textContent = 'بنبدأ…';
    bar.style.width = '0%';
    try {
      const out = await makeReel(
        { reciter, surah, from, to, theme: REEL.theme, photo: REEL.photo, scrim: REEL.scrim },
        s => { stat.textContent = s; },
        pr => { bar.style.width = Math.round(pr * 100) + '%'; stat.textContent = 'الترميز… ' + ar(Math.round(pr * 100)) + '٪'; },
      );
      if (REEL.lastUrl) URL.revokeObjectURL(REEL.lastUrl);
      REEL.lastBlob = out.blob;
      REEL.lastUrl = URL.createObjectURL(out.blob);
      const ext = (out.mime || '').indexOf('mp4') >= 0 ? 'mp4' : 'webm';
      const box = card.querySelector('#rOut');
      box.innerHTML = '';
      const v = document.createElement('video');
      v.src = REEL.lastUrl; v.controls = true; v.playsInline = true; v.className = 'rvid';
      box.appendChild(v);
      const a = document.createElement('a');
      a.className = 'go'; a.href = REEL.lastUrl;
      a.download = 'sakina-reel-' + surah + '-' + from + '-' + to + '.' + ext;
      a.textContent = 'حمّل الريل';
      box.appendChild(a);
      stat.textContent = 'تم · ' + fmt(out.durMs / 1000) + ' · ' + (out.blob.size / 1048576).toFixed(1) + ' م.ب';
      bar.style.width = '100%';
    } catch (e) {
      stat.textContent = 'مش قادر أطلع الريل. جرّب تاني.';
    } finally {
      REEL.busy = false;
      btn.disabled = false; btn.textContent = 'اصنع الريل';
    }
  });
}

/* ---------------------------------------------------------------- boot */
async function boot() {
  setupAudio();
  setupMediaSession();
  try {
    await loadCatalog();
  } catch (e) {
    page().innerHTML = '<div class="card muted small">مش قادر أوصل لقائمة القراء. اتأكد من الاتصال وجرب تاني.</div>';
    return;
  }
  renderNav();
  render();
  if ((location.hash || '').replace('#','') === 'reel') { try { go('reel'); } catch (e) {} }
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
  // زر الرجوع في الجهاز/المتصفح يرجع للصفحة اللي قبله بدل ما يقفل التطبيق، والصوت بيفضل شغال
  history.replaceState(Object.assign({ s: state.screen, a: state.reciter }, history.state || {}), '', location.href);
  window.addEventListener('popstate', (e) => {
    const st = e.state || {};
    const screen = st.s || 'home';
    if (!$('#player').hidden && !st.p) { $('#player').hidden = true; syncPlayerChrome(false); }
    const sameA = (st.a == null) ? (state.reciter == null) : (st.a === state.reciter);
    if (screen === state.screen && sameA) return;
    state.screen = screen;
    if (screen === 'surahs') { state.reciter = st.a == null ? state.reciter : st.a; state.surahChunk = 60; }
    renderNav();
    const sc = $('#scroll'); if (sc) sc.scrollTop = 0;
    render();
  });
  window.addEventListener('beforeunload', savePos);
  // الرجوع للتطبيق: منوقفش الصوت، بس بنتأكد إن البث لسه شغال فعلاً
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { savePos(); return; }
    if (LAST_DAY && LAST_DAY !== new Date().toDateString() && state.screen === 'home') render();
    if (P.kind === 'station') {
      const a = au();
      if (!a.paused && (a.readyState < 3 || a.error)) reconnectStation();
      else syncMediaUI();
    }
  });
  window.addEventListener('pageshow', () => {
    if (P.kind === 'station') { const a = au(); if (!a.paused && a.readyState < 3) reconnectStation(); }
  });
  document.addEventListener('resume', () => {
    if (P.kind === 'station') { const a = au(); if (!a.paused && a.readyState < 3) reconnectStation(); }
  }, true);
  setInterval(() => {
    if (LAST_DAY && LAST_DAY !== new Date().toDateString() && state.screen === 'home') render();
  }, 60000);
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
}
boot();
})();
