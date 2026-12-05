/* شريط تحميل التطبيق في الصفحة الرئيسية */
(function () {
  if (document.querySelector('.appstrip')) return;
  var css = ''
    + '.appstrip{max-width:1147px;margin:12px auto 4px;padding:14px 16px;background:var(--panel);border:1px solid var(--line);border-radius:18px;display:flex;align-items:center;gap:14px}'
    + '.appstrip .apic{width:46px;height:46px;border-radius:12px;flex:none;box-shadow:0 6px 18px -8px #000}'
    + '.appstrip .atxt{flex:1;min-width:0}'
    + '.appstrip .atxt b{display:block;font-size:16px;color:#fff;line-height:1.5}'
    + '.appstrip .atxt small{display:block;font-size:13px;color:var(--mut);margin-top:2px;line-height:1.6}'
    + '.appstrip .abtn{flex:none;display:inline-flex;align-items:center;gap:8px;padding:11px 18px;border-radius:13px;font-weight:800;font-size:15px;color:#fff;text-decoration:none;background:linear-gradient(135deg,#1d4ed8,#7c3aed);box-shadow:0 10px 24px -12px rgba(59,130,246,.9);transition:.2s}'
    + '.appstrip .abtn:hover{filter:brightness(1.08);transform:translateY(-1px)}'
    + '.appstrip .abtn svg{width:18px;height:18px;flex:none}'
    + '@media(max-width:640px){.appstrip{flex-wrap:wrap;padding:14px}.appstrip .abtn{width:100%;justify-content:center;margin-top:2px}}';
  var st = document.createElement('style');
  st.appendChild(document.createTextNode(css));
  document.head.appendChild(st);
  var sec = document.createElement('section');
  sec.className = 'appstrip';
  sec.setAttribute('aria-label', 'تطبيق أندرويد');
  sec.innerHTML = '<img class="apic" src="/assets/2-appicon512.png" alt="أيقونة تطبيق موسوعة المعرفة" width="46" height="46" loading="lazy">'
    + '<div class="atxt"><b>تطبيق موسوعة المعرفة لأندرويد</b>'
    + '<small>نفس المحتوى في تطبيق خفيف، بيشتغل من غير نت، وحجمه ١٣ ميجا</small></div>'
    + '<a class="abtn" href="/get/"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12"/><path d="m7 11 5 5 5-5"/><path d="M4 21h16"/></svg>حمّل التطبيق</a>';
  var tools = document.querySelector('.toolsec');
  var nav = document.querySelector('nav');
  if (tools && tools.parentNode) tools.parentNode.insertBefore(sec, tools);
  else if (nav && nav.parentNode) nav.parentNode.insertBefore(sec, nav.nextSibling);
  else document.body.insertBefore(sec, document.body.firstChild);
})();
