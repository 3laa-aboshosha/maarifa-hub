/* شريط الإذاعة في الصفحة الرئيسية — بيتحط تحت شريط تحميل التطبيق وفوق «أدوات» */
(function () {
  if (document.querySelector('.radstrip')) return;

  // المحطات: القرآن الكريم (افتراضي، MP3)، الحرم المكي، المسجد النبوي (HLS رسمي)
  var STATIONS = [
    {
      id: 'quran',
      name: 'إذاعة القرآن الكريم',
      sub: 'بث مباشر من القاهرة',
      type: 'mp3',
      src: 'https://stream.radiojar.com/8s5u5tpdtwzuv',
      backup: 'https://stream.radiojar.com/0tpy1h0kxtzuv'
    },
    {
      id: 'makkah',
      name: 'الحرم المكي',
      sub: 'بث مباشر من المسجد الحرام — مكة',
      type: 'hls',
      src: 'https://cdn-globecast.akamaized.net/live/eds/saudi_quran/hls_roku/saudi_quran-mp4a_145600_ara=3.m3u8'
    },
    {
      id: 'madinah',
      name: 'المسجد النبوي',
      sub: 'بث مباشر من المسجد النبوي — المدينة',
      type: 'hls',
      src: 'https://cdn-globecast.akamaized.net/live/eds/saudi_sunnah/hls_roku/saudi_sunnah-mp4a_145600_ara=3.m3u8'
    }
  ];
  var HLS_LIB = '/assets/hls.light.min.js';
  var cur = 0;

  var css = ''
    + '.radstrip{max-width:1147px;margin:8px auto 2px;padding:10px 13px;display:flex;align-items:center;flex-wrap:wrap;gap:12px;position:relative;'
    + 'background:linear-gradient(135deg,rgba(20,184,166,.15),rgba(14,165,233,.10) 55%,rgba(11,19,48,.9)),var(--panel);'
    + 'border:1px solid #1d3d55;border-radius:15px;box-shadow:inset 0 1px 0 rgba(255,255,255,.06),0 10px 26px -22px #000}'
    + '.radstrip .ricon{width:38px;height:38px;flex:none;border-radius:11px;display:grid;place-items:center;position:relative;overflow:hidden;'
    + 'background:linear-gradient(140deg,#0d9488,#0891b2 55%,#1d4ed8);box-shadow:0 6px 16px -10px #000,inset 0 1px 0 rgba(255,255,255,.28)}'
    + '.radstrip .ricon svg{width:22px;height:22px;position:relative;z-index:1}'
    + '.radstrip.playing .ricon:after{content:"";position:absolute;top:-30%;left:0;width:55%;height:160%;'
    + 'background:linear-gradient(90deg,transparent,rgba(255,255,255,.55),transparent);animation:rshine 4.5s ease-in-out infinite}'
    + '@keyframes rshine{0%{transform:skewX(-20deg) translateX(-70px)}100%{transform:skewX(-20deg) translateX(70px)}}'
    + '.radstrip .rtxt{flex:1;min-width:0;display:flex;flex-direction:column;gap:4px}'
    + '.radstrip .rtxt b{font-size:14.5px;color:#fff;line-height:1.3;font-weight:800;display:flex;align-items:center;gap:7px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}'
    + '.radstrip .rtxt small{font-size:11.5px;color:var(--mut);line-height:1.3;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}'
    + '.radstrip .rlive{display:none;flex:none;align-items:center;gap:6px;padding:1.5px 8px;border-radius:999px;font-size:10.5px;font-weight:800;'
    + 'color:#99f6e4;border:1px solid rgba(20,184,166,.45);background:rgba(20,184,166,.14)}'
    + '.radstrip.playing .rlive{display:inline-flex}'
    + '.radstrip .rwave{display:inline-flex;align-items:flex-end;gap:2px;height:9px}'
    + '.radstrip .rwave i{width:2.5px;border-radius:2px;background:#2dd4bf;animation:req 1s ease-in-out infinite}'
    + '.radstrip .rwave i:nth-child(1){height:5px;animation-delay:0s}'
    + '.radstrip .rwave i:nth-child(2){height:9px;animation-delay:.18s}'
    + '.radstrip .rwave i:nth-child(3){height:6px;animation-delay:.36s}'
    + '@keyframes req{0%,100%{transform:scaleY(.5)}50%{transform:scaleY(1)}}'
    + '.radstrip .rplay{flex:none;position:relative;width:46px;height:46px;border:0;padding:0;border-radius:50%;cursor:pointer;display:grid;place-items:center;color:#fff;outline:none;-webkit-tap-highlight-color:transparent;'
    + 'background:linear-gradient(140deg,#2dd4bf,#0ea5e9 58%,#2563eb);'
    + 'box-shadow:0 10px 24px -13px rgba(20,184,166,.95),inset 0 1px 0 rgba(255,255,255,.4),0 0 0 1px rgba(45,212,191,.35);'
    + 'transition:transform .16s ease,filter .18s ease}'
    + '.radstrip .rplay:hover{transform:scale(1.07);filter:brightness(1.08)}'
    + '.radstrip .rplay:active{transform:scale(.95)}'
    + '.radstrip .rplay:focus-visible{outline:2px solid #5eead4;outline-offset:3px;border-radius:50%}'
    + '.radstrip .rplay svg{width:19px;height:19px;display:block}'
    + '.radstrip .rplay:before{content:"";position:absolute;inset:-6px;border-radius:50%;border:1.5px solid rgba(45,212,191,.55);opacity:0;transition:opacity .3s}'
    + '.radstrip .rplay:after{content:"";position:absolute;inset:-3px;border-radius:50%;border:1px solid rgba(94,234,212,.22);pointer-events:none}'
    + '.radstrip .rplay:hover{box-shadow:0 12px 28px -13px rgba(20,184,166,1),inset 0 1px 0 rgba(255,255,255,.45),0 0 0 1px rgba(45,212,191,.5)}'
    + '.radstrip.playing .rplay:before{opacity:1;animation:rpulse 2.6s ease-out infinite}'
    + '@keyframes rpulse{0%{transform:scale(.86);opacity:.9}70%{transform:scale(1.22);opacity:0}100%{opacity:0}}'
    + '.radstrip.playing .rplay{background:linear-gradient(140deg,#14b8a6,#0d9488 60%,#0f766e);box-shadow:0 10px 26px -13px rgba(20,184,166,.95),inset 0 1px 0 rgba(255,255,255,.3),0 0 0 1px rgba(94,234,212,.45)}'
    + '.radstrip .rstations{flex:0 0 100%;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;margin-top:2px;max-width:100%}'
    + '.radstrip .rsta{font:inherit;font-size:11.5px;font-weight:800;line-height:1.25;padding:7px 4px;border-radius:10px;cursor:pointer;min-width:0;'
    + 'border:1px solid rgba(45,212,191,.26);background:rgba(255,255,255,.045);color:#b9cdf0;'
    + 'white-space:nowrap;overflow:hidden;text-overflow:ellipsis;outline:none;'
    + '-webkit-tap-highlight-color:transparent;-webkit-user-select:none;-moz-user-select:none;user-select:none;-webkit-touch-callout:none;'
    + 'transition:background .16s ease,color .16s ease,border-color .16s ease}'
    + '.radstrip .rsta[aria-selected=true]{background:linear-gradient(140deg,rgba(45,212,191,.30),rgba(14,165,233,.22));'
    + 'border-color:rgba(94,234,212,.62);color:#fff;box-shadow:inset 0 1px 0 rgba(255,255,255,.16)}'
    + '.radstrip .rsta:focus-visible{outline:2px solid #5eead4;outline-offset:2px}'
    + '@media(min-width:641px){.radstrip{justify-content:center;gap:14px;padding:11px 16px}.radstrip .rtxt{flex:0 1 auto}'
    + '.radstrip .rstations{max-width:520px;margin:2px auto 0}}'
    + '@media(max-width:640px){.radstrip{margin:8px auto 2px;padding:9px 10px 9px 15px;gap:9px;border-radius:14px}'
    + '.radstrip .ricon{width:34px;height:34px;border-radius:10px}.radstrip .ricon svg{width:19px;height:19px}'
    + '.radstrip .rtxt b{font-size:13.5px;gap:6px}.radstrip .rtxt small{font-size:10.8px}'
    + '.radstrip .rplay{width:42px;height:42px}.radstrip .rplay svg{width:17px;height:17px}'
    + '.radstrip .rsta{font-size:11px;padding:7px 2px}}'
    + '.radstrip .rerr{flex:0 0 100%;display:none;align-items:center;justify-content:center;gap:9px;margin-top:2px;'
    + 'font-size:12px;font-weight:700;color:#fca5a5}'
    + '.radstrip.failed .rerr{display:flex}'
    + '.radstrip .rretry{font:inherit;font-size:11.5px;font-weight:800;padding:6px 12px;border-radius:9px;cursor:pointer;'
    + 'color:#fff;border:1px solid rgba(94,234,212,.5);background:rgba(45,212,191,.18);'
    + '-webkit-tap-highlight-color:transparent;user-select:none;-webkit-touch-callout:none;outline:none}'
    + '.radstrip .rretry:hover{background:rgba(45,212,191,.28)}'
    + '.radstrip .rretry:focus-visible{outline:2px solid #5eead4;outline-offset:2px}'
    + '@media(prefers-reduced-motion:reduce){.radstrip .rwave i,.radstrip.playing .rplay:before,.radstrip.playing .ricon:after{animation:none}'
    + '.radstrip.playing .rplay:before{opacity:.5}}';

  var st = document.createElement('style');
  st.appendChild(document.createTextNode(css));
  document.head.appendChild(st);

  var sec = document.createElement('section');
  sec.className = 'radstrip';
  sec.id = 'radStrip';
  sec.setAttribute('aria-label', 'الإذاعة');
  sec.innerHTML =
    '<span class="ricon"><svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">'
    + '<rect x="3" y="8" width="18" height="12.5" rx="3"/><path d="M7 8 11.5 3.5"/>'
    + '<path d="M6.5 12h7"/><circle cx="8.2" cy="12" r="1.5" fill="#fff" stroke="none"/>'
    + '<path d="M6.5 15.6h5M6.5 17.8h5"/><circle cx="16.6" cy="15.4" r="2.2"/><path d="M16.6 15.4l1.5-1.2"/>'
    + '</svg></span>'
    + '<div class="rtxt"><b><span class="rname">إذاعة القرآن الكريم</span><span class="rlive"><span class="rwave"><i></i><i></i><i></i></span>مباشر</span></b>'
    + '<small class="rsub">بث مباشر من القاهرة</small></div>'
    + '<button class="rplay" type="button" id="radBtn" aria-pressed="false" aria-label="تشغيل البث" title="تشغيل البث">'
    + '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M9.4 6.2c0-.95 1.05-1.5 1.8-1l7.1 5.1c.6.45.6 1.4 0 1.85l-7.1 5.1c-.75.5-1.8-.05-1.8-1z"/></svg></button>'
    + '<div class="rstations" role="tablist" aria-label="المحطات">'
    + STATIONS.map(function (s, i) {
        return '<button class="rsta" type="button" role="tab" data-st="' + i + '" aria-selected="' + (i === 0 ? 'true' : 'false') + '">' + s.name + '</button>';
      }).join('')
    + '</div>'
    + '<div class="rerr" role="status" aria-live="polite"><span>البث مش متاح دلوقتي</span>'
    + '<button class="rretry" type="button">جرّب تاني</button></div>';

  var host = document.querySelector('.appstrip');
  var tools = document.querySelector('.toolsec');
  if (host && host.parentNode) host.parentNode.insertBefore(sec, host.nextSibling);
  else if (tools && tools.parentNode) tools.parentNode.insertBefore(sec, tools);
  else document.body.insertBefore(sec, document.body.firstChild);

  // المشغّل على <body> خارج أي حاجة الموقع بيعيد رسمها، فالانتقال بين الصفحات مايقطعوش
  var audio = document.getElementById('radAudio');
  if (!audio) {
    audio = document.createElement('audio');
    audio.id = 'radAudio';
    audio.preload = 'none';
    audio.setAttribute('playsinline', '');
    document.body.appendChild(audio);
  }
  var video = document.getElementById('radVideo');
  if (!video) {
    video = document.createElement('video');
    video.id = 'radVideo';
    video.preload = 'none';
    video.setAttribute('playsinline', '');
    video.style.cssText = 'position:fixed;left:0;top:0;width:1px;height:1px;opacity:0;pointer-events:none;z-index:-1';
    document.body.appendChild(video);
  }

  var btn = sec.querySelector('#radBtn');
  var icon = btn.querySelector('svg');
  var nameEl = sec.querySelector('.rname');
  var subEl = sec.querySelector('.rsub');
  var chips = [].slice.call(sec.querySelectorAll('.rsta'));

  var ART = [{ src: '/assets/2-appicon512.png', sizes: '512x512', type: 'image/png' }];

  function station() { return STATIONS[cur]; }
  function media() { return station().type === 'hls' ? video : audio; }

  function mediaMeta() {
    if (!('mediaSession' in navigator)) return;
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: station().name,
        artist: station().sub,
        album: 'موسوعة المعرفة',
        artwork: ART
      });
    } catch (e) {}
  }

  function mediaState(state) {
    if ('mediaSession' in navigator) {
      try { navigator.mediaSession.playbackState = state; } catch (e) {}
    }
  }

  function paint(playing) {
    sec.classList.toggle('playing', playing);
    btn.setAttribute('aria-pressed', playing ? 'true' : 'false');
    btn.setAttribute('aria-label', playing ? 'إيقاف البث' : 'تشغيل البث');
    btn.setAttribute('title', playing ? 'إيقاف البث' : 'تشغيل البث');
    icon.innerHTML = playing
      ? '<rect x="7" y="6" width="3.6" height="12" rx="1.1"/><rect x="13.4" y="6" width="3.6" height="12" rx="1.1"/>'
      : '<path d="M9.4 6.2c0-.95 1.05-1.5 1.8-1l7.1 5.1c.6.45.6 1.4 0 1.85l-7.1 5.1c-.75.5-1.8-.05-1.8-1z"/>';
    mediaState(playing ? 'playing' : 'paused');
  }

  function labels() {
    nameEl.textContent = station().name;
    subEl.textContent = station().sub;
    sec.setAttribute('aria-label', station().name);
    chips.forEach(function (c, i) { c.setAttribute('aria-selected', i === cur ? 'true' : 'false'); });
    mediaMeta();
  }

  function resetMedia() {
    try { audio.pause(); } catch (e) {}
    audio.removeAttribute('src');
    try { audio.load(); } catch (e) {}
    try { video.pause(); } catch (e) {}
    video.removeAttribute('src');
    try { video.load(); } catch (e) {}
  }

  var hls = null;
  var hlsBusy = false;

  var errRow = sec.querySelector('.rerr');
  var retryBtn = sec.querySelector('.rretry');
  var failTimer = null;

  function clearFailTimer() {
    if (failTimer) { clearTimeout(failTimer); failTimer = null; }
  }

  function showFail(on) {
    sec.classList.toggle('failed', !!on);
    if (errRow) errRow.setAttribute('aria-hidden', on ? 'false' : 'true');
  }

  function stop() {
    clearFailTimer();
    if (hls) { try { hls.destroy(); } catch (e) {} hls = null; }
    resetMedia();
    paint(false);
  }

  // فشل حقيقي في البث: نقفل ونظهر «البث مش متاح دلوقتي» — مفيش أي رجوع لنسخة الفيديو
  function fail() {
    stop();
    showFail(true);
  }

  function armFailTimer() {
    clearFailTimer();
    failTimer = setTimeout(function () {
      if (!sec.classList.contains('playing')) fail();
    }, 12000);
  }

  function startHls() {
    var url = station().src;
    // iOS/Safari بيشغّل HLS لوحده
    if (video.canPlayType('application/vnd.apple.mpegurl')) {
      video.src = url;
      var p0 = video.play();
      if (p0 && p0.catch) p0.catch(function () { fail(); });
      return;
    }
    if (window.Hls && window.Hls.isSupported()) { attachHls(url); return; }
    if (hlsBusy) return;
    hlsBusy = true;
    var s = document.createElement('script');
    s.src = HLS_LIB;
    s.onload = function () {
      hlsBusy = false;
      if (window.Hls && window.Hls.isSupported()) attachHls(station().src);
      else fail();
    };
    s.onerror = function () { hlsBusy = false; fail(); };
    document.head.appendChild(s);
  }

  function attachHls(url) {
    try {
      hls = new window.Hls({ enableWorker: true, lowLatencyMode: false, backBufferLength: 30 });
      hls.on(window.Hls.Events.MANIFEST_PARSED, function () {
        var p = video.play();
        if (p && p.catch) p.catch(function () {});
      });
      hls.on(window.Hls.Events.ERROR, function (e, data) {
        if (data && data.fatal) fail();
      });
      hls.loadSource(url);
      hls.attachMedia(video);
    } catch (err) { stop(); }
  }

  function startMp3(triedBackup) {
    var s = station();
    audio.src = triedBackup ? s.backup : s.src;
    var p = audio.play();
    if (p && p.catch) {
      p.then(function () { paint(true); }).catch(function () {
        if (!triedBackup && s.backup) startMp3(true);
        else fail();
      });
    } else {
      paint(true);
    }
  }

  function play() {
    showFail(false);
    resetMedia();
    armFailTimer();
    if (station().type === 'hls') startHls();
    else startMp3(false);
  }

  btn.addEventListener('click', function () {
    if (sec.classList.contains('playing')) stop();
    else play();
  });

  retryBtn.addEventListener('click', function () { play(); });

  chips.forEach(function (c) {
    c.addEventListener('click', function () {
      var i = parseInt(c.getAttribute('data-st'), 10) || 0;
      if (i === cur) return;
      var wasPlaying = sec.classList.contains('playing');
      cur = i;
      labels();
      if (wasPlaying) { stop(); play(); }
    });
  });

  [audio, video].forEach(function (m) {
    m.addEventListener('playing', function () { if (m === media()) { clearFailTimer(); showFail(false); paint(true); } });
    m.addEventListener('pause', function () { if (m === media()) paint(false); });
    m.addEventListener('error', function () { if (m === media()) fail(); });
  });

  if ('mediaSession' in navigator) {
    try {
      navigator.mediaSession.setActionHandler('play', function () { play(); });
      navigator.mediaSession.setActionHandler('pause', function () { stop(); });
      navigator.mediaSession.setActionHandler('stop', function () { stop(); });
    } catch (e) {}
  }

  labels();
  if (!audio.paused) paint(true);
})();
