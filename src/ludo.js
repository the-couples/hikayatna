/* ========== لودو (Hassan, 2026-12-25): Ludo for two ==========
   build.py puts this file inside games.js (at its ludo.js mark), so it sees q, av, fill, GFX, shake, shout, STG...
   chatmeta/ludo = the game. Only the player whose turn it is writes it. Every step (roll, move) is also an entry in d.log, and the
   screen never jumps: it plays the entries one after the other, on both phones, also the ones that happened while it was closed.
   Each player sees the own yard at the bottom left. The free corners are dice trays: the one die hops to whoever has the turn.
   Rules: LU below (no drawing in it). chatmeta/lup_<role> = how that player paid for the last eaten piece (a kiss or a question). */
const LU={
 SAFE:[0,8,21,26,34,47],                      /* both starts + four hearts */
 abs:(w,p)=>(p+(w==='hassan'?0:26))%52,       /* p: -1 in the yard, 0-50 on the track, 51-55 own lane, 56 home */
 opp:w=>w==='hassan'?'leen':'hassan',
 tries:(d,w)=>d.pcs[w].some(p=>p>=0&&p<56)?1:3,   /* nothing on the way: three tries for a six */
 start(first,np,o){const p=np===2?[0,-1]:[-1,-1,-1,-1],d={rid:Date.now().toString(36),first,turn:first,np,pcs:{hassan:p.slice(),leen:p.slice()},ph:'r',die:0,six:0,n:0,log:[],caps:{hassan:0,leen:0},db:null,over:null,...o};d.tr=LU.tries(d,first);return d},
 legal:(d,w,v)=>d.pcs[w].map((p,i)=>(p<0?v===6:p<56&&p+v<=56)?i:-1).filter(i=>i>=0),
 rec(d,e){d.n++;e.n=d.n;e.nx=d.turn;d.log=(d.log||[]).concat(e).slice(-24)},
 next(d){d.turn=LU.opp(d.turn);d.ph='r';d.six=0;d.tr=LU.tries(d,d.turn)},
 /* x: '' choose a piece, a = one more try, n = nothing to move, s = a six that moves nothing (roll again), 3 = three sixes in a row */
 roll(d0,v){const d=JSON.parse(JSON.stringify(d0)),w=d.turn,e={k:'r',w,v,x:''};d.die=v;d.six=v===6?(d.six||0)+1:0;
  if(d.six>=3){e.x='3';LU.next(d)}
  else if(LU.legal(d,w,v).length)d.ph='m';
  else if(v===6){e.x='s';d.tr=LU.tries(d,w)}
  else if(d.tr>1){d.tr--;e.x='a'}
  else{e.x='n';LU.next(d)}
  LU.rec(d,e);return d},
 move(d0,i){const d=JSON.parse(JSON.stringify(d0)),w=d.turn,o=LU.opp(w),v=d.die,a=d.pcs[w][i],b=a<0?0:a+v,c=[];d.pcs[w][i]=b;
  if(b<51&&!LU.SAFE.includes(LU.abs(w,b)))d.pcs[o].forEach((p,j)=>{if(p>=0&&p<51&&LU.abs(o,p)===LU.abs(w,b)){c.push({i:j,p});d.pcs[o][j]=-1}});
  const e={k:'m',w,i,a,b,c,g:0};d.caps[w]=(d.caps[w]||0)+c.length;
  if(d.pcs[w].every(p=>p===56)){d.over={w};d.score={...(d.score||{}),[w]:((d.score||{})[w]||0)+1}}
  else if(v===6||c.length||b===56){e.g=1;d.ph='r';d.tr=LU.tries(d,w)}
  else LU.next(d);
  LU.rec(d,e);if(c.length&&d.sw&&!d.over)d.db={w:o,id:d.n,q:Math.floor(Math.random()*LUQ.length)};return d},
 /* the pieces as they stood before entry e */
 undo(s,e){if(e.k==='m'){s[e.w][e.i]=e.a;(e.c||[]).forEach(c=>{s[LU.opp(e.w)][c.i]=c.p})}}
};
/* the light question for the one whose piece was eaten: "which of us...", answered with one of the two names */
const LUQ=['من منّا قال «أحبك» أولًا؟','من منّا يشتاق أسرع؟','من منّا يصالح أولًا؟','من منّا يغار أكثر؟','من منّا يُضحك الآخر أكثر؟','من منّا ينام أولًا؟','من منّا يتأخر دائمًا؟','من منّا يطبخ أطيب؟','من منّا أعند؟','من منّا يتذكر التواريخ أكثر؟','من منّا يحب الحضن أكثر؟','من منّا يسرق البطانية ليلًا؟','من منّا يحضّر المفاجآت أفضل؟','من منّا وقع في الحب أولًا؟','من منّا يتصل أكثر؟','من منّا يبكي في الأفلام؟','من منّا يختار الفيلم عادةً؟','من منّا يعتذر أسهل؟','من منّا أشطر في التوفير؟','من منّا يأكل من صحن الآخر؟','من منّا يرقص أحلى؟','من منّا يدلّل الآخر أكثر؟','من منّا سيربح هذه الجولة؟','من منّا يحفظ السر أفضل؟'];

/* ---------- drawing ---------- */
const LUC={hassan:['#ffe49a','#ffb52e','#b86a05'],leen:['#ffc3d7','#ff5f93','#a81550']};
/* the 52 squares as [row, column], from my start square on */
const LUT=(()=>{const t=[],l=(r,c,dr,dc,n)=>{for(let k=0;k<n;k++)t.push([r+dr*k,c+dc*k])};l(13,6,-1,0,5);l(8,5,0,-1,6);l(7,0,0,1,1);l(6,0,0,1,6);l(5,6,-1,0,6);l(0,7,0,1,1);l(0,8,1,0,6);l(6,9,0,1,6);l(7,14,0,1,1);l(8,14,0,-1,6);l(9,8,1,0,6);l(14,7,0,1,1);l(14,6,0,1,1);return t})();
function luXY(w,p,i,np){let x,y;if(p<0){if(np===2){x=i?4.1:.9;y=11.5}else{x=i%2?3.85:1.15;y=i>1?12.8:10.1}}
 else if(p<51)[y,x]=LUT[p];else if(p<56){y=13-(p-51);x=7}else{x=7+(i-(np-1)/2)*.6;y=8.02}
 return w===me?{x,y}:{x:14-x,y:14-y}}
const luDefs=s=>'<defs>'+['hassan','leen'].map(w=>'<radialGradient id="lh'+w[0]+s+'" cx=".36" cy=".3" r=".8"><stop offset="0" stop-color="'+LUC[w][0]+'"/><stop offset=".5" stop-color="'+LUC[w][1]+'"/><stop offset="1" stop-color="'+LUC[w][2]+'"/></radialGradient><linearGradient id="lb'+w[0]+s+'"><stop offset="0" stop-color="'+LUC[w][1]+'"/><stop offset=".3" stop-color="'+LUC[w][0]+'"/><stop offset=".62" stop-color="'+LUC[w][1]+'"/><stop offset="1" stop-color="'+LUC[w][2]+'"/></linearGradient>').join('')+'</defs>';
const luPawn=(w,s)=>'<svg viewBox="0 0 40 54" aria-hidden="true"><ellipse cx="21" cy="47" rx="15" ry="5" fill="#1c0b2e" opacity=".3"/><path d="M7 43.500c0-3.400 3.500-4.500 5-8 2-4.800 3.200-9 3.700-13h8.600c.5 4 1.700 8.200 3.700 13 1.500 3.500 5 4.600 5 8 0 4-6 5.800-13 5.800S7 47.500 7 43.500z" fill="url(#lb'+w[0]+s+')" stroke="#fff" stroke-width="1.7"/><ellipse cx="20" cy="23" rx="8" ry="2.700" fill="'+LUC[w][2]+'" opacity=".75"/><circle cx="20" cy="13" r="10.500" fill="url(#lh'+w[0]+s+')" stroke="#fff" stroke-width="1.700"/><ellipse cx="16.200" cy="8.300" rx="3.700" ry="2.400" fill="#fff" opacity=".8" transform="rotate(-24 16.200 8.300)"/></svg>';
const LUH='M0 3.100C-4.400.3-4-3.200-1.800-3.200C-.8-3.200-.2-2.500 0-1.900C.2-2.500.8-3.200 1.800-3.200C4-3.200 4.400.3 0 3.100Z';
/* m = my colour (bottom), o = the partner's (top) */
function luBoard(m,o,s){const C=LUC,[M,O]=[C[m],C[o]],cell=(r,c,f,x)=>'<rect x="'+(c*10+.35)+'" y="'+(r*10+.35)+'" width="9.3" height="9.3" rx="1.700" fill="'+f+'"'+(x||'')+'/>',heart=(r,c,f)=>'<path d="'+LUH+'" transform="translate('+(c*10+5)+' '+(r*10+5.300)+') scale(1.050)" fill="'+f+'"/>';
 let h='<svg class="lusv" viewBox="0 0 150 150" aria-hidden="true">'+luDefs(s)+'<rect width="150" height="150" rx="7" fill="#fff4e0"/>';
 const yard=(x,y,c)=>'<rect x="'+(x+1.200)+'" y="'+(y+1.200)+'" width="57.600" height="57.600" rx="8" fill="'+c[1]+'"/><rect x="'+(x+1.200)+'" y="'+(y+1.200)+'" width="57.600" height="57.600" rx="8" fill="none" stroke="'+c[2]+'" stroke-opacity=".35" stroke-width="1.400"/><circle cx="'+(x+30)+'" cy="'+(y+30)+'" r="25" fill="#fff4e0" opacity=".92"/>';
 const tray=(x,y)=>'<rect x="'+(x+1.200)+'" y="'+(y+1.200)+'" width="57.600" height="57.600" rx="8" fill="#23408f"/><rect x="'+(x+5)+'" y="'+(y+5)+'" width="50" height="50" rx="7" fill="#17296a"/><rect x="'+(x+5)+'" y="'+(y+5)+'" width="50" height="50" rx="7" fill="none" stroke="#f0c66b" stroke-width="1" stroke-dasharray="1.200 2.600" stroke-linecap="round"/>';
 h+=yard(0,90,M)+yard(90,0,O)+tray(0,0)+tray(90,90);
 LUT.forEach(([r,c],i)=>{const st=i===0?M:i===26?O:null;h+=cell(r,c,st?st[1]:'#fffdf7',' stroke="#c9a878" stroke-width=".5"')});
 for(let k=0;k<5;k++)h+=cell(13-k,7,M[1],' stroke="'+M[2]+'" stroke-opacity=".5" stroke-width=".5"')+cell(1+k,7,O[1],' stroke="'+O[2]+'" stroke-opacity=".5" stroke-width=".5"');
 LU.SAFE.forEach(i=>{const[r,c]=LUT[i];h+=heart(r,c,i===0||i===26?'#fff':'#e2a9b8')});
 h+='<g stroke="#fff4e0" stroke-width="1"><path d="M60 90L75 75L90 90Z" fill="'+M[1]+'"/><path d="M60 60L75 75L90 60Z" fill="'+O[1]+'"/><path d="M60 60L75 75L60 90Z" fill="#2c4ba6"/><path d="M90 60L75 75L90 90Z" fill="#2c4ba6"/></g><circle cx="75" cy="75" r="5.600" fill="#fff4e0"/><path d="'+LUH+'" transform="translate(75 75.300) scale(1.200)" fill="#e0245e"/>';
 return h+'</svg>'}
const LUP={1:[],2:[[17,17],[43,43]],3:[[16,16],[30,30],[44,44]],4:[[17,17],[43,17],[17,43],[43,43]],5:[[16,16],[44,16],[30,30],[16,44],[44,44]],6:[[17,15],[43,15],[17,30],[43,30],[17,45],[43,45]]};
const luCube=()=>'<span class="lucam"><span class="luq"><u></u><u></u><u></u>'+[1,2,3,4,5,6].map(v=>'<i class="f'+v+'"><svg viewBox="0 0 60 60" aria-hidden="true">'+(v===1?'<path d="'+LUH+'" transform="translate(30 31) scale(4.600)" fill="#e0245e"/>':LUP[v].map(([x,y])=>'<circle cx="'+x+'" cy="'+y+'" r="5.600" fill="'+(v===6?'#e0245e':'#33204d')+'"/>').join(''))+'</svg></i>').join('')+'</span></span>';
const LUF={1:[0,0],2:[0,-90],3:[-90,0],4:[90,0],5:[0,90],6:[0,180]};   /* turn of the cube that shows each face */

NAME.ludo='لودو';ORDER.unshift('ludo');
ART.ludo=()=>'<div class="a-lb"><div class="a-li">'+luBoard('hassan','leen','b')+'</div><div class="a-lp p1">'+luPawn('hassan','b')+'</div><div class="a-lp p2">'+luPawn('leen','b')+'</div><div class="a-ld"><div class="a-lj">'+luCube()+'</div></div></div>';

/* ---------- the screen ---------- */
let luS=null,luRun=0,luBusy=false,luC=24,luR={a:0,b:0},luHold=null,luTc=0,luSig='',luPSig='',luAuto=0,luNT=0,luNF=null;
const luDoc=()=>{const d=doc('ludo');return d&&d.pcs?d:null},luV=()=>q('#gst-ludo'),luWait=ms=>new Promise(r=>setTimeout(r,ms)),luTok=(w,i)=>q('.lut[data-t="'+w+i+'"]',luV());
const luTr=(p,s,dy)=>'translate('+(p.x*100).toFixed(1)+'%,'+((p.y-(dy||0))*100).toFixed(1)+'%) scale('+(s||1)+')';
STG.ludo={title:'لودو 🎲',menu:'<button type="button" class="x" data-lu="menu" aria-label="خيارات"><svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="5.5" r="1.9"/><circle cx="12" cy="12" r="1.9"/><circle cx="12" cy="18.5" r="1.9"/></svg></button><div class="chsdd" hidden><button type="button" data-lu="ask">♻️ لعبة جديدة</button><button type="button" data-lu="sw"></button><button type="button" data-lu="rules">📖 القوانين</button><button type="button" data-lu="resign">🏳️ استسلم</button></div>',
 make(b){b.innerHTML='<div class="lust o"></div><div class="lubw"><div class="lub"></div></div><div class="lust m"></div><div class="lucta"></div>';luWire(b.parentNode)},
 show(){luRun++;luS=null;luBusy=false;luPSig='';const v=luV(),B=q('.lub',v);B.innerHTML=luBoard(me,other(me),'g')+'<i class="lugl m"></i><i class="lugl o"></i><span class="luav m">'+av(me)+'</span><span class="luav o">'+av(other(me)).replace('<span ','<span data-op="1" ')+'</span><div class="luts"></div><button type="button" class="ludie" data-lu="die" aria-label="ارمِ الزهر"><span class="lush"></span><span class="luj">'+luCube()+'</span></button><div class="lusay" aria-live="polite"></div>';
  luSize();setTimeout(luSize,60);qa('.lunew,.lupay,.lubub',v).forEach(e=>e.remove());luSync();if(!luDoc())gmFirst('ludo',d=>d&&d.pcs,()=>stg==='ludo',luSync,luAsk,close)},
 hide(){luRun++;luS=null;luBusy=false;luHoldEnd();clearTimeout(luAuto);if(luNF)luNF()}};
function luSize(){const v=luV(),B=v&&q('.lub',v);if(!B||!B.clientWidth)return;luC=B.clientWidth/15;B.style.setProperty('--c',luC.toFixed(2)+'px')}
addEventListener('resize',()=>{if(stg==='ludo')luSize()});

/* where every piece stands; pieces that share a square stand side by side */
const LUO={1:[[0,0,1]],2:[[-.23,0,.88],[.23,0,.88]],3:[[-.26,.1,.8],[.26,.1,.8],[0,-.2,.8]],4:[[-.24,-.16,.74],[.24,-.16,.74],[-.24,.18,.74],[.24,.18,.74]]};
function luLay(){const v=luV();if(!v||!luS)return;const at={},np=luS.np;
 for(const w of [other(me),me])luS.pcs[w].forEach((p,i)=>{const c=luXY(w,p,i,np),k=p<0||p===56?w+i:c.x+','+c.y;(at[k]=at[k]||[]).push([w,i,p,c])});
 Object.values(at).forEach(l=>l.forEach(([w,i,p,c],n)=>{const e=luTok(w,i);if(!e)return;const o=(LUO[Math.min(4,l.length)])[n%4],s=p===56?.72:p<0?1.12:1.06;e.style.transform=luTr(c);e.style.zIndex=String(10+Math.round((c.y+o[1])*10)+(w===me?1:0));e.firstChild.style.transform='translate('+(o[0]*100)+'%,'+(o[1]*100)+'%) scale('+(o[2]*s).toFixed(2)+')'}))}
function luTokens(drop){const v=luV(),T=q('.luts',v);T.innerHTML=['leen','hassan'].map(w=>luS.pcs[w].map((p,i)=>'<div class="lut '+(w===me?'m':'o')+'" data-t="'+w+i+'"><div class="lui">'+luPawn(w,'g')+'</div></div>').join('')).join('');luLay();
 if(drop&&!calm())qa('.lui svg',T).forEach((s,k)=>s.animate([{transform:'translateY(-190%) scale(1.3)',opacity:0},{transform:'translateY(0) scale(1)',opacity:1,offset:.6},{transform:'translateY(-22%)',offset:.78},{transform:'none',opacity:1}],{duration:560,delay:120+k*60,easing:'cubic-bezier(.4,.1,.5,1)',fill:'backwards'}))}
function luDiePut(){const e=q('.ludie',luV());if(!e||!luS)return;e.classList.toggle('m',luS.turn===me);const f=LUF[luS.die||1];luR={a:f[0],b:f[1]};q('.luq',e).style.transform='rotateX('+f[0]+'deg) rotateY('+f[1]+'deg)'}

/* the game on the server moved on: start over from it, or play what is new */
function luSync(){const d=luDoc(),v=luV();if(stg!=='ludo'||!v)return;if(!d)return;
 if(!luS||luS.rid!==d.rid||d.n<luS.n){const fresh=!!luS;luRun++;luBusy=false;clearTimeout(luAuto);qa('.lunew,.lupay',v).forEach(e=>e.remove());
  const seen=LS.get('gm-lu',null),L=d.log||[];let from=d.n;
  if(seen&&seen.r===d.rid&&seen.n<d.n)from=Math.max(seen.n,d.n-16);else if(!seen||seen.r!==d.rid)from=d.n<=16?0:d.n;
  if(L.length&&from<L[0].n-1)from=L[0].n-1;if(!L.length)from=d.n;
  const p=JSON.parse(JSON.stringify(d.pcs));let turn=d.turn,die=d.die;for(let k=L.length-1;k>=0&&L[k].n>from;k--){LU.undo(p,L[k]);turn=L[k].w}
  const r=L.filter(e=>e.k==='r'&&e.n<=from).pop();if(from<d.n)die=r?r.v:0;
  luS={rid:d.rid,n:from,np:d.np,pcs:p,turn,die,w:fresh?0:1};luTokens(fresh||d.n===0);luDiePut()}
 if(!luBusy)luPump()}
async function luPump(){luBusy=true;const r=luRun;let played=0;luUi();if(luS.w){luS.w=0;if(luS.n<luDoc().n)await luWait(420);if(r!==luRun)return}
 for(;;){const d=luDoc();if(!d||d.rid!==luS.rid||luS.n>=d.n)break;const e=(d.log||[]).find(x=>x.n===luS.n+1);
  if(!e){luS={rid:d.rid,n:d.n,np:d.np,pcs:JSON.parse(JSON.stringify(d.pcs)),turn:d.turn,die:d.die};luLay();luDiePut();break}
  const left=d.n-luS.n;await luPlay(e,left>7?.5:left>3?.72:1,r);if(r!==luRun)return;played++;luS.n=e.n;LS.set('gm-lu',{r:d.rid,n:e.n})}
 luBusy=false;const d=luDoc();if(!d)return;if(d.rid!==luS.rid)return luSync();
 if(JSON.stringify(luS.pcs)!==JSON.stringify(d.pcs)||luS.turn!==d.turn){luS.pcs=JSON.parse(JSON.stringify(d.pcs));luS.turn=d.turn;luLay();luDiePut()}
 LS.set('gm-lu',{r:d.rid,n:d.n});luUi();if(d.over){try{gmOver('ludo',d,played>0)}catch(x){}return}overlayGone(luV());
 luPaid();luDebt();
 /* nothing to choose: it goes by itself */
 if(d.turn===me&&d.ph==='m'){const L=LU.legal(d,me,d.die);if(L.length&&L.every(i=>d.pcs[me][i]===d.pcs[me][L[0]]))luAuto=setTimeout(()=>{if(r===luRun&&!luBusy)luMove(L[0])},played?170:500)}}

/* ---------- playing one step ---------- */
async function luPlay(e,sp,r){const v=luV(),my=e.w===me,o=LU.opp(e.w),alive=()=>r===luRun&&stg==='ludo';
 if(e.k==='r'){await luThrow(e.v,sp);if(!alive())return;luS.die=e.v;const p=mid(q('.luj',v));
  if(e.v===6&&e.x!=='3'){GFX.burst(p.x,p.y,20,{kind:['star','spark'],pal:'gold',v:330,l:.85});snd('coin');hap('m')}
  if(e.x==='3'){shake(q('.lubw',v),8);snd('lose');hap('h')}
  if(e.x){luSay(e.x==='3'?'ثلاث ستات! ضاع الدور 🙈':e.x==='a'?'محاولة أخرى':e.x==='s'?'رمية إضافية!':'لا توجد حركة');await luWait((e.x==='a'?420:820)*sp)}else await luWait(130*sp)}
 else{const el=luTok(e.w,e.i),st=e.b-Math.max(e.a,0),pts=[];
  if(e.a<0)pts.push(luXY(e.w,-1,e.i,luS.np),luXY(e.w,0,e.i,luS.np));else for(let p=e.a;p<=e.b;p++)pts.push(luXY(e.w,p,e.i,luS.np));
  luS.pcs[e.w][e.i]=e.b;const T=(e.a<0?460:st*(st>4?168:185))*sp*(calm()?.5:1),n=pts.length-1;el.style.zIndex='600';el.firstChild.style.transform='scale(1.14)';
  const kf=[];pts.forEach((p,k)=>{kf.push({transform:luTr(p,1),offset:k/n,easing:'cubic-bezier(.25,.6,.5,1)'});if(k<n){const z=pts[k+1];kf.push({transform:luTr({x:(p.x+z.x)/2,y:(p.y+z.y)/2},e.a<0?1.35:1.1,e.a<0?1.5:.5),offset:(k+.5)/n,easing:'cubic-bezier(.5,0,.75,.4)'})}});
  const an=el.animate(kf,{duration:T,fill:'forwards'});
  if(e.a<0)snd('whoosh');else for(let k=1;k<=st;k++)setTimeout(()=>{if(!alive())return;try{Music.sfx.step(k)}catch(x){}hap(1)},T*k/n-30);
  await luWait(T);if(!alive())return;luLay();an.cancel();
  const at=luXY(e.w,e.b,e.i,luS.np),B=q('.lub',v).getBoundingClientRect(),X=B.left+(at.x+.5)*B.width/15,Y=B.top+(at.y+.5)*B.width/15;
  if(!calm())el.firstChild.firstChild.animate([{transform:'scale(1.14,.8)'},{transform:'scale(.94,1.1)',offset:.45},{transform:'none'}],{duration:220,easing:'ease-out'});
  if(e.a<0){GFX.ring(X,Y,luC*2,LUC[e.w][0]);GFX.sparks(X,Y,12);snd('thud');hap('m')}
  if(e.c&&e.c.length){const l=e.c.map(c=>[c,luTok(o,c.i),luXY(o,c.p,c.i,luS.np),luXY(o,-1,c.i,luS.np)]);
   GFX.burst(X,Y,30+l.length*12,{kind:['spark','spark','star'],pal:'hot',v:480,l:.85});GFX.ring(X,Y,luC*4,'#ffb23e');shake(q('.lubw',v),my?7:11);snd('splat');hap('h');
   shout(my?'أكلته! 😋':fill(fem(e.w)?'{n} أكلت حجرك!':'{n} أكل حجرك!',{n:nm(e.w)}),my?'hot':'hot sm');
   await luWait(120*sp);if(!alive())return;const D=700*sp;
   l.forEach(([c,t,a,b])=>{luS.pcs[o][c.i]=-1;t.style.zIndex='610';t.animate([{transform:luTr(a,1)},{transform:luTr({x:(a.x+b.x)/2,y:Math.min(a.y,b.y)-2.4},1.7),offset:.5,easing:'cubic-bezier(.5,0,.8,.5)'},{transform:luTr(b,1)}],{duration:D,easing:'cubic-bezier(.2,.6,.5,1)'});t.firstChild.firstChild.animate([{transform:'rotate(0)'},{transform:'rotate('+(b.x<a.x?-1080:1080)+'deg)'}],{duration:D,easing:'linear'})});
   setTimeout(()=>{if(alive())snd('boing')},D*.2);luLay();qa('.lut',v).forEach(t=>{if(l.some(x=>x[1]===t))t.style.zIndex='610'});await luWait(D);if(!alive())return;luLay();snd('thud');hap('m')}
  else if(e.b===56){GFX.hearts(X,Y,24);GFX.ring(X,Y,luC*4,LUC[e.w][0]);GFX.burst(X,Y,26,{kind:['conf','star'],pal:'party',v:470,up:120,l:1.3});snd('win');hap('s');luSay(my?'وصل إلى البيت! 🏠':fill('وصل حجر {n} 🏠',{n:nm(e.w)}));luStrip();await luWait(560*sp)}
  else await luWait(90*sp);
  if(!alive())return;luStrip()}
 if(luS.turn!==e.nx){luS.turn=e.nx;luUi();await luPass(sp)}}
/* a die: a jump, two bounces, the cube turns to the face that was rolled. r = {a,b}, how the cube stands (also for love.js) */
async function cubeThrow(D,r,v,c,T){const J=q('.luj',D),Q=q('.luq',D),H=q('.lush',D),f=LUF[v],tn=(x,b,k)=>b+360*(Math.round((x-b)/360)+k),s=()=>(Math.random()<.5?-1:1)*(calm()?0:1+Math.round(Math.random())),on=stg;
 const a=tn(r.a,f[0],s()),b=tn(r.b,f[1],s()),x=rnd(-.7,.7)*c,x2=rnd(-.5,.5)*c,up='cubic-bezier(.2,.65,.45,1)',dn='cubic-bezier(.55,0,.85,.5)';
 const A=Q.animate([{transform:'rotateX('+r.a+'deg) rotateY('+r.b+'deg)'},{transform:'rotateX('+a+'deg) rotateY('+b+'deg)'}],{duration:T*.94,easing:'cubic-bezier(.16,.62,.28,1)',fill:'forwards'});
 J.animate([{transform:'translate(0,0) scale(1)',easing:up},{transform:'translate('+x+'px,'+(-1.9*c)+'px) scale(1.3)',offset:.24,easing:dn},{transform:'translate('+x*1.3+'px,'+.3*c+'px) scale(1)',offset:.48,easing:up},{transform:'translate('+x2+'px,'+(-.75*c)+'px) scale(1.12)',offset:.64,easing:dn},{transform:'translate('+x2+'px,'+.15*c+'px) scale(1)',offset:.79,easing:up},{transform:'translate('+x2/2+'px,'+(-.16*c)+'px) scale(1.02)',offset:.89,easing:dn},{transform:'translate(0,0) scale(1)'}],{duration:T});
 H.animate([{transform:'scale(1)',opacity:.5},{transform:'scale(1.5)',opacity:.18,offset:.24},{transform:'scale(1)',opacity:.5,offset:.48},{transform:'scale(1.25)',opacity:.28,offset:.64},{transform:'scale(1)',opacity:.5,offset:.79},{transform:'scale(1)',opacity:.5}],{duration:T});
 [[.48,'h'],[.79,'m']].forEach(([k,h])=>setTimeout(()=>{if(stg===on)hap(h)},T*k));
 await luWait(T);r.a=f[0];r.b=f[1];Q.style.transform='rotateX('+r.a+'deg) rotateY('+r.b+'deg)';A.cancel()}
function luThrow(v,sp){luHoldEnd();try{Music.sfx.dice()}catch(z){}return cubeThrow(q('.ludie',luV()),luR,v,luC,(calm()?380:960)*sp)}
/* ...and it hops over to the other tray */
async function luPass(sp){const D=q('.ludie',luV()),m=luS.turn===me,a=m?0:150,b=m?150:0,T=(calm()?200:480)*sp;D.classList.toggle('m',m);snd('whoosh');
 D.animate([{transform:'translate('+a+'%,'+a+'%) scale(1)',easing:'cubic-bezier(.3,.4,.6,1)'},{transform:'translate('+(m?96:54)+'%,'+(m?50:64)+'%) scale(1.35)',offset:.5,easing:'cubic-bezier(.4,0,.7,.6)'},{transform:'translate('+b+'%,'+b+'%) scale(1)'}],{duration:T});await luWait(T);if(m&&stg==='ludo')hap('m')}
let luSayT=0;function luSay(t){const e=q('.lusay',luV());if(!e)return;e.innerHTML='<span>'+esc(t)+'</span>';clearTimeout(luSayT);luSayT=setTimeout(()=>{e.innerHTML=''},1500)}

/* ---------- names, status, buttons ---------- */
function luStrip(){const v=luV(),d=luDoc();if(!v||!d||!luS)return;for(const[w,c]of[[other(me),'.lust.o'],[me,'.lust.m']]){const n=luS.pcs[w].filter(p=>p===56).length,k=((d.caps||{})[w]||0)-(d.log||[]).reduce((s,e)=>s+(e.n>luS.n&&e.w===w&&e.c?e.c.length:0),0),h='<b>'+esc(nm(w))+'</b><span class="luhm">'+luS.pcs[w].map((p,i)=>'<i class="'+w+(i<n?' on':'')+'"></i>').join('')+'</span>'+(k?'<em>'+esc(fill('أكل: {k}',{k}))+'</em>':'');const e=q(c,v);if(e._h!==h){e._h=h;e.innerHTML=h}}}
const luOwes=d=>!!(d&&d.sw&&d.db&&!d.over&&!((doc('lup_'+d.db.w)||{}).g===d.rid&&(doc('lup_'+d.db.w)||{}).dn>=d.db.id)),luReady=d=>!!(d&&luS&&!luBusy&&luS.rid===d.rid&&luS.n===d.n&&!d.over&&d.turn===me),luCan=d=>luReady(d)&&d.ph==='r'&&!(luOwes(d)&&d.db.w===me);
function luUi(){const v=luV(),d=luDoc();if(!v||!d||!luS)return;const o=other(me),rdy=luReady(d),can=luCan(d),L=rdy&&d.ph==='m'?LU.legal(d,me,d.die):[],f=fem(me);
 luStrip();q('.ludie',v).classList.toggle('go',can);q('.lugl.m',v).classList.toggle('on',!d.over&&luS.turn===me);q('.lugl.o',v).classList.toggle('on',!d.over&&luS.turn===o);
 luS.pcs[me].forEach((p,i)=>{const e=luTok(me,i);if(e)e.classList.toggle('can',L.includes(i))});
 let h='';if(d.over)h='<div class="lutx">'+esc(d.over.w===me?(f?'ربحتِ الجولة! 🏆':'ربحت الجولة! 🏆'):fill(fem(d.over.w)?'فازت {n} بهذه الجولة':'فاز {n} بهذه الجولة',{n:nm(d.over.w)}))+'</div><button type="button" class="gbtn" data-lu="new">لعبة جديدة</button>';
 else if(luS.turn!==me)h='<div class="lutx">'+esc(fill('الدور على {n}…',{n:nm(o)}))+'</div>';
 else if(L.length)h='<div class="lutx big">'+(f?'اختاري حجرًا':'اختر حجرًا')+'</div>';
 else{const t=d.turn!==me||luS.n!==d.n||!(d.tr>1)?'':d.tr===2?'بقيت لك محاولتان لتحصل على 6':'أمامك ثلاث محاولات لتحصل على 6';h='<div class="lutx'+(t?'':' s')+'">'+esc(t||(can&&LS.get('gm-luh',0)<4?'الضغط المطوّل على الزهر يهزّه':''))+'</div><button type="button" class="gbtn" data-lu="roll"'+(can?'':' disabled')+'>'+(f?'ارمي الزهر 🎲':'ارمِ الزهر 🎲')+'</button>'}
 const c=q('.lucta',v);if(c._h!==h){c._h=h;c.innerHTML=h}
 q('[data-lu="sw"]',v).textContent=d.sw?'💋 القصاص الحلو: يعمل':'💋 القصاص الحلو: متوقف';q('[data-lu="resign"]',v).hidden=!!d.over}

/* ---------- my own steps ---------- */
const luDice=()=>{const a=new Uint8Array(1);do crypto.getRandomValues(a);while(a[0]>251);return a[0]%6+1};
function luSave(nd){nd.by=me;nd.t=Date.now();chMeta.ludo={...nd,id:'ludo'};luSig=luSg(nd);const w={...nd};delete w.id;db.doc('chatmeta/ludo').set(w).catch(()=>toast('ما انحفظت الحركة، جرّب كمان مرة'));lobby();luSync()}
const luSg=d=>d?[d.rid,d.n,d.over?1:0,d.sw?1:0].join(':'):'';
function luRoll(){const d=luDoc();if(!luCan(d))return;clearTimeout(luAuto);LS.set('gm-luh',LS.get('gm-luh',0)+1);const nd=LU.roll(d,luDice());luSave(nd);luTell(nd)}
function luMove(i){const d=luDoc();if(!luReady(d)||d.ph!=='m'||!LU.legal(d,me,d.die).includes(i))return;clearTimeout(luAuto);const nd=LU.move(d,i),e=nd.log[nd.log.length-1];luTc+=e.c.length;luSave(nd);luTell(nd)}
/* the partner hears about it when the turn is over. While both are playing nothing is sent, unless the partner stays away for a while */
function luTell(d){if(!d.over&&d.turn===me)return;const caps=luTc,o=other(me),live=Date.now()-luLive<25000;luTc=0;clearTimeout(luNT);
 luNF=()=>{clearTimeout(luNT);luNF=null;const c=luDoc();if(!c||c.rid!==d.rid||c.n!==d.n)return;try{notifyOther('🎲 '+(WHO[me]||''),'لودو','game-ludo','ludo',{bg:'ludo',ev:d.over?'won':'move',caps})}catch(x){}};
 if(live&&!document.hidden)luNT=setTimeout(luNF,14000);else luNF()}
let luLive=0;
document.addEventListener('visibilitychange',()=>{if(document.hidden&&luNF)luNF()});
function luNew(np){const d=luDoc(),sw=d?d.sw!==false:true,s=(d&&d.score)||(doc('ludo')||{}).score||{};luTc=0;clearTimeout(luNT);luNF=null;
 const el=q('.lunew',luV());if(el)hkOut(el,()=>el.remove(),200);overlayGone(luV());luSave(LU.start(d&&d.first?LU.opp(d.first):me,np===2?2:4,{sw,score:s}));try{notifyGame('ludo','لودو')}catch(x){}}
/* which game? */
function luAsk(){const v=luV();if(stg!=='ludo'||q('.lunew',v))return;const e=document.createElement('div');e.className='lunew';e.innerHTML='<div class="lunc"><h2>لعبة جديدة</h2><button type="button" data-lu="n2"><span class="luic">'+luPawn(me,'g')+luPawn(me,'g')+'</span><span><b>جولة سريعة</b><small>حجران، وواحد منهما على الطريق</small></span></button><button type="button" data-lu="n4"><span class="luic">'+luPawn(me,'g').repeat(4)+'</span><span><b>لعبة كاملة</b><small>أربعة أحجار لكل لاعب</small></span></button><button type="button" class="gmgh" data-lu="nx">رجوع</button></div>';v.appendChild(e)}

/* ---------- the sweet penalty: a kiss, or a light question ---------- */
function luDebt(){const v=luV(),d=luDoc(),old=q('.lupay',v);if(!luOwes(d)||d.db.w!==me){if(old)hkOut(old,()=>old.remove(),200);return}if(old&&old.dataset.id===d.rid+d.db.id)return;if(old)old.remove();
 const e=document.createElement('div'),o=other(me);e.className='lupay';e.dataset.id=d.rid+d.db.id;e.innerHTML='<b>القصاص الحلو 😏</b><p>'+esc(fill(fem(o)?'{n} أكلت حجرك، والثمن:':'{n} أكل حجرك، والثمن:',{n:nm(o)}))+'</p><div><button type="button" class="gbtn" data-lu="pk">قبلة 💋</button><button type="button" class="gbtn b" data-lu="pq">سؤال 💬</button></div>';
 v.appendChild(e);snd('pop')}
function luPay(k,a){const d=luDoc();if(!luOwes(d)||d.db.w!==me)return;/* not "id": chMeta puts the document's name there */const r={g:d.rid,dn:d.db.id,k,q:d.db.q,a:a||'',t:Date.now()};chMeta['lup_'+me]=r;db.doc('chatmeta/lup_'+me).set(r).catch(()=>{});
 const e=q('.lupay',luV());if(e)hkOut(e,()=>e.remove(),200);if(k==='k')sendKiss();else{const p=mid(e||q('.lub',luV()));GFX.hearts(p.x,p.y,16);snd('heart');hap('s')}luUi()}
/* the partner's answer is shown once */
function luPaid(){const o=other(me),p=doc('lup_'+o),d=luDoc();if(!p||!d||p.g!==d.rid||p.k!=='q'||!WHO[p.a]||LUQ[p.q]==null)return;const id=p.g+p.dn;if(luPSig===id||LS.get('gm-lup','')===id)return;luPSig=id;LS.set('gm-lup',id);
 const v=luV(),old=q('.lubub',v);if(old)old.remove();const e=document.createElement('div');e.className='lubub';e.innerHTML=av(o)+'<span><small>'+esc(LUQ[p.q])+'</small><b>'+esc(fill(fem(o)?'{n} اختارت: {a}':'{n} اختار: {a}',{n:nm(o),a:nm(p.a)}))+'</b></span>';v.appendChild(e);snd('heart');hap('m');setTimeout(()=>{if(e.isConnected)hkOut(e,()=>e.remove(),240)},5200)}

/* ---------- touches ---------- */
/* holding the die shakes it in the hand, letting go throws it */
function luHoldEnd(){if(!luHold)return;clearTimeout(luHold.t);clearInterval(luHold.i);if(luHold.a)luHold.a.cancel();luHold=null}
function luWire(v){
 const B=q('.lub',v);
 B.addEventListener('pointerdown',e=>{if(!e.target.closest('.ludie')||!luCan(luDoc()))return;const J=q('.luj',v);luHoldEnd();luHold={id:e.pointerId,a:null,i:0,t:setTimeout(()=>{if(!luHold)return;const c=luC;luHold.a=J.animate([{transform:'translate(0,-6px) rotate(-7deg) scale(1.16)'},{transform:'translate('+.22*c+'px,-12px) rotate(8deg) scale(1.2)'},{transform:'translate('+-.24*c+'px,-3px) rotate(-10deg) scale(1.17)'},{transform:'translate('+.12*c+'px,-9px) rotate(6deg) scale(1.2)'},{transform:'translate(0,-6px) rotate(-7deg) scale(1.16)'}],{duration:230,iterations:Infinity});const t=()=>{hap(1);try{Music.sfx.rattle()}catch(x){}};t();luHold.i=setInterval(t,92)},130)}});
 v.addEventListener('pointerup',e=>{if(!luHold||luHold.id!==e.pointerId)return;luHoldEnd();luRoll()});v.addEventListener('pointercancel',()=>luHoldEnd());
 /* a square is small: the piece nearest to the finger is meant */
 B.addEventListener('click',e=>{const c=qa('.lut.can',v);if(!c.length)return;let b=null,m=luC*1.9;c.forEach(t=>{const p=mid(t),x=Math.hypot(p.x-e.clientX,p.y-luC*.3-e.clientY);if(x<m){m=x;b=t}});if(b){hap(1);luMove(+b.dataset.t.slice(-1))}});
 v.addEventListener('click',e=>{const b=e.target.closest('[data-lu]'),dd=q('.chsdd',v),k=b?b.dataset.lu:'';if(k==='menu'){dd.hidden=!dd.hidden;return}if(!e.target.closest('.chsdd')||b)dd.hidden=true;if(!b)return;const d=luDoc();
  if(k==='die'||k==='roll')luRoll();
  else if(k==='new')luNew(d?d.np:4);
  else if(k==='ask'){if(d&&!d.over&&d.n>4&&!confirm('بدك تبلّش لعبة جديدة وتلغي هاي؟'))return;luAsk()}
  else if(k==='n2'||k==='n4')luNew(+k[1]);
  else if(k==='nx'){const e2=q('.lunew',v);if(e2)hkOut(e2,()=>e2.remove(),200);if(!d)close()}
  else if(k==='pk')luPay('k');
  else if(k==='pq'){const P=q('.lupay',v);P.innerHTML='<b>'+esc(LUQ[d.db.q]||LUQ[0])+'</b><div><button type="button" class="gbtn" data-lu="a-'+me+'">'+esc(nm(me))+'</button><button type="button" class="gbtn b" data-lu="a-'+other(me)+'">'+esc(nm(other(me)))+'</button></div>';snd('flip')}
  else if(k.startsWith('a-'))luPay('q',k.slice(2));
  else if(k==='sw'){if(!d)return;const s=!d.sw;chMeta.ludo={...d,sw:s};luSig=luSg(chMeta.ludo);db.doc('chatmeta/ludo').set({sw:s},{merge:true}).catch(()=>{});luDebt();luUi();toast(s?'القصاص الحلو يعمل 💋':'أوقفنا القصاص الحلو')}
  else if(k==='rules')alertBox('قوانين لودو','• الحجر يدخل اللعب بالرقم 6.<br>• إذا لم يكن لك حجر على الطريق، فلك ثلاث محاولات.<br>• الرقم 6، وأكل حجر، ووصول حجر إلى البيت: كل منها يعطيك رمية إضافية. لكن ثلاث ستات متتالية تضيّع الدور.<br>• إذا وقفت على حجر شريكك يعود إلى بدايته، إلا على مربعات القلب 🤍 فهي آمنة.<br>• الوصول إلى البيت يحتاج إلى الرقم المضبوط.<br>• القصاص الحلو: من يُؤكل حجره يرسل قبلة أو يجيب عن سؤال خفيف. يمكن إيقافه من القائمة.');
  else if(k==='resign'){if(!d||d.over||!confirm('أكيد بدك تستسلم؟'))return;const o=other(me),nd={...d,over:{r:'resign',w:o},score:{...(d.score||{}),[o]:((d.score||{})[o]||0)+1}};luSave(nd);try{notifyOther('🎲 '+(WHO[me]||''),'لودو','game-ludo','ludo',{bg:'ludo',ev:'resign'})}catch(x){}}})}

/* every change of chatmeta */
function luMeta(){const d=luDoc(),s=luSg(d);if(d&&d.by!==me&&Date.now()-(d.t||0)<9000)luLive=d.t;if(s!==luSig){const f=!luSig;luSig=s;if(!f||stg==='ludo')lobby();if(stg==='ludo')luSync()}if(stg==='ludo'&&!luBusy&&luS){luPaid();luDebt();luUi()}}
