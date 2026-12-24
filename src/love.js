/* ========== النرد الرومانسي (Hassan, 2026-12-25): the romantic dice ==========
   build.py puts this file inside games.js, after ludo.js (it uses the same cube: luCube's look, cubeThrow).
   Three dice: what, how or where (its faces belong to the first die's result, so every throw makes sense), and how long.
   Two sets: together, and apart (things to send in the chat). The one who throws does it for the partner, the partner says when it was done.
   chatmeta/love = the last throw. Nothing explicit in here on purpose: the app must not become 17+. */
const LV={
 t:[['💋','قبلة',['على الجبين','على الخد','على اليد','على الأنف','على الكتف','على الشفاه']],
  ['🤗','حضن',['من الخلف','بلا أي كلام','مع تمايل خفيف','تحت بطانية','بعينين مغمضتين','بكل قوة']],
  ['💆','تدليك',['للكتفين','لليدين','للرأس','للقدمين','للرقبة','للظهر']],
  ['🤫','همسة',['بكلمة حب','بسرّ صغير','بذكرى جميلة','بأمنية','بكلمة شكر','باسم دلع']],
  ['👀','نظرة',['بلا ضحك','مع غمزة','مع ابتسامة','عن قرب شديد','والجبين على الجبين','واليد في اليد']],
  ['💃','رقصة',['بطيئة','على أغنيتنا','بلا موسيقى','مضحكة','خدًّا على خد','على أطراف الأصابع']]],
 d:[['🎤','رسالة صوتية',['بهمس','بأغنية','بكلمة حب','بضحكة','بسرّ صغير','بقبلة']],
  ['📷','صورة',['لوجهك الآن','لما تراه أمامك','قديمة لنا','بوجه مضحك','لقلب رسمته بيدك','لمكان نحبه']],
  ['💌','رسالة',['تبدأ بـ«أحبك لأن»','عن أجمل ذكرى','عن أول لقاء','عن موعدنا القادم','من ثلاث كلمات','بالإيموجي فقط']],
  ['📞','مكالمة',['فيديو قصيرة','نحكي فيها عن يومنا','نضحك فيها','نخطّط فيها لموعد','نغنّي فيها معًا','لقول «أحبك» فقط']],
  ['🎵','أغنية',['تذكّرك بي','من بداياتنا','نسمعها معًا','بصوتك أنت','للصباح','لما قبل النوم']],
  ['🤞','وعد',['لهذا الأسبوع','لموعدنا القادم','صغير وحلو','مضحك','لأول لقاء بعد البعد','للعمر كله']]],
 s:[10,15,20,30,45,60],w:['الآن','خلال 10 دقائق','خلال ساعة','قبل المساء','قبل النوم','غدًا صباحًا']};
NAME.love='النرد الرومانسي';ORDER.splice(ORDER.indexOf('uno'),1);ORDER.splice(ORDER.indexOf('dama')+1,0,'love');ORDER.splice(ORDER.indexOf('wyr')+1,0,'uno');
const lvHeart='M100 176C40 132 8 98 8 56C8 26 30 6 56 6C76 6 92 17 100 34C108 17 124 6 144 6C170 6 192 26 192 56C192 98 160 132 100 176Z';
const lvTray=s=>'<svg class="lvtr" viewBox="0 0 200 182" aria-hidden="true"><defs><radialGradient id="lvg'+s+'" cx=".5" cy=".36" r=".7"><stop offset="0" stop-color="#b3133f"/><stop offset="1" stop-color="#5d0622"/></radialGradient><linearGradient id="lvr'+s+'" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffe3a3"/><stop offset=".5" stop-color="#c98a2c"/><stop offset="1" stop-color="#f3cd78"/></linearGradient></defs><path d="'+lvHeart+'" fill="url(#lvg'+s+')" stroke="url(#lvr'+s+')" stroke-width="7" stroke-linejoin="round"/><path d="'+lvHeart+'" transform="translate(9 7.500) scale(.91)" fill="none" stroke="#ffd98f" stroke-opacity=".7" stroke-width="1.400" stroke-dasharray="2 4.500" stroke-linecap="round"/></svg>';
/* faces: [icon, word] or a word; the size of the letters follows the longest word, so that it never leaves the face */
const lvFs=(t,b)=>'style="font-size:calc(var(--c)*'+Math.min(b,(HKLG==='ar'?4:3.3)/Math.max(...String(t).split(/\s+/).map(w=>[...w.replace(/[\u064B-\u0652]/g,'')].length))).toFixed(3)+')"';
const lvFace=f=>Array.isArray(f)?'<span class="lvi">'+f[0]+'</span><b '+lvFs(f[1],.43)+'>'+esc(wbCap(f[1]))+'</b>':'<b '+lvFs(f,f.length>15?.4:f.length>9?.47:.6)+'>'+esc(wbCap(f))+'</b>';
const lvCube=(l,c)=>'<span class="lucam"><span class="luq '+c+'"><u></u><u></u><u></u>'+l.map((f,i)=>'<i class="f'+(i+1)+'">'+lvFace(f)+'</i>').join('')+'</span></span>';
const lvSec=n=>n===10?'10 ثوانٍ':fill('{n} ثانية',{n});
const lvF1=m=>LV[m].map(x=>[x[0],x[1]]),lvF2=(m,a)=>LV[m][a][2],lvF3=m=>m==='t'?LV.s.map(n=>[n,n===10?'ثوانٍ':'ثانية']):LV.w;
ART.love=()=>'<div class="a-lv" aria-hidden="true">'+lvTray('b')+'<div class="a-l1"><div class="a-lj">'+lvCube(lvF1('t'),'r')+'</div></div><div class="a-l2"><div class="a-lj">'+lvCube(['❤️','💞','💕','💖','💗','💓'].map(e=>[e,'']),'g')+'</div></div></div>';
let lvRid=null,lvR=[],lvBusy=0,lvT=null,lvM='t',lvOk='';
const lvDoc=()=>{const d=doc('love');return d&&LV[d.m]&&LV[d.m][d.a]?d:null},lvV=()=>q('#gst-love'),lvDay=()=>new Date().toDateString();
STG.love={title:'النرد الرومانسي 🎲',
 make(b){b.innerHTML='<div class="lvsg"><button type="button" data-lv="t">معًا</button><button type="button" data-lv="d">عن بُعد</button><i></i></div><div class="lvwho"></div><div class="lvbx">'+lvTray('g')+'<div class="lvd d1" aria-hidden="true"></div><div class="lvd d2" aria-hidden="true"></div><div class="lvd d3" aria-hidden="true"></div><div class="lvtm" hidden><div class="lvh"><svg viewBox="0 0 200 182" aria-hidden="true"><defs><clipPath id="lvcp"><path d="'+lvHeart+'"/></clipPath></defs><path d="'+lvHeart+'" fill="#fff" fill-opacity=".16"/><g clip-path="url(#lvcp)"><rect class="lvfl" width="200" height="182" fill="#ff4d79"/></g><path d="'+lvHeart+'" fill="none" stroke="#fff3dc" stroke-width="5"/></svg><b></b></div></div></div><div class="lvres" aria-live="polite"></div><div class="lvbt"></div><div class="lvct"></div>';
  b.addEventListener('click',e=>{const k=e.target.closest('[data-lv]');if(k)lvAct(k.dataset.lv);else if(e.target.closest('.lvbx')&&!lvT)lvAct('go')})},
 show(){const d=lvDoc();lvRid=d?d.rid:'';lvM=d&&Date.now()-(d.t||0)<864e5?d.m:LS.get('gm-lvm','t');lvOk=d&&d.ok?d.rid:'';lvDice(d);lvSize();setTimeout(lvSize,60);lvDraw()},
 hide(){lvBusy++;lvStop()}};
function lvSize(){const B=q('.lvbx',lvV());if(B&&B.clientWidth)B.style.setProperty('--c',(B.clientWidth*.121).toFixed(2)+'px')}
addEventListener('resize',()=>{if(stg==='love')lvSize()});
/* the dice as they lie: the last throw, or the first faces */
function lvDice(d){const v=lvV(),m=d?d.m:lvM,x=d?[d.a,d.b,d.c]:[0,0,2];[lvF1(m),lvF2(m,x[0]),lvF3(m)].forEach((l,i)=>{const e=q('.lvd.d'+(i+1),v),f=LUF[x[i]+1];lvR[i]={a:f[0],b:f[1]};e.innerHTML='<span class="lush"></span><span class="luj">'+lvCube(l,'rgb'[i])+'</span>';q('.luq',e).style.transform='rotateX('+f[0]+'deg) rotateY('+f[1]+'deg)'})}
function lvDraw(){const v=lvV();if(!v||stg!=='love')return;const d=lvDoc(),o=other(me),rid=d?d.rid:'';
 if(rid!==lvRid){lvRid=rid;lvM=d?d.m:lvM;lvStop();if(d&&Date.now()-(d.t||0)<60000)lvThrow(d);else{lvBusy++;v.classList.remove('roll');lvDice(d)}}
 const roll=v.classList.contains('roll'),show=d&&d.m===lvM&&!roll,X=show?LV[d.m][d.a]:null;
 qa('.lvsg button',v).forEach(b=>b.classList.toggle('on',b.dataset.lv===lvM));q('.lvsg',v).classList.toggle('far',lvM==='d');
 q('.lvwho',v).innerHTML=show?av(d.by)+'<i>💞</i>'+av(other(d.by))+'<span>'+esc(fill('من {a} إلى {b}',{a:nm(d.by),b:nm(other(d.by))}))+'</span>':'<span>'+(roll?'':lvM==='t'?'من يرمي النرد يهدي شريكه ما يظهر':'أنتما بعيدان؟ النرد يختار ما يصل إلى شريكك')+'</span>';
 const r=q('.lvres',v),h=X?'<b>'+esc(wbCap(X[1]))+' '+X[0]+'</b><span>'+esc(X[2][d.b])+'</span><small>'+esc(d.m==='t'?lvSec(LV.s[d.c]):LV.w[d.c])+'</small>'+(d.ok?'<em>تمّت بحب ❤️</em>':''):'';if(r._h!==h){r._h=h;r.innerHTML=h}
 let b='';if(X&&!d.ok&&d.by===o)b+='<button type="button" class="gmgh y" data-lv="ok">'+'تمّت! ❤️'+'</button>';
 if(X&&!d.ok&&d.m==='t')b+='<button type="button" class="gmgh" data-lv="tm">'+'ابدآ الوقت ⏱️'+'</button>';
 if(X&&!d.ok&&d.m==='d'&&d.by===me)b+='<button type="button" class="gmgh" data-lv="ch">'+'إلى المحادثة 💬'+'</button>';
 const B='<div class="lvb2">'+b+'</div><button type="button" class="gbtn" data-lv="go"'+(roll?' disabled':'')+'>'+(fem(me)?'ارمي النرد 🎲':'ارمِ النرد 🎲')+'</button>',c=q('.lvbt',v);if(c._h!==B){c._h=B;c.innerHTML=B}
 const k=d&&d.day===lvDay()?d.k||0:0;q('.lvct',v).textContent=k?fill('قلوب اليوم: {k} ❤️',{k}):'';
 if(d&&d.ok&&lvOk!==rid&&!roll){lvOk=rid;const p=mid(q('.lvbx',v));GFX.hearts(p.x,p.y,34);GFX.ring(p.x,p.y,190,'#ffd1dc');snd('win');hap('s')}}
async function lvThrow(d){const v=lvV(),n=++lvBusy,x=[d.a,d.b,d.c],c=(q('.lvbx',v).clientWidth||340)*.121;v.classList.add('roll');
 /* the second and third die get the faces of this throw while they are in the air */
 setTimeout(()=>{if(n!==lvBusy)return;[lvF1(d.m),lvF2(d.m,d.a),lvF3(d.m)].forEach((l,i)=>qa('.d'+(i+1)+' .luq i',v).forEach((e,j)=>{e.innerHTML=lvFace(l[j])}))},260);
 try{Music.sfx.dice()}catch(z){}setTimeout(()=>{try{if(n===lvBusy)Music.sfx.dice()}catch(z){}},130);
 await Promise.all(x.map((f,i)=>luWait(i*110).then(()=>cubeThrow(q('.lvd.d'+(i+1),v),lvR[i],f+1,c,calm()?380:1080+i*90))));
 if(n!==lvBusy||stg!=='love')return;v.classList.remove('roll');const p=mid(q('.lvbx',v));GFX.hearts(p.x,p.y,14);GFX.sparks(p.x,p.y,16);snd('heart');hap('s');lvDraw();
 try{q('.lvres',v).animate([{transform:'translateY(16px) scale(.8)',opacity:0},{transform:'translateY(-3px) scale(1.05)',opacity:1,offset:.6},{transform:'none',opacity:1}],{duration:460,easing:'cubic-bezier(.2,.9,.3,1)'})}catch(z){}}
const lvRnd=()=>luDice()-1;
function lvAct(k){const v=lvV(),d=lvDoc(),o=other(me);
 if(k==='t'||k==='d'){if(lvM===k||v.classList.contains('roll'))return;lvM=k;LS.set('gm-lvm',k);snd('tick');hap(1);lvStop();lvDraw()}
 else if(k==='go'){if(v.classList.contains('roll'))return;const day=lvDay(),nd={rid:Date.now().toString(36)+luDice(),by:me,m:lvM,a:lvRnd(),b:lvRnd(),c:lvRnd(),t:Date.now(),ok:0,day,k:d&&d.day===day?d.k||0:0,n:((doc('love')||{}).n)||0};
  /* never the same thing twice in a row */
  if(d&&d.m===nd.m&&d.a===nd.a&&d.b===nd.b)nd.b=(nd.b+1)%6;
  chMeta.love={...nd,id:'love'};db.doc('chatmeta/love').set(nd).catch(()=>toast('ما انحفظت، جرّب كمان مرة'));try{notifyGame('love','النرد الرومانسي')}catch(x){}lvDraw();lobby()}
 else if(k==='ok'){if(!d||d.ok||d.by!==o)return;const u={ok:1,k:(d.day===lvDay()?d.k||0:0)+1,day:lvDay(),n:(d.n||0)+1};chMeta.love={...d,...u};db.doc('chatmeta/love').set(u,{merge:true}).catch(()=>{});lvStop();lvDraw();lobby()}
 else if(k==='ch'){close();setTimeout(()=>{try{openChat()}catch(x){}},120)}
 else if(k==='tm')lvStart();else if(k==='sp'){lvStop();lvDraw()}}
/* the heart fills up while it lasts */
function lvStart(){const d=lvDoc(),v=lvV();if(!d||d.m!=='t'||lvT)return;const s=LV.s[d.c],T=q('.lvtm',v),b=q('b',T),t0=Date.now();T.hidden=false;v.classList.add('time');q('.lvbt',v)._h='';q('.lvbt',v).innerHTML='<div class="lvb2"></div><button type="button" class="gbtn soft" data-lv="sp">إيقاف</button>';
 const f=q('.lvfl',T).animate([{transform:'translateY(100%)'},{transform:'translateY(0)'}],{duration:s*1000,fill:'both'});b.textContent=s;
 lvT={f,i:setInterval(()=>{const l=Math.max(0,s-Math.floor((Date.now()-t0)/1000));if(b.textContent!==String(l)){b.textContent=l;const k=1-l/s;try{Music.sfx.beat(k)}catch(x){}hap(k>.7?'m':1);if(!calm())q('.lvh',T).animate([{transform:'scale(1)'},{transform:'scale('+(1.04+k*.05)+')',offset:.25},{transform:'scale(1)'}],{duration:420,easing:'ease-out'})}
  if(l<=0){lvStop();const p=mid(q('.lvbx',v));GFX.hearts(p.x,p.y,40);GFX.confetti();snd('fan');hap('s');lvDraw()}},120)}}
function lvStop(){if(lvT){clearInterval(lvT.i);lvT.f.cancel();lvT=null}const v=lvV();if(v){q('.lvtm',v).hidden=true;v.classList.remove('time');q('.lvbt',v)._h=''}}
