/* ---------- محادثتنا: end-to-end encryption (Hassan asked 2026-12-19) ----------
   One AES-256-GCM "chat key" per couple encrypts what the chat says. Firebase, the courier (/vid) and the push service
   only ever see ciphertext. Everything lives in couples/<cid>/e2e/:
     dev_<id>        {pub, role, plat, t, has}  one device: ECDH P-256 public key (raw, base64); has = chat key ids it holds
     g_<id>_<kid>    {kid, to, from, fpub, iv, w, t}  chat key <kid> for device <id>, wrapped by a device that has it:
                     ECDH(from, to) -> HKDF-SHA256 -> AES-GCM. Any device with the key hands it to new devices
                     (the partner's new phone, or my own) as soon as it sees them.
     meta            {kid, by, t}               the couple's chat key id; created once, in a transaction
     rec             {kid, salt, it, iv, w, t}  the chat key wrapped with the recovery code (PBKDF2-SHA256)
     mig             {dev, t, n, done}          who is encrypting the old messages (a lease), and how far
   It switches on by itself once both partners have opened a version that knows it (dev_ docs of both roles).
   Until then nothing changes, so a partner on an old version never sees empty bubbles.
   Messages: the secret fields (SF) move into m.e = {v:1,k:kid,i:iv,c:ct}, additional data 'm|<by>|<cid>'.
   Short strings (reactions, photo / voice data kept in Firestore, notification text, live position):
   'hke1:<kid>:<iv>:<ct>'. Courier files: 'HKE1' + kid length + kid + iv + ciphertext.
   On the device: IndexedDB 'hk-e2e' (the web app's service worker reads it to show notifications) and, in the iPhone
   app, the Keychain shared with the notification extension (hke2e bridge, HKE2E.swift).
   The recovery code (24 characters, 120 bits) is shown once to whoever's phone turns encryption on; a new one can be
   made any time from the explanation (tap the 🔒 note at the start of the chat).
   Encryption is not a setting: it turns on by itself once both partners have a version that has it (Hassan, 2026-12-20:
   everything in the chat, like WhatsApp). Covered: messages (text, photos, videos, voice notes, files, stickers,
   locations, replies, edits, reactions), live location, custom stickers, and the offer/answer that set up a call. */
(function(){
const S=window.crypto&&crypto.subtle;
if(!S||!window.indexedDB){window.__e2e=null;return}
const A=()=>window.__app||{},DB=()=>A().db,ME=()=>A().me||'',CID=()=>A().cid||'';
const LG=(document.documentElement.lang||'ar').slice(0,2);
const TT={
 ar:{lock:'🔒 رسالة مشفّرة، بانتظار المفتاح',nokey:'لحظة، يجري تجهيز التشفير… حاول بعد قليل',menu:'التشفير',
     onT:'محادثتكما مشفّرة من طرف إلى طرف 🔒',
     onB:'كل ما في «محادثتنا» مشفّر تلقائيًا: الرسائل والصور والفيديوهات والتسجيلات الصوتية والملصقات والمواقع والمكالمات الصوتية ومكالمات الفيديو. يُشفَّر كل شيء على هاتفيكما قبل إرساله، ولا يستطيع أحد غيركما قراءته أو سماعه، ولا حتى نحن.',
     note:'🔒 الرسائل والمكالمات مشفّرة من طرف إلى طرف. لا أحد غيركما يستطيع قراءتها أو سماعها، ولا حتى حكايتنا. اضغط لمعرفة المزيد.',
     waitT:'بانتظار مفتاح التشفير ⏳',waitB:'بمجرد أن يفتح شريكك التطبيق، يرسل هاتفه المفتاح إلى هذا الجهاز تلقائيًا. وإن كان معك رمز الاسترجاع، يمكنك استعادة الرسائل الآن.',
     offT:'التشفير من طرف إلى طرف',offB:'سيعمل تلقائيًا بمجرد أن يفتح شريكك النسخة الجديدة من التطبيق.',
     codeT:'رمز الاسترجاع 🔑',codeB:'أصبحت محادثتكما مشفّرة من طرف إلى طرف. احفظ هذا الرمز في مكان آمن (صوّره أو اكتبه): إن فقدتما هاتفيكما معًا، فهو الطريقة الوحيدة لاستعادة الرسائل. لا يعرفه أحد غيركما، ولا حتى نحن.',
     copy:'انسخ الرمز',copied:'تم نسخ الرمز ✅',done:'حفظته ✓',newCode:'أنشئ رمز استرجاع جديدًا',newQ:'سيتوقف الرمز القديم عن العمل. هل أنت متأكد؟',
     enter:'لديّ رمز الاسترجاع',enterT:'استعادة الرسائل',enterB:'اكتب رمز الاسترجاع (٢٤ حرفًا ورقمًا):',enterGo:'استعِد الرسائل',
     bad:'الرمز غير صحيح، حاول مرة أخرى',back:'تمت استعادة الرسائل 🔒',close:'حسنًا',noRec:'لا يوجد رمز استرجاع محفوظ لهذه المحادثة.',
     mig:'جارٍ تشفير الرسائل القديمة… ',reset:'ليس لديّ الرمز، ابدأ بمفتاح جديد',
     resetQ:'لن تُقرأ الرسائل المشفّرة القديمة على هذا الجهاز. إن كان المفتاح على هاتف شريكك، فالأفضل انتظاره. هل تريد فعلًا البدء بمفتاح جديد؟',
     nb:'رسالة جديدة 💬'},
 en:{lock:'🔒 Encrypted message, waiting for the key',nokey:'One moment, setting up encryption… try again shortly',menu:'Encryption',
     onT:'Your chat is end-to-end encrypted 🔒',
     onB:'Everything in your chat is encrypted automatically: messages, photos, videos, voice notes, stickers, locations, voice and video calls. It is all encrypted on your phones before it leaves, and nobody else can read or hear it, not even us.',
     note:'🔒 Messages and calls are end-to-end encrypted. Nobody else can read or listen to them, not even Hikayatna. Tap to learn more.',
     waitT:'Waiting for the encryption key ⏳',waitB:'As soon as your partner opens the app, their phone sends the key to this device. If you have the recovery code, you can bring the messages back now.',
     offT:'End-to-end encryption',offB:'It turns on by itself as soon as your partner opens the new version of the app.',
     codeT:'Recovery code 🔑',codeB:'Your chat is now end-to-end encrypted. Keep this code somewhere safe (take a picture or write it down): if both of your phones are lost, it is the only way to get the messages back. Nobody else knows it, not even us.',
     copy:'Copy code',copied:'Code copied ✅',done:'I saved it ✓',newCode:'Make a new recovery code',newQ:'The old code will stop working. Are you sure?',
     enter:'I have the recovery code',enterT:'Bring back the messages',enterB:'Type the recovery code (24 letters and digits):',enterGo:'Bring them back',
     bad:'That code isn’t right, please try again',back:'Messages are back 🔒',close:'OK',noRec:'There is no recovery code saved for this chat.',
     mig:'Encrypting older messages… ',reset:'I don’t have the code, start a new key',
     resetQ:'Older encrypted messages won’t be readable on this device. If your partner’s phone has the key, better wait for it. Start a new key anyway?',
     nb:'New message 💬'},
 tr:{lock:'🔒 Şifreli mesaj, anahtar bekleniyor',nokey:'Bir saniye, şifreleme hazırlanıyor… birazdan tekrar dene',menu:'Şifreleme',
     onT:'Sohbetiniz uçtan uca şifreli 🔒',
     onB:'Sohbetinizdeki her şey otomatik olarak şifrelenir: mesajlar, fotoğraflar, videolar, sesli mesajlar, çıkartmalar, konumlar, sesli ve görüntülü aramalar. Hepsi telefonlarınızdan çıkmadan şifrelenir; sizden başka kimse okuyamaz ya da dinleyemez, biz bile.',
     note:'🔒 Mesajlar ve aramalar uçtan uca şifrelidir. Sizden başka kimse okuyamaz ya da dinleyemez, Hikayatna bile. Daha fazlası için dokun.',
     waitT:'Şifreleme anahtarı bekleniyor ⏳',waitB:'Partnerin uygulamayı açar açmaz telefonu anahtarı bu cihaza gönderir. Kurtarma kodun varsa mesajları şimdi geri getirebilirsin.',
     offT:'Uçtan uca şifreleme',offB:'Partnerin uygulamanın yeni sürümünü açtığında kendiliğinden açılır.',
     codeT:'Kurtarma kodu 🔑',codeB:'Sohbetiniz artık uçtan uca şifreli. Bu kodu güvenli bir yerde sakla (fotoğrafını çek ya da yaz): iki telefon da kaybolursa mesajları geri getirmenin tek yolu bu. Senden başka kimse bilmiyor, biz bile.',
     copy:'Kodu kopyala',copied:'Kod kopyalandı ✅',done:'Kaydettim ✓',newCode:'Yeni kurtarma kodu oluştur',newQ:'Eski kod artık çalışmayacak. Emin misin?',
     enter:'Kurtarma kodum var',enterT:'Mesajları geri getir',enterB:'Kurtarma kodunu yaz (24 harf ve rakam):',enterGo:'Geri getir',
     bad:'Kod doğru değil, tekrar dene',back:'Mesajlar geri geldi 🔒',close:'Tamam',noRec:'Bu sohbet için kayıtlı kurtarma kodu yok.',
     mig:'Eski mesajlar şifreleniyor… ',reset:'Kodum yok, yeni anahtar başlat',
     resetQ:'Eski şifreli mesajlar bu cihazda okunamayacak. Partnerinin telefonunda anahtar varsa onu beklemek daha iyi. Yine de yeni anahtar başlatılsın mı?',
     nb:'Yeni mesaj 💬'}};
const T=TT[LG==='en'||LG==='tr'?LG:'ar'];
const te=new TextEncoder(),td=new TextDecoder();
const b64=u=>{u=u instanceof Uint8Array?u:new Uint8Array(u);let s='';for(let i=0;i<u.length;i+=0x8000)s+=String.fromCharCode.apply(null,u.subarray(i,i+0x8000));return btoa(s)};
const ub64=s=>{const b=atob(s),u=new Uint8Array(b.length);for(let i=0;i<b.length;i++)u[i]=b.charCodeAt(i);return u};
const rnd=n=>crypto.getRandomValues(new Uint8Array(n));
const AL='abcdefghijkmnpqrstuvwxyz23456789',rid=n=>Array.from(rnd(n||10),x=>AL[x&31]).join('');
const gcm=(iv,aad)=>aad?{name:'AES-GCM',iv,additionalData:te.encode(aad)}:{name:'AES-GCM',iv};
const ROLES=['hassan','leen'];
const log=(...a)=>{try{console.log('[e2e]',...a)}catch(x){}};

/* ---- device storage ---- */
const IDB={p:null,
 open(){return this.p||(this.p=new Promise((res,rej)=>{const r=indexedDB.open(window.__e2eIdbName||'hk-e2e',1);r.onupgradeneeded=()=>{try{r.result.createObjectStore('kv')}catch(x){}};r.onsuccess=()=>res(r.result);r.onerror=()=>{this.p=null;rej(r.error)}}))},
 async get(k){const d=await this.open();return new Promise((res,rej)=>{const q=d.transaction('kv').objectStore('kv').get(k);q.onsuccess=()=>res(q.result);q.onerror=()=>rej(q.error)})},
 async put(k,v){const d=await this.open();return new Promise((res,rej)=>{const t=d.transaction('kv','readwrite');t.objectStore('kv').put(v,k);t.oncomplete=()=>res();t.onerror=()=>rej(t.error);t.onabort=()=>rej(t.error)})},
 async del(k){const d=await this.open();return new Promise((res,rej)=>{const t=d.transaction('kv','readwrite');t.objectStore('kv').delete(k);t.oncomplete=()=>res();t.onerror=()=>rej(t.error);t.onabort=()=>rej(t.error)})}};
const NB=(()=>{try{return window.__NATIVE&&window.webkit&&window.webkit.messageHandlers&&window.webkit.messageHandlers.hke2e||null}catch(x){return null}})();
const nat=(op,a)=>NB?Promise.resolve().then(()=>NB.postMessage(Object.assign({op},a||{}))).catch(()=>null):Promise.resolve(null);

const st={dev:null,ring:{},keys:new Map(),cur:'',meta:null,rec:null,mig:null,devs:{},grants:{},cid:'',me:'',unsub:null,on:false,loaded:false,migRun:false,migN:0};
let loadP=null;
/* What this phone knows about each couple's chat: the key id once encryption is on, '0' when the server said it is off.
   2026-12-22: right after opening the app, before the first answer about e2e/ had arrived, "on" was still false and a
   message sent in that moment went out unencrypted. Now the last known state counts from the first instant, and without
   any knowledge the message waits for the answer (gate) */
const onK=c=>'hk-e2e-on-'+c,onGet=c=>{try{return localStorage.getItem(onK(c))||''}catch(x){return ''}},onSet=(c,v)=>{try{if(onGet(c)!==v)localStorage.setItem(onK(c),v)}catch(x){}};
const noKey=()=>Object.assign(new Error(T.nokey),{e2e:1});
async function gate(){if(st.dead||!CID())return;if(!st.cid)begin();if(!loadP)load();await loadP;const kn=onGet(st.cid);
 if(!st.on&&!st.seen&&st.first)await Promise.race([st.first,new Promise(r=>setTimeout(r,kn==='0'?2500:9000))]);
 if(!st.on&&!st.seen&&kn!=='0'&&st.first)throw noKey()}
/* the key everything is sealed with, or an error: once the chat is encrypted nothing leaves in the clear */
async function sealReady(){await gate();if(!st.on)return false;if(!st.keys.has(st.cur))throw noKey();return true}
async function devInit(){let d=null;try{d=await IDB.get('dev')}catch(x){}
 if(!d||!d.id||!d.priv||!d.pub){const kp=await S.generateKey({name:'ECDH',namedCurve:'P-256'},false,['deriveBits']);d={id:rid(12),priv:kp.privateKey,pub:b64(await S.exportKey('raw',kp.publicKey)),t:Date.now()};await IDB.put('dev',d)}
 return d}
/* a chat key this device now holds: kept in IndexedDB and in the iPhone Keychain, before anything is encrypted with it */
async function addKey(kid,raw,cid,fromNative){const key=await S.importKey('raw',raw,{name:'AES-GCM'},true,['encrypt','decrypt']);
 st.keys.set(kid,key);st.ring[kid]={cid:cid||st.cid||'',key,t:Date.now()};await IDB.put('ring',st.ring);
 if(!fromNative)await nat('put',{kid,raw:b64(raw),cid:cid||st.cid||''})}
function load(){return loadP||(loadP=(async()=>{try{st.dev=await devInit();let r={};try{r=await IDB.get('ring')||{}}catch(x){}
  st.ring=r;for(const k in r)if(r[k]&&r[k].key)st.keys.set(k,r[k].key);
  const n=await nat('all');if(n&&n.keys)for(const k in n.keys){const v=n.keys[k];if(!st.keys.has(k)&&v&&v.raw)try{await addKey(k,ub64(v.raw),v.cid||'',true)}catch(x){}}
  /* the iPhone app had keys only in IndexedDB (e.g. made before the Keychain bridge): copy them into the Keychain */
  if(NB&&n&&n.keys)for(const [k,key] of st.keys)if(!n.keys[k])try{await nat('put',{kid:k,raw:b64(await S.exportKey('raw',key)),cid:(st.ring[k]||{}).cid||''})}catch(x){}
  st.loaded=true}catch(x){log('load',x);st.loaded=!!st.dev}})())}

/* ---- primitives ---- */
async function sealObj(obj,aad){const key=st.keys.get(st.cur);if(!key)throw new Error('e2e-nokey');const iv=rnd(12);
 const c=await S.encrypt(gcm(iv,aad),key,te.encode(JSON.stringify(obj)));return {v:1,k:st.cur,i:b64(iv),c:b64(c)}}
async function openObj(e,aad){const key=st.keys.get(e&&e.k);if(!key)throw new Error('e2e-nokey');
 const p=await S.decrypt(gcm(ub64(e.i),aad),key,ub64(e.c));return JSON.parse(td.decode(p))}
const isS=s=>typeof s==='string'&&s.slice(0,5)==='hke1:';
async function sealS(str,aad){const key=st.keys.get(st.cur);if(!key)throw new Error('e2e-nokey');const iv=rnd(12);
 const c=await S.encrypt(gcm(iv,aad),key,te.encode(String(str)));return 'hke1:'+st.cur+':'+b64(iv)+':'+b64(c)}
async function openS(s,aad){if(!isS(s))return s;const p=s.split(':');const key=st.keys.get(p[1]);if(!key)throw new Error('e2e-nokey');
 return td.decode(await S.decrypt(gcm(ub64(p[2]),aad),key,ub64(p[3])))}
const MAG=[72,75,69,49];// "HKE1"
function isEncBuf(u){u=u instanceof Uint8Array?u:new Uint8Array(u);return u.length>18&&u[0]===MAG[0]&&u[1]===MAG[1]&&u[2]===MAG[2]&&u[3]===MAG[3]}
async function sealBuf(buf){const key=st.keys.get(st.cur);if(!key)throw new Error('e2e-nokey');const iv=rnd(12),kb=te.encode(st.cur);
 const c=new Uint8Array(await S.encrypt({name:'AES-GCM',iv},key,buf));const out=new Uint8Array(5+kb.length+12+c.length);
 out.set(MAG,0);out[4]=kb.length;out.set(kb,5);out.set(iv,5+kb.length);out.set(c,17+kb.length);return out}
async function openBuf(buf){const u=buf instanceof Uint8Array?buf:new Uint8Array(buf);if(!isEncBuf(u))return u;const n=u[4],kid=td.decode(u.subarray(5,5+n));
 const key=st.keys.get(kid);if(!key)throw new Error('e2e-nokey');return new Uint8Array(await S.decrypt({name:'AES-GCM',iv:u.subarray(5+n,17+n)},key,u.subarray(17+n)))}

/* ---- keys between devices ---- */
async function grantKey(kid,from,peerPub,toId,salt){const peer=await S.importKey('raw',ub64(peerPub),{name:'ECDH',namedCurve:'P-256'},false,[]);
 const bits=await S.deriveBits({name:'ECDH',public:peer},st.dev.priv,256);const hk=await S.importKey('raw',bits,'HKDF',false,['deriveKey']);
 return S.deriveKey({name:'HKDF',hash:'SHA-256',salt:te.encode(salt),info:te.encode('hk-e2e-grant|'+toId)},hk,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])}
async function giveTo(d,kid){const key=st.keys.get(kid);if(!key)return;const raw=new Uint8Array(await S.exportKey('raw',key));
 const wk=await grantKey(kid,st.dev.id,d.pub,d.id,kid);const iv=rnd(12);
 const w=await S.encrypt(gcm(iv,'g|'+d.id+'|'+kid),wk,raw);
 await DB().doc('e2e/g_'+d.id+'_'+kid).set({kid,to:d.id,from:st.dev.id,fpub:st.dev.pub,iv:b64(iv),w:b64(w),t:Date.now()});log('gave',kid,'to',d.id,d.role)}
async function takeGrant(g){const wk=await grantKey(g.kid,g.from,g.fpub,st.dev.id,g.kid);
 const raw=new Uint8Array(await S.decrypt(gcm(ub64(g.iv),'g|'+st.dev.id+'|'+g.kid),wk,ub64(g.w)));if(raw.length!==32)throw new Error('len');
 await addKey(g.kid,raw,st.cid);log('took',g.kid,'from',g.from)}

/* ---- recovery code: 24 characters of Crockford base32 = 120 bits ---- */
const CR='0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const codeNorm=s=>String(s||'').toUpperCase().replace(/[OØ]/g,'0').replace(/[IL]/g,'1').replace(/U/g,'V').replace(/[^0-9A-Z]/g,'');
const codeFmt=c=>c.replace(/(.{4})(?=.)/g,'$1-');
async function recKey(code,salt,it){const km=await S.importKey('raw',te.encode(codeNorm(code)),'PBKDF2',false,['deriveKey']);
 return S.deriveKey({name:'PBKDF2',salt,iterations:it,hash:'SHA-256'},km,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])}
async function recMake(){const kid=st.cur,key=st.keys.get(kid);if(!key)throw new Error('e2e-nokey');
 const code=Array.from(rnd(24),x=>CR[x&31]).join(''),salt=rnd(16),it=210000,iv=rnd(12);
 const k=await recKey(code,salt,it),w=await S.encrypt(gcm(iv,'rec|'+kid),k,await S.exportKey('raw',key));
 const d={kid,salt:b64(salt),it,iv:b64(iv),w:b64(w),t:Date.now(),by:ME()};await DB().doc('e2e/rec').set(d);st.rec=d;return code}
async function recUse(code){const r=st.rec;if(!r||codeNorm(code).length!==24)return false;
 try{const k=await recKey(code,ub64(r.salt),r.it||210000);const raw=new Uint8Array(await S.decrypt(gcm(ub64(r.iv),'rec|'+r.kid),k,ub64(r.w)));
  await addKey(r.kid,raw,st.cid);kick();redraw();return true}catch(x){return false}}

/* ---- the couple's state: one listener on e2e/, then step() decides what this device should do ---- */
const HOLD=true;let stepBusy=false,stepAgain=false,kickT=0;
function kick(){clearTimeout(kickT);kickT=setTimeout(step,60)}
function onDocs(docs,srv){const devs={},grants={};let meta=null,rec=null,mig=null;
 docs.forEach(d=>{const id=d.id||'';if(id.startsWith('dev_'))devs[id.slice(4)]={...d,id:id.slice(4)};else if(id.startsWith('g_'))grants[id.slice(2)]=d;
  else if(id==='meta')meta=d;else if(id==='rec')rec=d;else if(id==='mig')mig=d});
 st.devs=devs;st.grants=grants;st.meta=meta&&meta.kid?meta:null;st.rec=rec&&rec.kid?rec:null;st.mig=mig;
 if(st.meta)st.cur=st.meta.kid;const was=st.on;
 /* the phone's own copy may not have the record yet: only the server can say that encryption is off */
 if(st.meta||srv){st.on=!!st.meta;st.seen=true;onSet(st.cid,st.meta?st.meta.kid:'0');st.firstOk&&st.firstOk()}
 if(st.on!==was)redraw();kick()}
async function step(){if(stepBusy){stepAgain=true;return}stepBusy=true;
 try{do{stepAgain=false;await stepOnce()}while(stepAgain)}catch(x){log('step',x)}finally{stepBusy=false}}
async function stepOnce(){const db=DB(),me=ME();if(st.dead||!db||!me||!st.dev||!st.cid)return;
 const mine=st.devs[st.dev.id],has=[...st.keys.keys()].filter(k=>{const r=st.ring[k]||{};return !r.cid||r.cid===st.cid}).sort();
 /* The web page doesn't switch encryption on by itself yet: Hassan's plan is that it starts together with the App Store build
    15 (an older app couldn't read the messages, and the old ones are rewritten once and for all). Until then a browser only
    joins a couple whose encryption is already on. HOLD=false at the release of build 15 (2026-12-24) */
 if(HOLD&&!window.__NATIVE&&!st.meta)return;
 /* 1. this device is listed, with its role and the keys it holds */
 if(!mine||mine.pub!==st.dev.pub||mine.role!==me||String(mine.has||'')!==has.join(',')){
  await db.doc('e2e/dev_'+st.dev.id).set({pub:st.dev.pub,role:me,plat:NB?'ios':window.__NATIVE?'app':'web',t:Date.now(),has:has.join(','),v:1});return}
 /* 2. no chat key yet: the first device that sees both partners on a new version makes it */
 if(!st.meta){if(!st.seen)return;const roles=new Set(Object.values(st.devs).map(d=>d.role));if(!ROLES.every(r=>roles.has(r)))return;
  if(!window.__e2eCreate)return;
  const kid='k'+rid(8),raw=rnd(32);await addKey(kid,raw,st.cid);
  const given=[];for(const d of Object.values(st.devs))if(d.id!==st.dev.id&&ROLES.includes(d.role)&&d.pub)try{await giveTo(d,kid);given.push(d.id)}catch(x){log('give',x)}
  let other=null;try{other=await window.__e2eCreate('e2e/meta',{kid,by:st.dev.id,t:Date.now()})}catch(x){log('create',x);return}
  if(other&&other.kid&&other.kid!==kid){/* the partner's phone was first: forget ours (and the copies of it we handed out) */st.keys.delete(kid);delete st.ring[kid];try{await IDB.put('ring',st.ring);await nat('del',{kid})}catch(x){}
   for(const id of given)db.doc('e2e/g_'+id+'_'+kid).delete().catch(()=>{});return}
  st.meta={kid,by:st.dev.id};st.cur=kid;st.on=true;redraw();
  try{const code=await recMake();showCode(code,true)}catch(x){log('rec',x)}
  return}
 /* 3. the key is somewhere else: take the grant made for this device */
 if(!st.keys.has(st.cur)){const g=st.grants[st.dev.id+'_'+st.cur];if(g){try{await takeGrant(g);redraw();stepAgain=true}catch(x){log('grant',x)}}return}
 /* 4. hand the key to every device of ours that doesn't have it yet */
 for(const d of Object.values(st.devs)){if(d.id===st.dev.id||!ROLES.includes(d.role)||!d.pub)continue;
  for(const kid of has){if(st.grants[d.id+'_'+kid]||String(d.has||'').split(',').includes(kid))continue;
   try{await giveTo(d,kid)}catch(x){log('give',x)}}}
 /* 5. old messages: once both partners hold the key and a recovery code exists */
 if(!st.rec&&st.meta.by===st.dev.id){try{const code=await recMake();showCode(code,true)}catch(x){}}
 const both=ROLES.every(r=>Object.values(st.devs).some(d=>d.role===r&&String(d.has||'').split(',').includes(st.cur)));
 if(both&&st.rec&&!(st.mig&&st.mig.done))migrate();if(both&&!filesTried){filesTried=true;setTimeout(ownFiles,20000)}}

/* ---- messages ---- */
const SF=['text','img','reply','loc','aname','stk','dname','dt'];
const aadM=m=>'m|'+(m.by||'')+'|'+(m.cid||'');
const blank=f=>f==='reply'||f==='loc'?null:'';
/* what goes to Firestore for a new message (m stays as it is for the screen) */
async function out(m){if(!await sealReady())return m;
 const sec={},o={...m};SF.forEach(f=>{if(m[f]!=null&&m[f]!==''){sec[f]=m[f]}if(f in o)o[f]=blank(f)});
 if(!('text' in o))o.text='';o.e=await sealObj(sec,aadM(m));return o}
/* fields for an update that changes secret fields of a message already sent (edit) */
async function patch(m,ch){if(!m||!await sealReady())return ch;
 const sec={};SF.forEach(f=>{const v=f in ch?ch[f]:m[f];if(v!=null&&v!=='')sec[f]=v});
 const o={...ch};SF.forEach(f=>{if(f in o)o[f]=blank(f)});o.text='';o.e=await sealObj(sec,aadM(m));return o}
const reactS=async(v,id,who)=>v&&await sealReady()?sealS(v,'r|'+id+'|'+who):v;
const cache=new Map(),rcache=new Map();
function need(docs){return docs.some(d=>d&&(d.e||(d.react&&Object.values(d.react).some(isS))))}
/* decrypt a list of chat docs in place (the rest of the chat code then reads m.text etc. as before) */
async function inn(docs){if(!loadP)load();await loadP;
 await Promise.all(docs.map(async d=>{if(!d)return;
  if(d.e&&d.e.c){const ck=d.e.i+'|'+aadM(d);const c=cache.get(d.id);
   if(c&&c.i===ck)Object.assign(d,c.p);
   else try{const p=await openObj(d.e,aadM(d));const q={};SF.forEach(f=>{if(p[f]!=null)q[f]=p[f]});cache.set(d.id,{i:ck,p:q});Object.assign(d,q)}
   catch(x){d._lock=1;if(!d.del)d.text=T.lock}}
  if(d.react)for(const w in d.react){const v=d.react[w];if(!isS(v))continue;const c=rcache.get(v);
   if(c!=null){d.react[w]=c;continue}try{const p=await openS(v,'r|'+d.id+'|'+w);rcache.set(v,p);d.react[w]=p}catch(x){d.react[w]=''}}}));
 return docs}

/* ---- old messages: encrypted in place by one device (a lease in e2e/mig, 3 minutes), each one checked by decrypting it
   before it is written. At most CAP writes a day per couple: the Firebase project is on the free plan (20 000 writes a day
   for the whole app), so a long history is done over a few days. Pages are read with t >= the last one (two messages
   with the same millisecond are never skipped); messages already encrypted cost no write. ---- */
const CAP=1500,PAGE=150,sleep=ms=>new Promise(r=>setTimeout(r,ms));let migAfter=0;
async function migrate(){if(st.migRun||!window.__e2ePage||!window.__e2eBatch||Date.now()<migAfter)return;const db=DB(),now=Date.now(),m=st.mig||{},cid0=st.cid;
 if(m.dev&&m.dev!==st.dev.id&&now-(m.t||0)<180000)return;
 const day=new Date().toISOString().slice(0,10);let dn=m.day===day?(m.dn||0):0;if(dn>=CAP)return;
 st.migRun=true;let n=m.n||0,cur=m.c||0;
 const save=done=>db.doc('e2e/mig').set({dev:st.dev.id,t:Date.now(),n,c:cur,day,dn,...(done?{done:1}:{})});
 try{await save(false);
  for(;;){if(st.cid!==cid0||!st.keys.has(st.cur))break;
   const page=await window.__e2ePage('chat',cur,PAGE),ups=[];let w=0;
   for(const d of page){cur=Math.max(cur,d.t||0);if(d.del)continue;const up={};
    if(!d.e&&SF.some(f=>d[f]!=null&&d[f]!=='')){const sec={};SF.forEach(f=>{if(d[f]!=null&&d[f]!=='')sec[f]=d[f]});
     const e=await sealObj(sec,aadM(d)),back=await openObj(e,aadM(d));if(JSON.stringify(back)!==JSON.stringify(sec))throw new Error('verify');
     up.e=e;SF.forEach(f=>{if(f in d)up[f]=blank(f)});if(!('text' in up))up.text=''}
    if(d.react)for(const k in d.react){const v=d.react[k];if(v&&!isS(v))up['react.'+k]=await sealS(v,'r|'+d.id+'|'+k)}
    if(d.imgId&&!d.ik&&!d.ifile){try{w+=await sealImg(d.imgId)}catch(x){log('mig img',x)}}
    if(d.aud&&!d.al&&d.parts>0){try{const np=await sealAudio(d.aud,d.parts);if(np){w+=np;if(np!==d.parts)up.parts=np}}catch(x){log('mig aud',x)}}
    if(!Object.keys(up).length)continue;
    if(JSON.stringify(up).length>950000){log('mig too big',d.id);continue}
    ups.push({id:d.id,up})}
   /* Firestore takes at most ~10 MB in one request: several smaller batches */
   for(let i=0,sz=0,b=[];i<=ups.length;i++){const u=ups[i];const z=u?JSON.stringify(u.up).length:0;
    if(b.length&&(!u||sz+z>3e6||b.length>=100)){await window.__e2eBatch('chat',b);w+=b.length;n+=b.length;b=[];sz=0}if(u){b.push(u);sz+=z}}
   dn+=w;st.migN=n;const last=page.length<PAGE;await save(last);redraw();
   if(last||dn>=CAP)break;await sleep(1200)}}
 catch(x){log('migrate',x)}finally{st.migRun=false;migAfter=Date.now()+60000;redraw()}}
/* a photo kept in a Firestore document as a data: URL (partner on the web app) */
async function sealImg(id){const db=DB(),s=await db.doc('chatimg/'+id).get(),d=s&&s.exists&&s.data();if(!d||!d.data||isB(d.data))return 0;
 const e=await dataOut(d.data);if(!isB(e)||await dataIn(e)!==d.data)throw new Error('verify');await db.doc('chatimg/'+id).set({...d,data:e});return 1}
/* a voice note kept in Firestore in parts */
async function sealAudio(id,parts){const db=DB(),ps=await Promise.all([...Array(parts)].map((_,i)=>db.doc('chataudio/'+(i?id+'_'+i:id)).get()));
 if(!ps.every(x=>x&&x.exists))return 0;const vals=ps.map(x=>x.data().data);if(vals.some(isB))return 0;const data=vals.join('');
 const out=await audOut(data);if(!out)return 0;if(await audIn(out)!==data)throw new Error('verify');
 for(let i=out.length-1;i>=0;i--)await db.doc('chataudio/'+(i?id+'_'+i:id)).set({data:out[i],i,n:out.length});
 for(let i=out.length;i<parts;i++)try{await db.doc('chataudio/'+id+'_'+i).delete()}catch(x){}
 return out.length}
/* old videos / audio files that stay on the server for good (sent before the courier existed): each phone re-sends its
   own ones encrypted, points the message at the new copy and asks the server to delete the plain one (/vid/del) */
let filesRun=false,filesTried=false;
async function ownFiles(){const me=ME(),db=DB(),P=window.__PUSH_URL||'',fk='hk-e2e-files-'+st.cid;if(filesRun||!me||!db||!P||!st.keys.has(st.cur))return;
 try{if(localStorage.getItem(fk)==='1')return}catch(x){}filesRun=true;
 try{const tok=window.__idToken?await window.__idToken():'';if(!tok)return;const H=window.__hkMedia;let left=0;
  for(const f of ['vid','afile']){const sn=await db.collection('chat').where(f,'>','').get();
   for(const x of sn.docs){const m={...x.data(),id:x.id},old=m[f];if(m.by!==me||m.del||m.ex||!old||old==='local'||/^t/.test(old))continue;
    try{const r=await fetch(P+'/vid/'+encodeURIComponent(old));if(r.status===404)continue;if(!r.ok){left++;continue}
     const b=await r.blob();if(magic(new Uint8Array(await b.slice(0,4).arrayBuffer())))continue;const ty=String(b.type||(f==='vid'?m.vt:m.at)||(f==='vid'?'video/mp4':'audio/mp4')).split(';')[0];
     const u=await fetch(P+'/vid',{method:'POST',headers:{'Authorization':'Bearer '+tok,'content-type':ty},body:await blobOut(b)});if(!u.ok){left++;continue}
     const nid=(await u.json()).id;if(!nid){left++;continue}
     try{if(H&&H.ok&&H.ok())await H.put(nid,b,ty)}catch(y){}
     await db.collection('chat').doc(m.id).update({[f]:nid,ex:1});
     await fetch(P+'/vid/del',{method:'POST',headers:{'Authorization':'Bearer '+tok,'Content-Type':'application/json'},body:JSON.stringify({id:old})}).catch(()=>{});
     await sleep(800)}catch(y){left++;log('file',y)}}}
  if(!left)try{localStorage.setItem(fk,'1')}catch(x){}}
 catch(x){log('files',x)}finally{filesRun=false}}
/* live location (chatmeta/live_<role>): the position travels as p = 'hke1:…' (also written by the iPhone app in the
   background, HKLoc.swift), additional data 'live|<role>' */
async function liveOut(doc,role){if(doc.lat==null||!await sealReady())return doc;const o={...doc};
 o.p=await sealS(JSON.stringify({lat:doc.lat,lng:doc.lng,acc:doc.acc||0}),'live|'+role);delete o.lat;delete o.lng;delete o.acc;return o}
const pcache=new Map();
function liveNeed(docs){return docs.some(d=>d&&/^live_/.test(d.id||'')&&isS(d.p))}
async function liveIn(docs){if(!loadP)load();await loadP;
 await Promise.all(docs.map(async d=>{if(!d||!/^live_/.test(d.id||'')||!isS(d.p))return;let v=pcache.get(d.p);
  if(!v)try{v=JSON.parse(await openS(d.p,'live|'+d.id.slice(5)));pcache.set(d.p,v);if(pcache.size>50)pcache.delete(pcache.keys().next().value)}catch(x){return}
  d.lat=v.lat;d.lng=v.lng;d.acc=v.acc}));return docs}
/* signing out: the chat keys leave this device (they come back from the partner's phone, or with the recovery code) */
async function wipe(){const db=DB(),id=st.dev&&st.dev.id,grants=st.grants||{};st.dead=true;st.dev=null;
 try{st.unsub&&st.unsub()}catch(x){}st.unsub=null;
 if(db&&id&&st.cid){const ops=[db.doc('e2e/dev_'+id).delete()];for(const k in grants)if(k.startsWith(id+'_'))ops.push(db.doc('e2e/g_'+k).delete());
  await Promise.race([Promise.all(ops.map(p=>Promise.resolve(p).catch(()=>{}))),new Promise(r=>setTimeout(r,600))])}
 try{localStorage.removeItem(onK(st.cid))}catch(x){}
 try{st.keys.clear();st.ring={};await IDB.put('ring',{});await IDB.del('dev')}catch(x){}try{await nat('wipe')}catch(x){}}

/* ---- media: photos / voice notes in Firestore, files through the courier ---- */
const BY=()=>window.__e2eBytes,isB=v=>!!(v&&typeof v.toUint8Array==='function');
async function dataOut(s){if(!BY()||!await sealReady())return s;return BY().from(await sealBuf(te.encode(String(s))))}
async function dataIn(v){if(!isB(v))return v;if(!loadP)load();await loadP;return td.decode(await openBuf(v.toUint8Array()))}
/* a voice note: encrypted whole, then cut into parts that fit a Firestore document */
async function audOut(s){if(!BY()||!await sealReady())return null;const u=await sealBuf(te.encode(String(s))),CH=900000,out=[];for(let o=0;o<u.length;o+=CH)out.push(BY().from(u.subarray(o,o+CH)));return out}
async function audIn(vals){if(!vals.some(isB))return vals.map(v=>v==null?'':String(v)).join('');if(!loadP)load();await loadP;
 const us=vals.map(v=>isB(v)?v.toUint8Array():te.encode(String(v||''))),n=us.reduce((a,u)=>a+u.length,0),all=new Uint8Array(n);let o=0;us.forEach(u=>{all.set(u,o);o+=u.length});
 return td.decode(await openBuf(all))}
async function blobOut(blob){if(!blob||!await sealReady())return blob;const u=await sealBuf(await blob.arrayBuffer());return new Blob([u],{type:blob.type||'application/octet-stream'})}
const magic=h=>h.length>=4&&h[0]===MAG[0]&&h[1]===MAG[1]&&h[2]===MAG[2]&&h[3]===MAG[3];
async function blobIn(blob,type){if(!blob||blob.size<20)return blob;const head=new Uint8Array(await blob.slice(0,4).arrayBuffer());if(!magic(head))return blob;
 if(!loadP)load();await loadP;return new Blob([await openBuf(await blob.arrayBuffer())],{type:type||blob.type||''})}
/* a courier URL the page can play / show: decrypted into a blob: URL when needed (kept per id) */
const urlMemo=new Map();
function plainUrl(url,type){if(!url||!/^https?:/.test(url))return Promise.resolve(url);if(urlMemo.has(url))return urlMemo.get(url);
 const p=(async()=>{const r=await fetch(url);if(!r.ok)throw new Error('http '+r.status);const b=await r.blob();const head=new Uint8Array(await b.slice(0,4).arrayBuffer());
  if(!magic(head))return url;
  return URL.createObjectURL(await blobIn(b,type||r.headers.get('content-type')||''))})();
 urlMemo.set(url,p);p.catch(()=>urlMemo.delete(url));return p}

/* ---- screens ---- */
function css(){if(document.getElementById('e2ecss'))return;const s=document.createElement('style');s.id='e2ecss';s.textContent=
 '.e2ev{position:fixed;inset:0;z-index:400;display:grid;place-items:center;padding:22px;background:rgba(8,6,20,.55);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);animation:e2ein .22s ease-out}'+
 '@keyframes e2ein{from{opacity:0}}.e2ec{width:100%;max-width:400px;background:var(--card);color:var(--ink);border-radius:24px;padding:22px 20px 18px;box-shadow:0 24px 60px rgba(0,0,0,.45);animation:e2eup .28s cubic-bezier(.2,.85,.25,1)}'+
 '@keyframes e2eup{from{transform:translateY(24px) scale(.97);opacity:0}}.e2ec h3{margin:0 0 8px;font-size:19px}.e2ec p{margin:0 0 14px;color:var(--mute);font-size:15px;line-height:1.7}'+
 '.e2ecode{direction:ltr;text-align:center;font:800 21px/1.5 ui-monospace,Menlo,monospace;letter-spacing:1px;background:var(--soft);border:1.5px dashed var(--line);border-radius:16px;padding:14px 8px;margin:0 0 14px;user-select:all;-webkit-user-select:all;word-break:break-all}'+
 '.e2ec input{width:100%;box-sizing:border-box;direction:ltr;text-align:center;font:700 18px ui-monospace,Menlo,monospace;letter-spacing:1px;height:50px;border-radius:14px;border:1.5px solid var(--line);background:var(--bg);color:var(--ink);margin:0 0 12px;text-transform:uppercase}'+
 '.e2eb{display:flex;flex-direction:column;gap:8px}.e2eb button{height:48px;border-radius:14px;border:0;font:inherit;font-weight:800;font-size:16px;background:var(--soft);color:var(--ink)}'+
 '.e2eb button.pr{background:var(--rose);color:var(--on)}.e2eb button.ln{background:none;height:38px;color:var(--mute);font-size:14px;text-decoration:underline}.e2ec .e2em{font-size:13px;color:var(--mute);margin:-6px 0 12px}';
 document.head.appendChild(s)}
let box=null;
function sheet(html,wire){css();close();box=document.createElement('div');box.className='e2ev';box.innerHTML='<div class="e2ec" role="dialog" aria-modal="true">'+html+'</div>';
 box.addEventListener('click',e=>{if(e.target===box&&!box._sticky)close()});if(window.hkFastBg)hkFastBg(box,t=>t===box);document.body.appendChild(box);try{wire&&wire(box)}catch(x){log(x)}return box}
function close(){if(box){const b=box;box=null;if(window.hkOut)hkOut(b,()=>b.remove(),180,b.firstElementChild);else b.remove()}}
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const toast=t=>{try{A().toast(t)}catch(x){}};
function showCode(code,first){const b=sheet('<h3>'+esc(T.codeT)+'</h3><p>'+esc(T.codeB)+'</p><div class="e2ecode">'+codeFmt(code).split('-').map((g,i,a)=>'<span style="white-space:nowrap">'+esc(g)+(i<a.length-1?'-':'')+'</span>').join('')+'</div><div class="e2eb"><button type="button" data-a="copy">'+esc(T.copy)+'</button><button type="button" class="pr" data-a="ok">'+esc(T.done)+'</button></div>',b=>{
  b.querySelector('[data-a=copy]').onclick=async()=>{try{await navigator.clipboard.writeText(codeFmt(code));toast(T.copied)}catch(x){toast(codeFmt(code))}};
  b.querySelector('[data-a=ok]').onclick=close});if(first)b._sticky=true}
function showEnter(){sheet('<h3>'+esc(T.enterT)+'</h3><p>'+esc(T.enterB)+'</p><input type="text" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="40" placeholder="XXXX-XXXX-XXXX-XXXX-XXXX-XXXX"><div class="e2eb"><button type="button" class="pr" data-a="go">'+esc(T.enterGo)+'</button><button type="button" data-a="x">'+esc(T.close)+'</button></div>',b=>{
  const i=b.querySelector('input'),go=b.querySelector('[data-a=go]');
  go.onclick=async()=>{if(!st.rec){toast(T.noRec);return}go.disabled=true;const ok=await recUse(i.value);go.disabled=false;if(ok){close();toast(T.back)}else toast(T.bad)};
  b.querySelector('[data-a=x]').onclick=close;setTimeout(()=>{try{i.focus()}catch(x){}},250)})}
function showInfo(){const ready=st.on&&st.keys.has(st.cur);
 const t=!st.on?T.offT:ready?T.onT:T.waitT,p=!st.on?T.offB:ready?T.onB:T.waitB;
 const mg=st.migRun?'<div class="e2em">'+esc(T.mig)+st.migN+'</div>':'';
 const btn=ready?'<button type="button" data-a="new">'+esc(T.newCode)+'</button>':st.on?'<button type="button" class="pr" data-a="enter">'+esc(T.enter)+'</button><button type="button" class="ln" data-a="reset">'+esc(T.reset)+'</button>':'';
 sheet('<h3>'+esc(t)+'</h3><p>'+esc(p)+'</p>'+mg+'<div class="e2eb">'+btn+'<button type="button"'+(ready||!st.on?' class="pr"':'')+' data-a="x">'+esc(T.close)+'</button></div>',b=>{
  const q=s=>b.querySelector('[data-a='+s+']');q('x').onclick=close;
  if(q('new'))q('new').onclick=async()=>{if(!confirm(T.newQ))return;try{const c=await recMake();showCode(c,false)}catch(x){toast(T.nokey)}};
  if(q('enter'))q('enter').onclick=showEnter;
  if(q('reset'))q('reset').onclick=()=>{if(confirm(T.resetQ))resetKey()}})}
/* nobody can hand over the old key (both phones lost) and there is no code: a new key for new messages */
async function resetKey(){try{const kid='k'+rid(8),raw=rnd(32);await addKey(kid,raw,st.cid);
 await DB().doc('e2e/meta').set({kid,by:st.dev.id,t:Date.now(),prev:st.cur||''});st.cur=kid;st.meta={kid,by:st.dev.id};
 const code=await recMake();showCode(code,true);kick()}catch(x){log('reset',x);toast(T.nokey)}}
/* the line at the start of the chat (drawn by renderChat) opens the explanation */
document.addEventListener('click',e=>{if(e.target&&e.target.closest&&e.target.closest('#che2en'))showInfo()});
let drawT=0;function redraw(){clearTimeout(drawT);drawT=setTimeout(()=>{try{window.__hkChatRedraw&&window.__hkChatRedraw()}catch(x){}},80)}

/* ---- start for the couple that is open ---- */
function begin(){const cid=CID(),me=ME(),db=DB();if(st.dead||!cid||!me||!db||!db.collection)return;if(st.cid===cid&&st.me===me&&st.unsub)return;
 try{st.unsub&&st.unsub()}catch(x){}st.cid=cid;st.me=me;st.meta=null;st.on=false;st.devs={};st.grants={};st.seen=false;st.first=new Promise(r=>st.firstOk=r);
 {const k=onGet(cid);if(k&&k!=='0'){st.cur=k;st.on=true}}
 load().then(()=>{if(st.cid!==cid)return;try{st.unsub=db.collection('e2e').onSnapshot(s=>onDocs(s.docs.map(d=>({...d.data(),id:d.id})),!(s.metadata&&s.metadata.fromCache)),e=>log('listen',e&&e.code))}catch(x){log('listen',x)}});}
setInterval(begin,700);setTimeout(begin,50);setTimeout(load,0);

function partnerReady(){if(!st.on||!st.keys.has(st.cur))return false;const o=ROLES.find(r=>r!==st.me);
 const ds=Object.values(st.devs).filter(d=>d.role===o);return ds.length>0&&ds.every(d=>String(d.has||'').split(',').includes(st.cur))}
window.__e2e={on:()=>st.on,gate,partnerReady,isB,note:()=>T.note,ready:()=>st.on&&st.keys.has(st.cur),kid:()=>st.on&&st.keys.has(st.cur)?st.cur:'',out,patch,need,inn,reactS,sealS,openS,isS,dataOut,dataIn,audOut,audIn,blobOut,blobIn,plainUrl,liveOut,liveNeed,liveIn,wipe,
 nb:l=>(TT[l==='en'||l==='tr'?l:'ar']||TT.ar).nb,T,show:showInfo,load,useCode:recUse,state:()=>({on:st.on,cur:st.cur,keys:[...st.keys.keys()],dev:st.dev&&st.dev.id,devs:Object.keys(st.devs).length,mig:st.mig})};
})();
