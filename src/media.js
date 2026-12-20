/* ---------- Media lives on the couple's phones (store app) ----------
   Chat videos / audio files and album photos are kept in the app's own storage on both phones.
   The push worker (/vid, R2) is only a courier: the receiving phone downloads a file, keeps it, then asks
   the worker to delete it (/vid/done). Undelivered files expire on the server (R2 lifecycle, "t" prefix).
   A phone that is missing a file (new phone, reinstall) asks for it in `mediareq`; the partner's phone
   sends its copy through the courier. Export / import writes everything into one backup file.
   Keys: chat media = the courier id ("t…"); album photo = "p"+docId (full), "q"+docId (thumbnail). */
(function(){
const C=()=>window.Capacitor,PL=()=>(C()&&C().Plugins)||{};
const ok=()=>!!(window.__NATIVE&&PL().Filesystem);
const A=()=>window.__app||{},DB=()=>A().db,ME=()=>A().me||'',OTHER=m=>m==='hassan'?'leen':m==='leen'?'hassan':'';
const PUSH=()=>window.__PUSH_URL||'';
const L=(document.documentElement.lang||'ar').slice(0,2);
const T={
 ar:{miss:'هذا الملف غير محفوظ على هذا الجهاز، ولم يعد موجودًا على الخادم.',bt:'نسخة احتياطية للصور والفيديو',
     bd:'صور الألبوم وصور المحادثة وفيديوهاتها ورسائلها الصوتية محفوظة على هاتفك. قبل تغيير الهاتف صدّرها في ملف واحد، ثم استوردها على الهاتف الجديد.',
     ex:'📤 تصدير',im:'📥 استيراد',exw:'جارٍ تجهيز النسخة… ',exd:'حُفظت النسخة في تطبيق «الملفات» ← على الـiPhone ← حكايتنا. انقلها إلى هاتفك الجديد أو إلى iCloud Drive.',
     exa:'حُفظت النسخة في مجلد Documents/Hikayatna. انقلها إلى هاتفك الجديد أو إلى Google Drive.',ex0:'لا توجد صور أو فيديوهات على هذا الهاتف بعد.',
     imw:'جارٍ الاستيراد… ',imd:'تم! رجعت كل الصور والفيديوهات.',imb:'هذا الملف ليس نسخة احتياطية من حكايتنا.',err:'لم ينجح، حاول مرة أخرى.',
     lot:'قبل تسجيل الخروج',lod:'صورك وفيديوهاتك محفوظة على هذا الهاتف. إذا كنت ستغيّر هاتفك، صدّر نسخة احتياطية أولًا ثم استوردها على الهاتف الجديد. (ويمكن أيضًا أن ترجع تلقائيًا من هاتف شريكك.)',
     loe:'📤 صدّر نسخة أولًا',loo:'تسجيل الخروج',lon:'إلغاء'},
 en:{miss:'This file isn’t saved on this device and is no longer on the server.',bt:'Photos & videos backup',
     bd:'Album photos and chat photos, videos and voice messages are kept on your phone. Before changing phones, export them into one file, then import it on the new phone.',
     ex:'📤 Export',im:'📥 Import',exw:'Preparing backup… ',exd:'Saved in the Files app → On My iPhone → Hikayatna. Move it to your new phone or to iCloud Drive.',
     exa:'Saved in Documents/Hikayatna. Move it to your new phone or to Google Drive.',ex0:'There are no photos or videos on this phone yet.',
     imw:'Importing… ',imd:'Done! All photos and videos are back.',imb:'This file isn’t a Hikayatna backup.',err:'That didn’t work, please try again.',
     lot:'Before you sign out',lod:'Your photos and videos are kept on this phone. If you’re changing phones, export a backup first and import it on the new phone. (They can also come back automatically from your partner’s phone.)',
     loe:'📤 Export first',loo:'Sign out',lon:'Cancel'},
 tr:{miss:'Bu dosya bu cihazda kayıtlı değil ve artık sunucuda da yok.',bt:'Fotoğraf ve video yedeği',
     bd:'Albüm fotoğrafları ile sohbet fotoğrafları, videoları ve sesli mesajları telefonunda saklanır. Telefon değiştirmeden önce hepsini tek dosyaya aktar, sonra yeni telefonda içe aktar.',
     ex:'📤 Dışa aktar',im:'📥 İçe aktar',exw:'Yedek hazırlanıyor… ',exd:'Dosyalar uygulaması → iPhone’umda → Hikayatna klasörüne kaydedildi. Yeni telefonuna veya iCloud Drive’a taşı.',
     exa:'Documents/Hikayatna klasörüne kaydedildi. Yeni telefonuna veya Google Drive’a taşı.',ex0:'Bu telefonda henüz fotoğraf veya video yok.',
     imw:'İçe aktarılıyor… ',imd:'Tamam! Tüm fotoğraflar ve videolar geri geldi.',imb:'Bu dosya bir Hikayatna yedeği değil.',err:'Olmadı, tekrar dene.',
     lot:'Çıkış yapmadan önce',lod:'Fotoğrafların ve videoların bu telefonda saklanıyor. Telefon değiştireceksen önce yedeği dışa aktar, sonra yeni telefonda içe aktar. (Partnerinin telefonundan otomatik olarak da geri gelebilirler.)',
     loe:'📤 Önce dışa aktar',loo:'Çıkış yap',lon:'Vazgeç'}
}[L==='en'||L==='tr'?L:'ar'];
const toast=t=>{try{A().toast(t)}catch(x){}};
const K='hk-med',DIR='LIBRARY',FOLD='hkmedia',CH=3145728;
let idx={},gone={},DEV='';try{DEV=localStorage.getItem(K+'-dev')||'';if(!DEV){DEV=Math.random().toString(36).slice(2,10);localStorage.setItem(K+'-dev',DEV)}}catch(x){DEV='d'+Date.now()}
try{idx=JSON.parse(localStorage.getItem(K)||'{}')}catch(x){}try{gone=JSON.parse(localStorage.getItem(K+'-g')||'{}')}catch(x){}
const save=()=>{try{localStorage.setItem(K,JSON.stringify(idx));localStorage.setItem(K+'-g',JSON.stringify(gone))}catch(x){}};
const SRV=id=>PUSH()+'/vid/'+encodeURIComponent(id);
let base=null,baseP=null;
const getBase=()=>base?Promise.resolve(base):baseP||(baseP=PL().Filesystem.getUri({path:FOLD,directory:DIR}).then(r=>(base=String(r.uri).replace(/\/?$/,'/'))).catch(()=>{baseP=null;return null}));
if(ok())getBase().then(()=>ping());
/* documents (chat): their own extension; anything else that isn't a photo / video / sound is kept as .bin
   (the real name travels in the message and Quick Look gets a copy under that name) */
const DOCX={'application/pdf':'pdf','application/msword':'doc','application/vnd.openxmlformats-officedocument.wordprocessingml.document':'docx',
 'application/vnd.ms-excel':'xls','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet':'xlsx','text/csv':'csv',
 'application/vnd.ms-powerpoint':'ppt','application/vnd.openxmlformats-officedocument.presentationml.presentation':'pptx',
 'text/plain':'txt','application/rtf':'rtf','application/zip':'zip','application/epub+zip':'epub','application/json':'json'};
const ext=t=>{t=String(t||'').toLowerCase().split(';')[0].trim();if(DOCX[t])return DOCX[t];if(/^(application|text)\//.test(t))return 'bin';return /jpe?g/.test(t)?'jpg':/png/.test(t)?'png':/webp/.test(t)?'webp':/quicktime/.test(t)?'mov':/webm/.test(t)?'webm':/ogg|opus/.test(t)?'ogg':/wav/.test(t)?'wav':/mpeg|mp3/.test(t)?'mp3':/^audio\//.test(t)?'m4a':'mp4'};
const typeOf=n=>{const e=String(n).split('.').pop();return {jpg:'image/jpeg',png:'image/png',webp:'image/webp',mov:'video/quicktime',webm:'video/webm',ogg:'audio/ogg',wav:'audio/wav',mp3:'audio/mpeg',m4a:'audio/mp4'}[e]||'video/mp4'};
const b64=b=>new Promise((res,rej)=>{const r=new FileReader();r.onload=()=>{const s=String(r.result);res(s.slice(s.indexOf(',')+1))};r.onerror=rej;r.readAsDataURL(b)});
const fileUri=k=>idx[k]&&base?base+idx[k]:null;
/* a URL the web view can show: the local file, or the server copy while it still exists */
const src=k=>{const f=fileUri(k);if(f)try{return C().convertFileSrc(f)}catch(x){}return SRV(k)};
let evT=0;const ping=()=>{clearTimeout(evT);evT=setTimeout(()=>{try{window.dispatchEvent(new Event('hkmedia'))}catch(x){}},250)};
async function writeChunks(path,dir,blob,append){const F=PL().Filesystem;for(let o=0;o<Math.max(blob.size,1);o+=CH){const d=await b64(blob.slice(o,o+CH));if(!o&&!append)await F.writeFile({path,data:d,directory:dir,recursive:true});else await F.appendFile({path,data:d,directory:dir})}}
async function put(k,blob,type){if(!ok()||!k||!blob)return;if(idx[k])return;const name=k+'.'+ext(type||blob.type);await writeChunks(FOLD+'/'+name,DIR,blob);idx[k]=name;save();await getBase();ping()}
async function drop(k){if(!idx[k])return;const name=idx[k];delete idx[k];save();try{await PL().Filesystem.deleteFile({path:FOLD+'/'+name,directory:DIR})}catch(x){}}
const blobOf=async k=>(await fetch(src(k))).blob();
async function token(){try{return window.__idToken?await window.__idToken():''}catch(x){return ''}}
/* chat files and album photos are encrypted before they reach the courier (e2e.js), once the couple's key is on */
const E2=()=>window.__e2e||null;
const encUp=async b=>{const E=E2();return E&&E.ready()?E.blobOut(b):b};
async function upload(blob,type){const tok=await token();const r=await fetch(PUSH()+'/vid?tmp=1',{method:'POST',headers:{'Authorization':'Bearer '+tok,'content-type':(t=>/^(video|audio|image)\//.test(t)?t:'application/octet-stream')(String(type||blob.type||'').split(';')[0].trim().toLowerCase())},body:blob});if(!r.ok)throw new Error(r.status===413?'size':'http');return (await r.json()).id}
async function done(cid){if(!/^t/.test(cid||''))return;try{const tok=await token();if(!tok)return;
 await fetch(PUSH()+'/vid/done',{method:'POST',headers:{'Authorization':'Bearer '+tok,'Content-Type':'application/json'},body:JSON.stringify({id:cid})})}catch(x){}}
function mkThumb(blob){return new Promise(res=>{const u=URL.createObjectURL(blob),im=new Image();im.onload=()=>{try{const W=im.naturalWidth,H=im.naturalHeight,m=Math.min(W,H),c=document.createElement('canvas');c.width=c.height=360;c.getContext('2d').drawImage(im,(W-m)/2,(H-m)/2,m,m,0,0,360,360);URL.revokeObjectURL(u);c.toBlob(b=>res(b),'image/jpeg',.72)}catch(x){res(null)}};im.onerror=()=>{URL.revokeObjectURL(u);res(null)};im.src=u})}
/* chat photo preview: keeps the photo's shape (longest side 520px) */
function mkPrev(blob,max,qq){max=max||520;return new Promise(res=>{const u=URL.createObjectURL(blob),im=new Image();im.onload=()=>{try{const W=im.naturalWidth,H=im.naturalHeight,f=Math.min(1,max/Math.max(W,H)),c=document.createElement('canvas');c.width=Math.max(1,Math.round(W*f));c.height=Math.max(1,Math.round(H*f));c.getContext('2d').drawImage(im,0,0,c.width,c.height);URL.revokeObjectURL(u);c.toBlob(b=>res(b),'image/jpeg',qq||.72)}catch(x){res(null)}};im.onerror=()=>{URL.revokeObjectURL(u);res(null)};im.src=u})}
/* ask the partner's phone for a file this phone doesn't have */
const asked={};
function request(k,type){const db=DB(),me=ME();if(!db||!me||asked[k])return;asked[k]=1;db.doc('mediareq/'+k).set({need:me,dev:DEV,t:Date.now(),type:type||'',cid:''}).catch(()=>{delete asked[k]})}
const inflight={};
/* make sure a file is on this phone; resolves to its file:// path (or null) */
function ensure(k,cid,type,mine,noReq){if(!ok()||!k||k==='local')return Promise.resolve(null);cid=cid||k;
 if(idx[k])return getBase().then(()=>fileUri(k));
 if(gone[cid]){if(!noReq)request(k,type);return Promise.resolve(null)}
 return inflight[k]||(inflight[k]=(async()=>{try{const r=await fetch(SRV(cid));
   if(r.status===404){gone[cid]=Date.now();save();if(!noReq)request(k,type);return null}if(!r.ok)return null;
   const ty=type||r.headers.get('content-type')||'';let b=await r.blob();if(E2())b=await E2().blobIn(b,ty);await put(k,b,ty);
   if(k[0]==='p'){const th=await mkThumb(b);if(th)await put('q'+k.slice(1),th,'image/jpeg')}
   else if(/^image\//.test(ty)&&k[0]!=='q'&&k[0]!=='r'&&!idx['r'+k]){const th=await mkPrev(b);if(th)await put('r'+k,th,'image/jpeg')}
   if(!mine)done(cid);return fileUri(k)}catch(x){console.warn('hkmedia',x);return null}finally{delete inflight[k]}})())}
let q=Promise.resolve();const seen={};const later=f=>{q=q.then(f).catch(()=>{})};
/* chat photos and voice notes: keys of the files kept on the phones.
   new ones: the courier id (m.ifile / m.aud with m.al); old ones (were in Firestore chatimg / chataudio): "i"+imgId, "a"+aud.
   m.ik / m.parts===0 = the old Firestore copy was removed after both phones saved it. "r"+key = the photo's preview. */
const imgK=m=>!m||m.stk||m.vid?'':m.ifile||m.ik||(m.imgId?'i'+m.imgId:'');
const audK=m=>!m||!m.aud?'':m.al?m.aud:'a'+m.aud;
const imgLoc=m=>!!(m&&(m.ifile||m.ik)),audLoc=m=>!!(m&&m.aud&&(m.al||m.parts===0));
/* the picture shown in the chat bubble: the preview on this phone, else the small one inside the message */
const thumb=m=>{const k=imgK(m);if(k&&base&&idx['r'+k])return src('r'+k);return m.img||''};
/* full photo / voice note URL on this phone ('' = not here; fetches it from the courier or asks the partner) */
async function fullUrl(m,kind,me){const k=kind==='a'?audK(m):imgK(m);if(!k)return '';
 if(idx[k]){await getBase();return src(k)}
 const loc=kind==='a'?audLoc(m):imgLoc(m),cid=kind==='a'?(m.al?m.aud:''):(m.ifile||'');
 if(!ok()){return cid?(E2()?E2().plainUrl(SRV(cid),kind==='a'?m.at:'image/jpeg'):SRV(cid)):''}
 if(cid){const p=await ensure(k,cid,kind==='a'?(m.at||'audio/mp4'):'image/jpeg',m.by===me);return p?src(k):''}
 if(loc){request(k,kind==='a'?(m.at||'audio/mp4'):'image/jpeg');toast(T.miss)}return ''}
/* send: keep it here, then hand it to the courier */
async function sendFile(blob,type,prevBlob){const cid=await upload(await encUp(blob),type);await put(cid,blob,type);if(prevBlob)await put('r'+cid,prevBlob,'image/jpeg');return cid}
/* tiny blurred stand-in kept inside the message once the real photo lives only on the phones */
function tiny(dataUrl){return new Promise(res=>{const im=new Image();im.onload=()=>{try{const f=Math.min(1,32/Math.max(im.naturalWidth,im.naturalHeight)),c=document.createElement('canvas');c.width=Math.max(1,Math.round(im.naturalWidth*f));c.height=Math.max(1,Math.round(im.naturalHeight*f));c.getContext('2d').drawImage(im,0,0,c.width,c.height);res(c.toDataURL('image/jpeg',.5))}catch(x){res('')}};im.onerror=()=>res('');im.src=dataUrl})}
/* old photos / voice notes in Firestore: copy them onto this phone; when both phones have them, remove the Firestore copy */
const cmig={};
async function pullOld(m,kind){const db=DB();if(!db)return;const k=kind==='a'?audK(m):imgK(m);if(!k||idx[k])return;
 if(kind==='i'){const d=await db.doc('chatimg/'+m.imgId).get();const x=d.exists&&(E2()?await E2().dataIn(d.data().data):d.data().data);if(!x||!/^data:image\//.test(x))return;
  const b=await (await fetch(x)).blob();await put(k,b,'image/jpeg');let pv=null;if(/^data:image\//.test(m.img||''))pv=await (await fetch(m.img)).blob();else pv=await mkPrev(b);if(pv)await put('r'+k,pv,'image/jpeg')}
 else{const n=m.parts||1,ps=await Promise.all([...Array(n)].map((_,i)=>db.doc('chataudio/'+(i?m.aud+'_'+i:m.aud)).get()));if(!ps.every(x=>x.exists))return;
  const d=E2()?await E2().audIn(ps.map(x=>x.data().data)):ps.map(x=>x.data().data).join('');if(!/^data:/.test(d))return;const b=await (await fetch(d)).blob();await put(k,b,b.type||'audio/mp4')}}
function migOne(m,me){if(!m||!m.id||m.del||m._p)return;const db=DB();if(!db)return;
 [['i',m.imgId&&!m.ik&&!m.ifile&&!m.stk&&!m.vid],['a',m.aud&&!m.al&&m.parts!==0]].forEach(([kind,old])=>{if(!old)return;const k=kind==='a'?audK(m):imgK(m),hv='hv'+kind+'_';
  if(!idx[k]){if(!seen['m'+k]){seen['m'+k]=1;later(()=>pullOld(m,kind))}return}
  if(!m[hv+me]){if(!cmig[k]){cmig[k]=1;db.collection('chat').doc(m.id).update({[hv+me]:1}).catch(()=>{delete cmig[k]})}return}
  if(m[hv+'hassan']&&m[hv+'leen']&&!cmig['f'+k]){cmig['f'+k]=1;later(async()=>{
   if(kind==='i'){const t=/^data:image\//.test(m.img||'')?await tiny(m.img):'';const ch={ik:k,imgId:'',img:t||m.img||''};await db.collection('chat').doc(m.id).update(E2()?await E2().patch(m,ch):ch);try{await db.doc('chatimg/'+m.imgId).delete()}catch(x){}}
   else{await db.collection('chat').doc(m.id).update({parts:0});for(let i=0;i<(m.parts||1);i++)try{await db.doc('chataudio/'+(i?m.aud+'_'+i:m.aud)).delete()}catch(x){}}})}})}
/* chat: keep every photo / voice note, and every video / audio file of the last month */
let lastChat=null;
window.__hkKeep=function(chat,me){if(!ok()||!Array.isArray(chat))return;lastChat=chat;const lim=Date.now()-31*864e5;
 chat.forEach(m=>{if(!m||m._p)return;
  if(m.del){(Array.isArray(m.dk)?m.dk:[]).forEach(k=>{if(typeof k==='string'&&idx[k])later(()=>drop(k))});return}
  const mine=m.by===me;
  const ik=imgK(m);if(ik&&imgLoc(m)&&!idx[ik]&&!seen[ik]){seen[ik]=1;later(()=>m.ifile?ensure(ik,m.ifile,'image/jpeg',mine):(request(ik,'image/jpeg'),null))}
  else if(ik&&idx[ik]&&!idx['r'+ik]&&!seen['r'+ik]){seen['r'+ik]=1;later(async()=>{const pv=await mkPrev(await blobOf(ik));if(pv)await put('r'+ik,pv,'image/jpeg')})}
  const ak=audK(m);if(ak&&audLoc(m)&&!idx[ak]&&!seen[ak]){seen[ak]=1;later(()=>m.al?ensure(ak,m.aud,m.at||'audio/mp4',mine):(request(ak,m.at||'audio/mp4'),null))}
  if(partnerVault)migOne(m,me);
  if((m.t||0)<lim)return;const id=m.vid&&m.vid!=='local'?m.vid:m.afile&&m.afile!=='local'?m.afile:m.dfile&&m.dfile!=='local'?m.dfile:null;
  if(!id||idx[id]||seen[id])return;seen[id]=1;later(()=>ensure(id,id,m.vid?m.vt:m.afile?m.at:(m.dt||'application/octet-stream'),mine))});startReq();oldPass(me)};
/* once per launch: find old photos / voice notes anywhere in the chat history (not only the loaded messages) */
let oldRun=false;
function oldPass(me){if(oldRun||!partnerVault||!ok())return;let f='';try{f=localStorage.getItem(K+'-old')}catch(x){}if(f==='1')return;oldRun=true;
 setTimeout(async()=>{try{const db=DB();if(!db||!db.collection('chat').where)return;const a=await db.collection('chat').where('imgId','>','').get(),b=await db.collection('chat').where('parts','>',0).get();
  const L=[...a.docs,...b.docs].map(d=>({...d.data(),id:d.id}));if(!L.length){try{localStorage.setItem(K+'-old','1')}catch(x){}return}
  L.forEach(m=>migOne(m,me))}catch(x){console.warn('hkmedia old',x)}},8000)}
/* album: show local thumbnails, fetch new photos, move old server photos onto both phones */
const migr={};
window.__hkAlbum=function(list,me){if(!Array.isArray(list))return;
 list.forEach(p=>{if(p.loc&&idx['q'+p.id])p.thumb=src('q'+p.id)});
 if(!ok()||!me)return;startReq();
 list.forEach(p=>{const k='p'+p.id;
  if(p.loc){if(!idx[k]&&!seen[k]){seen[k]=1;later(()=>p.cid?ensure(k,p.cid,'image/jpeg',p.by===me):(request(k,'image/jpeg'),null))}return}
  if(!partnerVault)return;
  if(idx[k]&&idx['q'+p.id]){if(!p['h_'+me]&&!migr[k]){migr[k]=1;DB().doc('photos/'+p.id).set({['h_'+me]:1},{merge:true}).catch(()=>{delete migr[k]})}
   else if(p.h_hassan&&p.h_leen&&!migr['f'+k]){migr['f'+k]=1;later(async()=>{await DB().doc('photos/'+p.id).set({loc:1,thumb:'',cid:''},{merge:true});try{await DB().doc('photoFull/'+p.id).delete()}catch(x){}})}return}
  if(seen[k])return;seen[k]=1;
  later(async()=>{const s=await DB().doc('photoFull/'+p.id).get();let d=s.exists&&s.data().data;if(d&&E2()&&E2().isB(d))d=await E2().dataIn(d);if(!d||!/^data:image\//.test(d))return;
   await put(k,await (await fetch(d)).blob(),'image/jpeg');
   if(/^data:image\//.test(p.thumb||''))await put('q'+p.id,await (await fetch(p.thumb)).blob(),'image/jpeg');else{const th=await mkThumb(await blobOf(k));if(th)await put('q'+p.id,th,'image/jpeg')}})})};
/* chat meta: remember whether the partner's phone keeps media too, and say that this one does */
let partnerVault=false,flagT=0;
window.__hkMeta=function(cm,me){if(!cm||!me)return;const o=OTHER(me),pv=partnerVault;partnerVault=!!(o&&cm[o]&&cm[o].vault);if(partnerVault&&!pv&&lastChat)setTimeout(()=>window.__hkKeep(lastChat,me),0);
 if(ok()&&!(cm[me]&&cm[me].vault)&&Date.now()-flagT>15000){flagT=Date.now();const db=DB();if(db)db.doc('chatmeta/'+me).set({vault:1},{merge:true}).catch(()=>{})}};
/* new album photo: keep it here, send it through the courier (only when the partner's phone keeps media too) */
const canLocal=()=>{try{return ok()&&partnerVault&&localStorage.getItem('hk-vid')==='1'}catch(x){return false}};
async function addPhoto(id,fullBlob,thumbBlob){await put('p'+id,fullBlob,'image/jpeg');if(thumbBlob)await put('q'+id,thumbBlob,'image/jpeg');return upload(await encUp(fullBlob),'image/jpeg')}
/* requests between the two phones */
let reqOn=false;const giving={};
function startReq(){const db=DB(),me=ME();if(reqOn||!ok()||!db||!me)return;reqOn=true;
 try{db.collection('mediareq').onSnapshot(s=>s.docs.forEach(d=>later(()=>onReq(d.id,d.data()))),()=>{reqOn=false})}catch(x){reqOn=false}}
async function onReq(k,d){const db=DB(),me=ME();if(!d||!db||!me)return;
 if(d.dev===DEV){if(idx[k]){db.doc('mediareq/'+k).delete().catch(()=>{});return}
  if(d.cid){const p=await ensure(k,d.cid,d.type,false,true);if(p)db.doc('mediareq/'+k).delete().catch(()=>{});else if(gone[d.cid])db.doc('mediareq/'+k).set({need:me,dev:DEV,t:Date.now(),type:d.type||'',cid:''}).catch(()=>{})}
  return}
 if(d.need&&!d.cid&&idx[k]&&!giving[k]){giving[k]=1;try{const b0=await blobOf(k),b=await encUp(b0);const cid=await upload(b,d.type||typeOf(idx[k]));await db.doc('mediareq/'+k).set({...d,cid,from:me,gt:Date.now()})}catch(x){}delete giving[k]}}
/* playback failed: tell the user only when the file really is gone */
function miss(k){if(!k||idx[k])return;fetch(SRV(k),{method:'HEAD'}).then(r=>{if(r.status===404){toast(T.miss);request(k,'')}}).catch(()=>{})}
async function dataUrl(k){const b=await blobOf(k);return new Promise((res,rej)=>{const r=new FileReader();r.onload=()=>res(String(r.result));r.onerror=rej;r.readAsDataURL(b)})}

/* ---- export / import: one file with everything kept on this phone ----
   format: "HKB1" + 10-digit header length + JSON header {v,t,files:[[key,name,size]]} + the files' bytes */
const enc=new TextEncoder();
async function exportAll(){if(!ok())return;const keys=Object.keys(idx);if(!keys.length){toast(T.ex0);return}
 await getBase();const files=[];for(const k of keys){try{const b=await blobOf(k);files.push([k,idx[k],b])}catch(x){}}
 const head=enc.encode(JSON.stringify({v:1,t:Date.now(),files:files.map(f=>[f[0],f[1],f[2].size])}));
 const d=new Date(),p=n=>String(n).padStart(2,'0'),name='Hikayatna/hikayatna-backup-'+d.getFullYear()+'-'+p(d.getMonth()+1)+'-'+p(d.getDate())+'.hkb';
 await writeChunks(name,'DOCUMENTS',new Blob([enc.encode('HKB1'+String(head.length).padStart(10,'0')),head]));
 for(let i=0;i<files.length;i++){toast(T.exw+(i+1)+' / '+files.length);await writeChunks(name,'DOCUMENTS',files[i][2],true)}
 let ios=false;try{ios=C().getPlatform()==='ios'}catch(x){}
 A().open('<h2>✅</h2><p class="small" style="line-height:1.7">'+(ios?T.exd:T.exa)+'</p><div class="acts"><button class="btn pri" type="button" onclick="window.__app.close()">OK</button></div>')}
async function importFile(f){if(!ok()||!f)return;try{
 const h=await f.slice(0,14).text();if(h.slice(0,4)!=='HKB1'){toast(T.imb);return}
 const n=+h.slice(4,14),head=JSON.parse(await f.slice(14,14+n).text());let off=14+n,i=0;
 for(const [k,name,size] of head.files||[]){i++;toast(T.imw+i+' / '+head.files.length);if(!idx[k]&&/^[A-Za-z0-9_-]+$/.test(k))await put(k,f.slice(off,off+size),typeOf(name));off+=size}
 gone={};save();ping();toast(T.imd)}catch(x){console.warn('import',x);toast(T.err)}}
function pickImport(){const i=document.createElement('input');i.type='file';i.onchange=()=>{const f=i.files&&i.files[0];if(f)importFile(f)};i.click()}

/* settings block (next to auto-save) */
function block(){const d=document.createElement('div');d.className='srow';d.style.display='block';d.id='hkbk';
 d.innerHTML='<label class="l">'+T.bt+'</label><p class="small" style="margin:2px 0 8px;opacity:.8;line-height:1.6">'+T.bd+'</p><div class="acts" style="margin-top:0"><button type="button" class="btn" data-hk="ex">'+T.ex+'</button><button type="button" class="btn" data-hk="im">'+T.im+'</button></div>';
 d.addEventListener('click',e=>{const b=e.target.closest('[data-hk]');if(!b)return;if(b.dataset.hk==='ex')exportAll().catch(x=>{console.warn(x);toast(T.err)});else pickImport()});return d}
function inject(){if(!ok())return;const bk=document.getElementById('bk');if(!bk||document.getElementById('hkbk'))return;
 const as=document.getElementById('asv');if(as&&as.parentNode){as.parentNode.insertBefore(block(),as.nextSibling);return}
 const acts=bk.closest('.acts');if(acts&&acts.parentNode)acts.parentNode.insertBefore(block(),acts)}
new MutationObserver(()=>inject()).observe(document.documentElement,{childList:true,subtree:true});
/* sign-out reminder */
setInterval(()=>{const lo=window.__logout;if(!lo||lo.__hk)return;const w=function(){if(!ok()||!Object.keys(idx).length)return lo.apply(this,arguments);
 A().open('<h2>'+T.lot+'</h2><p class="small" style="line-height:1.7">'+T.lod+'</p><div class="acts" style="flex-wrap:wrap"><button class="btn pri" type="button" id="hklx">'+T.loe+'</button><button class="btn" type="button" id="hklo">'+T.loo+'</button><button class="btn" type="button" id="hkln">'+T.lon+'</button></div>');
 const g=id=>document.getElementById(id);g('hkln').onclick=()=>A().close();g('hklx').onclick=()=>{A().close();exportAll().catch(()=>toast(T.err))};g('hklo').onclick=()=>{A().close();lo()}};
 w.__hk=1;window.__logout=w},1500);
window.__hkMedia={ok,src,put,drop,ensure,miss,dataUrl,addPhoto,canLocal,exportAll,importFile,has:k=>!!idx[k],imgK,audK,imgLoc,audLoc,thumb,fullUrl,sendFile,mkPrev,tiny};
})();
