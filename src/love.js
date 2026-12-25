/* ========== النرد الرومانسي (Hassan, 2026-12-25): the romantic dice ==========
   build.py puts this file inside games.js, after ludo.js (it uses the same cube: luCube's look, cubeThrow).
   Three dice: what, how or where (its faces belong to the first die's result), and the third one belongs to both: a time that suits
   that very thing (a kiss: seconds, a massage: minutes), or, where a time makes no sense (a whisper, a photo, a promise), one more touch.
   Two sets: tg = together, ap = apart (things to send in the chat). The one who throws does it for the partner, the partner says when it was done.
   chatmeta/love = the last throw. Bold, but nothing explicit in here on purpose: the app must not become 17+. */
/* [icon, what, six ways, the third die]. A way can bring its own third die: [way, third die]. In a third die a number is a time in seconds */
const LV={
 tg:[['💋','قبلة',[['على الشفاه',[10,15,20,30,45,60]],'على الرقبة','خلف الأذن','على طرف الشفاه','من الكتف إلى الرقبة','على باطن المعصم'],[5,7,10,12,15,20]],
  ['🤗','حضن',['من الخلف وقبلة على الرقبة','بلا أي كلام','تحت بطانية واحدة','في العتمة','والجبين على الجبين',['بكل قوة',[10,12,15,20,25,30]]],[30,45,60,90,120,180]],
  ['💆','مساج',['للكتفين والرقبة','للظهر كله','للقدمين','لليدين مع كريم معطّر','للرأس وبين الشعر','للظهر بأطراف الأصابع'],[120,180,240,300,420,600]],
  ['🤫','همسة',['بأمنية لهذه الليلة','بسرّ لا يعرفه أحد','بأكثر ما يعجبك في شريكك','بأجمل ليلة بيننا','باعتراف جريء','باسم دلع جديد'],['والشفاه تلامس الأذن','مع قبلة بعدها','ببطء شديد','مع حضن من الخلف','والأصابع متشابكة','بصوت بالكاد يُسمع']],
  ['🔥','اقتراب',['والشفاه قريبة بلا تقبيل','والأنفاس على الرقبة','والجبين على الجبين','والعين في العين','واليدان على الخصر','والوجه بين اليدين'],[15,20,30,45,60,90]],
  ['💃','رقصة',['ملتصقة وبطيئة','على أغنيتنا','في العتمة','خدًّا على خد','واليدان على الخصر','تنتهي بقبلة طويلة'],[60,90,120,180,240,300]]],
 ap:[['🎤','رسالة صوتية',['بهمس قبل النوم',['مليئة بالقبلات',[5,7,10,12,15,20]],'باعتراف جريء','عن أول قبلة حين نلتقي','بأغنية رومانسية','كلها غزل'],[15,20,30,45,60,90]],
  ['📷','صورة',['لابتسامتك الآن','لعينيك عن قرب','لقبلة في الهواء','بأجمل إطلالة عندك','بنظرة جريئة','لأجمل لحظة بيننا'],['الآن','خلال دقيقة','مع كلمة حب','مع قلب أحمر','مع قبلة صوتية','بلا تردّد']],
  ['💌','رسالة',[['من ثلاث كلمات',['الآن','خلال 10 ثوانٍ','مع قلب أحمر','بلا تفكير','مع اسم دلع','مع قبلة صوتية']],'تبدأ بـ«أحبك لأن»','عن أجمل قبلة بيننا','باعتراف جريء','عمّا سنفعله حين نلتقي','عن أكثر ما يعجبك في شريكك'],['الآن','خلال دقيقتين','خلال 5 دقائق','مع اسم دلع','مع قلب أحمر','بلا تفكير']],
  ['📞','مكالمة',[['فيديو بنظرات بلا كلام',[30,45,60,90,120,180]],'بهمس فقط','كلها غزل','والضوء مطفأ','نخطّط فيها لليلة لنا','نعترف فيها بسرّ'],[120,180,240,300,420,600]],
  ['🎵','أغنية',['تصف ما في قلبك الآن','من بداياتنا','نرقص عليها حين نلتقي','بصوتك أنت','جريئة تشبهنا','نسمعها معًا'],['الآن','مع سبب اختيارها','مع أجمل سطر فيها','مع قبلة صوتية','قبل النوم','خلال 5 دقائق']],
  ['🤞','وعد',['بقبلة طويلة','بسهرة لنا وحدنا','بمساج طويل','بحضن لا ينتهي','بعشاء على ضوء الشموع','بمفاجأة جريئة'],['أول ما نلتقي','هذا الأسبوع','نهاية الأسبوع','في موعدنا القادم','هذا الشهر','في أقرب ليلة هادئة']]]};
NAME.love='النرد الرومانسي';ORDER.splice(ORDER.indexOf('uno'),1);ORDER.splice(ORDER.indexOf('dama')+1,0,'love');ORDER.splice(ORDER.indexOf('wyr')+1,0,'uno');
const lvHeart='M100 176C40 132 8 98 8 56C8 26 30 6 56 6C76 6 92 17 100 34C108 17 124 6 144 6C170 6 192 26 192 56C192 98 160 132 100 176Z';
const lvTray=s=>'<svg class="lvtr" viewBox="0 0 200 182" aria-hidden="true"><defs><radialGradient id="lvg'+s+'" cx=".5" cy=".36" r=".7"><stop offset="0" stop-color="#b3133f"/><stop offset="1" stop-color="#5d0622"/></radialGradient><linearGradient id="lvr'+s+'" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffe3a3"/><stop offset=".5" stop-color="#c98a2c"/><stop offset="1" stop-color="#f3cd78"/></linearGradient></defs><path d="'+lvHeart+'" fill="url(#lvg'+s+')" stroke="url(#lvr'+s+')" stroke-width="7" stroke-linejoin="round"/><path d="'+lvHeart+'" transform="translate(9 7.500) scale(.91)" fill="none" stroke="#ffd98f" stroke-opacity=".7" stroke-width="1.400" stroke-dasharray="2 4.500" stroke-linecap="round"/></svg>';
/* faces: [icon, word] or a word; the size of the letters follows the longest word, so that it never leaves the face */
const lvFs=(t,b)=>'style="font-size:calc(var(--c)*'+Math.min(b,(HKLG==='ar'?4:3.3)/Math.max(...String(t).split(/\s+/).map(w=>[...w.replace(/[\u064B-\u0652]/g,'')].length))).toFixed(3)+')"';
const lvFace=f=>Array.isArray(f)?'<span class="lvi">'+f[0]+'</span><b '+lvFs(f[1],.43)+'>'+esc(wbCap(f[1]))+'</b>':'<b '+lvFs(f,f.length>15?.4:f.length>9?.47:.6)+'>'+esc(wbCap(f))+'</b>';
const lvCube=(l,c)=>'<span class="lucam"><span class="luq '+c+'"><u></u><u></u><u></u>'+l.map((f,i)=>'<i class="f'+(i+1)+'">'+lvFace(f)+'</i>').join('')+'</span></span>';
/* a time in words, and as a face */
const lvSec=n=>n===60?'دقيقة واحدة':n===90?'دقيقة ونصف':n===120?'دقيقتان':n>120?fill('{n} دقائق',{n:n/60}):n<11?fill('{n} ثوانٍ',{n}):fill('{n} ثانية',{n});
const lvSecF=n=>n>=60&&n<=120?lvSec(n):n>120?[n/60,'دقائق']:[n,n<11?'ثوانٍ':'ثانية'];
const lvWay=w=>Array.isArray(w)?w[0]:w,lv3=(m,a,b)=>{const x=LV[m][a],w=x[2][b];return Array.isArray(w)?w[1]:x[3]};
const lvF1=m=>LV[m].map(x=>[x[0],x[1]]),lvF2=(m,a)=>LV[m][a][2].map(lvWay),lvF3=(m,a,b)=>lv3(m,a,b).map(n=>typeof n==='number'?lvSecF(n):n);
/* how long the clock runs for a throw (0: it has none) */
const lvDur=d=>{const n=d&&d.m==='tg'?lv3(d.m,d.a,d.b)[d.c]:0;return typeof n==='number'?n:0};
ART.love=()=>'<div class="a-lv" aria-hidden="true">'+lvTray('b')+'<div class="a-l1"><div class="a-lj">'+lvCube(lvF1('tg'),'r')+'</div></div><div class="a-l2"><div class="a-lj">'+lvCube(['❤️','💞','💕','💖','💗','💓'].map(e=>[e,'']),'g')+'</div></div></div>';
let lvRid=null,lvR=[],lvBusy=0,lvT=null,lvT0=null,lvCd=0,lvM='tg',lvOk='';
const lvDoc=()=>{const d=doc('love');return d&&LV[d.m]&&LV[d.m][d.a]?d:null},lvV=()=>q('#gst-love'),lvDay=()=>new Date().toDateString();
STG.love={title:'النرد الرومانسي 🎲',
 make(b){b.innerHTML='<div class="lvsg"><button type="button" data-lv="tg">معًا</button><button type="button" data-lv="ap">عن بُعد</button><i></i></div><div class="lvwho"></div><div class="lvbx">'+lvTray('g')+'<div class="lvd d1" aria-hidden="true"></div><div class="lvd d2" aria-hidden="true"></div><div class="lvd d3" aria-hidden="true"></div><div class="lvtm" hidden><div class="lvh"><svg viewBox="0 0 200 182" aria-hidden="true"><defs><clipPath id="lvcp"><path d="'+lvHeart+'"/></clipPath></defs><path d="'+lvHeart+'" fill="#fff" fill-opacity=".16"/><g clip-path="url(#lvcp)"><rect class="lvfl" width="200" height="182" fill="#ff4d79"/></g><path d="'+lvHeart+'" fill="none" stroke="#fff3dc" stroke-width="5"/></svg><b></b></div></div></div><div class="lvres" aria-live="polite"></div><div class="lvbt"></div><div class="lvct"></div>';
  b.addEventListener('click',e=>{const k=e.target.closest('[data-lv]');if(k)lvAct(k.dataset.lv);else if(e.target.closest('.lvbx')&&!lvT)lvAct('go')})},
 show(){const d=lvDoc();lvRid=d?d.rid:'';lvM=d&&Date.now()-(d.t||0)<864e5?d.m:(LS.get('gm-lvm','')==='ap'?'ap':'tg');lvOk=d&&d.ok?d.rid:'';lvDice(d);lvSize();setTimeout(lvSize,60);lvDraw()},
 hide(){lvBusy++;lvStop()}};
function lvSize(){const B=q('.lvbx',lvV());if(B&&B.clientWidth)B.style.setProperty('--c',(B.clientWidth*.121).toFixed(2)+'px')}
addEventListener('resize',()=>{if(stg==='love')lvSize()});
/* the dice as they lie: the last throw, or the first faces */
function lvDice(d){const v=lvV(),m=d?d.m:lvM,x=d?[d.a,d.b,d.c]:[0,0,2];[lvF1(m),lvF2(m,x[0]),lvF3(m,x[0],x[1])].forEach((l,i)=>{const e=q('.lvd.d'+(i+1),v),f=LUF[x[i]+1];lvR[i]={a:f[0],b:f[1]};e.innerHTML='<span class="lush"></span><span class="luj">'+lvCube(l,'rgb'[i])+'</span>';q('.luq',e).style.transform='rotateX('+f[0]+'deg) rotateY('+f[1]+'deg)'})}
function lvDraw(){const v=lvV();if(!v||stg!=='love')return;const d=lvDoc(),o=other(me),rid=d?d.rid:'';
 if(rid!==lvRid){lvRid=rid;lvM=d?d.m:lvM;lvStop();if(d&&Date.now()-(d.t||0)<60000)lvThrow(d);else{lvBusy++;v.classList.remove('roll');lvDice(d)}}
 const roll=v.classList.contains('roll'),tm=roll?null:lvTm(d);if(lvT&&(!tm||lvT.k!==tm.t))lvStop();if(tm&&!lvT&&lvLeft(d)>.3)lvRun(d);
 const show=d&&d.m===lvM&&!roll,X=show?LV[d.m][d.a]:null;
 qa('.lvsg button',v).forEach(b=>b.classList.toggle('on',b.dataset.lv===lvM));q('.lvsg',v).classList.toggle('far',lvM==='ap');
 q('.lvwho',v).innerHTML=show?av(d.by)+'<i>💞</i>'+av(other(d.by))+'<span>'+esc(fill('من {a} إلى {b}',{a:nm(d.by),b:nm(other(d.by))}))+'</span>':'<span>'+(roll?'':lvM==='tg'?'من يرمي النرد يهدي شريكه ما يظهر':'أنتما بعيدان؟ النرد يختار ما يصل إلى شريكك')+'</span>';
 const r=q('.lvres',v),h=X?'<b>'+esc(wbCap(X[1]))+' '+X[0]+'</b><span>'+esc(lvWay(X[2][d.b]))+'</span><small>'+esc((n=>typeof n==='number'?lvSec(n):n)(lv3(d.m,d.a,d.b)[d.c]))+'</small>'+(d.ok?'<em>تمّت بحب ❤️</em>':''):'';if(r._h!==h){r._h=h;r.innerHTML=h}
 let b='';if(X&&!d.ok&&d.by===o)b+='<button type="button" class="gmgh y" data-lv="ok">'+'تمّت! ❤️'+'</button>';
 if(X&&!d.ok&&lvDur(d))b+='<button type="button" class="gmgh" data-lv="tm">'+'ابدآ الوقت ⏱️'+'</button>';
 if(X&&!d.ok&&d.m==='ap'&&d.by===me)b+='<button type="button" class="gmgh" data-lv="ch">'+'إلى المحادثة 💬'+'</button>';
 const B=lvT?'<div class="lvb2"></div><button type="button" class="gbtn soft" data-lv="sp">إيقاف</button>':'<div class="lvb2">'+b+'</div><button type="button" class="gbtn" data-lv="go"'+(roll?' disabled':'')+'>'+(fem(me)?'ارمي النرد 🎲':'ارمِ النرد 🎲')+'</button>',c=q('.lvbt',v);if(c._h!==B){c._h=B;c.innerHTML=B}
 const k=d&&d.day===lvDay()?d.k||0:0;q('.lvct',v).textContent=k?fill('قلوب اليوم: {k} ❤️',{k}):'';
 if(d&&d.ok&&lvOk!==rid&&!roll){lvOk=rid;const p=mid(q('.lvbx',v));GFX.hearts(p.x,p.y,34);GFX.ring(p.x,p.y,190,'#ffd1dc');snd('win');hap('s')}}
async function lvThrow(d){const v=lvV(),n=++lvBusy,x=[d.a,d.b,d.c],c=(q('.lvbx',v).clientWidth||340)*.121;v.classList.add('roll');
 /* the second and third die get the faces of this throw while they are in the air */
 setTimeout(()=>{if(n!==lvBusy)return;[lvF1(d.m),lvF2(d.m,d.a),lvF3(d.m,d.a,d.b)].forEach((l,i)=>qa('.d'+(i+1)+' .luq i',v).forEach((e,j)=>{e.innerHTML=lvFace(l[j])}))},260);
 try{Music.sfx.dice()}catch(z){}setTimeout(()=>{try{if(n===lvBusy)Music.sfx.dice()}catch(z){}},130);
 await Promise.all(x.map((f,i)=>luWait(i*110).then(()=>cubeThrow(q('.lvd.d'+(i+1),v),lvR[i],f+1,c,calm()?380:1080+i*90))));
 if(n!==lvBusy||stg!=='love')return;v.classList.remove('roll');const p=mid(q('.lvbx',v));GFX.hearts(p.x,p.y,14);GFX.sparks(p.x,p.y,16);snd('heart');hap('s');lvDraw();
 try{q('.lvres',v).animate([{transform:'translateY(16px) scale(.8)',opacity:0},{transform:'translateY(-3px) scale(1.05)',opacity:1,offset:.6},{transform:'none',opacity:1}],{duration:460,easing:'cubic-bezier(.2,.9,.3,1)'})}catch(z){}}
const lvRnd=()=>luDice()-1;
function lvAct(k){const v=lvV(),d=lvDoc(),o=other(me);
 if(k==='tg'||k==='ap'){if(lvM===k||v.classList.contains('roll'))return;lvOff();lvM=k;LS.set('gm-lvm',k);snd('tick');hap(1);lvDraw()}
 else if(k==='go'){if(v.classList.contains('roll'))return;const day=lvDay(),nd={rid:Date.now().toString(36)+luDice(),by:me,m:lvM,a:lvRnd(),b:lvRnd(),c:lvRnd(),t:Date.now(),ok:0,day,k:d&&d.day===day?d.k||0:0,n:((doc('love')||{}).n)||0};
  /* never the same thing twice in a row */
  if(d&&d.m===nd.m&&d.a===nd.a&&d.b===nd.b)nd.b=(nd.b+1)%6;
  chMeta.love={...nd,id:'love'};db.doc('chatmeta/love').set(nd).catch(()=>toast('ما انحفظت، جرّب كمان مرة'));try{notifyGame('love','النرد الرومانسي')}catch(x){}lvDraw();lobby()}
 else if(k==='ok'){if(!d||d.ok||d.by!==o)return;const u={ok:1,k:(d.day===lvDay()?d.k||0:0)+1,day:lvDay(),n:(d.n||0)+1};chMeta.love={...d,...u};db.doc('chatmeta/love').set(u,{merge:true}).catch(()=>{});lvStop();lvDraw();lobby()}
 else if(k==='ch'){close();setTimeout(()=>{try{openChat()}catch(x){}},120)}
 else if(k==='tm')lvStart();else if(k==='sp'){lvOff();lvDraw()}}
/* the time runs on both phones: its start stands in the record (tm), each phone counts from there; stopping stops it for both */
const lvTm=d=>lvDur(d)&&!d.ok&&d.tm&&d.tm.r===d.rid?d.tm:null;
const lvPut=u=>{const d=lvDoc();if(!d)return;chMeta.love={...d,...u};db.doc('chatmeta/love').set(u,{merge:true}).catch(()=>{})};
/* seconds left. A partner's clock that is ahead of mine: it starts when I hear of it */
function lvLeft(d){const m=lvTm(d);if(!m)return 0;if(!lvT0||lvT0.k!==m.t)lvT0={k:m.t,t:Math.min(m.t,Date.now())};return lvDur(d)-(Date.now()-lvT0.t)/1000}
function lvStart(){const d=lvDoc();if(!lvDur(d)||d.ok||lvT)return;lvPut({tm:{t:Date.now(),by:me,r:d.rid}});lvDraw()}
function lvOff(){if(lvT){lvPut({tm:null});lvStop()}}
/* the partner started the time while I am somewhere else in the app: from the games page the dice open by themselves, from anywhere else one tap */
function lvCall(){const d=lvDoc(),m=lvTm(d);if(!m||m.by===me||lvCd===m.t||document.hidden||lvLeft(d)<3)return;lvCd=m.t;const e=document.elementFromPoint(innerWidth/2,innerHeight/2);
 if(tab==='games'&&!inGame()&&e&&e.closest('#games'))gmOpen('love');else toast(fill(fem(m.by)?'{n} بدأت العدّاد ⏱️':'{n} بدأ العدّاد ⏱️',{n:nm(m.by)}),'افتح',()=>goTarget('love'))}
/* the heart fills up while it lasts. A long time (a massage) runs quietly until its last ten seconds, and the screen stays on */
function lvRun(d){const v=lvV(),s=lvDur(d),T=q('.lvtm',v),b=q('b',T),t0=lvT0.t,at=()=>Math.max(0,s-Math.floor((Date.now()-t0)/1000)),tx=l=>s<=60?String(l):Math.floor(l/60)+':'+String(l%60).padStart(2,'0');lvM='tg';lvCd=lvT0.k;T.hidden=false;v.classList.add('time');b.classList.toggle('sm',s>60);
 const f=q('.lvfl',T).animate([{transform:'translateY(100%)'},{transform:'translateY(0)'}],{duration:s*1000,fill:'both'});f.currentTime=Date.now()-t0;b.textContent=tx(at());
 const o=lvT={f,k:lvT0.k,i:setInterval(()=>{const l=at(),x=tx(l);if(b.textContent!==x){b.textContent=x;const k=s>60?Math.max(0,1-l/10):1-l/s;if(s<=60||l<=10&&l){try{Music.sfx.beat(k)}catch(e){}hap(k>.7?'m':1);if(!calm())q('.lvh',T).animate([{transform:'scale(1)'},{transform:'scale('+(1.04+k*.05)+')',offset:.25},{transform:'scale(1)'}],{duration:420,easing:'ease-out'})}}
  if(l<=0){lvStop();const p=mid(q('.lvbx',v));GFX.hearts(p.x,p.y,40);GFX.confetti();snd('fan');hap('s');lvDraw()}},120)};
 try{navigator.wakeLock&&navigator.wakeLock.request('screen').then(w=>{if(lvT===o)o.w=w;else w.release()}).catch(()=>{})}catch(e){}}
function lvStop(){if(lvT){clearInterval(lvT.i);lvT.f.cancel();try{lvT.w&&lvT.w.release()}catch(e){}lvT=null}const v=lvV();if(v){q('.lvtm',v).hidden=true;v.classList.remove('time');q('.lvbt',v)._h=''}}
