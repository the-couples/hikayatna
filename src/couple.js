/* ---------- دعوة الشريك + معلوماتنا (قابلة للتعديل دائمًا) ---------- */
(function(){
const A=()=>window.__app;
const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
let cdoc=null,dismissed=false;
/* joined = a second member is in the couple (any key: older couples did not always use 'leen') */
const partnerJoined=()=>!!(cdoc&&cdoc.members&&Object.values(cdoc.members).filter(Boolean).length>=2);
const code=()=>(cdoc&&cdoc.code)||(A()&&A().COUPLE&&A().COUPLE.code)||'';
window.__hkPaired=()=>partnerJoined();
/* the code shows (home + settings) for as long as the partner has not joined the couple with their own account */
const needInvite=()=>!!(cdoc&&!partnerJoined()&&code());
const en=()=>document.documentElement.lang==='en';

const GET_URL='https://the-couples.github.io/hikayatna/get.html';
function inviteText(){
  const link=GET_URL+'?c='+encodeURIComponent(code())+(document.documentElement.lang!=='ar'?'&lang='+document.documentElement.lang:'');
  return 'انضمّ إليّ في حكايتنا 💞\nكود الدعوة: '+code()+'\nحمّل التطبيق من هنا: '+link;
}
async function copyCode(){
  try{await navigator.clipboard.writeText(code());A().toast('نُسخ الكود ✅')}
  catch(x){A().toast('الكود: '+code())}
}
async function shareCode(){
  const t=inviteText();
  try{if(navigator.share){await navigator.share({text:t});return}}catch(x){if(x&&x.name==='AbortError')return}
  try{await navigator.clipboard.writeText(t);A().toast('نُسخت رسالة الدعوة، الصقها لشريكك')}catch(x){A().toast('الكود: '+code())}
}
/* a code stops working when somebody leaves the space: then the card offers to make a new one instead of showing it */
let okCode='',badCode='',asking='',making=false;
async function checkCode(){
  const c=code();if(!needInvite()||!c||c===okCode||c===badCode||c===asking||!window.__invite)return;
  asking=c;try{if(await window.__invite.ok(c))okCode=c;else badCode=c}catch(x){}asking='';
  if(badCode===c)repaint();
}
async function newCode(){
  if(making)return;making=true;
  try{okCode=await window.__invite.fresh();if(cdoc)cdoc={...cdoc,code:okCode};repaint()}
  catch(x){A().toast('ما زبط، جرّب كمان مرة')}
  making=false;
}
function repaint(){homeCard();const c=document.querySelector('#inforow .invc');if(c&&needInvite())c.outerHTML=inviteCard(true)}
function inviteCard(compact){
  if(badCode&&code()===badCode)return '<div class="invc'+(compact?' cmp':'')+'"><div class="invt"><b>💌 في مكان لشريك بمساحتكم</b><span>الكود القديم بطل يشتغل. اعمل كود جديد لتدعي شريكك</span></div>'+
    '<div class="inva"><button type="button" class="btn pri" data-inv="new">اعمل كود جديد</button>'+(compact?'':'<button type="button" class="invx" data-inv="x" aria-label="لاحقًا">لاحقًا</button>')+'</div></div>';
  return '<div class="invc'+(compact?' cmp':'')+'"><div class="invt"><b>💌 شريكك لم ينضم بعد</b><span>أرسل له كود الدعوة ليدخل مساحتكما</span></div>'+
    '<div class="invcode" dir="ltr">'+esc(code())+'</div>'+
    '<div class="inva"><button type="button" class="btn pri" data-inv="share">شارك الدعوة</button><button type="button" class="btn" data-inv="copy">انسخ الكود</button>'+
    (compact?'':'<button type="button" class="invx" data-inv="x" aria-label="لاحقًا">لاحقًا</button>')+'</div></div>';
}

/* بطاقة على الصفحة الرئيسية بعد الدخول */
function homeCard(){
  const home=document.getElementById('v-home');if(!home)return;
  let el=document.getElementById('invhome');
  if(!needInvite()||dismissed){if(el)el.remove();return}
  if(!el){el=document.createElement('div');el.id='invhome';home.insertBefore(el,home.firstChild)}
  const h=inviteCard(false);if(el.innerHTML!==h)el.innerHTML=h;
}

/* داخل الإعدادات: دعوة + معلوماتنا */
function settingsRows(){
  const cust=document.getElementById('cust');if(!cust||document.getElementById('inforow'))return;
  const wrap=document.createElement('div');wrap.id='inforow';
  wrap.innerHTML=(needInvite()?inviteCard(true):'')+
    '<button type="button" class="btn" id="info-open" style="width:100%;margin-bottom:6px">👤 معلوماتنا (الأسماء والتواريخ)</button>';
  cust.parentNode.insertBefore(wrap,cust);
}

/* نافذة تعديل المعلومات */
function openInfo(){
  const a=A();if(!a)return;
  const c=a.COUPLE||{},st=a.settings||{},names=c.names||{},rel=c.relation||'engaged';
  const d={...(st.dates||{})};if(st.start&&!d[rel])d[rel]=st.start;
  const g=c.gender||{};
  const gsel=(id,v)=>'<select class="in" id="'+id+'" style="flex:none;width:auto"><option value="m"'+(v!=='f'?' selected':'')+'>ذكر</option><option value="f"'+(v==='f'?' selected':'')+'>أنثى</option></select>';
  const rels=[['dating','نتعارف / مرتبطان'],['engaged','مخطوبان'],['married','متزوجان']];
  a.open('<h2>معلوماتنا</h2><p class="small" style="margin-top:0">يمكنكما تعديلها في أي وقت.</p><form id="inf">'+
    '<label class="l">الاسم الأول</label><div style="display:flex;gap:8px"><input class="in" id="inf-n1" maxlength="20" required value="'+esc(names.hassan||'')+'">'+gsel('inf-g1',g.hassan)+'</div>'+
    '<label class="l">الاسم الثاني</label><div style="display:flex;gap:8px"><input class="in" id="inf-n2" maxlength="20" required value="'+esc(names.leen||'')+'">'+gsel('inf-g2',g.leen||'f')+'</div>'+
    '<label class="l">علاقتكما الآن</label><select class="in" id="inf-r">'+rels.map(o=>'<option value="'+o[0]+'"'+(rel===o[0]?' selected':'')+'>'+o[1]+'</option>').join('')+'</select>'+
    '<label class="l" id="inf-l-dating">تاريخ التعارف</label><input class="in" type="date" id="inf-d-dating" value="'+esc(d.dating||'')+'">'+
    '<label class="l" id="inf-l-engaged">تاريخ الخطبة</label><input class="in" type="date" id="inf-d-engaged" value="'+esc(d.engaged||'')+'">'+
    '<label class="l" id="inf-l-married">تاريخ الزواج</label><input class="in" type="date" id="inf-d-married" value="'+esc(d.married||'')+'">'+
    '<p class="small">يعتمد عدّاد الأيام على تاريخ علاقتكما الحالية.</p>'+
    '<div class="acts"><button class="btn pri" type="submit">احفظ</button></div></form>');
  const LB={dating:{dating:'تاريخ التعارف',engaged:'تاريخ الخطوبة المتوقّع (اختياري)',married:'تاريخ الزواج المتوقّع (اختياري)'},
    engaged:{dating:'تاريخ التعارف (اختياري)',engaged:'تاريخ الخطبة',married:'تاريخ الزواج المقرّر (اختياري)'},
    married:{dating:'تاريخ التعارف (اختياري)',engaged:'تاريخ الخطبة (اختياري)',married:'تاريخ الزواج'}};
  const relab=()=>{const r=document.getElementById('inf-r').value;['dating','engaged','married'].forEach(k=>{const l=document.getElementById('inf-l-'+k);if(l)l.textContent=LB[r][k]})};
  document.getElementById('inf-r').onchange=relab;relab();
  document.getElementById('inf').addEventListener('submit',async e=>{e.preventDefault();
    const $=id=>document.getElementById(id);
    const n1=$('inf-n1').value.trim(),n2=$('inf-n2').value.trim();if(!n1||!n2)return;
    const r=$('inf-r').value;
    const dates={dating:$('inf-d-dating').value||'',engaged:$('inf-d-engaged').value||'',married:$('inf-d-married').value||''};
    const nc={...(a.COUPLE||{}),names:{hassan:n1,leen:n2},gender:{hassan:$('inf-g1').value,leen:$('inf-g2').value},relation:r};delete nc.legacy;
    if(r!==rel){let x=Array.isArray(nc.sections)&&nc.sections.length?nc.sections.slice():['moments','album','fit','cal','us','games','house','wish','plans','stats'];if(r==='dating')x=x.filter(t=>t!=='house');else if(rel==='dating'&&!x.includes('house'))x.push('house');if(x.length)nc.sections=x}
    const ns={...(a.settings||{}),dates,start:dates[r]||''};
    a.close();
    await a.write(async()=>{await a.db.doc('meta/couple').set(nc);await a.db.doc('meta/settings').set(ns)},'حُفظت معلوماتكما ✅');
    try{window.__applyCouple&&window.__applyCouple(nc)}catch(x){}
  });
}

document.addEventListener('click',e=>{
  const b=e.target.closest('[data-inv]');
  if(b){const k=b.dataset.inv;if(k==='copy')copyCode();else if(k==='new')newCode();else if(k==='share')shareCode();else if(k==='x'){dismissed=true;homeCard()}return}
  if(e.target.closest('#info-open')){try{A().close()}catch(x){}setTimeout(openInfo,250)}
});
new MutationObserver(()=>{settingsRows();if(document.getElementById('v-home')&&!document.getElementById('invhome')&&needInvite()&&!dismissed)homeCard()}).observe(document.documentElement,{childList:true,subtree:true});

let unwatch=null,lastCid='';
function coupleTick(){
  const a=A();if(!a||!a.cid||!a.coupleWatch)return;
  if(cdoc&&document.getElementById('invhome')&&!needInvite())homeCard();
  if(a.cid!==lastCid){lastCid=a.cid;dismissed=false;if(unwatch)try{unwatch()}catch(x){}
    unwatch=a.coupleWatch(c=>{cdoc=c||null;homeCard();checkCode()});}
}
/* at startup check often, so the invite card is there when the page first appears (not a second later, pushing the
   page down); then every 1.5 s as before */
const coupleFast=setInterval(()=>{coupleTick();if(lastCid)clearInterval(coupleFast)},100);setTimeout(()=>clearInterval(coupleFast),15000);
setInterval(coupleTick,1500);
window.__openInfo=openInfo;
})();

/* ---------- الصور الشخصية: اضغط على الاسم أو الأيقونة أعلى المحادثة ---------- */
(function(){
const A=()=>window.__app;
let av={},unsub=null,base='';
const oth=w=>w==='hassan'?'leen':'hassan';
function paint(){
  const a=A();if(!a||!a.me)return;
  const el=document.getElementById('chav');if(!el)return;
  const src=av[oth(a.me)];
  if(src){el.style.backgroundImage='url("'+src+'")';el.classList.add('hasimg')}
  else{el.style.backgroundImage='';el.classList.remove('hasimg')}
  const sh=document.getElementById('avsh');if(sh)fill(sh);
  try{window.__avRender&&window.__avRender()}catch(x){}
}
function watch(){
  const a=A();if(!a||!a.db||!a.cid)return;
  if(base===a.cid&&unsub)return;
  try{unsub&&unsub()}catch(x){}
  base=a.cid;av={};
  unsub=a.db.doc('meta/avatars').onSnapshot(s=>{av=(s.exists&&s.data())||{};paint()},()=>{});
}
setInterval(watch,1500);
function circle(w,big){
  const a=A(),src=av[w],nm=(a.WHO&&a.WHO[w])||'?';
  return '<div class="avc'+(big?' big':'')+'" data-w="'+w+'"'+(src?' style="background-image:url(&quot;'+src+'&quot;)"':'')+'>'+(src?'':String(nm).charAt(0))+'</div>';
}
function fill(sh){
  const a=A(),me=a.me,o=oth(me);
  sh.innerHTML='<div class="avrow"><div class="avp">'+circle(me,1)+'<b>'+((a.WHO&&a.WHO[me])||'')+' (أنت)</b>'+
   '<div class="ava"><button type="button" class="btn pri" data-av="pick">'+(av[me]?'غيّر صورتي':'أضف صورتي')+'</button>'+
   (av[me]?'<button type="button" class="btn" data-av="del">احذف الصورة</button>':'')+'</div></div>'+
   '<div class="avp">'+circle(o,1)+'<b>'+((a.WHO&&a.WHO[o])||'')+'</b>'+(av[o]?'':'<span class="small">'+((a.G&&a.G[o]==='f')?'لم تضف صورة بعد':'لم يضف صورة بعد')+'</span>')+'</div></div>'+
   '<input type="file" id="avf" accept="image/*" hidden>';
}
function openAv(){
  const a=A();if(!a||!a.me)return;
  a.open('<h2>الصور الشخصية</h2><p class="small" style="margin-top:0">اختر صورة لك، وستظهر لشريكك في المحادثة.</p><div id="avsh"></div>');
  const sh=document.getElementById('avsh');if(sh)fill(sh);
}
function shrink(file){
  return new Promise((res,rej)=>{
    const u=URL.createObjectURL(file),im=new Image();
    im.onload=()=>{const S=320,c=document.createElement('canvas');c.width=c.height=S;
      const s=Math.min(im.naturalWidth,im.naturalHeight),x=(im.naturalWidth-s)/2,y=(im.naturalHeight-s)/2;
      const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,S,S);g.drawImage(im,x,y,s,s,0,0,S,S);
      URL.revokeObjectURL(u);res(c.toDataURL('image/jpeg',.82))};
    im.onerror=()=>{URL.revokeObjectURL(u);rej(new Error('img'))};
    im.src=u;
  });
}
async function save(patch){
  const a=A();const n=Object.assign({},av,patch);Object.keys(n).forEach(k=>{if(!n[k])delete n[k]});
  await a.db.doc('meta/avatars').set(n);
}
window.__hkAv={get:w=>av[w]||'',set:(w,d)=>save({[w]:d}),shrink};
/* تكبير الصورة الشخصية: بتكبر من مكانها لنص الشاشة، وكبسة تانية بترجعها لمكانها */
function zoomAv(from,src){
  if(!src||document.querySelector('.avz'))return;
  const r=from.getBoundingClientRect(),W=innerWidth,H=innerHeight,S=Math.min(W*.86,H*.62,460);
  const ov=document.createElement('div');ov.className='avz';
  const im=document.createElement('img');im.alt='';im.src=src;im.draggable=false;
  im.style.cssText='width:'+S+'px;height:'+S+'px;left:'+(W-S)/2+'px;top:'+(H-S)/2+'px';
  const k=r.width/S,dx=r.left+r.width/2-W/2,dy=r.top+r.height/2-H/2;
  const fromT='translate('+dx+'px,'+dy+'px) scale('+k+')';
  im.style.transform=fromT;ov.appendChild(im);document.body.appendChild(ov);
  requestAnimationFrame(()=>requestAnimationFrame(()=>{ov.classList.add('on');im.style.transform='none'}));
  let done=false;const close=()=>{if(done)return;done=true;ov.classList.remove('on');im.style.transform=fromT;setTimeout(()=>ov.remove(),320)};
  ov.addEventListener('click',e=>{e.stopPropagation();close()});
}
window.__hkZoomAv=zoomAv;
document.addEventListener('click',e=>{
  const cv=e.target.closest('#chav');
  if(cv){const a=A(),src=a&&a.me&&av[oth(a.me)];if(src){zoomAv(cv,src);return}openAv();return}
  if(e.target.closest('.chtop .nm')){openAv();return}
  const ac=e.target.closest('#avsh .avc');
  if(ac){const a=A(),w=ac.dataset.w,src=w&&av[w];if(src)zoomAv(ac,src);else if(w===a.me){const f=document.getElementById('avf');if(f){f.value='';f.click()}}return}
  const b=e.target.closest('#avsh [data-av]');if(!b)return;
  const a=A();
  if(b.dataset.av==='pick'){const f=document.getElementById('avf');if(f){f.value='';f.click()}}
  if(b.dataset.av==='del'){save({[a.me]:null}).then(()=>a.toast('حُذفت صورتك')).catch(()=>a.toast('لم ينجح الحذف، حاول مرة أخرى'))}
});
document.addEventListener('change',async e=>{
  if(!e.target||e.target.id!=='avf')return;
  const f=e.target.files&&e.target.files[0];if(!f)return;
  const a=A();
  try{const d=await shrink(f);await save({[a.me]:d});a.toast('حُفظت صورتك ✅')}
  catch(x){a.toast('لم نتمكن من قراءة الصورة، جرّب صورة أخرى')}
});
})();

/* ---------- performance: pause the animated sky whenever it is not visible ---------- */
(function(){
  let heroVis=true;
  const upd=()=>{const off=document.hidden||!heroVis||document.body.classList.contains('chat-open');document.documentElement.classList.toggle('skyoff',off)};
  const start=()=>{const h=document.getElementById('hero')||document.getElementById('sky');if(!h)return setTimeout(start,500);
    try{new IntersectionObserver(es=>{heroVis=es[0].isIntersecting;upd()}).observe(h)}catch(x){}
    try{new MutationObserver(upd).observe(document.body,{attributes:true,attributeFilter:['class']})}catch(x){}
    document.addEventListener('visibilitychange',upd);upd()};
  start();
})();

/* ---------- كل شريك يعدّل معلوماته الشخصية فقط (الاسم والجنس) ---------- */
(function(){
const A=()=>window.__app;
const T={ar:{me:'اسمك',pt:'اسم شريكك',ptf:'اسم شريكتك',lock:'يعدّله شريكك من حسابه',lockf:'تعدّله شريكتك من حسابها'},
 en:{me:'Your name',pt:'Your partner’s name',ptf:'Your partner’s name',lock:'Your partner edits this from their account',lockf:'Your partner edits this from their account'},
 tr:{me:'Adın',pt:'Partnerinin adı',ptf:'Partnerinin adı',lock:'Bunu partnerin kendi hesabından düzenler',lockf:'Bunu partnerin kendi hesabından düzenler'}}[(document.documentElement.lang||'ar').slice(0,2)]||null;
function lockPair(n1,g1,n2,g2){
  const a=A();if(!a||!a.me)return;const n=document.getElementById(n1);if(!n||n.dataset.lk)return;
  const mine=a.me==='hassan'?[n1,g1]:[n2,g2],other=a.me==='hassan'?[n2,g2]:[n1,g1];
  const t=T||{me:'',pt:'',lock:''};const fem=(a.G&&a.G[a.me==='hassan'?'leen':'hassan'])==='f';
  [n1,n2].forEach(id=>{const e=document.getElementById(id);if(e)e.dataset.lk=1});
  const lab=id=>{const e=document.getElementById(id);const row=e&&e.parentElement;const l=row&&row.previousElementSibling;return l&&l.classList.contains('l')?l:null};
  const lm=lab(mine[0]),lo=lab(other[0]);if(lm&&t.me)lm.textContent=t.me;if(lo&&t.pt)lo.textContent=fem?t.ptf:t.pt;
  other.forEach(id=>{const e=document.getElementById(id);if(e){e.disabled=true;e.setAttribute('aria-readonly','true');e.style.opacity='.6'}});
  const oe=document.getElementById(other[0]);if(oe&&t.lock){const p=document.createElement('p');p.className='small';p.style.margin='4px 2px 0';p.textContent=fem?t.lockf:t.lock;oe.parentElement.insertAdjacentElement('afterend',p)}

}
new MutationObserver(()=>{lockPair('inf-n1','inf-g1','inf-n2','inf-g2');lockPair('c-n1','c-g1','c-n2','c-g2')}).observe(document.documentElement,{childList:true,subtree:true});
})();

/* chat: editing a message is only allowed for 30 minutes after it was sent */
window.__editExpired=function(){var l=(document.documentElement.lang||'ar').slice(0,2);return l==='en'?'Messages can only be edited within 30 minutes of sending':l==='tr'?'Mesajlar yalnızca gönderildikten sonraki 30 dakika içinde düzenlenebilir':'لا يمكن تعديل الرسالة بعد مرور نصف ساعة على إرسالها'};

/* ---------- السلامة (Apple 1.2): فلتر الكلام المسيء، الإبلاغ، حظر الشريك ---------- */
(function(){
const L=()=>{const l=(document.documentElement.lang||'ar').slice(0,2);return l==='en'||l==='tr'?l:'ar'};
const TX={
 ar:{report:'🚩 بلّغ',rtitle:'الإبلاغ عن هذه الرسالة',rsub:'سنخفي الرسالة عندك فورًا، وسيراجع فريقنا البلاغ خلال 24 ساعة ويحذف المحتوى المخالف ويوقف الحساب المسيء.',
     r1:'محتوى مسيء أو مهين',r2:'تحرّش أو تهديد',r3:'محتوى جنسي أو غير لائق',r4:'سبب آخر',cancel:'إلغاء',sent:'وصلنا بلاغك ✓ أخفينا الرسالة عندك، وسنراجعه خلال 24 ساعة',fail:'تعذّر إرسال البلاغ، حاول مرة أخرى',
     block:'🚫 حظر شريكي',unblock:'✅ إلغاء حظر شريكي',btitle:'حظر شريكك؟',bsub:'ستختفي كل رسائل شريكك ومحتواه من محادثتك فورًا، وسيصلنا بلاغ نراجعه خلال 24 ساعة. يمكنك إلغاء الحظر من الإعدادات في أي وقت.',bok:'احظر',bdone:'تم الحظر ✓ أُخفيت رسائله عندك وأُبلغ فريقنا',ubdone:'تم إلغاء الحظر',blockedNote:'🚫 لقد حظرت شريكك، ورسائله مخفية عندك. يمكنك إلغاء الحظر من الإعدادات.',unhide:'👁️ إظهار الرسائل التي أبلغت عنها',unhidden:'أُعيدت الرسائل المخفية ✓'},
 en:{report:'🚩 Report',rtitle:'Report this message',rsub:'We’ll hide the message for you right away. Our team reviews every report within 24 hours, removes violating content and removes the abusive user.',
     r1:'Abusive or offensive',r2:'Harassment or threats',r3:'Sexual or inappropriate',r4:'Something else',cancel:'Cancel',sent:'Report received ✓ The message is hidden for you and we’ll review it within 24 hours',fail:'Couldn’t send the report, please try again',
     block:'🚫 Block my partner',unblock:'✅ Unblock my partner',btitle:'Block your partner?',bsub:'All of your partner’s messages and content will disappear from your chat right away, and we’ll be notified to review within 24 hours. You can unblock anytime in Settings.',bok:'Block',bdone:'Blocked ✓ Their messages are hidden and our team has been notified',ubdone:'Unblocked',blockedNote:'🚫 You blocked your partner — their messages are hidden. Unblock anytime in Settings.',unhide:'👁️ Show messages I reported',unhidden:'Hidden messages are back ✓'},
 tr:{report:'🚩 Bildir',rtitle:'Bu mesajı bildir',rsub:'Mesajı senin için hemen gizleyeceğiz. Ekibimiz her bildirimi 24 saat içinde inceler, kurallara aykırı içeriği kaldırır ve kötüye kullanan hesabı kapatır.',
     r1:'Kötü veya saldırgan',r2:'Taciz veya tehdit',r3:'Cinsel veya uygunsuz',r4:'Başka bir neden',cancel:'Vazgeç',sent:'Bildirim alındı ✓ Mesaj senin için gizlendi, 24 saat içinde inceleyeceğiz',fail:'Bildirim gönderilemedi, tekrar dene',
     block:'🚫 Partnerimi engelle',unblock:'✅ Partnerimin engelini kaldır',btitle:'Partnerini engelle?',bsub:'Partnerinin tüm mesajları ve içerikleri sohbetinden hemen kaybolur ve 24 saat içinde incelemek üzere bilgilendiriliriz. Engeli Ayarlar’dan istediğin zaman kaldırabilirsin.',bok:'Engelle',bdone:'Engellendi ✓ Mesajları gizlendi ve ekibimiz bilgilendirildi',ubdone:'Engel kaldırıldı',blockedNote:'🚫 Partnerini engelledin — mesajları gizli. Engeli Ayarlar’dan kaldırabilirsin.',unhide:'👁️ Bildirdiğim mesajları göster',unhidden:'Gizlenen mesajlar geri geldi ✓'}};
const T=k=>(TX[L()]||TX.ar)[k];
window.__hkT=T;
const A=()=>window.__app;
const cid=()=>{try{return A().cid||''}catch(x){return ''}};
const K=n=>'hk-'+n+'-'+cid();
const getSet=n=>{try{return new Set(JSON.parse(localStorage.getItem(K(n))||'[]'))}catch(x){return new Set()}};
const putSet=(n,s)=>{try{localStorage.setItem(K(n),JSON.stringify([...s].slice(-500)))}catch(x){}};
const isBlocked=()=>{try{return localStorage.getItem(K('blocked'))==='1'}catch(x){return false}};window.__hkBlocked=isBlocked;
let hidden=null,hidCid='';
window.__hkHide=m=>{const c=cid();if(hidCid!==c){hidCid=c;hidden=getSet('hidden')}
 if(m&&m.id&&hidden.has(m.id))return true;
 try{if(isBlocked()&&m&&m.by&&m.by!==A().me)return true}catch(x){}
 return false};

/* فلتر الكلام المسيء: بيستبدل الكلمات البذيئة بنجوم قبل العرض (عربي/إنجليزي/تركي) */
const BAD=['fuck','fucking','motherfucker','shit','bitch','bastard','cunt','dick','pussy','whore','slut','asshole','nigger','faggot','retard',
 'orospu','piç','siktir','amına','amk','yarrak','göt','kahpe','sürtük','pezevenk','ibne',
 'شرموط','شرموطة','شرموطه','قحبة','قحبه','منيوك','منيك','كس','كسمك','كس امك','زب','زبي','عرص','معرص','خول','لبوة','ابن الحرام','ابن الكلب','يلعن','انيك','نيك','طيز','متناك','شرمطة'];
const norm=s=>Array.from(s,c=>{const l=c.toLowerCase();return l.length===c.length?l:c}).join('').replace(/[أإآ]/g,'ا').replace(/ة/g,'ه');
const BADN=BAD.map(norm).sort((a,b)=>b.length-a.length);
const esc=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
const RE=new RegExp('(^|[^\\p{L}])('+BADN.map(esc).join('|')+')(?=$|[^\\p{L}])','giu');
window.__hkClean=t=>{if(!t||typeof t!=='string')return t;
 const n=norm(t);if(n.length!==t.length)return t; // لو تغيّر الطول (نادر) منرجّع النص كما هو
 let out='',last=0;RE.lastIndex=0;let mm;
 while((mm=RE.exec(n))){const s=mm.index+mm[1].length,e=s+mm[2].length;out+=t.slice(last,s)+'✱'.repeat([...t.slice(s,e)].length);last=e}
 return last?out+t.slice(last):t};

/* الكتابة لمجموعة البلاغات (خارج مساحة الزوجين، ما بيشوفها الشريك) */
async function sendReport(d){const u=window.__fb&&window.__fb.auth&&window.__fb.auth.currentUser;
 const doc={...d,cid:cid(),by:u?u.uid:'',byEmail:u&&u.email||'',lang:L(),t:Date.now(),status:'open'};
 if(window.__rootCol)return window.__rootCol('reports').add(doc);throw new Error('no db')}

function sheet(html,bind){A().open('<div class="hksafe">'+html+'</div>');setTimeout(()=>{const r=document.querySelector('.hksafe');if(r)bind(r)},30)}
window.__hkReport=m=>{if(!m)return;
 sheet('<h2>'+T('rtitle')+'</h2><p class="small">'+T('rsub')+'</p>'+['r1','r2','r3','r4'].map(k=>'<button type="button" class="btn ghost hkr" data-k="'+k+'">'+T(k)+'</button>').join('')+'<button type="button" class="btn ghost hkc">'+T('cancel')+'</button>',r=>{
  r.querySelector('.hkc').onclick=()=>A().close();
  r.querySelectorAll('.hkr').forEach(b=>b.onclick=async()=>{A().close();
   const s=getSet('hidden');s.add(m.id);putSet('hidden',s);hidden=s;try{window.__hkRender&&window.__hkRender()}catch(x){}
   try{await sendReport({type:'message',reason:b.dataset.k,msgId:m.id,author:m.by||'',text:(m.text||'').slice(0,500),hasImg:!!m.img,hasAudio:!!m.aud});A().toast(T('sent'))}catch(x){console.warn('report',x);A().toast(T('fail'))}})})};

function setBlocked(on){try{on?localStorage.setItem(K('blocked'),'1'):localStorage.removeItem(K('blocked'))}catch(x){}
 try{const u=window.__fb.auth.currentUser;if(u&&window.__rootDoc)window.__rootDoc('users/'+u.uid).update({['blocked.'+cid()]:on?Date.now():0}).catch(()=>{})}catch(x){}
 /* blocking also stops the partner's notifications and calls: our notification address is removed (their app then has
    nowhere to send them) and is not saved again until we unblock */
 try{const a=A();if(a&&a.db&&a.me){if(on)a.db.doc('push/'+a.me).delete().catch(()=>{});else{window.__hkPushHeal&&window.__hkPushHeal(1);window.__hkPushRefresh&&window.__hkPushRefresh()}}}catch(x){}
 try{window.__hkRender&&window.__hkRender()}catch(x){};note()}
function askBlock(){sheet('<h2>'+T('btitle')+'</h2><p class="small">'+T('bsub')+'</p><button type="button" class="btn pri hkb">'+T('bok')+'</button><button type="button" class="btn ghost hkc">'+T('cancel')+'</button>',r=>{
 r.querySelector('.hkc').onclick=()=>A().close();
 r.querySelector('.hkb').onclick=async()=>{A().close();setBlocked(true);
  try{let o='';const M=A().COUPLE&&A().COUPLE.members||{};o=Object.values(M).find(x=>x&&x!==(window.__fb.auth.currentUser||{}).uid)||'';await sendReport({type:'block',author:o})}catch(x){console.warn('block report',x)}
  A().toast(T('bdone'))}})}

/* زر الحظر بالإعدادات (جنب "احذف حسابي") */
function addRow(){const del=document.getElementById('delacc');if(!del||document.getElementById('hkblock'))return;
 const b=document.createElement('button');b.id='hkblock';b.type='button';b.className=del.className||'btn ghost';
 const on=isBlocked();b.textContent=on?T('unblock'):T('block');
 b.onclick=()=>{if(isBlocked()){setBlocked(false);b.textContent=T('block');A().toast(T('ubdone'))}else{try{A().close()}catch(x){}setTimeout(askBlock,320)}};
 del.parentNode.insertBefore(b,del);
 if(getSet('hidden').size&&!document.getElementById('hkunhide')){const u=document.createElement('button');u.id='hkunhide';u.type='button';u.className=b.className;u.textContent=T('unhide');
  u.onclick=()=>{putSet('hidden',new Set());hidden=new Set();try{window.__hkRender&&window.__hkRender()}catch(x){}u.remove();A().toast(T('unhidden'))};
  del.parentNode.insertBefore(u,del)}}
new MutationObserver(addRow).observe(document.documentElement,{childList:true,subtree:true});

/* شريط صغير بالمحادثة لما يكون الشريك محظور */
function note(){const l=document.getElementById('chlist');if(!l)return;let n=document.getElementById('hkbnote');
 if(isBlocked()){if(!n){n=document.createElement('div');n.id='hkbnote';n.className='hkbnote';l.parentNode.insertBefore(n,l)}const t=T('blockedNote');if(n.textContent!==t)n.textContent=t}else if(n)n.remove()}
setInterval(note,1500);
})();

/* ---------- حاوية التمرير (بالتطبيق بس): الصفحة بتتمرر جوّا عنصر، مش المستند كله.
   هيك الارتداد المطّاطي تبع iOS بيشتغل لحاله (أصلي، ١٢٠ هرتز) فوق وتحت،
   والشريط السفلي بيضل ثابت 100% لأنه برّا الحاوية. ---------- */
(function(){
const R=document.documentElement;
if(!window.__NATIVE)return;
const hero=document.getElementById('hero'),bn=document.getElementById('bnav');
if(!hero||!bn||document.getElementById('hkscr'))return;
const S=document.createElement('div');S.id='hkscr';
hero.parentNode.insertBefore(S,hero);
let n=S.nextSibling;const move=[];
while(n&&n!==bn){const nx=n.nextSibling;
 if(n.nodeType!==1||!/^(fixed|absolute)$/.test(getComputedStyle(n).position))move.push(n);
 n=nx}
move.forEach(x=>S.appendChild(x));
R.classList.add('hkscr');
window.__hkScroller=S;
/* كل الكود القديم يلي بيستعمل window.scrollY / scrollTo / حدث scroll بيشتغل متل ما هو */
const get=()=>S.scrollTop;
try{Object.defineProperty(window,'scrollY',{configurable:true,get});Object.defineProperty(window,'pageYOffset',{configurable:true,get})}catch(e){}
const to=function(a,b){if(a&&typeof a==='object')S.scrollTo(a);else S.scrollTo(a||0,b||0)};
if(!window.__hkDocTo)window.__hkDocTo=window.scrollTo.bind(window);window.scrollTo=to;window.scroll=to;
window.scrollBy=function(a,b){if(a&&typeof a==='object')S.scrollBy(a);else S.scrollBy(a||0,b||0)};
S.addEventListener('scroll',()=>window.dispatchEvent(new Event('scroll')),{passive:true});
/* خلفية ناعمة ورا ساعة وبطارية الآيفون: بتبيّن بس لما ننزل بالصفحة، هيك النص ما بيختلط مع شريط الحالة.
   أثناء التمرير منغيّر الشفافية بس (opacity) وبـ rAF */
const sb=document.createElement('div');sb.id='hksb';document.body.appendChild(sb);
let sbOn=false,sbQ=false;
S.addEventListener('scroll',()=>{if(sbQ)return;sbQ=true;requestAnimationFrame(()=>{sbQ=false;const on=S.scrollTop>40;if(on!==sbOn){sbOn=on;sb.style.opacity=on?'1':'0'}})},{passive:true});
})();

/* ---------- الارتداد المطّاطي:
   الصفحة: الارتداد الأصلي تبع iOS (مفعّل من MainViewController.swift) لأنه أنعم شي ممكن، ونحن بس منكبّر خلفية الهيدر ورا الفراغ.
   المحادثة: سحب مطّاطي بالجافاسكربت على قائمة الرسائل بس (مش على كل الصفحة) مع ارتداد للزخم ---------- */
(function(){
if(!('ontouchstart' in window))return;
const R=document.documentElement;
const SPRING='transform .5s cubic-bezier(.22,1,.36,1)';
const rubber=(x,D)=>(1-1/(x*0.55/D+1))*D;
const hero=()=>document.getElementById('hero');

/* 1) الصفحة: طبقة ثابتة ورا الهيدر بتبيّن بس بالارتداد لفوق، وبتكبر حسب قوة السحب */
let U=null,uh=1,uOn=false,uRaf=0;const UB=60;/* الطبقة الممدودة بتخلص 60px فوق آخر الهيدر: الهيدر الأصلي بيغطي آخر 90px، فبيضل هامش 30px لفوق ولتحت لتأخير iOS */
function syncU(){const h=hero();if(!h)return null;
 if(!U){U=document.createElement('div');U.id='hkunder';U.setAttribute('aria-hidden','true');document.body.insertBefore(U,document.body.firstChild)}
 sizeU();if(h.classList.contains('hkst')){uDirty=true;return U}uDirty=false;const cs=getComputedStyle(h);U.style.backgroundImage=cs.backgroundImage;U.style.backgroundColor=cs.backgroundColor;h.style.setProperty('--hkbg',cs.backgroundImage);h.style.setProperty('--hkbgc',cs.backgroundColor);
 const sk=h.querySelector(':scope>.sky');const old=U.querySelector('.sky');if(old)old.remove();
 /* بس آخر طبقة سما (الجديدة)، ظاهرة كاملة: لما يتغيّر الوقت (صبح ← نهار) الطبقة القديمة بتضل شوي فوق الجديدة وهي عم تختفي،
    وإذا نسخناها معها كانت الصورة الممدودة تضل على السما القديمة */
 if(sk){const c=sk.cloneNode(true);c.removeAttribute('id');while(c.children.length>1)c.firstElementChild.remove();
  const ly=c.firstElementChild;if(ly){ly.style.transition='none';ly.style.opacity='1';if(window.__skyIds)ly.innerHTML=window.__skyIds(ly.innerHTML)}
  c.style.bottom='auto';c.style.height=uh+'px';U.appendChild(c)}
 return U}
/* أي تغيير بالسما (طبقة جديدة أو انشالت القديمة) → منعيد نسخ الطبقة الممدودة، بس مش وقت السحب */
let uDirty=false,uT=0;
function resyncU(){clearTimeout(uT);uT=setTimeout(()=>{if(!U)return;const h=hero();if(h&&h.classList.contains('hkst')){resyncU();return}syncU();paintU()},250)}
function paintU(){uRaf=0;const y=window.scrollY;
 if(!U&&!syncU())return;
 const h=hero();const show=y<=0&&h&&h.offsetParent!==null&&!document.body.classList.contains('chat-open');
 if(show!==uOn){U.style.visibility=show?'visible':'hidden';uOn=show}
 const over=show&&y<0;
 /* وقت الارتداد: خلفية الهيدر الأصلية بتختفي وبتضل وحدة بس (الممدودة)، فما بيبيّن في صورتين فوق بعض */
 if(over!==hOver){hOver=over;if(over)syncAnims();U.classList.toggle('mv',over);if(!over&&window.__hkRest)window.__hkRest.freeze();h&&h.classList.toggle('hkst',over);if(!over&&uDirty)resyncU()}
 const t=over?'translate3d(0,0,0) scale('+(1-y/(uh-UB)).toFixed(4)+')':'translate3d(0,0,0)';
 if(t!==U.__t){U.style.transform=t;U.__t=t}}
let hOver=false;
/* الغيوم المنسوخة لازم تكون بنفس مكان الأصلية بالضبط */
function syncAnims(){try{const h=hero(),a=h&&h.querySelector(':scope>.sky'),b=U&&U.querySelector('.sky');if(!a||!b||!a.getAnimations)return;
 const A=a.getAnimations({subtree:true}),B=b.getAnimations({subtree:true});
 for(let i=0;i<Math.min(A.length,B.length);i++){if(A[i].currentTime!=null){B[i].currentTime=A[i].currentTime;if(B[i].playbackRate!==1)B[i].playbackRate=1}}}catch(e){}}
addEventListener('scroll',()=>{if(!uRaf)uRaf=requestAnimationFrame(paintU)},{passive:true});
/* الطبقة بتنبنى مرة وحدة من قبل (مش وقت ما توصل الصفحة لفوق)، لحتى ما يصير أي حساب تخطيط وقت حركة الزخم */
function prep(){if(syncU()){U.classList.add('on');U.style.visibility='hidden';uOn=false;paintU()}}
if(document.readyState==='complete')setTimeout(prep,300);else addEventListener('load',()=>setTimeout(prep,300));
addEventListener('resize',()=>{if(U)syncU()});
/* الهيدر بيكبر بعد ما تنبنى الطبقة (الأبراج والبيانات بتوصل بعدين): الارتفاع لازم يلحقه دايمًا، وإلا الخلفية الممدودة بتطلع أقصر من الهيدر وبيطلعوا الأبراج برّاها وقت السحب لتحت */
function sizeU(){const h=hero();if(!U||!h)return;const top=h.offsetParent===window.__hkScroller?h.offsetTop:0;const H=Math.max(top+h.offsetHeight,UB+1);if(H!==uh){uh=H;U.style.height=(H-UB)+'px';U.style.backgroundSize='100% '+H+'px';U.style.backgroundPosition='top';U.style.backgroundRepeat='no-repeat';const c=U.querySelector('.sky');if(c)c.style.height=H+'px';h.style.setProperty('--hkh',h.offsetHeight+'px');U.__t=''}}
if(window.ResizeObserver){let ro=null;(function w(){const h=hero();if(!h){setTimeout(w,300);return}ro=new ResizeObserver(()=>{if(U){sizeU();if(uOn)paintU()}});ro.observe(h)})()}
/* لون الطور (صبح/مسا) بيتغيّر: منحدّث الطبقة لما يتغير */
new MutationObserver(resyncU).observe(R,{attributes:true,attributeFilter:['data-phase']});
(function w(){const k=document.getElementById('sky');if(k)new MutationObserver(resyncU).observe(k,{childList:true});else setTimeout(w,500)})();

/* 2) المحادثة */
const L=document.getElementById('chlist');if(!L)return;
const top=()=>L.scrollTop<=0,bot=()=>L.scrollHeight>L.clientHeight+1&&L.scrollTop+L.clientHeight>=L.scrollHeight-2;
let mode=null,p=0,y0=0,x0=0,live=false,touching=false,lastEnd=0,timer=0,bouncing=0,raf=0;
function set(v,tr){L.style.transition=tr||'none';L.style.transform=v?'translate3d(0,'+v.toFixed(2)+'px,0)':'translate3d(0,0,0)'}
function done(){L.style.transition='';L.style.transform='';L.style.willChange=''}
function settle(){clearTimeout(timer);timer=setTimeout(()=>{done();bouncing=0},560)}
L.addEventListener('touchstart',e=>{touching=true;mode=null;live=e.touches.length===1;if(!live)return;
 clearTimeout(timer);if(bouncing||p){done();bouncing=0;p=0}
 y0=e.touches[0].clientY;x0=e.touches[0].clientX},{passive:true});
L.addEventListener('touchmove',e=>{if(!live||e.touches.length!==1)return;const t=e.touches[0],dy=t.clientY-y0,dx=t.clientX-x0;
 if(!mode){if(Math.abs(dx)>Math.abs(dy))return;
  if(dy>3&&top())mode='top';else if(dy<-3&&bot())mode='bot';else return;
  y0=t.clientY;L.style.willChange='transform'}
 const d=mode==='top'?t.clientY-y0:y0-t.clientY;
 if(d<0){done();mode=null;p=0;y0=t.clientY;return}
 e.preventDefault();p=rubber(d,innerHeight*0.35);
 if(!raf)raf=requestAnimationFrame(()=>{raf=0;if(mode)set(mode==='top'?p:-p)})},{passive:false});
function release(){touching=false;lastEnd=Date.now();if(raf){cancelAnimationFrame(raf);raf=0}if(!mode)return;mode=null;
 if(p<0.5){done();p=0;return}set(0,SPRING);p=0;settle()}
L.addEventListener('touchend',release,{passive:true});L.addEventListener('touchcancel',release,{passive:true});
/* ارتداد الزخم بالمحادثة */
let lp=0,lt=0,v=0;
L.addEventListener('scroll',()=>{const now=performance.now(),pos=L.scrollTop,dt=Math.max(now-lt,1),inst=(pos-lp)/dt;v=dt>120?inst:v*0.4+inst*0.6;lp=pos;lt=now;
 if(touching||mode||bouncing||Date.now()-lastEnd>2500)return;
 let dir=0;if(v<-0.25&&top())dir=1;else if(v>0.25&&bot())dir=-1;if(!dir)return;
 const amp=Math.min(56,Math.max(10,Math.abs(v)*24));bouncing=1;v=0;L.style.willChange='transform';
 requestAnimationFrame(()=>{set(dir*amp,'transform .17s cubic-bezier(.15,.75,.35,1)');setTimeout(()=>{set(0,SPRING);settle()},175)})},{passive:true});
})();

/* ---------- لما تنفتح نافذة (مثلاً + بلحظاتنا) ما يطلع الكيبورد لحاله: بيطلع بس لما المستخدم يكبس على الحقل ---------- */
(function(){
let openedAt=0,tapEl=null,tapAt=0;
const scrim=()=>document.querySelector('.scrim');
const obs=new MutationObserver(()=>{const s=scrim();if(s&&s.classList.contains('on')){if(!openedAt)openedAt=Date.now()}else openedAt=0});(function w(){const s=scrim();if(s)obs.observe(s,{attributes:true,attributeFilter:['class']});else setTimeout(w,300)})();
document.addEventListener('pointerdown',e=>{tapEl=e.target;tapAt=Date.now()},{capture:true,passive:true});
document.addEventListener('focusin',e=>{const t=e.target;if(!t||!t.closest||!t.closest('.sheet'))return;if(!/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)&&!t.isContentEditable)return;
 if(!openedAt||Date.now()-openedAt>900)return;
 const userTap=tapEl&&(tapEl===t||(t.contains&&t.contains(tapEl))||(tapEl.closest&&tapEl.closest('label')&&tapEl.closest('label').control===t))&&Date.now()-tapAt<900&&tapAt>openedAt;
 if(!userTap){try{t.blur()}catch(x){}}},true);
})();
