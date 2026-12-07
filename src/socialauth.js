/* ---------- Sign in with Google / Apple (store app: native sheets; web: Google popup) ----------
   The Firebase JS SDK stays the source of truth: the native plugin only returns credentials (skipNativeAuth). */
(function(){
const C=()=>window.Capacitor;
const native=()=>{try{return !!(C()&&C().isNativePlatform&&C().isNativePlatform())}catch(x){return false}};
const plat=()=>{try{return C().getPlatform()}catch(x){return 'web'}};
const FA=()=>(C()&&C().Plugins&&C().Plugins.FirebaseAuthentication)||null;
const L=(document.documentElement.lang||'ar').slice(0,2);
const T={
 ar:{again:'لحماية حسابك، اختر حساب Google مرة أخرى لتأكيد الحذف',apple:'المتابعة باستخدام Apple',google:'المتابعة باستخدام Google',or:'أو',email:'الدخول بالبريد الإلكتروني',back:'رجوع',
     sub:'مساحتكما الخاصة، معًا 💞',wait:'لحظة…',cancel:'',net:'لا يوجد اتصال بالإنترنت',
     exists:'هذا البريد مسجّل من قبل بكلمة مرور. ادخل بالبريد الإلكتروني.',fail:'لم ينجح تسجيل الدخول، حاول مرة أخرى',
     terms:'أوافق على <a href="https://the-couples.github.io/hikayatna/legal/terms.html#ar" target="_blank">شروط الاستخدام (EULA)</a> و<a href="https://the-couples.github.io/hikayatna/legal/privacy.html#ar" target="_blank">سياسة الخصوصية</a>، وأتعهّد بعدم نشر أي محتوى مسيء. لا تسامح مطلقًا مع المحتوى المسيء أو المستخدمين المسيئين.',need:'لازم توافق على شروط الاستخدام أولًا',
     reauth:'لحماية حسابك، أكّد هويتك مرة أخرى قبل الحذف.'},
 en:{again:'To protect your account, pick your Google account again to confirm',apple:'Continue with Apple',google:'Continue with Google',or:'or',email:'Sign in with email',back:'Back',
     sub:'Your private space, together 💞',wait:'One moment…',cancel:'',net:'No internet connection',
     exists:'This email already has a password account. Sign in with email.',fail:'Sign-in didn’t work, please try again',
     terms:'I agree to the <a href="https://the-couples.github.io/hikayatna/legal/terms.html#en" target="_blank">Terms of Use (EULA)</a> and <a href="https://the-couples.github.io/hikayatna/legal/privacy.html#en" target="_blank">Privacy Policy</a>, and I will not post objectionable content. There is zero tolerance for objectionable content or abusive users.',need:'Please agree to the Terms of Use first',
     reauth:'To protect your account, confirm it’s you before deleting.'},
 tr:{again:'Hesabını korumak için onaylamak üzere Google hesabını tekrar seç',apple:'Apple ile devam et',google:'Google ile devam et',or:'veya',email:'E-posta ile giriş yap',back:'Geri',
     sub:'Size özel alanınız, birlikte 💞',wait:'Bir saniye…',cancel:'',net:'İnternet bağlantısı yok',
     exists:'Bu e-posta zaten şifreyle kayıtlı. E-posta ile giriş yap.',fail:'Giriş yapılamadı, tekrar dene',
     terms:'<a href="https://the-couples.github.io/hikayatna/legal/terms.html#en" target="_blank">Kullanım Koşulları’nı (EULA)</a> ve <a href="https://the-couples.github.io/hikayatna/legal/privacy.html#en" target="_blank">Gizlilik Politikası</a>’nı kabul ediyorum ve uygunsuz içerik paylaşmayacağım. Uygunsuz içeriğe ve kötüye kullanan kullanıcılara karşı sıfır tolerans vardır.',need:'Önce Kullanım Koşulları’nı kabul etmelisin',
     reauth:'Hesabını korumak için silmeden önce kimliğini doğrula.'}
}[L==='en'||L==='tr'?L:'ar'];

const showApple=()=>native()&&plat()==='ios'&&!!FA();
const showGoogle=()=>native()?!!FA():true;
const GLOGO='<svg viewBox="0 0 48 48" width="20" height="20" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>';
const ALOGO='<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="currentColor"><path d="M16.37 12.6c-.02-2.24 1.83-3.32 1.91-3.37-1.04-1.52-2.66-1.73-3.24-1.75-1.38-.14-2.69.81-3.39.81-.7 0-1.78-.79-2.92-.77-1.5.02-2.89.87-3.66 2.21-1.56 2.71-.4 6.72 1.12 8.92.74 1.08 1.63 2.29 2.79 2.24 1.12-.04 1.54-.72 2.89-.72 1.35 0 1.73.72 2.91.7 1.2-.02 1.96-1.1 2.7-2.18.85-1.25 1.2-2.46 1.22-2.52-.03-.01-2.33-.9-2.35-3.56zM14.15 6.02c.62-.75 1.03-1.79.92-2.83-.89.04-1.97.59-2.6 1.34-.57.66-1.07 1.72-.94 2.74.99.08 2-.5 2.62-1.25z"/></svg>';

let busy=false;
function setErr(t){const e=document.getElementById('l-err');if(e)e.textContent=t||''}
function msgOf(x){const c=(x&&(x.code||x.message))||'';
 if(/cancel|canceled|cancelled|1001|12501|popup-closed|user-cancel/i.test(String(c)))return '';
 if(/network/i.test(c))return T.net;
 if(/account-exists-with-different-credential|email-already/i.test(c))return T.exists;
 return T.fail}

async function credGoogle(){const F=window.__fb;
 if(native()){const r=await FA().signInWithGoogle({skipNativeAuth:true});const c=r&&r.credential||{};
  return F.GoogleAuthProvider.credential(c.idToken||null,c.accessToken||null)}
 return null}
async function credApple(){const F=window.__fb;const r=await FA().signInWithApple({skipNativeAuth:true});const c=r&&r.credential||{};
 const p=new F.OAuthProvider('apple.com');return {cred:p.credential({idToken:c.idToken,rawNonce:c.nonce}),code:c.authorizationCode||''}}

const EK='hk-eula-v1';
const agreed=()=>{const c=document.getElementById('l-eula');return !!(c&&c.checked)};
function needAgree(){setErr(T.need);const w=document.getElementById('leula');if(w){w.classList.remove('shake');void w.offsetWidth;w.classList.add('shake')}}
function eulaBox(){const f=document.getElementById('lf');if(!f||document.getElementById('leula'))return;
 const w=document.createElement('label');w.id='leula';w.className='leula';
 let on=false;try{on=localStorage.getItem(EK)==='1'}catch(x){}
 w.innerHTML='<input type="checkbox" id="l-eula"'+(on?' checked':'')+'><span>'+T.terms+'</span>';
 const sub=document.getElementById('l-sub');(document.getElementById('lsoc')||sub).insertAdjacentElement('afterend',w);
 w.querySelector('input').onchange=e=>{try{e.target.checked?localStorage.setItem(EK,'1'):localStorage.removeItem(EK)}catch(x){}if(e.target.checked)setErr('')};
 w.querySelectorAll('a').forEach(a=>a.addEventListener('click',e=>e.stopPropagation()))}
// email sign-in / sign-up is blocked until the terms are accepted
document.addEventListener('submit',e=>{if(e.target&&e.target.id==='lf'&&!agreed()){e.preventDefault();e.stopImmediatePropagation();needAgree()}},true);
async function go(kind,btn){if(busy)return;if(!agreed()){needAgree();return}const F=window.__fb;if(!F)return;busy=true;setErr('');const old=btn.innerHTML;btn.disabled=true;btn.classList.add('ld');
 try{
  if(kind==='google'){
   if(native()){await F.signInWithCredential(F.auth,await credGoogle())}
   else{const p=new F.GoogleAuthProvider();p.setCustomParameters({prompt:'select_account'});await F.signInWithPopup(F.auth,p)}
  }else{const a=await credApple();await F.signInWithCredential(F.auth,a.cred)}
 }catch(x){console.warn('social sign-in',x);setErr(msgOf(x))}
 busy=false;btn.disabled=false;btn.classList.remove('ld');btn.innerHTML=old}

function build(){
 const f=document.getElementById('lf');if(!f||document.getElementById('lsoc'))return;
 if(!showGoogle()&&!showApple())return;
 const sub=document.getElementById('l-sub');
 const box=document.createElement('div');box.id='lsoc';
 box.innerHTML=(showApple()?'<button type="button" class="sbtn sapple" id="l-apple">'+ALOGO+'<span>'+T.apple+'</span></button>':'')+
  (showGoogle()?'<button type="button" class="sbtn sgoogle" id="l-google">'+GLOGO+'<span>'+T.google+'</span></button>':'')+
  '<div class="sor"><span>'+T.or+'</span></div><button type="button" class="lsw semail" id="l-em">'+T.email+'</button>'+
  '';
 sub.insertAdjacentElement('afterend',box);
 const back=document.createElement('button');back.type='button';back.className='lsw sback';back.id='l-bk';back.textContent=T.back;
 f.appendChild(back);
 f.classList.add('soc');const subOld=sub.textContent;sub.textContent=T.sub;
 const err=document.getElementById('l-err');if(err)box.insertAdjacentElement('afterend',err);
 const a=document.getElementById('l-apple');if(a)a.onclick=()=>go('apple',a);
 const g=document.getElementById('l-google');if(g)g.onclick=()=>go('google',g);
 document.getElementById('l-em').onclick=()=>{f.classList.add('em');sub.textContent=subOld;setErr('');setTimeout(()=>{const e=document.getElementById('l-e');e&&e.focus()},60)};
 back.onclick=()=>{f.classList.remove('em');sub.textContent=T.sub;setErr('')};
}
function init(){build();eulaBox()}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();

/* re-confirm identity before deleting an account (and revoke the Apple token, as Apple requires) */
window.__socialReauth=async u=>{const F=window.__fb;if(!F||!u)return;
 const ids=(u.providerData||[]).map(p=>p.providerId);
 try{
  if(ids.includes('apple.com')&&native()&&FA()&&plat()==='ios'){const a=await credApple();await F.reauthenticateWithCredential(u,a.cred);
   if(a.code){try{await F.revokeAccessToken(F.auth,a.code)}catch(x){console.warn('apple revoke',x)}}return}
  if(ids.includes('google.com')){
   /* Firebase only needs a fresh sign-in if the last one is older than ~5 min: don't show the Google sheet again for nothing */
   const last=Date.parse((u.metadata&&u.metadata.lastSignInTime)||'')||0;if(Date.now()-last<4*60e3)return;
   if(window.__app&&window.__app.toast)window.__app.toast(T.again);
   if(native()&&FA())await F.reauthenticateWithCredential(u,await credGoogle());
   else{const p=new F.GoogleAuthProvider();await F.reauthenticateWithPopup(u,p)}
  }
 }catch(x){const m=msgOf(x);throw {code:'reauth',m:m===''?'':(m||T.reauth)}}
};
window.__socialSignOut=()=>{try{if(native()&&FA())return FA().signOut().catch(()=>{})}catch(x){}return Promise.resolve()};
/* first name from the sign-in provider, to prefill the "your name" field */
window.__socialFirstName=()=>{try{const n=(window.__fb&&window.__fb.auth.currentUser&&window.__fb.auth.currentUser.displayName)||'';return n.trim().split(/\s+/)[0]||''}catch(x){return ''}};
})();
/* prefill the first name in "create our space" from the Google account */
(function(){new MutationObserver(()=>{const i=document.getElementById('o-n1');if(i&&!i.value&&!i.dataset.pf){i.dataset.pf=1;const n=window.__socialFirstName&&window.__socialFirstName();if(n)i.value=n}}).observe(document.documentElement,{childList:true,subtree:true})})();
