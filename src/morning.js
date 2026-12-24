/* ========== شروقنا + فنجاننا: the couple's morning (Hassan, 2026-12-24) ==========
   One screen (#mrv), three steps:
   1. the sun: each partner holds a finger on it and lights one half; it only rises when both did.
   2. what the partner left last night (a voice, a photo or a few words) opens then.
   3. one coffee cup: each puts in one thing they give the other today; the full cup shows the couple's line of the day.
   In the evening the same screen asks to leave something for tomorrow morning.
   Nothing is ever lost for a missed day: the number of sunrises only grows (no streak to break, on purpose).
   Data: chatmeta/morn {s_<role>:{d,t}, c_<role>:{d,i,t}, b_<role>:{t,k,seen}, n, nd, l:[last full days]} written with merge,
   mornbox/<role> = what that person left (text / photo / sound, locked with the chat key), read only when it opens.
   The day starts at 4:00 (each phone's own clock, so partners in two countries each do it in their own morning).
   build.py puts this file inside the main script (at its morning.js mark). */
(function(){
const q=(s,r)=>(r||document).querySelector(s);
const calm=()=>{try{return matchMedia('(prefers-reduced-motion:reduce)').matches}catch(x){return false}};
const fem=w=>G[w]==='f',nm=w=>WHO[w]||'',hap=s=>{try{hkTick(s)}catch(x){}},snd=(n,a)=>{try{Music.sfx[n](a)}catch(x){}};
const fill=(s,o)=>s.replace(/\{(\w+)\}/g,(m,k)=>o[k]!=null?o[k]:m);
const LS={get(k,d){try{const v=localStorage.getItem(k);return v==null?d:JSON.parse(v)}catch(x){return d}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch(x){}}};
const av=(w,c)=>{const u=avImg(w);return '<span class="mrav '+w+(c?' '+c:'')+'"'+(u?' style="background-image:url(&quot;'+u+'&quot;)"':'')+'>'+(u?'':esc([...(nm(w)||'?')][0]))+'</span>'};
const mid=el=>{const r=el.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2,w:r.width,h:r.height}};
const wait=ms=>new Promise(r=>setTimeout(r,ms));

/* ---------- time ---------- */
const now=()=>window.__mrNow?window.__mrNow():Date.now();/* tests move the clock */
const keyOf=t=>{const d=new Date(t-4*36e5);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
const day=()=>keyOf(now()),hour=()=>new Date(now()).getHours();
const isNight=()=>{const h=hour();return h>=20||h<4},isDawn=()=>{const h=hour();return h>=4&&h<12};

/* ---------- state ---------- */
const doc=()=>(chMeta&&chMeta.morn)||{};
const sun=w=>{const s=doc()['s_'+w];return s&&s.d===day()?s:null};
const cup=w=>{const c=doc()['c_'+w];return c&&c.d===day()&&GIVE[c.i]?c:null};
const box=w=>{const b=doc()['b_'+w];return b&&b.t?b:null};
const full=()=>!!(sun('hassan')&&sun('leen'));
const fullT=()=>Math.max((sun('hassan')||{}).t||0,(sun('leen')||{}).t||0);
/* the partner's surprise for this sunrise: left before the sun was full. One left later waits for the next morning */
const boxNow=()=>{const b=box(other(me));return full()&&b&&b.t<=fullT()&&(!b.seen||keyOf(b.seen)===day())?b:null};
/* what I left and the partner has not opened yet */
const boxMine=()=>{const b=box(me);return b&&!b.seen?b:null};
const paired=()=>{try{return !!(COUPLE&&WHO[other(me)]&&!(window.__hkBlocked&&window.__hkBlocked())&&window.__hkPaired&&window.__hkPaired())}catch(x){return false}};
function save(p){chMeta.morn={...doc(),...p};paint();return db.doc('chatmeta/morn').set(p,{merge:true}).catch(()=>toast('ما انحفظت، جرّب كمان مرة'))}

/* what each one gives the other today */
const GIVE=[['🤗','حضن طويل'],['😂','ضحكة من القلب'],['💋','بوسة على غفلة'],['⏳','وقت إلنا بدون تلفون'],['👂','أسمعك من قلبي'],['🕊️','صبر ودلال'],['🎁','مفاجأة صغيرة'],['🙏','دعوة من قلبي']];
/* one line a day, the same on both phones */
const LINES=['اليوم خلّوا آخر كلمة قبل النوم تكون حلوة','ابعتوا لبعض صورة من نص نهاركن','تذكّروا أوّل مرة ضحكتوا فيها سوا','اليوم كل واحد بيمدح التاني مرة قدّام حدا','امشوا سوا ربع ساعة، ولو حوالين البيت','اسألوا بعض: شو أكتر شي تعّبك هالأسبوع؟','اليوم الشكر بصوت عالي مو بالقلب','اختاروا غنية تكون غنيتكن اليوم','خطّطوا لشغلة صغيرة تعملوها آخر الأسبوع','حضن عشرين ثانية بيغيّر النهار كلّو','احكوا لبعض حلم من أحلامكن القديمة','اليوم ما حدا بينام زعلان','اكتبوا لبعض تلات شغلات بتحبّوها ببعض','جرّبوا أكلة جديدة سوا هالأسبوع','افتحوا صورة قديمة واحكوا قصّتها','اليوم اسألوا قبل ما تفترضوا','كلمة «اشتقتلك» ما بدها سبب','خلّوا التلفون بعيد وقت الأكل','كل واحد يعمل شغلة عن التاني بدون ما يحكي','احكوا عن مكان نفسكن تزوروه سوا','اليوم سامحوا ع شغلة صغيرة','نكتة وحدة بتكفّي، ولو كانت بايخة','قولوا لبعض شو أحلى شي صار مبارح','اليوم خدوا قرار صغير سوا','ارقصوا ع غنية وحدة، ولو بالمطبخ','اسمعوا للآخر قبل ما تردّوا','اعملوا لبعض كاسة شي سخن اليوم','ذكّروا بعض ليش اخترتوا بعض','كلمة حلوة بنص الشغل بتفرق كتير','اليوم خلّوا الضحكة أسرع من العصبية','النهار اللي بيبلّش سوا بيكمّل أحلى'];
const lineOf=k=>{let h=0;for(const c of k)h=(h*31+c.charCodeAt(0))>>>0;return LINES[h%LINES.length]};
const wake=o=>fem(me)?(fem(o)?'اتركي لـ{n} شي تفيق عليه':'اتركي لـ{n} شي يفيق عليه'):(fem(o)?'اترك لـ{n} شي تفيق عليه':'اترك لـ{n} شي يفيق عليه');
const MILE=[7,30,50,100,200,365,500,1000];

/* ---------- the scene ---------- */
const BACK='<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M6 6l12 12M18 6L6 18"/></svg>';
const BELL='<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9a6 6 0 1 1 12 0c0 6 2.5 7.5 2.5 7.5h-17S6 15 6 9z"/><path d="M10 20a2.2 2.2 0 0 0 4 0"/></svg>';
let on=false,step='',lv=0,lvTo=0,hold=0,raf=0,last=0,hb=0,holding=false,shown='',busy=0;
function stars(){const c=document.createElement('canvas'),W=c.width=780,H=c.height=1100,g=c.getContext('2d');c.className='mrst';let s=11;const r=()=>(s=(s*16807)%2147483647)/2147483647;
 for(let i=0;i<150;i++){const x=r()*W,y=Math.pow(r(),1.25)*H*.72,z=r()<.1?2.6+r():.8+r()*1.3;g.globalAlpha=.35+r()*.65;g.fillStyle=r()<.25?'#ffe6aa':'#fff';g.beginPath();g.arc(x,y,z,0,7);g.fill();if(z>2.6){g.globalAlpha=.16;g.beginPath();g.arc(x,y,z*3.2,0,7);g.fill()}}return c}
/* two hills with a house each: a window lights up when that person has lit their half */
const house=w=>'<span class="mrh '+w+'"><svg viewBox="0 0 64 60"><path d="M6 28L32 7l26 21v26H6z" fill="#1a1236"/><path d="M1 30L32 4l31 26" fill="none" stroke="#2a1d4e" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/><path d="M46 7h7v14l-7-6z" fill="#2a1d4e"/><rect x="26" y="37" width="12" height="17" rx="2" fill="#0f0a24"/><rect class="off" x="13" y="31" width="10" height="10" rx="1.5" fill="#0f0a24"/><rect class="off" x="41" y="31" width="10" height="10" rx="1.5" fill="#0f0a24"/></svg><i class="lit"><svg viewBox="0 0 64 60"><rect x="13" y="31" width="10" height="10" rx="1.5" fill="#ffd76a"/><rect x="41" y="31" width="10" height="10" rx="1.5" fill="#ffd76a"/><path d="M18 31v10M13 36h10M46 31v10M41 36h10" stroke="#b56a1c" stroke-width="1.2"/></svg></i><em>'+esc(nm(w))+'</em></span>';
function make(){const v=document.createElement('div');v.id='mrv';v.className='chsv mrv';v.hidden=true;
 v.innerHTML='<div class="mrsky n"></div><div class="mrsky d1"></div><div class="mrsky d2"></div><div class="mrsw"></div><div class="mrgl"></div><div class="mrsun" id="mrsun"><i class="hal"></i><i class="ray"></i><span class="hf a"><i class="base"></i><i class="fl"></i></span><span class="hf b"><i class="base"></i><i class="fl"></i></span><i class="rim"></i></div>'+
  '<div class="mrgr"><svg class="h1" viewBox="0 0 400 200" preserveAspectRatio="none"><path d="M0 84C30 44 66 30 100 30C140 30 160 68 200 68C240 68 260 30 300 30C334 30 370 44 400 84V200H0z" fill="#241a4a"/></svg><svg class="h2" viewBox="0 0 400 200" preserveAspectRatio="none"><path d="M0 118C34 96 66 86 100 86C140 86 160 112 200 112C240 112 260 86 300 86C334 86 366 96 400 118V200H0z" fill="#150f30"/></svg><div class="mrdy"><svg class="h1" viewBox="0 0 400 200" preserveAspectRatio="none"><path d="M0 84C30 44 66 30 100 30C140 30 160 68 200 68C240 68 260 30 300 30C334 30 370 44 400 84V200H0z" fill="#8fbf7a"/></svg><svg class="h2" viewBox="0 0 400 200" preserveAspectRatio="none"><path d="M0 118C34 96 66 86 100 86C140 86 160 112 200 112C240 112 260 86 300 86C334 86 366 96 400 118V200H0z" fill="#4f9468"/></svg></div>'+house('hassan')+house('leen')+'</div>'+
  '<div class="mrbd"><svg viewBox="0 0 90 40"><path d="M4 18q8-9 15 0q8-9 15 0M44 9q6-7 12 0q6-7 12 0M52 29q5-6 10 0q5-6 10 0" fill="none" stroke="#3a2350" stroke-width="2.6" stroke-linecap="round"/></svg></div>'+
  '<div class="chstop"><button type="button" class="x" data-mr="x" aria-label="'+'إغلاق'+'">'+BACK+'</button><b class="mrt"></b><button type="button" class="x" data-mr="set" aria-label="'+'التذكير'+'">'+BELL+'</button></div><div class="mrtx"><h2></h2><p></p></div><div class="mrpan"></div>';
 document.body.appendChild(v);q('.mrsw',v).appendChild(stars());
 const s=q('#mrsun',v),dn=e=>{if(step!=='sun'||sun(me)||busy)return;if(e.cancelable)e.preventDefault();holdOn()},up=()=>holdOff();
 s.addEventListener('touchstart',dn,{passive:false});s.addEventListener('mousedown',dn);['touchend','touchcancel'].forEach(n=>s.addEventListener(n,up));addEventListener('mouseup',up);
 s.addEventListener('contextmenu',e=>e.preventDefault());
 return v}
/* lv: 0 = night, .5 = one half, 1 = the sun is up. Only transforms and opacities move */
function place(){const v=q('#mrv');if(!v)return;const l=Math.max(0,Math.min(1,lv)),H=v.clientHeight,ez=l<.5?l*.72:.36+(l-.5)*1.28;
 const y=(.02-.36*Math.pow(ez,1.15))*H,sc=1+.12*Math.sin(l*Math.PI);
 q('.mrsun',v).style.transform='translate3d(0,'+y.toFixed(1)+'px,0) scale('+sc.toFixed(3)+')';
 q('.mrsky.d1',v).style.opacity=Math.min(1,l*1.7).toFixed(3);q('.mrsky.d2',v).style.opacity=Math.max(0,(l-.52)/.48).toFixed(3);
 q('.mrsw',v).style.opacity=Math.max(0,1-l*1.75).toFixed(3);q('.mrdy',v).style.opacity=Math.max(0,(l-.5)/.5).toFixed(3);
 q('.mrgl',v).style.opacity=(l<.5?l*1.3:.65-(l-.5)*.7).toFixed(3);q('.ray',v).style.opacity=Math.max(0,(l-.72)/.28).toFixed(3)}
/* a half: 0..1 of its light. Each half of the sun belongs to one person (hassan = right, leen = left) */
const side=w=>w==='hassan'?'a':'b';
function half(w,k){const f=q('#mrsun .hf.'+side(w)+' .fl');if(f){f.style.transform='translate3d(0,'+((1-k)*101).toFixed(1)+'%,0)'}const h=q('#mrv .mrh.'+w+' .lit');if(h)h.style.opacity=k>=1?1:0}
const base=()=>(sun('hassan')?.5:0)+(sun('leen')?.5:0);
function frame(t){raf=0;if(!on)return;const rd=Math.min(.4,(t-last)/1000),dt=Math.min(.05,rd);last=t;let more=false;
 if(step==='sun'&&!sun(me)){const was=hold;hold=holding?Math.min(1,hold+rd/2.3):Math.max(0,hold-dt/.7);if(hold!==was){half(me,hold);more=true}
  if(holding){more=true;hb-=rd;if(hb<=0){hb=1.02-.5*hold;hap(hold>.6?'m':1);snd('beat',hold);setTimeout(()=>{if(holding)hap(1)},150);const s=q('#mrsun .rim');if(s)try{s.animate([{transform:'scale(1)',opacity:.9},{transform:'scale(1.5)',opacity:0}],{duration:760,easing:'cubic-bezier(.2,.7,.3,1)'})}catch(x){}}
   if(hold>=1){holding=false;mine()}}
  lvTo=base()+hold*.42}
 const d=lvTo-lv;if(Math.abs(d)>.0008){lv+=d*Math.min(1,dt*(lvTo>=1?1.5:4.2));place();more=true}else if(lv!==lvTo){lv=lvTo;place()}
 if(more)kick()}
function kick(){if(!raf&&on){raf=requestAnimationFrame(frame)}}
function go(){if(!raf){last=performance.now();kick()}}
function holdOn(){holding=true;hb=0;const v=q('#mrv');v.classList.add('hold');try{hkPrep()}catch(x){}go()}
function holdOff(){if(!holding)return;holding=false;const v=q('#mrv');if(v)v.classList.remove('hold');go()}

/* my half is lit */
async function mine(){const v=q('#mrv'),o=other(me),d=day(),t=now(),was=full();v.classList.remove('hold');half(me,1);hold=0;
 const p=mid(q('#mrsun'));GFX.burst(p.x,p.y,34,{kind:['spark','spark','star'],pal:'gold',v:430,l:.95});GFX.ring(p.x,p.y,150,'#ffe6a8');hap('s');snd('half');
 const s={['s_'+me]:{d,t}};if(sun(o)&&!was)Object.assign(s,count(d));lvTo=sun(o)?1:.5;save(s);go();
 const b=box(me),wt=!!(sun(o)&&b&&!b.seen);
 notifyOther('🌅 '+nm(me),sun(o)?(wt?'اكتمل شروقكن، وفي شي ناطرك':'اكتمل شروقكن اليوم'):(fem(me)?'طلّعت نص الشمس، والنص التاني إلك':'طلّع نص الشمس، والنص التاني إلك'),'morn','morn',{morn:sun(o)?(wt?'box':'full'):'half'})}
/* one more sunrise together */
function count(d){const m=doc();if(m.nd===d)return {};return {n:(m.n||0)+1,nd:d,l:[...(m.l||[]),d].slice(-14)}}
/* both halves are lit (also when it happens live, with both on this screen) */
async function rise(){const my=++busy,v=q('#mrv');half('hassan',1);half('leen',1);lvTo=1;go();snd('dawn');
 await wait(calm()?300:1250);if(my!==busy||!on)return;busy=0;const p=mid(q('#mrsun'));GFX.hearts(p.x,p.y,20);GFX.burst(p.x,p.y,40,{kind:['spark','star'],pal:'gold',v:560,l:1.3});GFX.ring(p.x,p.y,260,'#fff3c4');GFX.ring(p.x,p.y,170,'#ffb08a',.16);hap('h');v.classList.add('up');
 const n=doc().n||1;if(MILE.includes(n))setTimeout(()=>on&&GFX.fireworks(5),500);LS.set('mr-up',day());draw()}

/* ---------- steps ---------- */
const nextStep=()=>{if(boxNow()&&!boxNow().seen)return 'box';return cup(me)?'end':'cup'};
function open(as){if(needMe()||!db||!paired())return;let v=q('#mrv');if(!v)v=make();if(on){if(as)set(as);return}
 if(!on)homeY=window.scrollY;on=true;window.__mrOn=true;document.body.classList.add('mr-open');v.hidden=false;v.classList.remove('up');holding=false;hold=0;busy=0;
 const night=as==='leave'||(!as&&isNight());lv=night?0:base()>=1&&LS.get('mr-up')===day()?1:Math.min(.5,base());lvTo=lv;
 ['hassan','leen'].forEach(w=>half(w,!night&&sun(w)?1:0));place();
 /* full since I was last here: I see it rise */
 step='';if(night)set('leave');else if(full()&&LS.get('mr-up')!==day()){set('sun');setTimeout(()=>on&&step==='sun'&&full()&&rise(),700)}else if(full())set(nextStep());else set('sun');
 void v.offsetWidth;v.classList.add('on');try{Music.hush&&Music.hush(true)}catch(x){}}
let homeY=0;/* web: Safari leaves the home page slid by the keyboard; put it back while the morning screen still covers it */
function close(){if(!on)return;const v=q('#mrv');if(!window.__hkKbN&&Math.abs(window.scrollY-homeY)>2)window.scrollTo(0,homeY);on=false;window.__mrOn=false;holding=false;busy++;cancelAnimationFrame(raf);raf=0;recStop(true);stopPlay();v.classList.remove('on','hold');document.body.classList.remove('mr-open');setTimeout(()=>{if(!on)v.hidden=true},320);step='';shown='';paint()}
function set(s){if(step===s)return;step=s;const v=q('#mrv');v.dataset.step=s;v.classList.toggle('up',full()&&s!=='sun'&&s!=='leave');if(s!=='sun'&&s!=='leave'&&full()){lvTo=1;go()}if(s==='leave'){lvTo=0;go()}shown='';draw()}
function txt(h,p){const v=q('#mrv'),k=h+'|'+p;if(v._t===k)return;v._t=k;const t=q('.mrtx',v);q('h2',t).textContent=h;q('p',t).textContent=p;try{t.animate([{opacity:0,transform:'translateY(10px)'},{opacity:1,transform:'none'}],{duration:420,easing:'cubic-bezier(.2,.8,.3,1)'})}catch(x){}}
function pan(html,k){const v=q('#mrv'),e=q('.mrpan',v);if(shown===k)return false;shown=k;e.innerHTML=html;if(html)try{e.animate([{opacity:0,transform:'translateY(26px)'},{opacity:1,transform:'none'}],{duration:460,easing:'cubic-bezier(.2,.9,.25,1)'})}catch(x){}return true}
const btn=(a,t,c)=>'<button type="button" class="gbtn'+(c?' '+c:'')+'" data-mr="'+a+'">'+esc(t)+'</button>';
function draw(){if(!on)return;const v=q('#mrv'),o=other(me),f=fem(me),fo=fem(o);q('.mrt',v).textContent=step==='leave'?'لبكرا الصبح':'شروقنا';
 if(step==='sun')drawSun(o,f,fo);else if(step==='box')drawBox(o,fo);else if(step==='cup'||step==='end')drawCup(o,f,fo);else if(step==='leave')drawLeave(o,f,fo)}
function drawSun(o,f,fo){
 if(full()){if(!busy&&LS.get('mr-up')!==day())return rise();if(busy)return txt('شروقنا اكتمل','');const n=doc().n||1;
  txt(MILE.includes(n)?fill('{n} شروق سوا! 🎉',{n}):fill('شروقنا رقم {n}',{n}),fill('صباح الخير يا {n}',{n:nm(me)}));
  const b=boxNow();return void pan(week()+btn('next',b&&!b.seen?fill(fo?'{n} تركتلك شي 🎁':'{n} تركلك شي 🎁',{n:nm(o)}):'فنجان القهوة ☕'),'up'+(b&&!b.seen?1:0))}
 if(sun(me)){txt('نصّك طلع ☀️',fill(fo?'والنص التاني ناطر {n} تفيق':'والنص التاني ناطر {n} يفيق',{n:nm(o)}));return void pan(btn('next','فنجان القهوة ☕'),'half')}
 txt(sun(o)?fill(fo?'{n} طلّعت نصها':'{n} طلّع نصه',{n:nm(o)}):fill('صباح الخير يا {n}',{n:nm(me)}),f?'حطّي إصبعك عالشمس وخلّيه لتطلع':'حطّ إصبعك عالشمس وخلّيه لتطلع');pan('','sun')}
/* the last seven days: suns for the days we did, little clouds for the others (nothing is lost) */
function week(){const l=new Set(doc().l||[]);let h='';for(let i=6;i>=0;i--){const k=keyOf(now()-i*864e5);h+='<i class="'+(l.has(k)?'s':'c')+'">'+(l.has(k)?'☀️':'☁️')+'</i>'}return '<div class="mrwk">'+h+'</div>'}

/* ---------- what the partner left ---------- */
const KIND={v:['🎙️','صوت'],p:['📷','صورة'],t:['💌','كلمة']};
let boxC=null;/* {t, k, data, text, dur} opened */
async function boxGet(w){const b=box(w);if(!b)return null;if(boxC&&boxC.w===w&&boxC.t===b.t)return boxC;const s=await db.doc('mornbox/'+w).get();if(!s.exists)return null;const d=s.data(),E=E2();if(E)try{await E.load()}catch(x){}
 let data=d.data||'',text=d.text||'';if(E&&data&&E.isB(data))data=await E.dataIn(data);if(E&&E.isS(text))text=await E.openS(text,'mb|'+w+'|'+d.t);return boxC={w,t:d.t,k:d.k,data,text,dur:d.dur||0}}
function drawBox(o,fo){const b=boxNow();if(!b)return set(nextStep());
 if(!b.seen){txt(fill(fo?'{n} تركتلك شي من الليل':'{n} تركلك شي من الليل',{n:nm(o)}),fem(me)?'افتحيه على مهلك':'افتحه على مهلك');return void pan('<button type="button" class="mrenv" data-mr="open" aria-label="'+'افتح المفاجأة'+'"><span class="bk"></span><span class="lt">'+KIND[b.k||'t'][0]+'</span><span class="fr"></span><span class="fl"></span><span class="sl">'+av(o)+'</span></button>','env')}
 showBox(false)}
async function openBox(){if(busy)return;const my=++busy,o=other(me),e=q('.mrenv'),b=box(o);snd('flip');hap('m');let r=null,bad=false;const g=boxGet(o).catch(()=>{bad=true;return null});if(e)e.classList.add('op');
 r=await g;await wait(560);if(my!==busy||!on)return;busy=0;
 if(!r||bad){if(e)e.classList.remove('op');toast('ما قدرنا نفتحها هلأ، جرّب كمان مرة');return}
 const p=e?mid(e):{x:innerWidth/2,y:innerHeight*.7};GFX.hearts(p.x,p.y-30,20);snd('heart');hap('s');
 save({['b_'+o]:{...b,seen:now()}});shown='';showBox(true)}
async function showBox(auto){const o=other(me),r=boxC&&boxC.w===o&&boxC.t===(box(o)||{}).t?boxC:await boxGet(o).catch(()=>null);if(!on||step!=='box')return;if(!r)return set(cup(me)?'end':'cup');
 txt(fill(fem(o)?'من {n}، تركتها من الليل':'من {n}، تركها من الليل',{n:nm(o)}),'');
 const body=r.k==='p'&&okImg(r.data)?'<img class="mrph" alt="" src="'+r.data+'">':r.k==='v'?'<button type="button" class="mrvo" data-mr="play">'+PP+'<span class="wv">'+audBars('mb'+r.t).map(h=>'<i style="height:'+h+'%"></i>').join('')+'</span><em>'+fmtDur(r.dur||0)+'</em></button>':'';
 if(pan('<div class="mrgift">'+body+(r.text?'<p class="mrq'+(r.text.length>90?' sm':'')+'">'+esc(r.text)+'</p>':'')+'</div><div class="mrrow">'+(r.k==='p'?btn('keep','بألبومنا','gh'):'')+btn('next','فنجان القهوة ☕')+'</div>','box'+r.t)&&auto&&r.k==='v')play()}
let au=null;
const PP='<span class="mrpp" aria-hidden="true"><svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor"><path d="M8 5.2v13.6a.9.9 0 0 0 1.4.75l10-6.8a.9.9 0 0 0 0-1.5l-10-6.8A.9.9 0 0 0 8 5.2z"/></svg><svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor"><rect x="6" y="5" width="4.4" height="14" rx="1.4"/><rect x="13.6" y="5" width="4.4" height="14" rx="1.4"/></svg></span>';
function stopPlay(){if(au){try{au.pause()}catch(x){}au=null}const w=q('.mrvo');if(w)w.classList.remove('pl')}
function play(src,w){w=w||q('.mrvo');if(au){stopPlay();return}const s=src||(boxC&&boxC.data);if(!s||!w)return;au=new Audio(s);const a=au,bs=[...w.querySelectorAll('.wv i')];w.classList.add('pl');
 a.ontimeupdate=()=>{const D=isFinite(a.duration)&&a.duration?a.duration:((boxC||{}).dur||1),n=Math.round(a.currentTime/D*bs.length);bs.forEach((b,i)=>b.classList.toggle('on',i<n))};a.onended=()=>{if(au===a){au=null;w.classList.remove('pl');bs.forEach(b=>b.classList.remove('on'))}};
 a.play().catch(()=>{if(au===a)stopPlay()})}
async function keep(b){if(!boxC||boxC.k!=='p')return;b.disabled=true;try{const bl=await(await fetch(boxC.data)).blob();await uploadPhotos([new File([bl],'morning.jpg',{type:'image/jpeg'})]);b.textContent='صارت بألبومنا ✓'}catch(x){b.disabled=false}}

/* ---------- the cup ---------- */
const CUP='<div class="mrcup"><div class="stm"><i></i><i></i><i></i></div><div class="gls"><div class="lq a"></div><div class="lq b"></div><div class="mix"></div><div class="top"></div><i class="shn"></i></div><div class="hnd"></div><div class="sau"></div><div class="str"></div><b class="dr"></b></div>';
function drawCup(o,f,fo){const a=cup(me),b=cup(o),both=!!(a&&b),k='cup'+(both?2:a?1:0)+(b?'b':'');
 if(!a){txt(fill(fem(me)?'شو بتحطي لـ{n} بفنجانكم اليوم؟':'شو بتحط لـ{n} بفنجانكم اليوم؟',{n:nm(o)}),b?fill(fo?'{n} حطّت نصها، ناقص نصّك':'{n} حطّ نصه، ناقص نصّك',{n:nm(o)}):fem(me)?'اختاري شي بتقدّميه اليوم، وبيصير نص الفنجان':'اختار شي بتقدّمه اليوم، وبيصير نص الفنجان');
  if(pan(CUP+'<div class="mrgv">'+GIVE.map((g,i)=>'<button type="button" data-mrg="'+i+'"><i>'+g[0]+'</i><span>'+esc(g[1])+'</span></button>').join('')+'</div>',k))level(b?1:0,false);return}
 if(!both){txt('نص الفنجان إلك ☕',fill(fo?'لما {n} تحط نصها بيكمل، وبتطلع جملة اليوم':'لما {n} يحط نصه بيكمل، وبتطلع جملة اليوم',{n:nm(o)}));
  if(pan(CUP+pair(a,null,o)+'<div class="mrrow">'+btn('leave',fill(fem(me)?'اتركي لـ{n} شي لبكرا':'اترك لـ{n} شي لبكرا',{n:nm(o)}),'gh')+btn('x','يلا عاليوم ☀️')+'</div>',k))level(1,false);return}
 txt('فنجانكم كامل ☕',full()?fill('شروقكم رقم {n}، ونهاركم سوا',{n:doc().n||1}):'نهاركم سوا');
 if(pan(CUP+pair(a,b,o)+'<p class="mrln">'+esc(lineOf(day()))+'</p><div class="mrrow">'+btn('leave',fill(fem(me)?'اتركي لـ{n} شي لبكرا':'اترك لـ{n} شي لبكرا',{n:nm(o)}),'gh')+btn('x','يلا عاليوم ☀️')+'</div>',k)){level(2,false);const seen=LS.get('mr-cup');if(seen!==day()){LS.set('mr-cup',day());setTimeout(()=>{if(!on||step!=='end'&&step!=='cup')return;const c=q('.mrcup');if(!c)return;const p=mid(c);GFX.hearts(p.x,p.y-40,16);snd('coin');hap('s')},520)}}}
const pair=(a,b,o)=>'<div class="mrpr"><span>'+av(me)+'<b>'+GIVE[a.i][0]+' '+esc(GIVE[a.i][1])+'</b></span>'+(b?'<span>'+av(o)+'<b>'+GIVE[b.i][0]+' '+esc(GIVE[b.i][1])+'</b></span>':'<span class="wt">'+av(o)+'<b>…</b></span>')+'</div>';
function level(n,anim){const c=q('.mrcup');if(!c)return;if(!anim)c.classList.add('na');c.classList.toggle('l1',n>=1);c.classList.toggle('l2',n>=2);if(!anim){void c.offsetWidth;c.classList.remove('na')}}
async function give(i,el){if(cup(me)||busy||!GIVE[i])return;const my=++busy,o=other(me),c=q('.mrcup'),p=mid(el),t=mid(q('.gls',c)),had=!!cup(o),dr=q('.dr',c);
 hap(1);el.classList.add('pick');q('.mrgv').classList.add('gone');
 /* the thing jumps into the cup */
 const cr=c.getBoundingClientRect();dr.textContent=GIVE[i][0];try{dr.animate([{transform:'translate('+(p.x-cr.left-26)+'px,'+(p.y-cr.top-26)+'px) scale(.9)',opacity:1},{transform:'translate('+((p.x+t.x)/2-cr.left-26)+'px,'+(t.y-cr.top-150)+'px) scale(1.5) rotate(-14deg)',opacity:1,offset:.55},{transform:'translate('+(t.x-cr.left-26)+'px,'+(t.y-cr.top-20)+'px) scale(.5) rotate(10deg)',opacity:0}],{duration:calm()?200:760,easing:'cubic-bezier(.4,.1,.5,1)'})}catch(x){}
 snd('whoosh');await wait(calm()?200:700);if(my!==busy||!on)return;c.classList.add('pour'+(had?'2':''));snd('pour');hap('m');GFX.burst(t.x,t.y-30,14,{kind:'spark',pal:had?'gold':'hot',v:260,a0:-2.6,a1:-.5,l:.6});level(had?2:1,true);
 await wait(calm()?200:1050);if(my!==busy||!on)return;busy=0;c.classList.remove('pour','pour2');
 save({['c_'+me]:{d:day(),i,t:now()}});if(had){const g=cup(o);notifyOther('☕ '+nm(me),'فنجانكم اليوم كامل','morn','morn',{morn:'cup',a:g?GIVE[g.i][0]:'',b:GIVE[i][0]})}
 step=had?'end':'cup';draw()}

/* ---------- the evening: something for tomorrow ---------- */
const IDEAS=['أول ما تفتح عيونك، تذكّر إني بحبك','نهارك حلو متلك','اشتقتلك وإنت نايم','اليوم يومك، وأنا معك','صباحك أحلى لأنه إلنا'];
const IDEAF=['أول ما تفتحي عيونك، تذكّري إني بحبك','نهارك حلو متلك','اشتقتلك وإنتِ نايمة','اليوم يومك، وأنا معك','صباحك أحلى لأنه إلنا'];
let dr=null;/* draft: {k,data,dur} */
/* the keyboard: the form rises with it (the page itself stays put, like the chat) and the title makes room when it has to */
window.__mrKb=(h,ms)=>{const v=q('#mrv'),p=v&&q('.mrpan',v);if(!p||!on&&h>0)return;const f=q('.mrta',v),up=h>0&&!!f&&document.activeElement===f,pad=parseFloat(getComputedStyle(v).paddingBottom)||0,l=up?Math.max(0,h-pad+12):0;
 const top=v.clientHeight-pad-p.offsetHeight-l,t=q('.mrtx',v);v.classList.toggle('mrkb',up&&top<t.offsetTop+t.offsetHeight+6);
 p.style.transition='transform '+(ms||250)+'ms cubic-bezier(.38,.7,.125,1)';p.style.transform=l?'translate3d(0,-'+l.toFixed(1)+'px,0)':''};
if(window.visualViewport&&!window.__hkKbN){/* what Safari's own sliding still leaves covered, plus its bar with the arrows (60 px, not counted in visualViewport) */const bar=/iPhone|iPad|iPod/.test(navigator.userAgent)||/Mac/.test(navigator.userAgent)&&navigator.maxTouchPoints>1?60:0;let vh=visualViewport.height;const vk=()=>{if(!on)return;const V=visualViewport,r=q('#mrv').getBoundingClientRect();vh=Math.max(vh,V.height);const h=r.bottom-(r.top<-1?0:V.offsetTop)/* Safari's rect already holds its own slide, Chrome's does not */-V.height+bar;window.__mrKb(V.height<vh-120&&h>1?h:0,220)};visualViewport.addEventListener('resize',vk);visualViewport.addEventListener('scroll',vk)}
document.addEventListener('pointerdown',e=>{const a=document.activeElement;if(on&&a&&a.classList&&a.classList.contains('mrta')&&!(e.target.closest&&e.target.closest('.mrlv')))a.blur()},{passive:true});
function drawLeave(o,f,fo){const b=boxMine();
 if(b&&!dr){txt(fill('في شي ناطر {n} الصبح 🎁',{n:nm(o)}),'بتنفتح لما تطلّعوا الشمس سوا');
  return void pan('<div class="mrenv shut"><span class="bk"></span><span class="fr"></span><span class="fl"></span><span class="sl">'+av(me)+'</span></div><div class="mrrow">'+btn('redo','بدّلها','gh')+btn('x','تصبحوا على خير 🌙')+'</div>','left'+b.t)}
 txt(fill(wake(o),{n:nm(o)}),fo?'ما بتشوفه لحد ما تطلّعوا الشمس بكرا':'ما بيشوفه لحد ما تطلّعوا الشمس بكرا');
 if(pan('<div class="mrlv"><div class="mrseg"><button type="button" data-mrk="t" aria-pressed="true">💌 '+'كلمة'+'</button><button type="button" data-mrk="v" aria-pressed="false">🎙️ '+'صوت'+'</button><button type="button" data-mrk="p" aria-pressed="false">📷 '+'صورة'+'</button></div><div class="mrbx"></div><textarea class="in mrta" maxlength="280" rows="3" placeholder="'+esc(fill(fem(me)?'اكتبي لـ{n}…':'اكتب لـ{n}…',{n:nm(o)}))+'"></textarea><div class="mrid">'+(fo?IDEAF:IDEAS).map(t=>'<button type="button" data-mri="1">'+esc(t)+'</button>').join('')+'</div>'+btn('send',(fem(me)?'اتركيها للصبح 🌙':'اتركها للصبح 🌙'))+'</div>','leave')){dr={k:'t',data:'',dur:0};kindUI()}}
function kindUI(){const v=q('#mrv'),b=q('.mrbx',v);if(!b||!dr)return;v.querySelectorAll('[data-mrk]').forEach(x=>x.setAttribute('aria-pressed',String(x.dataset.mrk===dr.k)));q('.mrid',v).hidden=dr.k!=='t';const ta=q('.mrta',v);ta.rows=dr.k==='t'?3:1;ta.placeholder=dr.k==='t'?fill(fem(me)?'اكتبي لـ{n}…':'اكتب لـ{n}…',{n:nm(other(me))}):'كلمة معها (اختياري)';
 b.innerHTML=dr.k==='v'?(dr.data?'<button type="button" class="mrvo" data-mr="hear">'+PP+'<span class="wv">'+audBars('d'+dr.dur+dr.data.length).map(h=>'<i style="height:'+h+'%"></i>').join('')+'</span><em>'+fmtDur(dr.dur)+'</em></button><button type="button" class="mrre" data-mr="rec">'+'سجّل من جديد'+'</button>':'<button type="button" class="mrrec" data-mr="rec"><i></i><span>'+'اضغط وسجّل'+'</span></button>'):dr.k==='p'?(dr.data?'<button type="button" class="mrpk" data-mr="pick"><img alt="" src="'+dr.data+'"></button>':'<button type="button" class="mrpk no" data-mr="pick"><i>📷</i><span>'+'اختار صورة'+'</span></button>'):''}
/* the recorder: the app's own one (HKRec), the browser's on the web. 20 s at most */
let rec=null;
async function recGo(){if(rec){recStop(false);return}if(call){toast('ما فيك تسجّل رسالة صوتية وإنت بمكالمة');return}stopPlay();const r=rec={t:0,rk:{},cancel:false,ch:[]};
 if(NREC){recUse(r.rk,true);let a=null;try{a=await NREC.postMessage({op:'start',force:false})}catch(x){}if(!a||!a.ok){recUse(r.rk,false);if(rec===r)rec=null;toast(a&&a.err==='denied'?'لازم تسمح للتطبيق يستعمل المايك':'ما اشتغل المايك، جرّب كمان مرة');return}r.nat=1;
  if(rec!==r){NREC.postMessage({op:'stop',cancel:true}).catch(()=>{}).then(()=>recUse(r.rk,false));return}}
 else{try{r.st=await navigator.mediaDevices.getUserMedia({audio:true});if(rec!==r){r.st.getTracks().forEach(t=>t.stop());return}const mt=['audio/mp4','audio/webm;codecs=opus','audio/webm'].find(t=>MediaRecorder.isTypeSupported&&MediaRecorder.isTypeSupported(t))||'';r.mr=new MediaRecorder(r.st,mt?{mimeType:mt,audioBitsPerSecond:40000}:{});r.mr.ondataavailable=e=>e.data&&e.data.size&&r.ch.push(e.data);r.mr.start()}catch(x){if(rec===r)rec=null;toast('لازم تسمح للتطبيق يستعمل المايك');return}}
 r.t=Date.now();hap('m');const b=q('.mrrec')||q('.mrre');if(b){b.classList.add('on');const s=q('span',b)||b,tk=()=>{if(rec!==r)return;const k=(Date.now()-r.t)/1000;s.textContent=fmtDur(k)+' · '+'اضغط لتوقف';if(k>=20)recStop(false);else setTimeout(tk,250)};tk()}}
async function recStop(cancel){const r=rec;if(!r)return;rec=null;const dur=(Date.now()-r.t)/1000;let data='',d=dur;if(!r.t)return;/* still starting: recGo lets the microphone go */
 if(r.nat){try{const a=await NREC.postMessage({op:'stop',cancel:!!cancel});if(a&&a.b64&&!cancel){data='data:audio/mp4;base64,'+a.b64;if(a.dur>0)d=+a.dur}else if(a&&a.err==='silent'&&!cancel)toast('ما وصل صوت من المايك، سجّل كمان مرة')}catch(x){}recUse(r.rk,false)}
 else{await new Promise(k=>{r.mr.onstop=k;try{r.mr.stop()}catch(x){k()}});r.st.getTracks().forEach(t=>t.stop());if(!cancel&&r.ch.length)data=await new Promise(k=>{const fr=new FileReader();fr.onload=()=>k(String(fr.result));fr.readAsDataURL(new Blob(r.ch,{type:String(r.mr.mimeType||'audio/mp4').split(';')[0]}))})}
 if(cancel||!dr||dr.k!=='v')return;if(data&&d<.8){toast('الرسالة قصيرة كتير');data=''}if(data){dr.data=data;dr.dur=Math.round(d);hap(1)}kindUI()}
function pickPic(){const i=document.createElement('input');i.type='file';i.accept='image/*';i.style.display='none';document.body.appendChild(i);i.onchange=async()=>{const f=i.files&&i.files[0];i.remove();if(!f||!dr)return;try{dr.data=await shrink(f,1280,.82,640000);kindUI()}catch(x){toast('ما زبطت الصورة، جرّب صورة تانية')}};i.click()}
async function send(b){if(!dr||busy)return;if(rec)await recStop(false);const o=other(me),text=(q('.mrta').value||'').trim().slice(0,280);
 if(dr.k==='t'?!text:!dr.data){toast(dr.k==='t'?'اكتب شي صغير قبل':dr.k==='v'?'سجّل صوتك قبل':'اختار صورة قبل');return}
 const my=++busy,t=now(),E=E2(),D={t,k:dr.k,dur:dr.dur||0};b.disabled=true;
 try{if(E)await E.gate();/* locked with the chat's key like everything private; never sent open once the chat is encrypted */
  D.data=dr.data&&E?await E.dataOut(dr.data):dr.data;D.text=text&&E&&E.on()?await E.sealS(text,'mb|'+me+'|'+t):text;
  await db.doc('mornbox/'+me).set(D);dr=null;boxC=null;busy=0;await save({['b_'+me]:{t,k:D.k,seen:0}});plan();
  if(!on)return;snd('heart');hap('s');shown='';draw();const e=q('.mrenv');if(e){const p=mid(e);GFX.sparks(p.x,p.y,24)}}
 catch(x){busy=0;b.disabled=false;toast('ما انحفظت، جرّب كمان مرة')}}

/* ---------- quiet reminders (the iPhone app only): no sound, no vibration; three days ahead, renewed on every opening,
   so someone who stops opening the app is left alone ---------- */
const NT=(()=>{try{return window.__NATIVE&&window.webkit&&window.webkit.messageHandlers&&window.webkit.messageHandlers.hkmorn||null}catch(x){return null}})();
const pref=()=>({auto:1,am:1,pm:1,at:'07:30',...LS.get('mr-pref',{})});
let planS='';
function plan(){if(!NT||!me||!db)return;const p=pref(),o=other(me),L=[],[h,m]=p.at.split(':').map(Number),b=box(o);
 if(paired()&&!window.__hkPad&&!(()=>{try{return localStorage.getItem('hl-push-off')==='1'}catch(x){return false}})())for(let i=0;i<4;i++){const d=new Date();d.setDate(d.getDate()+i);const a=new Date(d);a.setHours(h,m,0,0);const e=new Date(d);e.setHours(21,30,0,0);
  if(p.am&&a>Date.now()+6e4&&!(keyOf(+a)===day()&&sun(me)))L.push({id:'am'+i,ts:+a,title:'🌅 '+fill('صباح الخير يا {n}',{n:nm(me)}),body:i<2&&b&&!b.seen?fill(fem(o)?'{n} تركتلك شي لهالصبح 🎁':'{n} تركلك شي لهالصبح 🎁',{n:nm(o)}):'شمسكم ناطرة لمستك',open:'morn'});
  if(p.pm&&e>Date.now()+6e4&&!(i===0&&boxMine()))L.push({id:'pm'+i,ts:+e,title:'🎁 '+'لبكرا الصبح',body:fill(wake(o),{n:nm(o)}),open:'morn'})}
 const s=JSON.stringify(L);if(s===planS)return;planS=s;NT.postMessage({op:'plan',items:L}).catch(()=>{})}
/* tapped while the app was closed: the page asks which screen */
if(NT)NT.postMessage({op:'open'}).then(r=>{if(r&&r.open&&window.__hkGo)window.__hkGo(r.open)}).catch(()=>{});
function setSheet(){const p=pref(),row=(k,t,s)=>'<button type="button" class="mrsw2" data-mrp="'+k+'" role="switch" aria-checked="'+!!p[k]+'"><span><b>'+esc(t)+'</b><small>'+esc(s)+'</small></span><i></i></button>';
 pan('<div class="mrset">'+row('auto','يفتح لحاله الصبح','أول مرة بتفتح التطبيق بالصبح')+(NT?row('am','تذكير الصبح','بدون صوت')+'<label class="mrat"><b>'+'ساعة التذكير'+'</b><input type="time" value="'+p.at+'" data-mrat="1"></label>'+row('pm','تذكير المسا','بدون صوت، لتترك شي لبكرا'):'')+btn('back','تمام')+'</div>','set')}

/* ---------- the card on the home page ---------- */
function paint(){try{card()}catch(x){}if(on)draw()}
let cs='';
function card(){const h=q('#v-home');if(!h)return;let c=q('#mrc');if(!me||!db||!paired()){if(c)c.hidden=true;return}
 if(!c){c=document.createElement('button');c.type='button';c.id='mrc';c.dataset.mr='card';h.insertBefore(c,h.firstChild)}
 const o=other(me),fo=fem(o),f=fem(me),n=doc().n||0,A=cup(me),B=cup(o);let k,t,s;
 if(isNight()){k='n';if(boxMine()){t='مفاجأتك جاهزة لبكرا';s=fill(fo?'{n} بتشوفها مع الشروق':'{n} بيشوفها مع الشروق',{n:nm(o)})}else{t=fill(wake(o),{n:nm(o)});const b=box(o);s=b&&!b.seen?fill('وفي شي من {n} ناطرك الصبح 🎁',{n:nm(o)}):'صوتك، صورة، أو كلمة'}}
 else if(!sun(me)){k=sun(o)?'h':'z';t=sun(o)?fill(fo?'{n} طلّعت نص الشمس':'{n} طلّع نص الشمس',{n:nm(o)}):'شمسكم لسا نايمة';s=sun(o)?'والنص التاني إلك':f?'حطّي إصبعك وطلّعي نصّك':'حطّ إصبعك وطلّع نصّك'}
 else if(!full()){k='h';t='نصّك طلع ☀️';s=!A?'فنجان القهوة ناطرك':fill(fo?'والنص التاني ناطر {n} تفيق':'والنص التاني ناطر {n} يفيق',{n:nm(o)})}
 else{k='f';const b=boxNow();t=fill('شروقنا رقم {n}',{n});s=b&&!b.seen?fill(fo?'{n} تركتلك شي 🎁':'{n} تركلك شي 🎁',{n:nm(o)}):A&&B?fill('فنجانكم اليوم: {a} و{b}',{a:GIVE[A.i][1],b:GIVE[B.i][1]}):A?fill(fo?'لسا {n} ما حطّت نصها بالفنجان':'لسا {n} ما حطّ نصه بالفنجان',{n:nm(o)}):'فنجان القهوة ناطرك ☕'}
 c.hidden=false;const g=k+'|'+t+'|'+s+'|'+HKLG;if(g===cs)return;cs=g;c.className='mrc '+k+(k==='h'?sun('hassan')?' r':' l':'');
 c.innerHTML='<span class="sc"><i class="su"><i></i><i></i></i><i class="st"></i><i class="hl"></i></span><span class="tx"><b>'+esc(t)+'</b><small>'+esc(s)+'</small></span>'}

/* ---------- opens by itself on the first opening of the morning ---------- */
let holdT=0,autoT=0;window.__mrHold=()=>{holdT=Date.now()};
function free(){try{return tab==='home'&&!on&&!call&&!chOpen&&!window.__gst&&!chsView&&!dmView&&!unView&&!dvOpen&&!tvOpen&&!document.hidden&&!$('#scrim').classList.contains('on')&&!document.querySelector('.e2ev,.dmal,.avov')&&!document.documentElement.classList.contains('hkwait')&&Date.now()-holdT>4000}catch(x){return false}}
/* tried for a few seconds after the app opens (the couple's data may still be loading), and given up at the first touch:
   somebody who already started doing something is not interrupted */
let touched=0;document.addEventListener('pointerdown',()=>{touched=Date.now()},{passive:true,capture:true});
function auto(ms){clearTimeout(autoT);const t0=Date.now(),go=()=>{if(Date.now()-t0>9000||touched>t0||holdT>t0||!isDawn()||!pref().auto||LS.get('mr-auto')===day()||document.hidden)return;
 if(got&&me&&db&&paired()&&free()){if(sun(me)&&!(full()&&LS.get('mr-up')!==day()))return;LS.set('mr-auto',day());open();return}autoT=setTimeout(go,300)};autoT=setTimeout(go,ms)}
let got=false,pk='';
window.__mrMeta=()=>{if(!got){got=true;auto(900)}
 const k=JSON.stringify(doc())+day();if(k!==pk){pk=k;/* the partner lit their half while I am looking */if(on&&step==='sun'&&!busy){const o=other(me);half(o,sun(o)?1:0);lvTo=base();go()}
  /* both did it on the same second: neither phone saw the other's half, so the sunrise is counted here */
  if(full()&&doc().nd!==day()&&sun(me)&&sun(me).t>=fullT())db.doc('chatmeta/morn').set(count(day()),{merge:true}).catch(()=>{})}
 paint();plan()};
document.addEventListener('visibilitychange',()=>{if(document.hidden){holdOff();if(rec)recStop(false);stopPlay()}else{paint();auto(1100);setTimeout(plan,1500)}});
setInterval(()=>{if(!document.hidden&&me)paint()},60000);
window.mrOpen=as=>open(as);window.mrClose=close;

document.addEventListener('click',e=>{const t=e.target.closest&&e.target.closest('[data-mr],[data-mrg],[data-mrk],[data-mri],[data-mrp]');if(!t)return;const d=t.dataset;
 if(d.mrg!=null)return void give(+d.mrg,t);
 if(d.mrk){if(!dr||dr.k===d.mrk)return;recStop(true);stopPlay();dr={k:d.mrk,data:'',dur:0};hap(1);return void kindUI()}
 if(d.mri){const a=q('.mrta');a.value=t.textContent;hap(1);return}
 if(d.mrp){const p=pref();p[d.mrp]=p[d.mrp]?0:1;LS.set('mr-pref',p);t.setAttribute('aria-checked',String(!!p[d.mrp]));hap(1);planS='';plan();return}
 switch(d.mr){case 'card':open();return;case 'x':close();return;case 'next':hap(1);set(step==='sun'?nextStep():cup(me)?'end':'cup');return;case 'open':openBox();return;case 'play':play();return;case 'hear':play(dr&&dr.data,t);return;
  case 'keep':keep(t);return;case 'leave':dr=null;set('leave');return;case 'redo':dr=null;shown='';{const b=boxMine();if(b){chMeta.morn={...doc(),['b_'+me]:null}}draw();if(b)chMeta.morn={...doc(),['b_'+me]:b}}return;
  case 'rec':recGo();return;case 'pick':pickPic();return;case 'send':send(t);return;case 'set':if(shown==='set'){shown='';draw()}else setSheet();return;case 'back':shown='';draw();return}});
document.addEventListener('change',e=>{if(e.target.dataset&&e.target.dataset.mrat&&/^\d\d:\d\d$/.test(e.target.value)){const p=pref();p.at=e.target.value;LS.set('mr-pref',p);planS='';plan()}});
})();
