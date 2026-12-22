/* وضع «أكمل الآية» — يعمل في الصفحة المستقلة وفي صفحة الكويز */
window.initComplete = function(root){
  if(!root || root.dataset.ready==='1') return;
  var S=window.QURAN.s;

  root.innerHTML = ''
  + '<section class="card" data-part="setup">'
  +   '<label class="lbl" for="cmSurah">السورة</label>'
  +   '<select id="cmSurah"></select>'
  +   '<div class="row" style="margin-top:12px">'
  +     '<div><label class="lbl" for="cmFrom">من الآية</label><input id="cmFrom" type="number" min="1" value="1" inputmode="numeric"></div>'
  +     '<div><label class="lbl" for="cmTo">إلى الآية</label><input id="cmTo" type="number" min="1" value="3" inputmode="numeric"></div>'
  +   '</div>'
  +   '<div class="modes">'
  +     '<label class="mode on" data-mode="type"><input type="radio" name="cmmode" value="type" checked><span><b>أكتب ما أحفظه</b><small>تكتب بقية الآيات، ويقارنها الموقع بالنص ويبيّن الناقص والزيادة.</small></span></label>'
  +     '<label class="mode" data-mode="reveal"><input type="radio" name="cmmode" value="reveal"><span><b>أكمّل وأقارن بنفسي</b><small>تكمّل بصوتك، ثم تكشف النص وتقارنه بنفسك.</small></span></label>'
  +   '</div>'
  +   '<button class="btn" data-act="start">ابدأ</button>'
  + '</section>'
  + '<section class="card" data-part="ex" hidden>'
  +   '<div class="qref" data-el="qref"></div>'
  +   '<button class="btn ghost" data-act="chg" style="padding:6px 14px;font-size:13px;margin:0 0 12px">غيّر السورة أو النطاق</button>'
  +   '<div class="cue" data-el="cue"></div>'
  +   '<p class="hint" data-el="hint"></p>'
  +   '<div data-part="typebox">'
  +     '<label class="lbl" for="cmAns">اكتب بقية الآيات</label>'
  +     '<textarea id="cmAns" placeholder="اكتب من حيث توقفت…" spellcheck="false"></textarea>'
  +     '<div class="actions"><button class="btn" data-act="cmp">قارن بالنص</button><button class="btn ghost" data-act="show">أظهر النص</button></div>'
  +   '</div>'
  +   '<div data-part="revealbox" hidden><div class="actions"><button class="btn gold" data-act="rev">أظهر النص</button></div></div>'
  +   '<div data-part="result" hidden></div>'
  +   '<div class="actions" data-part="nextbar" hidden>'
  +     '<button class="btn ghost" data-act="again">حاول مرة أخرى</button>'
  +     '<button class="btn" data-act="next">النطاق التالي</button>'
  +   '</div>'
  + '</section>';

  var q=function(sel){return root.querySelector(sel)};
  var setup=q('[data-part=setup]'), ex=q('[data-part=ex]'),
      sel=q('#cmSurah'), fFrom=q('#cmFrom'), fTo=q('#cmTo'),
      cueEl=q('[data-el=cue]'), qrefEl=q('[data-el=qref]'), hintEl=q('[data-el=hint]'),
      ansEl=q('#cmAns'), resultEl=q('[data-part=result]'),
      typebox=q('[data-part=typebox]'), revealbox=q('[data-part=revealbox]'), nextbar=q('[data-part=nextbar]');
  var state={s:0,f:1,t:3,mode:'type',cue:0};

  function ar(n){return String(n).replace(/[0-9]/g,function(d){return '٠١٢٣٤٥٦٧٨٩'[d]})}
  var MARKS=/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640\u08D3-\u08FF]/g;
  function base(w){
    return w.replace(MARKS,'')
            .replace(/[\u0622\u0623\u0625\u0671]/g,'\u0627')
            .replace(/\u0624/g,'\u0648')
            .replace(/\u0626/g,'\u064A')
            .replace(/\u0649/g,'\u064A')
            .replace(/\u0629/g,'\u0647')
            .replace(/\u0621/g,'')
            .replace(/[^\u0621-\u064A]/g,'');
  }
  function skel(w){return base(w).replace(/[\u0627\u0648\u064A]/g,'')}
  function eq(a,b){return a===b || (a.length>1 && b.length>1 && skel(a)===skel(b))}
  function words(t){return t.split(/\s+/).filter(Boolean)}

  S.forEach(function(s,i){
    var o=document.createElement('option');
    o.value=i; o.textContent=ar(s.n)+' — '+s.name;
    sel.appendChild(o);
  });
  function surah(){return S[state.s]}
  function clampRange(){
    var n=surah().a.length;
    var f=Math.max(1,Math.min(parseInt(fFrom.value||'1',10)||1,n));
    var t=Math.max(f,Math.min(parseInt(fTo.value||'1',10)||f,n));
    fFrom.value=f; fTo.value=t; fFrom.max=n; fTo.max=n;
    state.f=f; state.t=t;
  }
  function fixField(el){
    var n=surah().a.length;
    var v=parseInt(el.value||'1',10)||1;
    el.value=Math.max(1,Math.min(v,n));
  }
  sel.addEventListener('change',function(){
    state.s=parseInt(sel.value,10)||0;
    var n=surah().a.length;
    fFrom.max=n; fTo.max=n; fFrom.value=1; fTo.value=Math.min(3,n);
    clampRange();
  });
  [fFrom,fTo].forEach(function(el){el.addEventListener('change',function(){fixField(el)})});
  Array.prototype.forEach.call(root.querySelectorAll('.mode'),function(m){
    m.addEventListener('click',function(){
      Array.prototype.forEach.call(root.querySelectorAll('.mode'),function(x){x.classList.remove('on')});
      m.classList.add('on');
      m.querySelector('input').checked=true;
      state.mode=m.getAttribute('data-mode');
    });
  });

  function rangeWords(){
    var out=[],s=surah();
    for(var a=state.f;a<=state.t;a++){
      words(s.a[a-1]).forEach(function(w){out.push({w:w,a:a})});
    }
    return out.filter(function(o){return base(o.w)!==''});
  }
  function renderRangeText(markMiss,loose){
    var s=surah(),html='';
    for(var a=state.f;a<=state.t;a++){
      var ws=words(s.a[a-1]);
      html+='<p class="verse"><span class="an">'+ar(a)+'</span>';
      ws.forEach(function(w,idx){
        var cls='';
        if(markMiss && markMiss[a] && markMiss[a][idx]) cls='miss';
        else if(loose && loose[a] && loose[a][idx]) cls='loose';
        html+= cls ? '<span class="'+cls+'">'+w+'</span> ' : w+' ';
      });
      html+='</p>';
    }
    return html;
  }

  function start(){
    state.s=parseInt(sel.value,10)||0;
    clampRange();
    var s=surah();
    var first=words(s.a[state.f-1]).filter(function(w){return base(w)!==''});
    var cueN=Math.min(3,Math.max(1,first.length-1));
    state.cue=cueN;
    cueEl.innerHTML=first.slice(0,cueN).join(' ')+' <span class="dots">…</span>';
    qrefEl.textContent='سورة '+s.name+' — من الآية '+ar(state.f)+' إلى الآية '+ar(state.t)+' ('+ar(state.t-state.f+1)+' آية)';
    hintEl.textContent = state.mode==='type'
      ? 'أكمل من عند الكلمات التي أمامك حتى الآية '+ar(state.t)+'.'
      : 'أكمل الآيات بصوتك، ثم أظهر النص وقارن.';
    setup.hidden=true; ex.hidden=false;
    resultEl.hidden=true; resultEl.innerHTML=''; nextbar.hidden=true;
    typebox.hidden = state.mode!=='type';
    revealbox.hidden = state.mode!=='reveal';
    ansEl.value=''; ansEl.disabled=false;
    q('[data-act=cmp]').disabled=false; q('[data-act=rev]').disabled=false;
    window.scrollTo(0,0);
  }

  function lcs(a,b){
    var n=a.length,m=b.length,i,j;
    var dp=[]; for(i=0;i<=n;i++){dp.push(new Uint16Array(m+1))}
    for(i=n-1;i>=0;i--)for(j=m-1;j>=0;j--){
      dp[i][j]= eq(a[i],b[j]) ? dp[i+1][j+1]+1 : Math.max(dp[i+1][j],dp[i][j+1]);
    }
    var ops=[],x=0,y=0;
    while(x<n&&y<m){
      if(eq(a[x],b[y])){ops.push(['=',x,y]);x++;y++}
      else if(dp[x+1][y]>=dp[x][y+1]){ops.push(['-',x,null]);x++}
      else {ops.push(['+',null,y]);y++}
    }
    while(x<n){ops.push(['-',x,null]);x++}
    while(y<m){ops.push(['+',null,y]);y++}
    return ops;
  }

  function compare(){
    var all=rangeWords().slice(state.cue);
    if(!all.length){
      resultEl.innerHTML='<div class="res">النطاق ده ما فيهوش كلمات كفاية للمقارنة. وسّع النطاق أو اختار سورة تانية.</div>';
      resultEl.hidden=false; return;
    }
    var typed=words(ansEl.value).filter(function(w){return base(w)!==''});
    if(!typed.length){ansEl.focus();return}
    var tn=typed.map(base);
    var BAS=['بسم','الله','الرحمن','الرحيم'];
    if(tn.length>=4 && tn.slice(0,4).join(' ')===BAS.join(' ')){typed=typed.slice(4);tn=tn.slice(4)}
    var e=all.map(function(o){return base(o.w)});
    var ops=lcs(e,tn);
    var miss={},loose={},extras=[],ok=0;
    ops.forEach(function(op){
      if(op[0]==='='){
        ok++;
        var idx=op[1],a=all[idx].a;
        if(base(all[idx].w)!==tn[op[2]]){
          var within=0; for(var k=idx-1;k>=0&&all[k].a===a;k--)within++;
          (loose[a]=loose[a]||{})[within]=true;
        }
      } else if(op[0]==='-'){
        var idx2=op[1],a2=all[idx2].a,within2=0;
        for(var k2=idx2-1;k2>=0&&all[k2].a===a2;k2--)within2++;
        (miss[a2]=miss[a2]||{})[within2]=true;
      } else {extras.push(typed[op[2]])}
    });
    var pct=Math.round(ok/all.length*100);
    var html='<div class="res">نتيجتك: <b>'+ar(pct)+'٪</b> من كلمات النطاق.</div>';
    html+='<div class="chips"><span class="stat">صح <b>'+ar(ok)+'</b></span><span class="stat">ناقص <b>'+ar(all.length-ok)+'</b></span><span class="stat">زيادة <b>'+ar(extras.length)+'</b></span></div>';
    if(extras.length){html+='<p class="hint" style="margin-top:10px">كلمات مش من النص: <span class="extra">'+extras.slice(0,12).join(' ')+'</span></p>'}
    html+='<p class="qref" style="margin-top:14px">النص الصح: الكلمات الناقصة معلّمة بلون، والكلمات اللي اتكتبت برسم مختلف مسطّرة.</p>';
    html+=renderRangeText(miss,loose);
    resultEl.innerHTML=html; resultEl.hidden=false;
    nextbar.hidden=false;
    q('[data-act=cmp]').disabled=true; ansEl.disabled=true;
  }

  function reveal(){
    resultEl.innerHTML='<p class="qref">النص:</p>'+renderRangeText(null,null)
      +'<div class="actions"><button class="btn" data-act="knew">عرفتها</button><button class="btn ghost" data-act="missed">لم أتذكرها</button></div>';
    resultEl.hidden=false;
    q('[data-act=rev]').disabled=true;
    q('[data-act=knew]').addEventListener('click',function(){finish('knew')});
    q('[data-act=missed]').addEventListener('click',function(){finish('missed')});
  }
  function finish(kind){
    var t=kind==='knew'?'<div class="res">سجّلناها: <b>عرفتها</b>.</div>':'<div class="res">سجّلناها: <b>تحتاج مراجعة</b>.</div>';
    resultEl.insertAdjacentHTML('afterbegin',t);
    Array.prototype.forEach.call(resultEl.querySelectorAll('.actions'),function(a){a.remove()});
    nextbar.hidden=false;
  }

  function nextRange(){
    var s=surah(),len=state.t-state.f+1;
    var f=state.t+1; if(f>s.a.length){f=1}
    var t=Math.min(s.a.length,f+len-1);
    fFrom.value=f; fTo.value=t; clampRange();
    start();
  }

  q('[data-act=start]').addEventListener('click',start);
  q('[data-act=cmp]').addEventListener('click',compare);
  q('[data-act=show]').addEventListener('click',reveal);
  q('[data-act=rev]').addEventListener('click',reveal);
  q('[data-act=again]').addEventListener('click',start);
  q('[data-act=next]').addEventListener('click',nextRange);
  q('[data-act=chg]').addEventListener('click',function(){ex.hidden=true;setup.hidden=false;window.scrollTo(0,0)});

  var idx=0; for(var i=0;i<S.length;i++){if(S[i].n===67){idx=i}}
  sel.value=idx; state.s=idx;
  var n=S[idx].a.length; fFrom.max=n; fTo.max=n; fFrom.value=1; fTo.value=3;
  clampRange();
  root.dataset.ready='1';
};
