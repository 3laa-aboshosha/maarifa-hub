/* شريط تحميل التطبيق في الصفحة الرئيسية */
(function () {
  if (document.querySelector('.appstrip')) return;
  var APK = '/get/1-maarifa.apk';
  var VER = '٠.٨.٦';
  var DL = 'maarifa-0.8.6.apk';
  var SIZE = '٣٢٫٨ ميجا';
  var css = ''
    + '.appstrip{max-width:1147px;margin:14px auto 2px;padding:10px 13px;display:flex;align-items:center;gap:12px;'
    + 'background:linear-gradient(135deg,rgba(59,130,246,.16),rgba(124,58,237,.10) 55%,rgba(11,19,48,.9)),var(--panel);'
    + 'border:1px solid #24376a;border-radius:15px;box-shadow:inset 0 1px 0 rgba(255,255,255,.06),0 10px 26px -22px #000}'
    + '.appstrip .apic{width:38px;height:38px;border-radius:11px;flex:none;box-shadow:0 6px 16px -10px #000,0 0 0 1px rgba(255,255,255,.09)}'
    + '.appstrip .atxt{flex:1;min-width:0;display:flex;flex-direction:column;gap:4px}'
    + '.appstrip .atxt b{font-size:14.5px;color:#fff;line-height:1.3;font-weight:800;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}'
    + '.appstrip .ameta{display:flex;align-items:center;gap:7px;min-width:0;font-size:11.5px;color:var(--mut);line-height:1.3;white-space:nowrap;overflow:hidden}'
    + '.appstrip .aver{flex:none;display:inline-flex;align-items:center;gap:5px;color:#dbe9ff;background:rgba(59,130,246,.18);border:1px solid rgba(96,165,250,.3);border-radius:999px;padding:1.5px 8px;font-weight:700;font-size:11px}'
    + '.appstrip .aver i{width:5px;height:5px;border-radius:50%;background:#34d399;box-shadow:0 0 6px #34d399}'
    + '.appstrip .adot{flex:none;width:3px;height:3px;border-radius:50%;background:#3d5080}'
    + '.appstrip .abtn{flex:none;display:inline-flex;align-items:center;gap:6px;padding:9px 15px;border-radius:12px;font-weight:800;font-size:13.5px;color:#fff;text-decoration:none;outline:none;-webkit-tap-highlight-color:transparent;'
    + 'background:linear-gradient(135deg,#2563eb,#7c3aed);box-shadow:0 8px 20px -12px rgba(59,130,246,.95),inset 0 1px 0 rgba(255,255,255,.2);transition:.18s}'
    + '.appstrip .abtn:focus-visible{outline:2px solid #93c5fd;outline-offset:3px;border-radius:12px}'
    + '.appstrip .abtn svg{width:15px;height:15px;flex:none}'
    + '@media(min-width:641px){.appstrip{justify-content:center;gap:14px;padding:11px 16px}'
    + '.appstrip .atxt{flex:0 1 auto}.appstrip .ameta{font-size:12px}}'
    + '@media(max-width:640px){.appstrip{margin:12px auto 2px;padding:9px 10px 9px 15px;gap:9px;border-radius:14px}'
    + '.appstrip .apic{width:34px;height:34px;border-radius:10px}.appstrip .atxt b{font-size:13.5px}'
    + '.appstrip .ameta{font-size:10.8px;gap:6px}.appstrip .aver{font-size:10.5px;padding:1px 7px}'
    + '.appstrip .abtn{padding:8px 12px;font-size:13px;border-radius:11px}}'
    + '@media(max-width:345px){.appstrip .ameta .aopt{display:none}}';
  var st = document.createElement('style');
  st.appendChild(document.createTextNode(css));
  document.head.appendChild(st);
  var sec = document.createElement('section');
  sec.className = 'appstrip';
  sec.setAttribute('aria-label', 'تطبيق أندرويد');
  sec.innerHTML = '<img class="apic" src="/assets/2-appicon512.png" alt="أيقونة تطبيق موسوعة المعرفة" width="38" height="38" loading="lazy">'
    + '<div class="atxt"><b>تطبيق موسوعة المعرفة</b>'
    + '<span class="ameta"><span class="aver"><i></i>' + VER + '</span>'
    + '<span class="adot"></span><span>' + SIZE + '</span>'
    + '<span class="adot aopt"></span><span class="aopt">بدون نت</span></span></div>'
    + '<a class="abtn" href="' + APK + '" download="' + DL + '">'
    + '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12"/><path d="m7 11 5 5 5-5"/><path d="M4 21h16"/></svg>حمّل</a>';
  // اسم ملف التحميل يتبع رقم الإصدار اللي في المانيفست (اللي بيتولّد من الـAPK نفسه)
  try {
    fetch('/maarifa-latest.json', { cache: 'no-cache' }).then(function (r) { return r.json(); }).then(function (m) {
      if (!m || !m.versionName) return;
      var a = sec.querySelector('.abtn');
      if (a) a.setAttribute('download', 'maarifa-' + m.versionName + '.apk');
    }).catch(function () {});
  } catch (e) {}

  var tools = document.querySelector('.toolsec');
  var nav = document.querySelector('nav');
  if (tools && tools.parentNode) tools.parentNode.insertBefore(sec, tools);
  else if (nav && nav.parentNode) nav.parentNode.insertBefore(sec, nav.nextSibling);
  else document.body.insertBefore(sec, document.body.firstChild);
})();
