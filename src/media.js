/* ---------- Chat videos & audio files live on the couple's phones (store app) ----------
   The push worker (/vid, R2) is only a courier: the receiving phone downloads the file, keeps it in the
   app's own storage, then asks the worker to delete it (/vid/done). Undelivered files expire on the server
   (R2 lifecycle rule on the "t" prefix). Album / moments photos are not touched by this. */
(function(){
const C=()=>window.Capacitor,PL=()=>(C()&&C().Plugins)||{};
const ok=()=>!!(window.__NATIVE&&PL().Filesystem);
const L=(document.documentElement.lang||'ar').slice(0,2);
const T={ar:'هذا الملف غير محفوظ على هذا الجهاز، ولم يعد موجودًا على الخادم.',en:'This file isn’t saved on this device and is no longer on the server.',tr:'Bu dosya bu cihazda kayıtlı değil ve artık sunucuda da yok.'}[L==='en'||L==='tr'?L:'ar'];
const K='hk-med',DIR='DATA',FOLD='hkmedia',CH=3145728;
let idx={},gone={};try{idx=JSON.parse(localStorage.getItem(K)||'{}')}catch(x){}try{gone=JSON.parse(localStorage.getItem(K+'-g')||'{}')}catch(x){}
const save=()=>{try{localStorage.setItem(K,JSON.stringify(idx));localStorage.setItem(K+'-g',JSON.stringify(gone))}catch(x){}};
const SRV=id=>(window.__PUSH_URL||'')+'/vid/'+encodeURIComponent(id);
let base=null,baseP=null;
const getBase=()=>base?Promise.resolve(base):baseP||(baseP=PL().Filesystem.getUri({path:FOLD,directory:DIR}).then(r=>(base=String(r.uri).replace(/\/?$/,'/'))).catch(()=>{baseP=null;return null}));
if(ok())getBase();
const ext=t=>{t=String(t||'').toLowerCase();return /quicktime/.test(t)?'mov':/webm/.test(t)?'webm':/ogg|opus/.test(t)?'ogg':/wav/.test(t)?'wav':/mpeg|mp3/.test(t)?'mp3':/^audio\//.test(t)?'m4a':'mp4'};
const b64=b=>new Promise((res,rej)=>{const r=new FileReader();r.onload=()=>{const s=String(r.result);res(s.slice(s.indexOf(',')+1))};r.onerror=rej;r.readAsDataURL(b)});
const fileUri=id=>idx[id]&&base?base+idx[id]:null;
/* local file the web view can play, or the server copy while it still exists */
const src=id=>{const f=fileUri(id);if(f)try{return C().convertFileSrc(f)}catch(x){}return SRV(id)};
async function put(id,blob,type){if(!ok()||!id||!blob||idx[id])return;const F=PL().Filesystem,name=id+'.'+ext(type||blob.type),path=FOLD+'/'+name;
 for(let o=0;o<Math.max(blob.size,1);o+=CH){const d=await b64(blob.slice(o,o+CH));if(!o)await F.writeFile({path,data:d,directory:DIR,recursive:true});else await F.appendFile({path,data:d,directory:DIR})}
 idx[id]=name;save();await getBase()}
async function done(id){if(!/^t/.test(id))return;try{const tok=window.__idToken?await window.__idToken():'';if(!tok)return;
 await fetch((window.__PUSH_URL||'')+'/vid/done',{method:'POST',headers:{'Authorization':'Bearer '+tok,'Content-Type':'application/json'},body:JSON.stringify({id})})}catch(x){}}
const inflight={};
/* make sure a file is on this phone; resolves to its file:// path (or null) */
function ensure(id,type,mine){if(!ok()||!id||id==='local')return Promise.resolve(null);
 if(idx[id])return getBase().then(()=>fileUri(id));if(gone[id])return Promise.resolve(null);
 return inflight[id]||(inflight[id]=(async()=>{try{const r=await fetch(SRV(id));if(r.status===404){gone[id]=Date.now();save();return null}if(!r.ok)return null;
  const b=await r.blob();await put(id,b,type||r.headers.get('content-type'));if(!mine)done(id);return fileUri(id)}catch(x){console.warn('hkmedia',x);return null}finally{delete inflight[id]}})())}
let q=Promise.resolve();const seen={};
window.__hkKeep=function(chat,me){if(!ok()||!Array.isArray(chat))return;const lim=Date.now()-31*864e5;
 chat.forEach(m=>{if(!m||m.del||m._p||(m.t||0)<lim)return;const id=m.vid&&m.vid!=='local'?m.vid:m.afile&&m.afile!=='local'?m.afile:null;
  if(!id||idx[id]||gone[id]||seen[id])return;seen[id]=1;const mine=m.by===me;q=q.then(()=>ensure(id,m.vid?m.vt:m.at,mine)).catch(()=>{})})};
/* playback failed: tell the user only when the file really is gone */
function miss(id){if(!id||idx[id])return;fetch(SRV(id),{method:'HEAD'}).then(r=>{if(r.status===404){try{window.__app.toast(T)}catch(x){}}}).catch(()=>{})}
window.__hkMedia={src,put,ensure,miss,has:id=>!!idx[id]};
})();
