/* ---------- Auto-save received chat media to the phone (store app only) ----------
   Photos/videos -> the phone's gallery (Capacitor Media plugin), voice messages -> Files/Documents (Filesystem plugin).
   One switch each, stored per device. Only the partner's messages that arrive while the app is open are saved. */
(function(){
const C=()=>window.Capacitor,PL=()=>(C()&&C().Plugins)||{};
const ok=()=>!!(window.__NATIVE&&PL().Media);
const isIOS=()=>{try{return C().getPlatform()==='ios'}catch(x){return false}};
const L=(document.documentElement.lang||'ar').slice(0,2);
const T={
 ar:{t:'الحفظ التلقائي في الهاتف',d:'احفظ تلقائيًا ما يرسله شريكك في المحادثة:',img:'📷 الصور',vid:'🎥 الفيديو',aud:'🎤 الرسائل الصوتية',
     ni:'الصور والفيديو تُحفظ في معرض الصور، والرسائل الصوتية في تطبيق «الملفات» داخل مجلد حكايتنا.',na:'الصور والفيديو تُحفظ في معرض الصور (ألبوم Hikayatna)، والرسائل الصوتية في مجلد Documents/Hikayatna.',
     err:'لم نستطع الحفظ في الهاتف. تحقّق من إذن الصور في الإعدادات.'},
 en:{t:'Auto-save to phone',d:'Automatically save what your partner sends in chat:',img:'📷 Photos',vid:'🎥 Videos',aud:'🎤 Voice messages',
     ni:'Photos and videos go to your Photos app; voice messages go to the Files app, in the Hikayatna folder.',na:'Photos and videos go to your gallery (Hikayatna album); voice messages go to Documents/Hikayatna.',
     err:'Couldn’t save to your phone. Check the photos permission in Settings.'},
 tr:{t:'Telefona otomatik kaydet',d:'Partnerinin sohbette gönderdiklerini otomatik kaydet:',img:'📷 Fotoğraflar',vid:'🎥 Videolar',aud:'🎤 Sesli mesajlar',
     ni:'Fotoğraflar ve videolar Fotoğraflar uygulamasına, sesli mesajlar Dosyalar uygulamasındaki Hikayatna klasörüne kaydedilir.',na:'Fotoğraflar ve videolar galeriye (Hikayatna albümü), sesli mesajlar Documents/Hikayatna klasörüne kaydedilir.',
     err:'Telefona kaydedilemedi. Ayarlar’dan fotoğraf iznini kontrol et.'}
}[L==='en'||L==='tr'?L:'ar'];
const K='hk-as-';
const on=k=>{try{return localStorage.getItem(K+k)==='1'}catch(x){return false}};
const setOn=(k,v)=>{try{localStorage.setItem(K+k,v?'1':'0')}catch(x){}};
let done=[];try{done=JSON.parse(localStorage.getItem(K+'done')||'[]')}catch(x){}
const mark=id=>{done.push(id);if(done.length>400)done=done.slice(-300);try{localStorage.setItem(K+'done',JSON.stringify(done))}catch(x){}};

/* ---- settings block, added to the settings sheet next to the backup buttons ---- */
function block(){
  const d=document.createElement('div');d.className='asv srow';d.style.display='block';d.id='asv';
  d.innerHTML='<label class="l">'+T.t+'</label><p class="small" style="margin:2px 0 6px;opacity:.8">'+T.d+'</p><div class="cbx">'
   +['img','vid','aud'].map(k=>'<label><input type="checkbox" data-as="'+k+'"'+(on(k)?' checked':'')+'>'+T[k]+'</label>').join('')
   +'</div><p class="small" style="opacity:.6;margin-top:6px">'+(isIOS()?T.ni:T.na)+'</p>';
  d.addEventListener('change',e=>{const i=e.target.closest('[data-as]');if(i)setOn(i.dataset.as,i.checked)});
  return d;
}
function inject(){
  if(!ok())return;const bk=document.getElementById('bk');if(!bk||document.getElementById('asv'))return;
  const form=bk.closest('form')||document,bell=[...form.querySelectorAll('.srow')].find(r=>r.textContent.indexOf('🔔')>=0);
  if(bell&&bell.parentNode){bell.parentNode.insertBefore(block(),bell.nextSibling);return}
  const acts=bk.closest('.acts');if(acts&&acts.parentNode)acts.parentNode.insertBefore(block(),acts);
}
new MutationObserver(()=>inject()).observe(document.documentElement,{childList:true,subtree:true});

/* ---- saving ---- */
let album=null;
async function albumId(){
  if(isIOS())return undefined;
  if(album)return album;
  const M=PL().Media,NAME='Hikayatna';
  const find=async()=>{const [{albums},{path}]=await Promise.all([M.getAlbums(),M.getAlbumsPath()]);const a=(albums||[]).find(x=>x.name===NAME&&String(x.identifier||'').startsWith(path));return a&&a.identifier};
  album=await find();
  if(!album){try{await M.createAlbum({name:NAME})}catch(x){}album=await find()}
  return album;
}
const extOf=data=>{const m=/^data:([^;,]+)/.exec(data||'');const t=m?m[1]:'';return /mp4|m4a|aac/.test(t)?'m4a':/webm/.test(t)?'webm':/ogg/.test(t)?'ogg':/mpeg|mp3/.test(t)?'mp3':/wav/.test(t)?'wav':'m4a'};
const stamp=t=>{const d=new Date(t||Date.now()),p=n=>String(n).padStart(2,'0');return d.getFullYear()+'-'+p(d.getMonth()+1)+'-'+p(d.getDate())+'_'+p(d.getHours())+'-'+p(d.getMinutes())+'-'+p(d.getSeconds())};
let warned=false;
const fail=e=>{console.warn('autosave',e);if(!warned){warned=true;try{window.__app.toast(T.err)}catch(x){}}};

async function saveOne(m,db){
  const M=PL().Media,F=PL().Filesystem;
  if(m.img&&!m.stk&&!m.vid&&on('img')){
    let data='';
    const H=window.__hkMedia,ik=H?H.imgK(m):'';
    if(ik&&(H.has(ik)||H.imgLoc(m))){if(!H.has(ik)&&!m.ifile)return false;const p=await H.ensure(ik,m.ifile||ik,'image/jpeg',false,!m.ifile);if(p){await M.savePhoto({path:p,albumIdentifier:await albumId(),fileName:'hikayatna-'+stamp(m.t)});return true}if(H.imgLoc(m))return false}
    if(m.imgId){try{const d=await db.doc('chatimg/'+m.imgId).get();data=d.exists&&d.data().data||'';if(data&&typeof data!=='string')data=window.__e2e?await window.__e2e.dataIn(data):''}catch(x){data=''}}
    if(!data)data=m.img;
    if(!data)return false;
    await M.savePhoto({path:data,albumIdentifier:await albumId(),fileName:'hikayatna-'+stamp(m.t)});return true;
  }
  if(m.vid&&on('vid')){
    if(typeof m.vid!=='string'||m.vid==='local')return false;
    const H=window.__hkMedia,src=(H&&await H.ensure(m.vid,m.vid,m.vt,false))||(m.ex?'':(window.__PUSH_URL||'')+'/vid/'+encodeURIComponent(m.vid));if(!src)return false;
    await M.saveVideo({path:src,albumIdentifier:await albumId(),fileName:'hikayatna-'+stamp(m.t)});return true;
  }
  if(m.aud&&on('aud')&&F){
    const H=window.__hkMedia,ak=H?H.audK(m):'';
    if(ak&&(H.has(ak)||H.audLoc(m))){if(!m.al&&!H.has(ak))return false;await H.ensure(ak,m.al?m.aud:ak,m.at||'audio/mp4',false,!m.al);if(!H.has(ak))return false;const d=await H.dataUrl(ak);
      await F.writeFile({path:'Hikayatna/voice-'+stamp(m.t)+'.'+extOf(d),data:d.slice(d.indexOf(',')+1),directory:'DOCUMENTS',recursive:true});return true}
    const n=m.parts||1;const ps=await Promise.all([...Array(n)].map((_,i)=>db.doc('chataudio/'+(i?m.aud+'_'+i:m.aud)).get()));
    if(!ps.every(x=>x.exists))return false;
    const raw=ps.map(x=>x.data().data),data=raw.some(v=>typeof v!=='string')?(window.__e2e?await window.__e2e.audIn(raw):''):raw.join('');if(!data)return false;const b64=data.slice(data.indexOf(',')+1);
    await F.writeFile({path:'Hikayatna/voice-'+stamp(m.t)+'.'+extOf(data),data:b64,directory:'DOCUMENTS',recursive:true});return true;
  }
  return false;
}
let q=Promise.resolve();
window.__autoSave=function(msgs,db){
  if(!ok()||!db||!(on('img')||on('vid')||on('aud')))return;
  (msgs||[]).forEach(m=>{
    if(!m||!m.id||m.del||done.includes(m.id))return;
    if(!((m.img&&!m.stk)||m.vid||m.aud))return;
    mark(m.id);
    q=q.then(()=>saveOne(m,db)).catch(fail);
  });
};
})();
