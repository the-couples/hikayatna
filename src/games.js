/* ========== ألعابنا: the fairground (Hassan, 2026-12-24) ==========
   One board (score + couple level), tickets for what is waiting for me, and a booth per game. Every game opens full screen.
   GFX = one canvas for all particles; it exists only while something moves. Nothing here runs while the page scrolls except
   transform/opacity keyframes, and the booths' loops stop when they are off screen. build.py puts this file inside the main script (at its games.js mark), so it sees me, WHO, db, chMeta... */
(function(){
const q=(s,r)=>(r||document).querySelector(s),qa=(s,r)=>[...(r||document).querySelectorAll(s)];
const calm=()=>{try{return matchMedia('(prefers-reduced-motion:reduce)').matches}catch(x){return false}};
const fem=w=>G[w]==='f',nm=w=>WHO[w]||'',hap=s=>{try{hkTick(s)}catch(x){}},snd=(n,a)=>{try{Music.sfx[n](a)}catch(x){}};
const rnd=(a,b)=>a+Math.random()*(b-a),pickOf=a=>a[Math.floor(Math.random()*a.length)];
const fill=(s,o)=>s.replace(/\{(\w+)\}/g,(m,k)=>o[k]!=null?o[k]:m);
const LS={get(k,d){try{const v=localStorage.getItem(k);return v==null?d:JSON.parse(v)}catch(x){return d}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch(x){}}};
const av=(w,c)=>{const u=avImg(w);return '<span class="gmav '+w+(u?' has':'')+(c?' '+c:'')+'"'+(u?' style="background-image:url(&quot;'+u+'&quot;)"':'')+'>'+(u?'':esc([...(nm(w)||'?')][0]))+'</span>'};
const mid=el=>{const r=el.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2,w:r.width,h:r.height}};

/* ---------- particles ---------- */
const PAL={party:['#ffcf5c','#ff5c8f','#7ce0ff','#b28bff','#7ff0b2','#ffffff'],love:['#ff4d79','#ff8fab','#ffd1dc','#ff2f64','#ffffff'],gold:['#fff3c4','#ffd76a','#ffb52e','#ffffff'],cool:['#9fd0ff','#5b9bff','#e6f1ff','#8f7bff'],hot:['#ff6a3d','#ffb23e','#ff3b30','#fff0c9']};
const GFX=(()=>{let cv=null,g,W=0,H=0,D=1,ps=[],raf=0,last=0;const MAX=300,ec={};let HP,SP;
 function up(){if(!cv){cv=document.createElement('canvas');cv.className='gfxc';document.body.appendChild(cv);g=cv.getContext('2d');
   HP=new Path2D('M0 8C-11 1-10-8-4.6-8C-2-8-.4-6.3 0-4.8C.4-6.3 2-8 4.6-8C10-8 11 1 0 8Z');SP=new Path2D('M0-9Q1.3-1.3 9 0Q1.3 1.3 0 9Q-1.3 1.3-9 0Q-1.3-1.3 0-9Z')}
  if(W!==innerWidth||H!==innerHeight){W=innerWidth;H=innerHeight;D=Math.min(2,window.devicePixelRatio||1);cv.width=Math.round(W*D);cv.height=Math.round(H*D)}
  cv.style.display='block';if(!raf){last=performance.now();raf=requestAnimationFrame(step)}}
 function emo(e){if(ec[e])return ec[e];const c=document.createElement('canvas');c.width=c.height=96;const x=c.getContext('2d');x.font='72px "Apple Color Emoji","Segoe UI Emoji",sans-serif';x.textAlign='center';x.textBaseline='middle';x.fillText(e,48,52);return ec[e]=c}
 function step(now){const dt=Math.min(.034,(now-last)/1000);last=now;g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,cv.width,cv.height);let live=0;
  for(const p of ps){p.t+=dt;if(p.t<0){ps[live++]=p;continue}const k=p.t/p.l;if(k>=1)continue;ps[live++]=p;
   const dr=Math.max(0,1-p.dr*dt);p.vx*=dr;p.vy=p.vy*dr+p.g*dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.r+=p.vr*dt;
   const s=p.s*Math.min(1,k/.07),a=k>.7?(1-k)/.3:1;g.globalAlpha=a;
   if(p.k==='spark'){g.setTransform(D,0,0,D,0,0);g.strokeStyle=p.c;g.lineWidth=s;g.lineCap='round';g.beginPath();g.moveTo(p.x,p.y);g.lineTo(p.x-p.vx*.035,p.y-p.vy*.035);g.stroke();continue}
   const c=Math.cos(p.r),n=Math.sin(p.r);
   if(p.k==='conf'){const f=Math.cos(p.f+p.t*p.fs);g.setTransform(D*c,D*n,-D*n*f,D*c*f,p.x*D,p.y*D);g.fillStyle=p.c;g.fillRect(-s/2,-s*.32,s,s*.64);continue}
   g.setTransform(D*c,D*n,-D*n,D*c,p.x*D,p.y*D);
   if(p.k==='emoji'){g.drawImage(emo(p.e),-s/2,-s/2,s,s);continue}
   if(p.k==='ring'){g.strokeStyle=p.c;g.lineWidth=Math.max(.5,5*(1-k));g.beginPath();g.arc(0,0,p.s*(1-Math.pow(1-k,3)),0,7);g.stroke();continue}
   g.scale(s/18,s/18);g.fillStyle=p.c;g.fill(p.k==='star'?SP:HP)}
  ps.length=live;if(live)raf=requestAnimationFrame(step);else{raf=0;g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,cv.width,cv.height);cv.style.display='none'}}
 function add(o){if(ps.length>=MAX)ps.shift();ps.push(Object.assign({k:'spark',x:0,y:0,vx:0,vy:0,g:0,dr:1.6,r:0,vr:0,s:4,l:1,t:0,c:'#fff',f:0,fs:9},o))}
 /* n pieces out of a point. o: kind, pal, v (speed), up (extra upwards), g (gravity), s (size), l (life), a0/a1 (angles) */
 function burst(x,y,n,o){o=o||{};if(calm())n=Math.min(6,n);const a0=o.a0==null?0:o.a0,a1=o.a1==null?Math.PI*2:o.a1,pal=PAL[o.pal]||PAL.party,ks=[].concat(o.kind||'spark');
  for(let i=0;i<n;i++){const a=rnd(a0,a1),v=(o.v||320)*rnd(.35,1),k=ks[i%ks.length];
   add({k,e:o.e,x,y,vx:Math.cos(a)*v,vy:Math.sin(a)*v-(o.up||0),g:o.g==null?(k==='spark'?260:520):o.g,dr:o.dr||(k==='conf'?1.9:2.2),r:k==='conf'?rnd(0,6):rnd(-.4,.4),vr:k==='conf'?rnd(-7,7):rnd(-1.6,1.6),s:(o.s||(k==='spark'?3.4:k==='conf'?11:k==='emoji'?34:18))*rnd(.65,1.25),l:(o.l||1.1)*rnd(.7,1.15),t:-(o.d||0)-rnd(0,o.dj||.04),c:pal[i%pal.length],f:rnd(0,6),fs:rnd(6,13)})}
  up()}
 const ring=(x,y,s,c,d)=>{add({k:'ring',x,y,s:s||120,c:c||'#fff',l:.7,t:-(d||0)});up()};
 return {burst,ring,
  hearts(x,y,n){burst(x,y,n||18,{kind:'heart',pal:'love',v:360,up:160,g:380,l:1.3})},
  sparks(x,y,n,pal){burst(x,y,n||18,{kind:['spark','spark','star'],pal:pal||'gold',v:380,l:.8})},
  confetti(){const n=calm()?6:54;burst(-6,innerHeight*.78,n,{kind:'conf',v:1250,a0:-1.35,a1:-.75,g:760,l:2.6,dj:.22});burst(innerWidth+6,innerHeight*.78,n,{kind:'conf',v:1250,a0:-2.39,a1:-1.79,g:760,l:2.6,dj:.22})},
  rain(e,n){for(let i=0;i<(n||16);i++)add({k:'emoji',e,x:rnd(20,innerWidth-20),y:-40,vy:rnd(90,200),vx:rnd(-20,20),g:160,dr:.3,vr:rnd(-1.5,1.5),s:rnd(22,38),l:3,t:-rnd(0,1.1)});up()},
  fireworks(n){for(let i=0;i<(n||4);i++){const d=i*.42+rnd(0,.15),x=innerWidth*rnd(.18,.82),y=innerHeight*rnd(.14,.42),pal=pickOf(['gold','love','cool','party']);
    setTimeout(()=>{if(document.hidden)return;burst(x,y,34,{kind:['spark','spark','spark','star'],pal,v:430,g:190,l:1.25,s:3.6,dr:2.4});ring(x,y,90,PAL[pal][1]);snd('fw')},d*1000)}},
  trail(x,y,c){add({k:Math.random()<.35?'star':'spark',x:x+rnd(-6,6),y:y+rnd(-6,6),vx:rnd(-40,40),vy:rnd(-60,20),g:60,s:Math.random()<.35?rnd(8,14):3,l:.6,c});up()}}})();
window.GFX=GFX;
function shake(el,p){if(!el||calm())return;const k=[];for(let i=0;i<7;i++){const a=(p||8)*(1-i/7);k.push({transform:'translate('+rnd(-a,a).toFixed(1)+'px,'+rnd(-a,a).toFixed(1)+'px) rotate('+rnd(-a,a).toFixed(1)/14+'deg)'})}k.push({transform:'none'});try{el.animate(k,{duration:380,easing:'cubic-bezier(.3,.6,.4,1)'})}catch(x){}}
/* big words over a game */
function shout(t,c){const e=document.createElement('div');e.className='gmsh '+(c||'');e.innerHTML='<span>'+esc(t)+'</span>';document.body.appendChild(e);setTimeout(()=>e.remove(),1250)}

/* ---------- which game is on screen ---------- */
let stg='';window.__gst='';
const inGame=()=>stg||(chsView?'chess':dmView?'dama':unView?'uno':'');
const viewOf=k=>q(k==='chess'?'#chsv':k==='dama'?'#dmv':k==='uno'?'#unv':'#gst-'+k);
let tapO=null;
/* called by every game right before its screen appears: it grows out of the booth that was tapped; the throw button is added */
window.gmPre=(v,k)=>{v.classList.add('gmv','gmv-'+k);const ti=q('.chstop b',v);if(ti)ti.textContent=ti.textContent.replace(/[\s\u265A-\u265F\u26AA\u26AB\uFE0E\uFE0F]+$/,'');/* black emoji can't be seen on the dark table */if(tapO&&Date.now()-tapO.t<1500){v.style.transformOrigin=tapO.x+'px '+tapO.y+'px'}else v.style.transformOrigin='50% 60%';
 const top=q('.chstop',v);if(top&&!q('.gmrb',top)){const b=document.createElement('button');b.className='x gmrb'+(q('[data-'+({chess:'chs',dama:'dm',uno:'un',ludo:'lu'}[k]||'none')+'="menu"]',top)?' two':'');b.type='button';b.dataset.gm='rx';b.setAttribute('aria-label','ارمي شي');b.textContent='🍅';top.appendChild(b);
  const t=document.createElement('div');t.className='gmrx';t.hidden=true;t.innerHTML=RX.map(e=>'<button type="button" data-rx="'+e+'">'+e+'</button>').join('');top.appendChild(t)}
 document.body.classList.add('gm-open');gpE=Date.now();gpSync()};
window.gmGone=()=>{gpSync();setTimeout(()=>{if(!inGame())document.body.classList.remove('gm-open')},260);qa('.gmrx').forEach(x=>x.hidden=true);rxFlush()};

/* ---------- who is in which game (chatmeta/gp_<role>: g = the game, '' = none) ----------
   Going into a game tells the partner: a small card on top when their app is open, a notification when it is closed. The notification waits
   2 s (a look inside for a moment tells nobody), comes once per game in 10 minutes, and two games are at least 45 s apart.
   Nothing is written when the app is left in the middle of a game: chatmeta/<role>.fg already says whether that person is there */
const GIC={ludo:'🎲',love:'💞',uno:'🃏',chess:'♟️',dama:'⚪',tod:'🔥',wyr:'🤔',touch:'🫶',draw:'🎨',wheel:'🎡'};
const gmNow=()=>{let k=inGame();try{k=k||(dvOpen?'draw':tvOpen?'touch':'')}catch(x){}return k};
let gpG='',gpW=0,gpT=0,gpN=0,gpX=0,gpOwn=0,gpSeen=null,gpMate='',gpSig='';
window.gpSync=()=>{clearTimeout(gpT);gpT=setTimeout(()=>{const g=gmNow();if(g===gpG||!me||!db)return;gpG=g;gpMate='';gpW=Date.now();db.doc('chatmeta/gp_'+me).set({g,t:gpW,rid:gpW.toString(36)}).catch(()=>{});clearTimeout(gpN);if(g)gpN=setTimeout(gpPush,2000);else if(tab==='games')lobby();gpMeta()},350)};
function gpPush(){const g=gmNow();if(!g||g!==gpG||document.hidden)return;const w=45000-(Date.now()-gpAt);if(w>0){gpN=setTimeout(gpPush,w);return}notifyGame(g,NAME[g],1)}
/* back in the app after a long while with a game still open: that is going in again */
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&gpG&&Date.now()-gpW>6e5){gpG='';gpSync()}});
/* the partner's game right now, or null */
const gpOf=()=>{const o=other(me),d=chMeta['gp_'+o];if(!d||!d.g||!NAME[d.g])return null;const n=Date.now(),f=(chMeta[o]||{}).fg;return f&&n-f<80000||f!==0&&n-(d.t||0)<80000?d:null};
function gpMeta(){const d=gpOf(),g=d?d.g:'';clearTimeout(gpX);
 /* the app was closed in the middle of a game last time: take that back, once, at the start */
 if(!gpOwn){gpOwn=1;const m=chMeta['gp_'+me];if(m&&m.g&&!gpG&&!gmNow())db.doc('chatmeta/gp_'+me).set({g:'',t:Date.now(),rid:''}).catch(()=>{})}
 if(d)gpX=setTimeout(gpMeta,30000);if(g!==gpSig){gpSig=g;if(tab==='games'&&!inGame())lobby()}
 if(!d){if(!(chMeta['gp_'+other(me)]||{}).g)gpHide();return}
 if(g===gmNow()){gpSaw(d);if(gpMate!==g&&gpG===g){gpMate=g;gpCard(d,1)}return}
 gpMate='';if(gpSeen===null)gpSeen=LS.get('gm-gp','');if(gpSeen===d.rid||document.hidden||Date.now()-d.t>9e5)return;
 /* not over a call, the morning screen, a voice note or the subscription page: the next look (30 s) tries again */
 const c=q('#callv');if(c&&!c.hidden&&!c.classList.contains('min')||window.__mrOn||window.__hkRecOn||document.documentElement.classList.contains('pw-on'))return;
 gpSaw(d);gpCard(d,0)}
function gpSaw(d){if(gpSeen!==d.rid){gpSeen=d.rid;LS.set('gm-gp',d.rid)}}
let gpC=null,gpCT=0;
function gpHide(){const e=gpC;if(!e)return;gpC=null;clearTimeout(gpCT);const t=getComputedStyle(e).transform;e.style.pointerEvents='none';e.animate([{transform:t==='none'?'translateY(0)':t,opacity:1},{transform:'translateY(-120%)',opacity:0}],{duration:240,easing:'cubic-bezier(.5,0,.8,.4)',fill:'forwards'});setTimeout(()=>e.remove(),240)}
/* same: we are both in it now (only a word, nothing to press) */
function gpCard(d,same){gpHide();const o=other(me),n=esc(nm(o)),e=document.createElement('div');e.className='gpc'+(same?' sm':'');e.setAttribute('role','status');
 e.innerHTML='<span class="gpa">'+av(o)+'<i>'+GIC[d.g]+'</i></span><span class="gpt"><b>'+(same?fill('{n} صار معك هون ❤️',{n}):fill(fem(o)?'{n} فاتت على «{g}»':'{n} فات على «{g}»',{n,g:esc(NAME[d.g])}))+'</b>'+(same?'':'<small>'+'يلا نلعب سوا!'+'</small>')+'</span>'+(same?'':'<button type="button">'+'العب'+'</button>');
 document.body.appendChild(e);gpC=e;gpCT=setTimeout(()=>{if(gpC===e)gpHide()},same?2600:7000);if(!same)snd('coin');hap(same?1:'m');if(same)return;
 let y0=null,dy=0;e.addEventListener('pointerdown',v=>{y0=v.clientY;dy=0;try{e.setPointerCapture(v.pointerId)}catch(x){}});
 e.addEventListener('pointermove',v=>{if(y0===null)return;dy=v.clientY-y0;e.style.transform='translateY('+(dy<0?dy:dy*.15)+'px)'});
 const up=()=>{if(y0===null)return;y0=null;if(gpC!==e)return;if(dy<-18)gpHide();else if(Math.abs(dy)<8){gpHide();/* the card starts leaving first, then the game opens */setTimeout(()=>goTarget(d.g),40)}else e.style.transform=''};
 e.addEventListener('pointerup',up);e.addEventListener('pointercancel',()=>{y0=null;e.style.transform=''})}

/* ---------- throwing things at each other, live (chatmeta/gx_<role>) ---------- */
const RX=['❤️','😂','👏','😱','🍅','💋'],RXK={'❤️':'love','💋':'love','😂':'gold','👏':'party','😱':'cool','🍅':'hot'};
let rxQ=[],rxT=0,rxAt=0,rxSeen=null;
const SPLAT='<svg viewBox="0 0 200 200"><g fill="#d9281e"><path d="M100 34c18 0 21 18 36 20 17 2 34-10 41 4 8 16-13 23-13 38 0 14 24 21 18 38-5 14-26 6-38 14-11 8-7 32-24 36-16 3-20-17-34-18-15 0-24 20-38 12-14-9 0-26-6-38-6-13-29-13-30-29-1-15 21-17 27-29 6-13-8-32 6-41 13-9 25 8 38 4 9-2 9-11 17-11z"/><circle cx="24" cy="52" r="8"/><circle cx="182" cy="172" r="7"/><circle cx="30" cy="166" r="10"/><circle cx="166" cy="26" r="6"/></g><g fill="#ff6a4d" opacity=".75"><ellipse cx="82" cy="78" rx="20" ry="12" transform="rotate(-24 82 78)"/><circle cx="124" cy="118" r="7"/></g><g fill="#ffe08a"><ellipse cx="108" cy="92" rx="4" ry="6"/><ellipse cx="88" cy="116" rx="4" ry="6" transform="rotate(40 88 116)"/><ellipse cx="126" cy="84" rx="4" ry="6" transform="rotate(-30 126 84)"/></g></svg>';
function rxHit(e){const W=innerWidth,H=innerHeight,x=rnd(W*.24,W*.76),y=rnd(H*.26,H*.6);if(calm()){GFX.burst(x,y,3,{kind:'emoji',e});return}
 const el=document.createElement('div');el.className='gmfly';el.textContent=e;document.body.appendChild(el);const side=Math.random()<.5?-1:1;snd('whoosh');
 el.animate([{transform:'translate('+(W/2+side*W*.55)+'px,'+(-60)+'px) rotate('+side*-160+'deg) scale(.35)'},{transform:'translate('+x+'px,'+y+'px) rotate(0) scale(1)'}],{duration:430,easing:'cubic-bezier(.3,.1,.6,1)',fill:'forwards'}).onfinish=()=>{
  if(e==='🍅'){el.className='gmfly gmspl';el.innerHTML=SPLAT;snd('splat');hap('h');shake(viewOf(inGame())||q('#gm'),13);GFX.burst(x,y,16,{kind:'spark',pal:'hot',v:420,l:.6,s:6});
   el.animate([{transform:'translate('+x+'px,'+y+'px) scale(.3)',opacity:1},{transform:'translate('+x+'px,'+y+'px) scale(1.12)',opacity:1,offset:.07},{transform:'translate('+x+'px,'+(y+3)+'px) scale(1)',opacity:1,offset:.13},{transform:'translate('+x+'px,'+(y+34)+'px) scale(1,1.08)',opacity:.95,offset:.75},{transform:'translate('+x+'px,'+(y+60)+'px) scale(1,1.14)',opacity:0}],{duration:1900,easing:'ease-in',fill:'forwards'}).onfinish=()=>el.remove()}
  else{hap('m');if(e==='❤️'||e==='💋'){GFX.hearts(x,y,20);snd('heart')}else if(e==='😂'){GFX.burst(x,y,7,{kind:'emoji',e,v:420,up:220,s:30,l:1.2});snd('boing')}else if(e==='👏'){GFX.burst(x,y,26,{kind:'conf',v:460,up:160,l:1.4});snd('coin')}else{GFX.sparks(x,y,18,'cool');snd('boing');shake(viewOf(inGame()),6)}
   el.animate([{transform:'translate('+x+'px,'+y+'px) scale(1)',opacity:1},{transform:'translate('+x+'px,'+y+'px) scale(1.9)',opacity:1,offset:.25},{transform:'translate('+x+'px,'+(y-10)+'px) scale(1.55)',opacity:1,offset:.6},{transform:'translate('+x+'px,'+(y-46)+'px) scale(1.3)',opacity:0}],{duration:900,easing:'cubic-bezier(.3,.7,.4,1)',fill:'forwards'}).onfinish=()=>el.remove()}}}
function rxThrow(e,btn){const last=rxQ[rxQ.length-1];if(last&&last[0]===e)last[1]=Math.min(8,last[1]+1);else if(rxQ.length<6)rxQ.push([e,1]);hap(1);snd('whoosh');
 const v=viewOf(inGame()),from=mid(btn),av1=v&&q('.chsp .chsav,.gmav[data-op]',v),to=av1?mid(av1):{x:innerWidth/2,y:-40};
 const el=document.createElement('div');el.className='gmfly sm';el.textContent=e;document.body.appendChild(el);
 el.animate([{transform:'translate('+from.x+'px,'+from.y+'px) scale(1)'},{transform:'translate('+((from.x+to.x)/2+rnd(-30,30))+'px,'+(Math.max(from.y,to.y)+70)+'px) scale(1.5) rotate(160deg)',offset:.5},{transform:'translate('+to.x+'px,'+to.y+'px) scale(.8) rotate(360deg)'}],{duration:560,easing:'cubic-bezier(.4,.1,.6,1)',fill:'forwards'}).onfinish=()=>{el.remove();if(av1){GFX.burst(to.x,to.y,9,{kind:e==='❤️'||e==='💋'?'heart':'spark',pal:RXK[e],v:200,l:.6,s:e==='❤️'||e==='💋'?12:3});shake(av1,5)}};
 clearTimeout(rxT);rxT=setTimeout(rxFlush,Math.max(260,900-(Date.now()-rxAt)))}
function rxFlush(){clearTimeout(rxT);if(!rxQ.length||!me||!db)return;const l=rxQ.map(x=>x[0]+x[1]);rxQ=[];rxAt=Date.now();db.doc('chatmeta/gx_'+me).set({l,t:Date.now(),rid:Date.now().toString(36)}).catch(()=>{})}
function rxMeta(){const d=chMeta['gx_'+other(me)];const rid=d&&d.rid||'';if(rxSeen===null){rxSeen=rid;return}if(rid===rxSeen)return;rxSeen=rid;
 if(!d||Date.now()-(d.t||0)>8000||document.hidden||chOpen||!(inGame()||tvOpen||dvOpen||tab==='games'))return;
 let i=0;(d.l||[]).slice(0,6).forEach(s=>{const e=RX.find(x=>s.startsWith(x));if(!e)return;const n=Math.min(8,Math.max(1,+s.slice(e.length)||1));for(let k=0;k<n;k++)setTimeout(()=>rxHit(e),170*i++)})}

/* ---------- board: score, level ---------- */
const LVN=['أول شرارة','خفيفين الضل','ثنائي مرح','ثنائي متناغم','ما حدا بيغلبكن','نجوم السهرة','أسطورة الحي','ملوك الملاهي'];
const doc=k=>(chMeta&&chMeta[k])||null;
function wins(w){return ['chess','dama','uno','ludo'].reduce((s,k)=>s+(((doc(k)||{}).score||{})[w]||0),0)}
function level(){const a=wins('hassan')+wins('leen'),c=(doc('wheel')||{}).c||{},xp=a*40+wyrLog.length*12+wyrLog.filter(x=>x.match).length*8+(((doc('cm')||{}).h||[]).length)*6+((c.hassan||0)+(c.leen||0))*4+((doc('love')||{}).n||0)*6;
 const lv=Math.floor((1+Math.sqrt(1+8*xp/60))/2),lo=30*lv*(lv-1),hi=30*lv*(lv+1);return {xp,lv,p:Math.max(.03,Math.min(1,(xp-lo)/(hi-lo))),left:hi-xp,n:LVN[Math.min(LVN.length-1,Math.floor((lv-1)/2))]}}

/* ---------- what each booth says ---------- */
const NAME={chess:'شطرنج ♟️'.replace(/ ?♟️/,''),dama:'داما ⚫⚪'.replace(/ ?⚫⚪/,''),uno:'أونو 🃏'.replace(/ ?🃏/,''),/* the public name comes from this string's translation */tod:'صراحة ولا جرأة',wyr:'بتفضّل؟',touch:'لمسة عن بعد',draw:'نرسم سوا',wheel:'دور مين؟'};
const ORDER=['chess','dama','uno','tod','wyr','touch','draw','wheel'];
function turnOf(k){const d=doc(k);if(!d||d.over)return '';if(k==='chess')return d.fen?((d.fen.split(' ')[1]==='w')===(d.white===me)?me:other(me)):'';if(k==='dama')return d.b?(d.turn===dmMy(d)?me:other(me)):'';if(k==='ludo')return d.pcs?d.turn:'';return d.hands?d.turn:''}
const here=m=>{const od=m[other(me)]||{};return !!(od.here&&Date.now()-od.here<15000)};
const spinning=()=>{const d=doc('wheel');return !!(d&&d.by!==me&&Date.now()-(d.t||0)<WH_DUR-600&&Date.now()-(d.t||0)>-3000)};
function stat(k){const o=other(me),n=nm(o),p=gpOf();if(p&&p.g===k)return [fill('{n} هون!',{n}),2];
 if(k==='chess'||k==='dama'||k==='uno'||k==='ludo'){const d=doc(k),t=turnOf(k);if(t)return t===me?['دورك!',2]:[fill('دور {n}',{n}),0];if(d&&d.over&&d.over.w)return d.over.w===me?['ربحت 🏆',0]:['بدك تار؟ 😏',1];return ['ابلّشوا',0]}
 if(k==='tod'){const d=cmDoc();return d.by?[d.by===me?fill('دور {n}',{n}):'دورك!',d.by===me?0:1]:['ابلّشوا',0]}
 if(k==='wyr'){if(!wyr||wyr.qi==null)return ['ابلّشوا',0];const a=wyr['a_'+me],b=wyr['a_'+o];return !a?[b?fill(fem(o)?'{n} جاوبت!':'{n} جاوب!',{n}):(fem(me)?'جاوبي!':'جاوب!'),b?2:1]:!b?[fill('ناطرين {n}',{n}),0]:['سؤال جديد',0]}
 if(k==='love'){const d=lvDoc();return d&&d.by===o&&!d.ok&&Date.now()-(d.t||0)<36e5?[fill(fem(o)?'{n} رمت النرد':'{n} رمى النرد',{n}),1]:d&&d.day===lvDay()&&d.k?[fill('قلوب اليوم: {k} ❤️',{k:d.k}),0]:['ارميا النرد',0]}
 if(k==='touch'||k==='draw')return here(k==='touch'?touchDocs:drawLive)?[fill('{n} هون!',{n}),2]:['سوا بنفس اللحظة',0];
 const d=doc('wheel');return spinning()?[fill(fem(d.by)?'{n} عم تلفّ الدولاب…':'{n} عم يلفّ الدولاب…',{n:nm(d.by)}),2]:d&&d.w?[fill('آخر لفّة: {n}',{n:nm(d.w)}),0]:['لفّوا وشوفوا',0]}
/* what is waiting for me, most urgent first */
function tickets(){const o=other(me),n=nm(o),r=[],wait=fill(fem(o)?'{n} ناطرتك':'{n} ناطرك',{n});
 if(here(touchDocs))r.push(['touch','🫶',NAME.touch,fill(fem(o)?'{n} ناطرتك جوّا':'{n} ناطرك جوّا',{n})]);if(here(drawLive))r.push(['draw','🎨',NAME.draw,fill(fem(o)?'{n} عم ترسم هلّق':'{n} عم يرسم هلّق',{n})]);
 const p=gpOf(),dup=()=>r.some(x=>x[0]===p.g);if(p&&!dup())r.push([p.g,GIC[p.g],NAME[p.g],fill(fem(o)?'{n} ناطرتك جوّا':'{n} ناطرك جوّا',{n})]);
 if(spinning()&&!(p&&p.g==='wheel'))r.push(['wheel','🎡',NAME.wheel,stat('wheel')[0]]);
 for(const[k,i]of[['ludo','🎲'],['uno','🃏'],['chess','♟️'],['dama','⚪']])if(turnOf(k)===me&&(k!=='uno'&&k!=='ludo'||(doc(k).n||0)>0)&&(k!=='chess'||(doc(k).hist||[]).length)&&(k!=='dama'||doc(k).n)&&!(p&&p.g===k))r.push([k,i,NAME[k],wait]);
 if(wyr&&wyr.qi!=null&&!wyr['a_'+me]&&wyr['a_'+o]&&!(p&&p.g==='wyr'))r.push(['wyr','🤔',NAME.wyr,fill(fem(o)?'{n} جاوبت، دورك':'{n} جاوب، دورك',{n})]);
 return r.slice(0,3)}

/* ---------- booth drawings ---------- */
const kg=c=>'<span class="pc '+c+'">'+(c==='w'?'♚':'♛')+'︎</span>';
const disc=(c,y,cls)=>'<i class="dd '+c+(cls?' '+cls:'')+'" style="--y:'+y+'px"></i>';
const ART={
 chess:()=>'<div class="a-bd"></div><div class="a-k k1">'+kg('w')+'</div><div class="a-k k2">'+kg('b')+'</div>',
 dama:()=>'<div class="a-st s1">'+disc('b',0)+disc('b',9)+disc('b',18)+'</div><div class="a-st s2">'+disc('w',0)+disc('w',9)+'</div><div class="a-hx"><div class="a-hy">'+disc('w',0,'kg')+'</div></div>',
 uno:()=>['r7','bR','W','gD','y3'].map((c,i)=>'<div class="a-c" style="--i:'+(i-2)+'">'+unFace(c,'')+'</div>').join(''),
 tod:()=>'<div class="a-f f1"><i class="cm-t">💬</i><i class="bk"></i></div><div class="a-f f2"><i class="cm-d">🔥</i><i class="bk"></i></div>',
 wyr:()=>'<div class="a-w w1">💌</div><div class="a-w w2">🤗</div><div class="a-or">'+'أو'+'</div>',
 touch:()=>'<div class="a-g"></div><div class="a-t t1"><b>'+esc([...nm(me)||'?'][0])+'</b></div><div class="a-t t2"><b>'+esc([...nm(other(me))||'?'][0])+'</b></div><div class="a-h">❤️</div>',
 draw:()=>'<svg class="a-dr" viewBox="0 0 170 120" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M85 92C40 62 34 24 60 20c14-2 22 10 25 18" stroke="#e0336a" stroke-width="7"/><path d="M85 92C130 62 136 24 110 20c-14-2-22 10-25 18" stroke="#3a8dde" stroke-width="7"/><path d="M18 96q12-12 22 0t22 0" stroke="#2bb39a" stroke-width="5"/><path d="M118 100l8-10 8 10 8-10" stroke="#f5b542" stroke-width="5"/></svg><div class="a-pn">✏️</div>',
 wheel:()=>'<div class="a-wh"><div class="a-wr">'+whSvg()+'</div>'+whRim().replace(/whrg/g,'whrg2')+'</div>'};

/* ---------- the page ---------- */
let gmEl=null,sigA='',sigT='',lastLv=0,io=null;
function build(){const host=q('#games');if(!host)return false;gmEl=document.createElement('div');gmEl.id='gm';gmEl.className='gm';
 gmEl.innerHTML='<div class="gmb"><div class="gml l1"></div><div class="gml l2"></div><div class="gmwr"></div><div class="gmbr"></div><div class="gmlv"><div class="lvt"><b></b><span></span></div><div class="gmbar"><i></i></div></div><div class="gmft"></div></div><div class="gmt"></div><div class="gmg">'+
  ORDER.map(k=>'<button type="button" class="gt gt-'+k+(['ludo','love','uno','wheel'].includes(k)?' w2':'')+'" data-gm="'+k+'"><span class="ar"></span><span class="aw"></span><span class="tt"><b>'+NAME[k]+'</b><em></em></span></button>').join('')+'</div>';
 host.innerHTML='';host.appendChild(gmEl);
 if('IntersectionObserver'in window){io=new IntersectionObserver(es=>{es.forEach(e=>e.target.classList.toggle('go',e.isIntersecting));try{window.__hkRest.freeze(400)}catch(x){}},{rootMargin:'40px'});qa('.gt,.gmb',gmEl).forEach(t=>io.observe(t))}else qa('.gt,.gmb',gmEl).forEach(t=>t.classList.add('go'));
 return true}
function lobby(){if(!me)return;if(!gmEl||!gmEl.isConnected){if(!build())return;sigA=sigT=''}
 const o=other(me),a=wins(me),b=wins(o),L=level(),tot=wyrLog.length,mt=wyrLog.filter(x=>x.match).length;
 const sA=[nm(me),nm(o),G[me],G[o],a,b,L.xp,tot,mt,avImg(me).length,avImg(o).length].join('|');
 if(sA!==sigA){const names=nm(me)+'|'+nm(o);if(gmEl.dataset.nm!==names){gmEl.dataset.nm=names;ORDER.forEach(k=>q('.gt-'+k+' .ar',gmEl).innerHTML=ART[k]())}sigA=sA;
  const P=(w,n,x)=>'<div class="gmp">'+av(w)+(n>x?'<i class="cr">👑</i>':'')+'<b>'+esc(nm(w))+'</b></div>';
  q('.gmbr',gmEl).innerHTML=P(me,a,b)+'<div class="gmsc"><div><b>'+a+'</b><i>:</i><b>'+b+'</b></div><small>'+(a===b?(a?'متعادلين':'مين رح يربح أول؟'):fill(a>b?'قدّام {n} بـ {d}':'ورا {n} بـ {d}',{n:esc(nm(o)),d:Math.abs(a-b)}))+'</small></div>'+P(o,b,a);
  q('.gmlv b',gmEl).textContent=fill('المستوى {l}',{l:L.lv});q('.gmlv span',gmEl).textContent=L.n;q('.gmbar i',gmEl).style.transform='scaleX('+L.p.toFixed(3)+')';
  q('.gmft',gmEl).textContent=tot?fill('اتفقتوا بـ {m} من {t} سؤال',{m:mt,t:tot}):'كل لعبة بتطلّعكن مستوى سوا'}
 const tk=tickets(),sT=JSON.stringify(tk);if(sT!==sigT){const old=sigT;sigT=sT;q('.gmt',gmEl).innerHTML=tk.map((t,i)=>'<button type="button" class="gmtk" data-gm="'+t[0]+'" style="--d:'+i*70+'ms"><i>'+t[1]+'</i><span><b>'+esc(t[2])+'</b><small>'+esc(t[3])+'</small></span><em>'+'العب'+'</em></button>').join('');if(old&&tab==='games'&&tk.length>JSON.parse(old).length&&!inGame())snd('coin')}
 ORDER.forEach(k=>{const s=stat(k),t=q('.gt-'+k,gmEl),e=q('em',t);if(e.textContent!==s[0])e.textContent=s[0];const c=String(s[1]);if(t.dataset.s!==c)t.dataset.s=c});q('.gt-wheel',gmEl).classList.toggle('fast',spinning());
 if(tab==='games'&&!inGame())lvCheck(L)}
/* a new level is celebrated once, when the page is in front */
function lvCheck(L){if(!wyrLog.length&&!chMeta.chess&&!chMeta.uno&&!chMeta.dama&&!chMeta.ludo)return;if(!lastLv)lastLv=LS.get('gm-lv',0);if(!lastLv){lastLv=L.lv;LS.set('gm-lv',L.lv);return}
 if(L.lv>lastLv){lastLv=L.lv;LS.set('gm-lv',L.lv);setTimeout(()=>{if(tab!=='games'||inGame())return;shout(fill('المستوى {l}!',{l:L.lv}),'gold');GFX.confetti();snd('fan');hap('s')},500)}}

/* ---------- full-screen stages: truth or dare, would you rather, wheel ---------- */
const BACK='<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6"/></svg>';
const STG={
 tod:{title:'صراحة ولا جرأة 🎲',make(b){b.innerHTML='<div class="tdw"></div><div class="tds"><div class="tdg"></div><i class="tdk k3"></i><i class="tdk k2"></i><i class="tdk k1"></i><div class="tdc" hidden><div class="tdi"><div class="tdf fr"></div><div class="tdf bk"></div></div></div></div><div class="tdj"></div><div class="tdb"><button type="button" class="cm-t" data-gm="td-t"><i>💬</i>'+'صراحة'+'</button><button type="button" class="cm-d" data-gm="td-d"><i>🔥</i>'+'جرأة'+'</button></div>'},show(){tdRid=null;tdDraw()}},
 wyr:{title:'بتفضّل؟',make(b){b.innerHTML='<div class="wyc"></div><div class="wyb"><button type="button" class="wyh ha" data-gm="wy-a"><span></span><i class="wya"></i></button><div class="wyo"><b></b></div><button type="button" class="wyh hb" data-gm="wy-b"><span></span><i class="wya"></i></button></div><div class="wyz"><div class="wys"></div><div class="wyt" hidden></div></div><button type="button" class="gbtn" data-gm="wy-n"></button><div class="wym"><i></i><span></span></div>'},show(){wyRid=null;wyDraw()}},
 wheel:{title:'دور مين؟ 🎡',make(b){const s=b.parentNode;s.insertBefore(rays('whrays',18,.2),s.firstChild)},show(){const d=whDoc(),left=d?WH_DUR-(Date.now()-(d.t||0)):0;whMount(q('#gst-wheel .gstb'));whSync();whRay();if(d&&d.by!==me&&left>800&&left<WH_DUR+3000&&!whBusy)setTimeout(()=>{if(stg==='wheel'&&!whBusy)whAnim(d,Math.max(1600,Math.min(WH_DUR,left-260)),false)},260)}}};
function open(k){if(needMe()||proLock('games'))return;const S=STG[k];let v=q('#gst-'+k);if(!v){v=document.createElement('div');v.id='gst-'+k;v.className='chsv gst';v.hidden=true;v.innerHTML='<div class="chstop"><button type="button" class="x" data-gm="close" aria-label="'+'رجوع'+'">'+BACK+'</button><b>'+S.title+'</b>'+(S.menu||'<i class="x0"></i>')+'</div><div class="gstb"></div>';document.body.appendChild(v);S.make(q('.gstb',v))}
 gmPre(v,k);stg=window.__gst=k;v.hidden=false;S.show();void v.offsetWidth;v.classList.add('on')}
function close(){const k=stg;if(!k)return;const v=q('#gst-'+k);stg=window.__gst='';if(STG[k].hide)STG[k].hide();v.classList.remove('on');setTimeout(()=>{if(stg!==k)v.hidden=true},260);gmGone();lobby()}
/* a notification leads somewhere else: the game on screen goes away first */
window.gmLeave=a=>{try{if(dvOpen&&a!=='draw')closeDraw();if(tvOpen&&a!=='touch')closeTouch()}catch(x){}const k=inGame();if(!k||k===(a==='cm'?'tod':a))return;if(k==='chess')chsClose();else if(k==='dama')dmClose();else if(k==='uno')unClose();else close()};
window.gmOpen=(k,el)=>{if(el){const m=mid(el);tapO={x:m.x,y:m.y,t:Date.now()}}else tapO=null;
 if(k==='chess')chsOpen();else if(k==='dama')dmOpen();else if(k==='uno')unOpen();else if(k==='touch')openTouch();else if(k==='draw')openDraw();else if(STG[k])open(k)};

/* truth or dare: the card leaves the pile, turns over and lands; the partner says when it was done */
let tdRid=null,tdOk='',tdBusy=0;
function tdDraw(){const v=q('#gst-tod');if(!v||stg!=='tod')return;const d=cmDoc(),o=other(me),f=fem(me),sx=d.x&&(d.lg||'ar')===HKLG?d.x:'',ok=d.by&&(sx||cmRaw(d.cat,d.i)!=null),c=q('.tdc',v),rid=ok?(d.rid||'x'):'';
 q('.tdw',v).innerHTML=ok?av(other(d.by))+'<span>'+esc(d.by===me?fill('الدور الجاي على {n}',{n:nm(o)}):'الدور الجاي عليك')+'</span>':'<span>'+esc((f?'اختاري':'اختار')+' صراحة أو جرأة، وبتطلعلك بطاقة. البطاقة بتبيّن عندكن التنين.')+'</span>';
 const judge=ok&&!d.ok&&d.by===o,done=!!(ok&&d.ok);q('.tdj',v).innerHTML=judge?'<button type="button" class="gmgh" data-gm="td-ok">'+(fem(o)?'نفّذتها! 👏':'نفّذها! 👏')+'</button>':'';
 if(!ok){c.hidden=true;tdRid='';return}
 const fresh=tdRid!==null&&rid!==tdRid&&Date.now()-(d.t||0)<60000,t=d.cat[0],m=CMC[t],text=sx||cmTx(d.cat,d.i,d.by);
 if(rid!==tdRid){const fr=q('.tdf.fr',v);fr.className='tdf fr cm-'+t;fr.innerHTML='<span class="cmtag">'+m[0]+' '+m[1]+'</span><div class="cmq'+(text.length>90?' sm':'')+'">'+esc(text)+'</div><div class="tdn">'+av(d.by)+'<b>'+esc(d.by===me?'إلك':nm(d.by))+'</b></div><em class="tdst">'+'أحسنت!'+'</em>';c.hidden=false;tdOk=done?rid:''}
 q('.tdf.fr',v).classList.toggle('done',done);
 if(fresh){const i=q('.tdi',v),n=++tdBusy;snd('whoosh');try{c.animate([{transform:'translateY(6px) scale(.96)'},{transform:'translateY(-54px) scale(1.06)',offset:.42},{transform:'translateY(0) scale(1.03,.97)',offset:.86},{transform:'none'}],{duration:760,easing:'cubic-bezier(.35,.1,.3,1)'});i.animate([{transform:'rotateY(180deg)'},{transform:'rotateY(180deg)',offset:.12},{transform:'rotateY(-12deg)',offset:.74},{transform:'none'}],{duration:760,easing:'cubic-bezier(.4,.1,.3,1)'})}catch(x){}
  setTimeout(()=>{if(n===tdBusy)snd('flip')},300);setTimeout(()=>{if(n!==tdBusy||stg!=='tod')return;const p=mid(c);GFX.burst(p.x,p.y+p.h*.42,22,{kind:['spark','star'],pal:t==='t'?'cool':'hot',v:430,a0:-Math.PI,a1:0,l:.8});snd('thud');hap('m')},640)}
 else if(done&&tdOk!==rid){tdOk=rid;const p=mid(c);GFX.confetti();GFX.hearts(p.x,p.y,16);snd('win');hap('s')}
 tdRid=rid}
function tdDone(){const d=cmDoc();if(!d.by||d.ok)return;chMeta.cm={...d,ok:1};db.doc('chatmeta/cm').set({ok:1},{merge:true}).catch(()=>{});tdDraw()}

/* would you rather: two halves; the answers meet in the middle */
let wyRid=null,wySeen='';
function wyQ(){const qi=wyr&&wyr.qi!=null?wyr.qi:null;if(qi==null)return null;if(wyr.qv>WQV)hkStale();const loc=wyr.sp?wyrBold(qi):wyrLoc(qi);return Array.isArray(wyr.q)&&wyr.q[0]&&(wyr.lg||'ar')===HKLG?wyr.q:(loc||(Array.isArray(wyr.q)?wyr.q:null))}
function wyDraw(){const v=q('#gst-wyr');if(!v||stg!=='wyr')return;const Q=wyQ(),o=other(me),am=Q&&wyr['a_'+me]||'',ao=Q&&wyr['a_'+o]||'',both=!!(am&&ao),same=both&&am===ao,rid=Q?(wyr.rid||'x'):'',b=q('.wyb',v),st=q('.wys',v),nw=q('[data-gm="wy-n"]',v);
 v.classList.toggle('noq',!Q);q('.wyc',v).textContent=Q&&Q[2]?Q[2]+(wyr.sp?'…':''):'';q('.wyc',v).classList.toggle('th',!!(Q&&Q[2]&&!wyr.sp));
 ['a','b'].forEach((k,i)=>{const h=q('.wyh.h'+k,v),t=Q?Q[i]:'؟';if(q('span',h).textContent!==t)q('span',h).textContent=t;h.disabled=!Q||!!am;h.classList.toggle('nq',!Q);
  h.classList.toggle('mine',am===k);h.classList.toggle('off',!!am&&am!==k&&!(both&&ao===k));
  const who=(am===k?[me]:[]).concat(both&&ao===k?[o]:[]),s=who.join();h.classList.toggle('wav',!!s);const w=q('.wya',h);if(w.dataset.s!==s){const had=(w.dataset.s||'').split(',');w.dataset.s=s;w.innerHTML=who.map(x=>av(x,had.includes(x)?'':'drop')).join('')}});
 const m=q('.wyo b',v),mt=!Q?'🤔':same?'💞':both?'😄':am?av(o,'wait'):'أو';if(m.dataset.s!==mt){m.dataset.s=mt;m.innerHTML=mt;m.parentNode.className='wyo'+(same?' same':both?' diff':'')}
 st.textContent=!Q?'بيطلعلكن نفس السؤال. كل واحد بيختار، والأجوبة بتنكشف لما تجاوبوا التنين.':both?(same?'نفس الاختيار! 💞':'اختلفتوا 😄'):am?fill(fem(o)?'ناطرين {n} تجاوب…':'ناطرين {n} يجاوب…',{n:nm(o)}):ao?fill(fem(o)?'{n} جاوبت، دورك':'{n} جاوب، دورك',{n:nm(o)}):(fem(me)?'اختاري وحدة':'اختار وحدة');
 const T=q('.wyt',v),tk=both?(!wyr.sp&&wyr.qi>=1000&&(WYL[Math.floor((wyr.qi-1000)/12)]||[,[]])[1][wyr.qi%2])||'ليشرح كل منكما سبب اختياره.':'';if(T.dataset.s!==tk){T.dataset.s=tk;T.hidden=!tk;T.innerHTML=tk?'<b>احكيا معًا</b>'+esc(tk):'';if(tk&&rid===wyRid&&!calm())try{T.animate([{transform:'translateY(18px) scale(.94)',opacity:0},{transform:'none',opacity:1}],{duration:420,delay:900,fill:'backwards',easing:'cubic-bezier(.2,.9,.3,1.05)'})}catch(x){}}
 nw.textContent=!Q?'ابلّشوا':both?'سؤال جديد':'غيّر السؤال';nw.classList.toggle('soft',!!Q&&!both);
 const tot=wyrLog.length,mc=wyrLog.filter(x=>x.match).length,pc=tot?Math.round(mc/tot*100):0;q('.wym',v).hidden=!tot;q('.wym i',v).style.transform='scaleX('+pc/100+')';q('.wym span',v).textContent=tot?fill('متفقين {p}٪',{p:pc}):'';
 if(rid!==wyRid){if(wyRid!==null&&rid){snd('whoosh');try{q('.wyh.ha',v).animate([{transform:'translateX(-105%) rotate(-6deg)'},{transform:'none'}],{duration:460,easing:'cubic-bezier(.2,.9,.3,1.08)'});q('.wyh.hb',v).animate([{transform:'translateX(105%) rotate(6deg)'},{transform:'none'}],{duration:460,delay:60,fill:'backwards',easing:'cubic-bezier(.2,.9,.3,1.08)'});q('.wyo',v).animate([{transform:'scale(0) rotate(-90deg)'},{transform:'none'}],{duration:420,delay:260,fill:'backwards',easing:'cubic-bezier(.3,1.5,.5,1)'})}catch(x){}setTimeout(()=>snd('thud'),380)}wyRid=rid}
 if(both&&LS.get('gm-wy','')!==rid){LS.set('gm-wy',rid);setTimeout(()=>{if(stg!=='wyr')return;const p=mid(q('.wyo',v));if(same){GFX.hearts(p.x,p.y,34);GFX.ring(p.x,p.y,190,'#ffd1dc');snd('win');hap('s')}else{GFX.burst(p.x,p.y,8,{kind:'emoji',e:'😄',v:380,up:120,s:28,l:1.1});shake(b,9);snd('boing');hap('m')}},420)}}
async function wyPick(k){if(!wyr||wyr['a_'+me])return;wyr={...wyr,['a_'+me]:k};snd('coin');hap('m');const h=q('#gst-wyr .wyh.h'+k),p=mid(h);GFX.sparks(p.x,p.y,18);wyDraw();write(()=>db.doc('wyr/current').update({['a_'+me]:k}))}

/*@ludo.js*/
/* ---------- inside the board games ---------- */
/* a move landed: capture, check, crown... (called from the boards' own drawing, ms = when the piece lands) */
window.gmMove=(k,o)=>{const p=mid(o.sq),v=viewOf(k);setTimeout(()=>{if(inGame()!==k)return;const n=o.caps||0;
  if(n){GFX.burst(p.x,p.y,14+n*8,{kind:['spark','spark','star'],pal:n>1?'hot':'gold',v:340+n*60,l:.75});GFX.ring(p.x,p.y,60+n*24,n>1?'#ffb23e':'#ffe9a8');snd('thud');hap(n>1?'h':'m');shake(q(k==='chess'?'.chsbw':'.chsbw',v),5+n*3);if(n>1){shout('×'+n+'!','hot');snd('combo',n)}}
  else hap(1);
  if(o.crown){GFX.burst(p.x,p.y,26,{kind:'star',pal:'gold',v:360,l:1.1});snd('coin');setTimeout(()=>{if(inGame()===k)shout('👑','gold')},n>1?620:0)}
  if(o.check&&!o.mate){shout('كش!','hot');snd('alarm');hap('h')}},Math.max(0,(o.ms||400)-60))};
window.gmUno=(L,d)=>{const t=q('#untab .disc'),p=t?mid(t):{x:innerWidth/2,y:innerHeight/2},v=viewOf('uno'),opp=L.by===me?other(me):me;
 setTimeout(()=>{if(inGame()!=='uno')return;
  if(L.eff==='d2'||L.eff==='d4'){const n=L.eff==='d2'?2:4,to=mid(q(opp===me?'#unhand':'#unopc'));for(let i=0;i<n;i++){const c=document.createElement('div');c.className='gmcard';c.innerHTML=unBack('');document.body.appendChild(c);c.animate([{transform:'translate('+p.x+'px,'+p.y+'px) rotate(0) scale(.9)',opacity:1},{transform:'translate('+((p.x+to.x)/2+rnd(-60,60))+'px,'+((p.y+to.y)/2)+'px) rotate('+rnd(160,300)+'deg) scale(1.1)',opacity:1,offset:.55},{transform:'translate('+(to.x+(i-n/2)*18)+'px,'+to.y+'px) rotate(360deg) scale(.5)',opacity:.2}],{duration:560,delay:i*110,easing:'cubic-bezier(.4,.1,.4,1)',fill:'both'}).onfinish=()=>c.remove();setTimeout(()=>snd('flip'),i*110)}
   GFX.burst(p.x,p.y,24,{pal:'hot',v:460,l:.8});shake(v,opp===me?12:6);hap(opp===me?'h':'m')}
  else if(L.card&&UN.wild(L.card)){GFX.ring(p.x,p.y,innerWidth*.7,UNC[d.color]);GFX.ring(p.x,p.y,innerWidth*.45,'#fff',.08);GFX.burst(p.x,p.y,22,{kind:'conf',v:420,l:1.1});snd('combo',2);hap('m')}
  else if(L.eff==='skip'){GFX.sparks(p.x,p.y,16,'cool');snd('coin');hap('m')}
  else if(L.card){GFX.burst(p.x,p.y,7,{pal:'gold',v:220,l:.5,s:2.6});snd('flip');hap(1)}
  if(L.uno){GFX.burst(p.x,p.y,34,{kind:['star','conf'],v:560,up:140,l:1.3});snd('fan');hap('s')}if(L.caught){snd('lose');shake(v,9)}},L.card?300:40)};

/* light rays, drawn once into a small bitmap: turning a masked gradient of that size costs the phone a whole pass per frame */
function whRay(){let e=q('#gst-wheel .whwrap'),r=q('#gst-wheel .whrays'),y=0;if(!e||!r)return;y=e.offsetHeight/2;for(;e&&e.id!=='gst-wheel';e=e.offsetParent)y+=e.offsetTop;r.style.top=y+'px'}
addEventListener('resize',()=>{if(stg==='wheel')whRay()});
function rays(cls,n,a){const c=document.createElement('canvas'),z=840,h=z/2;c.width=c.height=z;c.className=cls;const g=c.getContext('2d'),w=Math.PI/n;g.fillStyle='rgb(255,207,92)';for(let i=0;i<n;i++){g.beginPath();g.moveTo(h,h);g.arc(h,h,h,i*2*w,(i*2+1)*w);g.fill()}
 g.globalCompositeOperation='destination-in';const m=g.createRadialGradient(h,h,h*.08,h,h,h);m.addColorStop(0,'rgba(0,0,0,'+a+')');m.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=m;g.fillRect(0,0,z,z);return c}
/* the end of a game: once per game on each phone, also for the one who opens it later */
function overlayGone(v){const e=v&&q('.gmov',v);if(e)e.remove()}
window.gmOver=(k,d,fresh)=>{const v=viewOf(k),w=d&&d.over&&d.over.w;if(!w){overlayGone(v);return}const seen=LS.get('gm-ov',{}),rid=d.rid||'x';if(seen[k]===rid)return;seen[k]=rid;LS.set('gm-ov',seen);if(Date.now()-(d.t||0)>3*864e5)return;
 setTimeout(()=>{if(inGame()!==k)return;const now=doc(k);if(!now||(now.rid||'x')!==rid||!now.over)return;const win=w===me,o=other(me),s=d.score||{},sm=s[me]||0,so=s[o]||0,at=k==='chess'?'chs':k==='dama'?'dm':k==='ludo'?'lu':'un';overlayGone(v);
  const e=document.createElement('div');e.className='gmov '+(win?'win':'lost');
  e.innerHTML='<div class="gmoc"><div class="gmo2">'+'<div class="wn">'+av(w,'gbig')+'<i class="cr">👑</i></div><div class="ls">'+av(other(w))+'</div></div><h2>'+esc(win?(fem(me)?'ربحتي!':'ربحت!'):fill(fem(w)?'{n} ربحت':'{n} ربح',{n:nm(w)}))+'</h2><p>'+esc(win?fill(fem(o)?'{n} رح تطلب تار…':'{n} رح يطلب تار…',{n:nm(o)}):'الجولة الجاية إلك')+'</p><div class="gmos"><span>'+esc(nm(me))+'</span><b class="'+(win?'up':'')+'" data-v="'+sm+'">'+(win?Math.max(0,sm-1):sm)+'</b><i>:</i><b class="'+(win?'':'up')+'" data-v="'+so+'">'+(win?so:Math.max(0,so-1))+'</b><span>'+esc(nm(o))+'</span></div><button type="button" class="gbtn" data-'+at+'="new">'+(win?'كمان جولة':'بدي تار! 🔥')+'</button><button type="button" class="gmgh" data-gm="kiss">'+(win?'بوسة مواساة 💋':'بوسة للربحان 💋')+'</button></div>';
  e.insertBefore(rays('ry',20,.3),e.firstChild);v.appendChild(e);
  setTimeout(()=>{const u=q('.gmos .up',e);if(u){u.textContent=u.dataset.v;u.classList.add('bump');const p=mid(u);GFX.sparks(p.x,p.y,16);snd('coin')}},1100);
  if(win){GFX.confetti();GFX.fireworks(4);snd('fan');hap('s')}else{snd('lose');hap('m');setTimeout(()=>GFX.rain('😅',9),200)}},fresh?1050:420)};

/* touch from afar: warmer the closer the fingers are, a trail behind mine */
let heatT=0;
window.gmHeat=(d,x,y)=>{const t=q('#tva');if(!t)return;let h=q('.tvheat',t);if(!h){h=document.createElement('i');h.className='tvheat';t.insertBefore(h,t.firstChild)}
 if(d==null){h.style.opacity='0';return}const w=Math.max(0,Math.min(1,1-(d-60)/300));h.style.opacity=(w*.9).toFixed(2);h.style.transform='translate3d('+x.toFixed(0)+'px,'+y.toFixed(0)+'px,0) scale('+(.7+w*.7).toFixed(2)+')';
 const n=Date.now();if(w>.15&&n-heatT>560-w*430){heatT=n;hap(w>.75?'m':1)}};
window.gmMeet=(x,y,n)=>{GFX.hearts(x,y,26);GFX.ring(x,y,150,'#ffb3c7');GFX.ring(x,y,230,'#ffffff',.1);hap('s');if(n>1){shout('×'+n,'love');snd('combo',n)}if(n%5===0){GFX.fireworks(3)}};
let trT=0;window.gmTrail=(x,y)=>{const n=performance.now();if(n-trT<28)return;trT=n;GFX.trail(x,y,pickOf(PAL.love))};

/* ---------- wiring ---------- */
window.__gmRender=()=>{lobby();if(stg==='tod')tdDraw();else if(stg==='wyr')wyDraw()};
window.__gmMeta=()=>{if(!me)return;rxMeta();try{gpMeta()}catch(x){console.error('gp',x)}try{luMeta();if(stg==='love')lvDraw();else lvCall()}catch(x){console.error('ludo',x)}if(spinning()&&tab==='games'){lobby();setTimeout(lobby,WH_DUR)}};
window.gmWheelWon=(w,mine)=>{if(stg!=='wheel')return;const p=mid(q('#whcard .whwrap'));GFX.burst(p.x,p.y,46,{kind:['conf','star','heart'],v:620,up:120,l:1.7});GFX.ring(p.x,p.y,p.w*.75,w==='hassan'?'#ffcf5c':'#ff6f9c');hap('s')};
document.addEventListener('click',e=>{const rx=e.target.closest('[data-rx]');if(rx){rxThrow(rx.dataset.rx,rx);return}
 const b=e.target.closest('[data-gm]');if(!b||!b.dataset.gm.startsWith('rx'))if(!e.target.closest('.gmrx'))qa('.gmrx').forEach(x=>x.hidden=true);
 if(e.target.closest('.gmov [data-chs],.gmov [data-dm],.gmov [data-un]'))overlayGone(viewOf(inGame()));
 if(e.target.classList&&e.target.classList.contains('gmov')){hkOut(e.target,()=>e.target.remove(),200);return}
 if(!b)return;const k=b.dataset.gm;
 if(k==='rx'){const t=b.parentNode.querySelector('.gmrx');t.hidden=!t.hidden;snd('pop')}
 else if(k==='close')close();
 else if(k==='kiss'){overlayGone(viewOf(inGame()));sendKiss()}
 else if(k==='td-t'||k==='td-d'){if(performance.now()-(b._t||-9e9)<900)return;b._t=performance.now();cmAct('draw',k.slice(3))}
 else if(k==='td-ok')tdDone();
 else if(k==='wy-a'||k==='wy-b')wyPick(k.slice(3));
 else if(k==='wy-n')wyrNew();
 else{snd('pop');hap(1);gmOpen(k,b.classList.contains('gt')?b:null)}});
setInterval(()=>{if(gmEl&&tab==='games'&&!inGame()&&!document.hidden)lobby()},5000);/* "is here" goes stale by itself */
try{if(me)lobby()}catch(x){}
})();
