/* ---------- الاشتراك: نسخة مجانية (بلا ألعاب ولا محادثة، 5 بوسات باليوم) واشتراك واحد للشريكين ---------- */
(function(){
const TRIAL_DAYS=7;
const FREE_LAUNCH=false;         // true = كل شي مفتوح ببلاش (الإطلاق الأول)
const FREE_KISSES=5;             // عدد البوسات باليوم بالنسخة المجانية
const FREE_PLANS=['beta'];          // الأزواج اللي سجّلوا بالنسخة التجريبية على الويب
const RC_KEY_ANDROID='goog_IZdxTBWhvccpTkjBnrbjuXrDQOo',RC_KEY_IOS='appl_QjEZwLRNLDWtzcqcGqSBaHvuHLY';
const RC_KEY=(()=>{try{return window.Capacitor&&Capacitor.getPlatform&&Capacitor.getPlatform()==='ios'?RC_KEY_IOS:RC_KEY_ANDROID}catch(x){return RC_KEY_ANDROID}})();                     // مفتاح RevenueCat العام لأندرويد (goog_...) — يُضاف لاحقًا
const ENT='premium';
const DAY=864e5;
const A=()=>window.__app;
const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const native=()=>!!window.__NATIVE;
const isIOS=()=>{try{return !!(window.Capacitor&&Capacitor.getPlatform&&Capacitor.getPlatform()==='ios')}catch(x){return false}};
const P=()=>{const C=window.Capacitor;return C&&C.Plugins&&C.Plugins.Purchases};
let couple=null,rcReady=false,pkgs=null,pkgsTried=false,shown=false,busy=false;

const premiumOn=c=>!!(c&&c.premium&&c.premium.until>Date.now());
// التجربة تبدأ من أول مرة تفتح فيها المساحة نسخة مدفوعة (trialFrom)، فاللي سجّلوا وقت الإطلاق المجاني ياخدوا 7 أيام كاملة
const trialEnd=c=>((c&&(c.trialFrom||c.createdAt))||Date.now())+TRIAL_DAYS*DAY;
function stampTrial(c){return;if(FREE_LAUNCH||!c||c.trialFrom||premiumOn(c)||FREE_PLANS.includes(c.plan))return;const a=A();c.trialFrom=Math.max(Date.now(),c.createdAt||0);try{a&&a.coupleSet&&a.coupleSet({trialFrom:c.trialFrom})}catch(x){}}
const daysLeft=c=>Math.max(0,Math.ceil((trialEnd(c)-Date.now())/DAY));
/* المزايا المقفولة (الألعاب، محادثتنا، البوسات فوق 5 باليوم) لغير المشتركين */
function locked(c){
  if(FREE_LAUNCH||!c||premiumOn(c))return false;
  if(FREE_PLANS.includes(c.plan))return false;
  return native()||c.plan==='store';
}
/* ما عاد في قفل كامل للتطبيق: النسخة المجانية بتضل شغّالة */
function gated(c){
  return false;
  if(FREE_LAUNCH)return false;
  if(!c||premiumOn(c))return false;
  if(FREE_PLANS.includes(c.plan))return false;
  if(!native()&&c.plan!=='store')return false;
  return Date.now()>=trialEnd(c);
}
window.__sub={get couple(){return couple},gated:()=>gated(couple),locked:()=>locked(couple),freeKisses:FREE_KISSES,daysLeft:()=>daysLeft(couple),premium:()=>premiumOn(couple),open:w=>show(false,w)};

/* ---------- RevenueCat (داخل تطبيق الموبايل) ---------- */
/* App Review 2.1(b), 2026-12-15: on a brand-new space the couple doc fires several times and every
   callback called configure() again while the first one was still running, so the store fetch could
   fail, and one failed fetch showed "could not load" for good. Now: one configure only, several tries,
   and a direct store fallback (getProducts) when the offering can't be read. */
const PROD={y:'hikayatna_yearly',m:'hikayatna_monthly'};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const within=(p,ms)=>Promise.race([p,sleep(ms).then(()=>{throw new Error('timeout')})]);
let rcP=null,pkP=null;
function rcInit(){
  if(rcReady)return Promise.resolve(true);
  if(!native()||!RC_KEY||!P()||!A()||!A().cid)return Promise.resolve(false);
  if(rcP)return rcP;
  rcP=(async()=>{
    try{await P().configure({apiKey:RC_KEY,appUserID:A().cid});rcReady=true}
    catch(e){console.warn('rc',e);rcP=null;return false}
    try{const r=await P().getCustomerInfo();await syncInfo(r&&r.customerInfo)}catch(e){console.warn('rc info',e)}
    return true;
  })();
  return rcP;
}
async function fetchPkgs(){
  for(let i=0;i<3;i++){
    if(i)await sleep(i*2000);
    try{const o=await within(P().getOfferings(),20000);
      const cur=o&&(o.current||(o.all&&o.all.default));const ap=(cur&&cur.availablePackages)||[];
      const id=p=>p&&p.product&&p.product.identifier;
      const m=ap.find(p=>p.packageType==='MONTHLY'||id(p)===PROD.m),y=ap.find(p=>p.packageType==='ANNUAL'||id(p)===PROD.y);
      if(m||y)return {m,y};
    }catch(e){console.warn('rc offers',e)}
  }
  for(let i=0;i<2;i++){
    if(i)await sleep(3000);
    try{const r=await within(P().getProducts({productIdentifiers:[PROD.y,PROD.m],type:'SUBSCRIPTION'}),20000);const ps=(r&&r.products)||[];
      const f=k=>{const p=ps.find(x=>x&&x.identifier===k);return p?{product:p,direct:true}:undefined};
      const m=f(PROD.m),y=f(PROD.y);if(m||y)return {m,y};
    }catch(e){console.warn('rc products',e)}
  }
  return null;
}
function loadPkgs(){
  if(pkgs)return Promise.resolve(pkgs);
  if(pkP)return pkP;
  pkP=(async()=>{
    try{for(let i=0;i<20&&!(A()&&A().cid);i++)await sleep(500);
      if(!(await rcInit()))return null;
      const r=await fetchPkgs();if(r)pkgs=r;return pkgs;
    }finally{pkP=null}
  })();
  return pkP;
}
async function syncInfo(info){
  const e=info&&info.entitlements&&info.entitlements.active&&info.entitlements.active[ENT];
  if(!e)return false;
  const until=Date.parse(e.expirationDate||'')||Date.now()+35*DAY;
  if(!couple||!couple.premium||Math.abs((couple.premium.until||0)-until)>6e4){
    try{await A().coupleSet({premium:{until,product:e.productIdentifier||'',store:isIOS()?'apple':'google',by:A().me||'',t:Date.now()}})}catch(x){}
  }
  return true;
}
async function buy(which){
  if(busy)return;busy=true;paint();
  try{const p=await loadPkgs();const pk=p&&p[which];
    if(!pk){A().toast('الاشتراك غير متاح الآن، حاولا لاحقًا');return}
    const r=pk.direct?await P().purchaseStoreProduct({product:pk.product}):await P().purchasePackage({aPackage:pk});
    let ok=await syncInfo(r&&r.customerInfo);
    if(!ok){await sleep(2000);try{const ci=await P().getCustomerInfo();ok=await syncInfo(ci&&ci.customerInfo)}catch(x){}}
    if(ok){A().toast('تم الاشتراك 💞 شكرًا لكما');hide()}
  }catch(e){if(!(e&&(e.userCancelled||e.code==='1')))A().toast('لم يكتمل الدفع، حاولا مجددًا')}
  finally{busy=false;paint()}
}
async function restore(){
  if(busy)return;busy=true;paint();
  try{if(!(await rcInit())){A().toast('الاستعادة متاحة من تطبيق الهاتف');return}
    const r=await P().restorePurchases();
    if(await syncInfo(r&&r.customerInfo)){A().toast('تمت استعادة الاشتراك');hide()}else A().toast('لم نجد اشتراكًا سابقًا')
  }catch(e){A().toast('تعذّرت الاستعادة')}finally{busy=false;paint()}
}

/* ---------- الواجهة ---------- */
let el=null,blocking=false,why='';
function priceOf(which){const p=pkgs&&pkgs[which];return p&&p.product&&p.product.priceString||''}
function paint(){
  if(!el)return;
  const canBuy=native()&&!!RC_KEY;
  const left=daysLeft(couple),on=premiumOn(couple);
  let title='اشتراك حكايتنا',sub='اشتراك واحد يكفي لكما معًا';
  if(on){title='اشتراككما فعّال';sub='شكرًا لكما! كل المزايا مفتوحة للشريكين.'}
  else if(why==='games'){title='الألعاب للمشتركين';sub='اشتركا لتلعبا معًا كل الألعاب. اشتراك واحد يكفيكما.'}
  else if(why==='chat'){title='محادثتنا للمشتركين';sub='اشتركا لتتراسلا وتتصلا ببعض داخل حكايتنا. اشتراك واحد يكفيكما.'}
  else if(why==='kiss'){title='انتهت قبلاتك المجانية لهذا اليوم';sub='في النسخة المجانية يمكنك إرسال '+FREE_KISSES+' قبلات يوميًا. اشتركا لترسلا القبلات بلا حدود.'}
  const dis=busy?' disabled':'';
  let plansHtml='';
  if(!on&&native()&&!(pkgs&&(pkgs.y||pkgs.m))){
    /* store prices not here (yet): no plan buttons and no made-up prices */
    const failed=pkgsTried&&!pkP;
    plansHtml='<p class="pw-note">'+(failed?'تعذّر تحميل الاشتراكات من المتجر الآن، تأكّدا من الاتصال وحاولا مرة ثانية.':'جارٍ تحميل الاشتراكات…')+'</p>'+(failed?'<button class="pw-rest" data-a="retry">إعادة المحاولة</button>':'')+'<button class="pw-rest" data-a="r">'+'استعادة اشتراك سابق'+'</button>';
  }else if(!on){
    plansHtml='<div class="pw-plans"><button class="pw-plan best" data-a="y"'+dis+'><span class="pw-tag">'+'الأوفر'+'</span><b>'+'سنوي'+'</b><i>'+esc(priceOf('y'))+'</i><small>'+'تقريبًا 50 TL شهريًا'+'</small></button>'
     +'<button class="pw-plan" data-a="m"'+dis+'><b>'+'شهري'+'</b><i>'+esc(priceOf('m'))+'</i><small>'+'يتجدد كل شهر'+'</small></button></div>';
    if(!canBuy)plansHtml+='<p class="pw-note">للاشتراك حمّلا تطبيق حكايتنا.</p>';
    plansHtml+='<button class="pw-rest" data-a="r">'+'استعادة اشتراك سابق'+'</button>';
  }
  const accHtml=blocking?'<div class="pw-acc"><button data-a="out">'+'تسجيل الخروج'+'</button><button data-a="del">'+'حذف الحساب'+'</button></div>':'';
  const xHtml=blocking?'':'<button class="pw-x" aria-label="'+'إغلاق'+'" data-a="x">✕</button>';
  el.innerHTML=`<div class="pw-card" role="dialog" aria-modal="true">
   ${xHtml}
   <div class="pw-ic">💞</div>
   <h2>${esc(title)}</h2>
   <p class="pw-sub">${esc(sub)}</p>
   <ul class="pw-f"><li>💬 محادثتنا: رسائل خاصة ومكالمات صوت وفيديو</li><li>🎮 كل الألعاب: الرسم معًا، اللمسة عن بعد، الشطرنج وغيرها</li><li>💋 قبلات بلا حدود</li><li>👫 اشتراك واحد يكفي للشريكين</li></ul>
   ${plansHtml}
   <p class="pw-legal">يتجدد الاشتراك تلقائيًا ويمكن إلغاؤه في أي وقت من إعدادات Google Play. <a href="https://the-couples.github.io/hikayatna/legal/terms.html" target="_blank" rel="noopener">الشروط</a> · <a href="https://the-couples.github.io/hikayatna/legal/privacy.html" target="_blank" rel="noopener">الخصوصية</a></p>
   ${accHtml}
  </div>`;
  if(native())el.querySelectorAll('.pw-plan[data-a]').forEach(b=>{if(!priceOf(b.dataset.a))b.remove()});
  if(isIOS())el.querySelectorAll('.pw-legal,.pw-note').forEach(n=>{n.innerHTML=n.innerHTML.replace(/Google Play/g,'App Store')});
  /* the "≈ 50 TL / month" hint only makes sense when the store price is in lira; otherwise say how often it renews, like the monthly card */
  const yp=pkgs&&pkgs.y&&pkgs.y.product;if(yp&&yp.currencyCode&&yp.currencyCode!=='TRY'){const sm=el.querySelector('.pw-plan.best small');if(sm)sm.textContent='يتجدد كل سنة'}
}
function show(block,w){
  blocking=!!block;why=w||'';
  if(!el){el=document.createElement('div');el.id='pw';el.className='pw';document.body.appendChild(el);
    el.addEventListener('click',e=>{const b=e.target.closest('[data-a]');if(!b){if(e.target===el&&!blocking)hide();return}
      const a=b.dataset.a;
      if(a==='x')hide();
      else if(a==='m'||a==='y'){if(!native()||!RC_KEY){A().toast('للاشتراك حمّلا تطبيق حكايتنا');return}buy(a)}
      else if(a==='retry'){autoN=0;tryLoad()}
      else if(a==='r')restore();
      else if(a==='out')window.__logout&&window.__logout();
      else if(a==='del'){if(confirm('حذف حسابك نهائيًا؟ لا يمكن التراجع.'))window.__deleteAccount&&window.__deleteAccount()}
    });}
  shown=true;el.hidden=false;document.documentElement.classList.add('pw-on');paint();
  if(native()&&RC_KEY){autoN=0;tryLoad()}
}
/* load the store prices; while the screen stays open and they are missing, try again by itself */
let autoN=0;
function tryLoad(){
  loadPkgs().then(()=>{pkgsTried=true;paint();
    if(!pkgs&&shown&&autoN++<5)setTimeout(()=>{if(shown&&!pkgs&&!pkP)tryLoad()},8000)});
  paint();
}
function hide(){if(!el)return;el.hidden=true;shown=false;blocking=false;document.documentElement.classList.remove('pw-on')}

function evaluate(){
  if(gated(couple)){if(!shown||!blocking)show(true)}
  else if(shown&&blocking)hide();
  if(shown&&!blocking&&why&&!locked(couple))hide();   /* اشترك الشريك التاني: سكّر الشاشة */
  document.documentElement.classList.toggle('hk-lock',locked(couple));
}

/* تذكير قبل يوم من نهاية التجربة المجانية (مرة باليوم) */
function trialApplies(c){return !FREE_LAUNCH&&!!c&&!premiumOn(c)&&!FREE_PLANS.includes(c.plan)&&(native()||c.plan==='store')}
let ldT=0;
function lastDay(){
  return; /* no trial any more: never talk about one */
  const c=couple,a=A();if(!trialApplies(c)||!a||!a.me||shown)return;
  const ms=trialEnd(c)-Date.now();if(ms<=0||ms>DAY)return;
  const k='hk-trial-rem-'+(a.cid||'')+'-'+new Date().toDateString();
  try{if(localStorage.getItem(k))return}catch(x){}
  if(ldT)return;
  ldT=setTimeout(()=>{ldT=0;
    if(document.getElementById('sheet')&&document.getElementById('scrim').classList.contains('on'))return;
    try{localStorage.setItem(k,'1')}catch(x){}
    const h=Math.max(1,Math.round(ms/36e5));
    a.open('<div class="trem"><div class="tremi">⏳</div><h2>بقي لك يوم واحد على انتهاء تجربتك المجانية</h2>'+
      '<p>اشترك الآن لتبقى حكايتكما بكل ميزاتها، اشتراك واحد يكفيكما معًا.</p>'+
      '<p class="small">تنتهي التجربة خلال '+h+' ساعة تقريبًا.</p>'+
      '<button type="button" class="btn pri" id="trem-go">💎 اشترك الآن</button>'+
      '<button type="button" class="btn ghost" id="trem-later">لاحقًا</button></div>');
  },2500);
}
document.addEventListener('click',e=>{
  if(e.target.closest('#trem-go')){try{A().close()}catch(x){}setTimeout(()=>show(false),300)}
  else if(e.target.closest('#trem-later')){try{A().close()}catch(x){}}
});

/* زر الاشتراك داخل الإعدادات */
function addSettingsRow(){
  if(FREE_LAUNCH)return;
  const del=document.getElementById('delacc');if(!del||document.getElementById('subrow'))return;
  const b=document.createElement('button');b.id='subrow';b.type='button';b.className=del.className||'btn ghost';
  const on=premiumOn(couple),left=daysLeft(couple),free=couple&&FREE_PLANS.includes(couple.plan);
  b.textContent='💎 الاشتراك'+(on?' · فعّال':free&&!isIOS()?' · مجاني (من الأوائل)':'');
  b.onclick=()=>{try{A().close()}catch(x){}show(false)};
  del.parentNode.insertBefore(b,del);
}
new MutationObserver(addSettingsRow).observe(document.documentElement,{childList:true,subtree:true});

/* ربط مع وثيقة الزوجين */
let unwatch=null,lastCid='';
setInterval(()=>{
  const a=A();if(!a||!a.cid||!a.coupleWatch)return;
  if(a.cid!==lastCid){lastCid=a.cid;if(unwatch)try{unwatch()}catch(x){}
    unwatch=a.coupleWatch(c=>{couple=c||null;stampTrial(couple);evaluate();if(native()&&!FREE_LAUNCH)rcInit().then(ok=>{if(ok&&!pkgs&&locked(couple))loadPkgs()})});}
  else evaluate();
},2000);
})();

/* ---------- إجبار التحديث: لما نرفع minRev بملف app-config.json، النسخ الأقدم بتنقفل وبتطلب تحديث ---------- */
(function(){
const APP_REV=2;   // زِده مع كل نسخة لازم تُفرض (2 = نسخة الاشتراك)
const CFG='https://the-couples.github.io/hikayatna/app-config.json';
const L=()=>(document.documentElement.lang||'ar').slice(0,2);
const T={ar:['يتوفّر تحديث جديد لحكايتنا','حدّث التطبيق لتكمل استخدامه، بياناتكما محفوظة كما هي.','تحديث الآن'],
 en:['A new version of Hikayatna is available','Please update the app to keep using it. Your data is safe.','Update now'],
 tr:['Hikayatna için yeni bir sürüm var','Kullanmaya devam etmek için uygulamayı güncelleyin. Verileriniz güvende.','Şimdi güncelle']};
function block(){
  if(document.getElementById('hkupd'))return;
  const t=T[L()]||T.ar,ios=(()=>{try{return Capacitor.getPlatform()==='ios'}catch(x){return false}})();
  const url=ios?'https://apps.apple.com/app/id6841682576':'https://play.google.com/store/apps/details?id=com.hikayatna.app';
  const d=document.createElement('div');d.id='hkupd';
  d.setAttribute('style','position:fixed;inset:0;z-index:2147483647;background:#1a2052;color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:32px;gap:14px;font-family:inherit');
  d.innerHTML='<div style="font-size:56px">💞</div><h2 style="margin:0;font-size:22px">'+t[0]+'</h2><p style="margin:0;opacity:.85;line-height:1.6;max-width:320px">'+t[1]+'</p><a href="'+url+'" target="_blank" rel="noopener" style="margin-top:10px;background:#f5c26b;color:#1a2052;padding:14px 28px;border-radius:14px;font-weight:700;text-decoration:none">'+t[2]+'</a>';
  document.body.appendChild(d);
}
async function check(){
  if(!window.__NATIVE)return;
  try{const r=await fetch(CFG+'?t='+Date.now(),{cache:'no-store'});if(!r.ok)return;const j=await r.json();
    if(+j.minRev>APP_REV)block();}catch(x){}
}
window.__updCheck=check;
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',check);else check();
document.addEventListener('visibilitychange',()=>{if(!document.hidden)check()});
})();
