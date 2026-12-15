/* شريط إذاعة القرآن الكريم في الصفحة الرئيسية — بيتحط تحت شريط تحميل التطبيق وفوق «أدوات» */
(function () {
  if (document.querySelector('.radstrip')) return;

  var PRIMARY = 'https://stream.radiojar.com/8s5u5tpdtwzuv';
  var BACKUP = 'https://stream.radiojar.com/0tpy1h0kxtzuv';

  var css = ''
    + '.radstrip{max-width:1147px;margin:8px auto 2px;padding:10px 13px;display:flex;align-items:center;gap:12px;position:relative;'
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
    + '@media(min-width:641px){.radstrip{justify-content:center;gap:14px;padding:11px 16px}.radstrip .rtxt{flex:0 1 auto}}'
    + '@media(max-width:640px){.radstrip{margin:8px auto 2px;padding:9px 10px 9px 15px;gap:9px;border-radius:14px}'
    + '.radstrip .ricon{width:34px;height:34px;border-radius:10px}.radstrip .ricon svg{width:19px;height:19px}'
    + '.radstrip .rtxt b{font-size:13.5px;gap:6px}.radstrip .rtxt small{font-size:10.8px}'
    + '.radstrip .rplay{width:42px;height:42px}.radstrip .rplay svg{width:17px;height:17px}}'
    + '@media(prefers-reduced-motion:reduce){.radstrip .rwave i,.radstrip.playing .rplay:before,.radstrip.playing .ricon:after{animation:none}'
    + '.radstrip.playing .rplay:before{opacity:.5}}';

  var st = document.createElement('style');
  st.appendChild(document.createTextNode(css));
  document.head.appendChild(st);

  var sec = document.createElement('section');
  sec.className = 'radstrip';
  sec.id = 'radStrip';
  sec.setAttribute('aria-label', 'إذاعة القرآن الكريم');
  sec.innerHTML =
    '<span class="ricon"><svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">'
    + '<rect x="3" y="8" width="18" height="12.5" rx="3"/><path d="M7 8 11.5 3.5"/>'
    + '<path d="M6.5 12h7"/><circle cx="8.2" cy="12" r="1.5" fill="#fff" stroke="none"/>'
    + '<path d="M6.5 15.6h5M6.5 17.8h5"/><circle cx="16.6" cy="15.4" r="2.2"/><path d="M16.6 15.4l1.5-1.2"/>'
    + '</svg></span>'
    + '<div class="rtxt"><b>إذاعة القرآن الكريم<span class="rlive"><span class="rwave"><i></i><i></i><i></i></span>مباشر</span></b>'
    + '<small>بث مباشر من القاهرة</small></div>'
    + '<button class="rplay" type="button" id="radBtn" aria-pressed="false" aria-label="تشغيل البث" title="تشغيل البث">'
    + '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M9.4 6.2c0-.95 1.05-1.5 1.8-1l7.1 5.1c.6.45.6 1.4 0 1.85l-7.1 5.1c-.75.5-1.8-.05-1.8-1z"/></svg></button>';

  var host = document.querySelector('.appstrip');
  var tools = document.querySelector('.toolsec');
  if (host && host.parentNode) host.parentNode.insertBefore(sec, host.nextSibling);
  else if (tools && tools.parentNode) tools.parentNode.insertBefore(sec, tools);
  else document.body.insertBefore(sec, document.body.firstChild);

  // The stream lives on <body>, outside anything the site re-renders, so
  // moving between pages and topics never restarts or cuts it.
  var audio = document.getElementById('radAudio');
  if (!audio) {
    audio = document.createElement('audio');
    audio.id = 'radAudio';
    audio.preload = 'none';
    audio.setAttribute('playsinline', '');
    document.body.appendChild(audio);
  }
  var btn = sec.querySelector('#radBtn');
  var icon = btn.querySelector('svg');

  var ART = [{ src: '/assets/2-appicon512.png', sizes: '512x512', type: 'image/png' }];

  function mediaMeta() {
    if (!('mediaSession' in navigator)) return;
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: 'إذاعة القرآن الكريم',
        artist: 'بث مباشر من القاهرة',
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

  function stop() {
    audio.pause();
    audio.removeAttribute('src');
    audio.load();
    paint(false);
  }

  function play(url, triedBackup) {
    audio.src = url;
    var p = audio.play();
    if (p && p.catch) {
      p.then(function () { paint(true); }).catch(function () {
        if (!triedBackup) play(BACKUP, true);
        else stop();
      });
    } else {
      paint(true);
    }
  }

  btn.addEventListener('click', function () {
    if (sec.classList.contains('playing')) stop();
    else play(PRIMARY, false);
  });
  audio.addEventListener('playing', function () { paint(true); });
  audio.addEventListener('pause', function () { paint(false); });
  audio.addEventListener('error', function () { if (sec.classList.contains('playing')) stop(); });

  if ('mediaSession' in navigator) {
    try {
      navigator.mediaSession.setActionHandler('play', function () { play(PRIMARY, false); });
      navigator.mediaSession.setActionHandler('pause', function () { stop(); });
      navigator.mediaSession.setActionHandler('stop', function () { stop(); });
    } catch (e) {}
  }

  // لو الصوت شغال من زيارة سابقة، الشريط يبان في حالته الصح
  if (!audio.paused) paint(true);
  mediaMeta();
})();
