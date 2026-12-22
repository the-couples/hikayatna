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
   and a direct store fallback (getProducts) when the offering can't be read.
   App Review 2.1(b) again, 2026-12-17 (build 13): the reviewer's iPad never even reached RevenueCat. So now
   1) RevenueCat starts as soon as the app opens (anonymous until the space is known, then logIn(space id)),
      and the prices are fetched in the background right away, never waiting for Firebase;
   2) the prices also come straight from StoreKit (native HKStore.swift), shown at once if RevenueCat is slow
      or fails, and a purchase can go through StoreKit directly;
   3) every failure is noted (dg) and saved on the couple doc (pwlog) and shown in small print on the screen. */
const PROD={y:'hikayatna_yearly',m:'hikayatna_monthly'};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const within=(p,ms)=>Promise.race([p,sleep(ms).then(()=>{throw new Error('timeout '+ms)})]);
const dg=[];let sf='';
function diag(step,e){const m=e==null?'':(e.code!=null?e.code+' ':'')+(e.message||e.errorMessage||e.readableErrorCode||e);const s=step+(m?': '+String(m).slice(0,160):'');dg.push(s);if(dg.length>10)dg.shift();console.warn('pw',s)}
/* StoreKit 2 straight from the app (iOS only): window.webkit.messageHandlers.hkstore returns a Promise */
const SK=()=>{try{const h=isIOS()&&window.webkit&&webkit.messageHandlers&&webkit.messageHandlers.hkstore;return h||null}catch(x){return null}};
const skCall=(op,d)=>SK().postMessage(Object.assign({op},d||{}));
async function skPkgs(){
  if(!SK())return null;
  for(let i=0;i<3;i++){
    if(i)await sleep(i*2500);
    try{const r=await within(skCall('products',{ids:[PROD.y,PROD.m]}),20000);if(r&&r.sf)sf=r.sf;const ps=(r&&r.products)||[];
      const f=k=>{const p=ps.find(x=>x&&x.identifier===k);return p?{product:p,sk:true}:undefined};
      const m=f(PROD.m),y=f(PROD.y);if(m||y)return {m,y,sk:true};
      diag('storekit','no products (sf '+((r&&r.sf)||'?')+')');
    }catch(e){diag('storekit',e)}
  }
  return null;
}
let rcP=null,rcUser=null,liP=null,pkP=null;
function rcInit(){
  if(!native()||!RC_KEY||!P())return Promise.resolve(false);
  const cid=(A()&&A().cid)||'';
  if(rcReady){
    /* the space became known (or changed after switching accounts): buy / restore for that space */
    if(cid&&cid!==rcUser){
      if(!liP)liP=(async()=>{try{const r=await within(P().logIn({appUserID:cid}),20000);rcUser=cid;await syncInfo(r&&r.customerInfo)}catch(e){diag('rc login',e)}finally{liP=null}return rcUser===cid})();
      return liP;
    }
    return Promise.resolve(true);
  }
  if(rcP)return rcP;
  rcP=(async()=>{
    try{await within(P().configure(cid?{apiKey:RC_KEY,appUserID:cid}:{apiKey:RC_KEY}),20000);rcReady=true;rcUser=cid}
    catch(e){diag('rc configure',e);rcP=null;return false}
    if(cid){try{const r=await within(P().getCustomerInfo(),20000);await syncInfo(r&&r.customerInfo)}catch(e){diag('rc info',e)}}
    else{const c=(A()&&A().cid)||'';if(c)return rcInit()}
    return true;
  })();
  return rcP;
}
async function rcPkgs(){
  if(!(await rcInit()))return null;
  for(let i=0;i<3;i++){
    if(i)await sleep(i*2000);
    try{const o=await within(P().getOfferings(),20000);
      const cur=o&&(o.current||(o.all&&o.all.default));const ap=(cur&&cur.availablePackages)||[];
      const id=p=>p&&p.product&&p.product.identifier;
      const m=ap.find(p=>p.packageType==='MONTHLY'||id(p)===PROD.m),y=ap.find(p=>p.packageType==='ANNUAL'||id(p)===PROD.y);
      if(m||y)return {m,y};
      diag('rc offerings','empty');
    }catch(e){diag('rc offerings',e)}
  }
  /* iOS: when RevenueCat's own server fails, the StoreKit bridge (hkstore) gives the products and does the purchase */
  if(SK())return null;
  for(let i=0;i<2;i++){
    if(i)await sleep(3000);
    try{const r=await within(P().getProducts({productIdentifiers:[PROD.y,PROD.m],type:'SUBSCRIPTION'}),20000);const ps=(r&&r.products)||[];
      const f=k=>{const p=ps.find(x=>x&&x.identifier===k);return p?{product:p,direct:true}:undefined};
      const m=f(PROD.m),y=f(PROD.y);if(m||y)return {m,y};
      diag('rc products','empty');
    }catch(e){diag('rc products',e)}
  }
  return null;
}
/* RevenueCat's packages win (purchases tracked there); StoreKit's prices show first if they come first */
function loadPkgs(){
  if(pkgs&&!pkgs.sk)return Promise.resolve(pkgs);
  if(pkP)return pkP;
  pkP=(async()=>{
    try{
      const skP=skPkgs().then(r=>{if(r&&!pkgs){pkgs=r;if(shown)paint()}return r}).catch(e=>{diag('storekit',e);return null});
      const rc=await rcPkgs().catch(e=>{diag('rc',e);return null});
      if(rc){pkgs=rc;console.info('pw prices from revenuecat');return pkgs}
      await skP;console.info('pw prices '+(pkgs?'from storekit':'missing')+' '+dg.slice(-3).join(' | '));return pkgs;
    }finally{pkP=null}
  })();
  return pkP;
}
async function syncInfo(info){
  const e=info&&info.entitlements&&info.entitlements.active&&info.entitlements.active[ENT];
  if(!e)return false;
  const until=Date.parse(e.expirationDate||'')||Date.now()+35*DAY;
  return setPremium(until,e.productIdentifier||'');
}
async function setPremium(until,product,via){
  if(!(A()&&A().cid))return false;
  if(!couple||!couple.premium||Math.abs((couple.premium.until||0)-until)>6e4){
    try{await A().coupleSet({premium:Object.assign({until,product:product||'',store:isIOS()?'apple':'google',by:A().me||'',t:Date.now()},via?{via}:{})})}catch(x){}
  }
  return true;
}
/* a purchase / restore made straight through StoreKit: unlock the space, then let RevenueCat know too */
async function skDone(r){
  if(!(r&&r.ok))return false;
  const until=r.exp||Date.now()+35*DAY;if(until<=Date.now())return false;
  const ok=await setPremium(until,r.id,'storekit');
  if(rcReady)try{await within(P().syncPurchases(),20000)}catch(e){diag('rc sync',e)}
  return ok;
}
async function buy(which){
  if(busy)return;busy=true;paint();
  try{const p=await loadPkgs();const pk=p&&p[which];
    if(!pk){A().toast('الاشتراك غير متاح الآن، حاولا لاحقًا');return}
    if(pk.sk){
      const r=await skCall('buy',{id:pk.product.identifier});
      if(await skDone(r)){A().toast('تم الاشتراك 💞 شكرًا لكما');hide()}
      else if(r&&r.pending)A().toast('الدفع بانتظار الموافقة، ستُفتح المزايا بعدها');
      else if(!(r&&r.cancelled)){diag('storekit buy',r&&r.err);A().toast('لم يكتمل الدفع، حاولا مجددًا')}
      return;
    }
    await rcInit();
    const r=pk.direct?await P().purchaseStoreProduct({product:pk.product}):await P().purchasePackage({aPackage:pk});
    let ok=await syncInfo(r&&r.customerInfo);
    if(!ok){await sleep(2000);try{const ci=await P().getCustomerInfo();ok=await syncInfo(ci&&ci.customerInfo)}catch(x){}}
    if(ok){A().toast('تم الاشتراك 💞 شكرًا لكما');hide()}
  }catch(e){if(!(e&&(e.userCancelled||e.code==='1'))){diag('buy',e);A().toast('لم يكتمل الدفع، حاولا مجددًا')}}
  finally{busy=false;paint()}
}
async function restore(){
  if(busy)return;busy=true;paint();
  try{
    let ok=false;
    if(await rcInit()){try{const r=await P().restorePurchases();ok=await syncInfo(r&&r.customerInfo)}catch(e){diag('rc restore',e)}}
    if(!ok&&SK()){try{ok=await skDone(await skCall('restore'))}catch(e){diag('storekit restore',e)}}
    if(ok){A().toast('تمت استعادة الاشتراك');hide()}
    else if(!native())A().toast('الاستعادة متاحة من تطبيق الهاتف');
    else A().toast('لم نجد اشتراكًا سابقًا');
  }catch(e){A().toast('تعذّرت الاستعادة')}finally{busy=false;paint()}
}
/* what the subscription screen showed, kept on the space (only while the screen is open), so a failure can be looked into */
let logged=0;
function pwLog(){
  if(!shown||logged||!(A()&&A().cid)||!native())return;logged=1;
  const src=pkgs?(pkgs.sk?'storekit':'revenuecat'):'';
  try{A().coupleSet({pwlog:{t:Date.now(),ok:!!pkgs,src,sf,rc:rcReady?(rcUser?'space':'anon'):'no',sk:!!SK(),d:dg.slice(-6),rev:2,lang:(document.documentElement.lang||'')}})}catch(x){}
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
    plansHtml='<p class="pw-note">'+(failed?'تعذّر تحميل الاشتراكات من المتجر الآن، تأكّدا من الاتصال وحاولا مرة ثانية.':'جارٍ تحميل الاشتراكات…')+'</p>'+(failed&&dg.length?'<p class="pw-diag" dir="ltr">'+esc(dg[dg.length-1])+'</p>':'')+(failed?'<button class="pw-rest" data-a="retry">إعادة المحاولة</button>':'')+'<button class="pw-rest" data-a="r">'+'استعادة اشتراك سابق'+'</button>';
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
    if(window.hkFastBg)hkFastBg(el,t=>t===el);el.addEventListener('click',e=>{const b=e.target.closest('[data-a]');if(!b){if(e.target===el&&!blocking)hide();return}
      const a=b.dataset.a;
      if(a==='x')hide();
      else if(a==='m'||a==='y'){if(!native()||!RC_KEY){A().toast('للاشتراك حمّلا تطبيق حكايتنا');return}buy(a)}
      else if(a==='retry'){autoN=0;tryLoad()}
      else if(a==='r')restore();
      else if(a==='out')window.__logout&&window.__logout();
      else if(a==='del'){if(confirm('حذف حسابك نهائيًا؟ لا يمكن التراجع.'))window.__deleteAccount&&window.__deleteAccount()}
    });}
  shown=true;logged=0;if(window.hkBack)hkBack(el);el.hidden=false;document.documentElement.classList.add('pw-on');paint();
  if(native()&&RC_KEY){autoN=0;tryLoad()}
}
/* load the store prices; while the screen stays open and they are missing, try again by itself */
let autoN=0;
function tryLoad(){
  loadPkgs().then(()=>{pkgsTried=true;paint();pwLog();
    if(!pkgs&&shown&&autoN++<5)setTimeout(()=>{if(shown&&!pkgs&&!pkP)tryLoad()},8000)});
  paint();
}
function hide(){if(!el)return;if(!el.hidden&&!el.__out){const p=el,off=()=>{p.hidden=true};if(window.hkOut)hkOut(p,off,200,p.querySelector('.pw-card'));else off()}shown=false;blocking=false;document.documentElement.classList.remove('pw-on')}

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

/* الأسعار من أول ما ينفتح التطبيق، بلا ما نستنى المساحة أو Firebase */
if(native()&&!FREE_LAUNCH)setTimeout(()=>{loadPkgs().then(()=>{if(shown){pkgsTried=true;paint()}})},1500);

/* ربط مع وثيقة الزوجين */
let unwatch=null,lastCid='';
setInterval(()=>{
  const a=A();if(!a||!a.cid||!a.coupleWatch)return;
  if(a.cid!==lastCid){lastCid=a.cid;if(unwatch)try{unwatch()}catch(x){}
    unwatch=a.coupleWatch(c=>{couple=c||null;stampTrial(couple);evaluate();if(native()&&!FREE_LAUNCH)rcInit().then(ok=>{if(ok&&(!pkgs||pkgs.sk)&&locked(couple))loadPkgs()})});}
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
