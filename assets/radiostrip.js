/* شريط إذاعة القرآن الكريم في الصفحة الرئيسية — بيتحط تحت شريط تحميل التطبيق وفوق «أدوات» */
(function () {
  if (document.querySelector('.radstrip')) return;

  var PRIMARY = 'https://stream.radiojar.com/8s5u5tpdtwzuv';
  var BACKUP = 'https://stream.radiojar.com/0tpy1h0kxtzuv';

  var css = ''
    + '.radstrip{max-width:1147px;margin:8px auto 4px;padding:12px 14px;background:var(--panel);border:1px solid var(--line);border-radius:18px;display:flex;align-items:center;gap:14px;position:relative}'
    + '.radstrip .rchip{width:46px;height:46px;border-radius:13px;flex:none;position:relative;display:grid;place-items:center;background:linear-gradient(135deg,#0ea5e9,#4f46e5);overflow:hidden;isolation:isolate}'
    + '.radstrip .rchip svg{width:28px;height:28px;position:relative;z-index:1}'
    + '.radstrip .rchip:before{content:"";position:absolute;inset:0;border-radius:inherit;z-index:0;transform:scale(.92)}'
    + '.radstrip.playing .rchip:before{animation:rglow 3.2s ease-in-out infinite}'
    + '@keyframes rglow{0%,100%{transform:scale(.92);box-shadow:0 0 16px 3px rgba(14,165,233,.35)}50%{transform:scale(1.08);box-shadow:0 0 30px 9px rgba(20,184,166,.9)}}'
    + '.radstrip .rchip:after{content:"";position:absolute;top:-30%;left:0;width:44%;height:160%;z-index:0;opacity:0;transform:skewX(-20deg) translateX(-70px);background:linear-gradient(90deg,transparent,rgba(255,255,255,.34),transparent)}'
    + '.radstrip.playing .rchip:after{opacity:1;animation:rshine 4.5s ease-in-out infinite}'
    + '@keyframes rshine{0%{transform:skewX(-20deg) translateX(-70px)}100%{transform:skewX(-20deg) translateX(70px)}}'
    + '.radstrip .rtxt{flex:1;min-width:0}'
    + '.radstrip .rtxt b{display:block;font-size:16px;color:#fff;line-height:1.5}'
    + '.radstrip .rtxt small{display:block;font-size:13px;color:var(--mut);margin-top:2px;line-height:1.6}'
    + '.radstrip .rlive{display:none;align-items:center;gap:5px;margin-inline-start:8px;padding:2px 9px;border-radius:99px;font-size:11.5px;font-weight:700;color:#5eead4;border:1px solid rgba(20,184,166,.45);background:rgba(20,184,166,.12);vertical-align:middle}'
    + '.radstrip.playing .rlive{display:inline-flex}'
    + '.radstrip .rlive i{width:6px;height:6px;border-radius:50%;background:#2dd4bf;display:block}'
    + '.radstrip .rbtn{flex:none;display:inline-flex;align-items:center;gap:8px;padding:10px 16px;border-radius:13px;font:inherit;font-weight:800;font-size:14.5px;color:#fff;cursor:pointer;border:1px solid rgba(20,184,166,.55);background:rgba(20,184,166,.14);transition:background .18s,border-color .18s}'
    + '.radstrip .rbtn:hover{background:rgba(20,184,166,.24)}'
    + '.radstrip.playing .rbtn{border-color:rgba(20,184,166,.8);background:rgba(20,184,166,.2)}'
    + '.radstrip .rbtn svg{width:16px;height:16px;flex:none}'
    + '@media(max-width:640px){.radstrip{flex-wrap:wrap;padding:12px}.radstrip .rbtn{width:100%;justify-content:center;margin-top:2px}}'
    + '.radstrip.playing .rchip{box-shadow:0 0 18px 2px rgba(20,184,166,.35)}'
    + '@media(prefers-reduced-motion:reduce){.radstrip.playing .rchip:before,.radstrip.playing .rchip:after{animation:none}}'
    + '';

  var st = document.createElement('style');
  st.appendChild(document.createTextNode(css));
  document.head.appendChild(st);

  var sec = document.createElement('section');
  sec.className = 'radstrip';
  sec.id = 'radStrip';
  sec.setAttribute('aria-label', 'إذاعة القرآن الكريم');
  sec.innerHTML =
    '<span class="rchip"><svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">'
    + '<rect x="3" y="8" width="18" height="12.5" rx="3"/><path d="M7 8 11.5 3.5"/>'
    + '<path d="M6.5 12h7"/><circle cx="8.2" cy="12" r="1.5" fill="#fff" stroke="none"/>'
    + '<path d="M6.5 15.6h5M6.5 17.8h5"/><circle cx="16.6" cy="15.4" r="2.2"/><path d="M16.6 15.4l1.5-1.2"/>'
    + '</svg></span>'
    + '<div class="rtxt"><b>إذاعة القرآن الكريم<span class="rlive"><i></i>مباشر</span></b>'
    + '<small>بث مباشر من القاهرة</small></div>'
    + '<button class="rbtn" type="button" id="radBtn" aria-pressed="false">'
    + '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg><span>تشغيل</span></button>'
    + '<audio id="radAudio" preload="none"></audio>';

  var host = document.querySelector('.appstrip');
  var tools = document.querySelector('.toolsec');
  if (host && host.parentNode) host.parentNode.insertBefore(sec, host.nextSibling);
  else if (tools && tools.parentNode) tools.parentNode.insertBefore(sec, tools);
  else document.body.insertBefore(sec, document.body.firstChild);

  var audio = sec.querySelector('#radAudio');
  var btn = sec.querySelector('#radBtn');
  var label = btn.querySelector('span');
  var icon = btn.querySelector('svg');

  function paint(playing) {
    sec.classList.toggle('playing', playing);
    btn.setAttribute('aria-pressed', playing ? 'true' : 'false');
    label.textContent = playing ? 'إيقاف' : 'تشغيل';
    icon.innerHTML = playing
      ? '<rect x="7" y="6" width="3.6" height="12" rx="1"/><rect x="13.4" y="6" width="3.6" height="12" rx="1"/>'
      : '<path d="M8 5v14l11-7z"/>';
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
})();
