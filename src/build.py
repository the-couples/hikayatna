import json
import re,sys,json,os
D=os.path.dirname(os.path.abspath(__file__))
s=open(D+'/base.html',encoding='utf-8').read()
def rep(o,n,c=1):
    global s
    k=s.count(o)
    if k!=c: sys.exit(f'patch: expected {c} got {k}: {o[:70]}')
    s=s.replace(o,n)
HOME_IC='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 11.5 12 5l8 6.5V19a1 1 0 0 1-1 1h-4.5v-5h-5v5H5a1 1 0 0 1-1-1z"/></svg>'
WISH_IC='<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="10" width="16" height="10" rx="2"/><path d="M3 7.5h18V10H3zM12 7.5V20M12 7.5S10.5 4 8.5 4 6 6.5 8 7.5M12 7.5S13.5 4 15.5 4 18 6.5 16 7.5"/></svg>'
# tabs + sections
rep('<button role="tab" data-t="plans"','<button role="tab" data-t="house" aria-selected="false"><span class="ic">'+HOME_IC+'</span>بيتنا</button>\n <button role="tab" data-t="wish" aria-selected="false"><span class="ic">'+WISH_IC+'</span>أمنياتنا</button>\n <button role="tab" data-t="plans"')
rep('<section id="v-plans" hidden>','<section id="v-house" hidden><div id="house"></div></section>\n <section id="v-wish" hidden><div id="wish"></div></section>\n <section id="v-plans" hidden>')
rep('<div class="days" id="days"></div>','<div class="days" id="days"></div>\n     <div class="moods" id="moods"></div>')
rep("['games','ألعابنا'],['plans','خططنا']","['games','ألعابنا'],['house','بيتنا'],['wish','أمنياتنا'],['plans','خططنا']",2)
rep("['home','moments','album','fit','cal','us','games','plans','stats'].forEach(v=>$('#v-'+v).hidden=v!==tab)","['home',...TABS.map(t=>t[0])].forEach(v=>{const el=$('#v-'+v);if(el)el.hidden=v!==tab})")
rep("$('#fab').onclick=()=>tab==='album'","$('#fab').onclick=()=>window.__extFab&&window.__extFab[tab]?window.__extFab[tab]():tab==='album'")
rep("function render(){renderHead();","function render(){try{window.__extRender&&window.__extRender()}catch(x){}renderHead();")
rep("window.__resizeLogo=resizeLogo;","window.__resizeLogo=resizeLogo;\nwindow.__app={open,close,toast,write,goTab,get db(){return db},get cid(){return db&&db.base&&db.base.startsWith('couples/')?db.base.split('/')[1]:''},coupleWatch:cb=>window.__coupleApi.watch(cb),coupleSet:d=>window.__coupleApi.set(d),get me(){return me},get COUPLE(){return COUPLE},get settings(){return settings},get WHO(){return WHO},get G(){return G},get partnerSeen(){try{return !!(me&&chMeta&&chMeta[other(me)])}catch(x){return false}}};")
rep("const app=initializeApp(firebaseConfig),auth=getAuth(app);","const app=initializeApp(firebaseConfig),auth=getAuth(app);window.__idToken=()=>(window.__hkAuthed||Promise.resolve()).then(()=>auth.currentUser?auth.currentUser.getIdToken():Promise.reject(new Error('no user')));")
# home tiles / more menu for new sections, respect enabled sections
rep("const PG={moments:['لحظاتنا','💞'],album:['ألبومنا','📸'],fit:['رياضتنا','💪'],cal:['تقويمنا','📅'],us:['بيناتنا','💌'],games:['ألعابنا','🎮'],plans:['خططنا','🚩'],stats:['أرقامنا','📊']};\nconst MORE=['fit','cal','us','games','plans','stats'];",
    "const PG={moments:['لحظاتنا','💞'],album:['ألبومنا','📸'],house:['بيتنا','🏠'],wish:['أمنياتنا','🎁'],fit:['رياضتنا','💪'],cal:['تقويمنا','📅'],us:['بيناتنا','💌'],games:['ألعابنا','🎮'],plans:['خططنا','🚩'],stats:['أرقامنا','📊']};\nconst MORE_ALL=['house','wish','fit','cal','us','games','plans','stats'];\nconst secOn=t=>!(COUPLE&&Array.isArray(COUPLE.sections)&&COUPLE.sections.length)||COUPLE.sections.includes(t);\nconst MORE_L=()=>MORE_ALL.filter(secOn);let MORE=MORE_ALL;")
rep(" if(t==='stats')return 'حكايتنا بالأرقام';"," if(t==='stats')return 'حكايتنا بالأرقام';\n if(t==='house')return 'المشتريات والطعام والتذكيرات';\n if(t==='wish')return 'أفكار سهرات وأمنيات وهدايا';")
rep("$('#htiles').innerHTML=Object.keys(PG).map(","$('#htiles').innerHTML=Object.keys(PG).filter(secOn).map(")
rep("function openMore(){open(","function openMore(){MORE=MORE_L();open(")
rep("[an==null?'—':an,'لذكرى الخطوبة']","[an==null?'—':an,(COUPLE&&COUPLE.relation==='married'?'لذكرى الزواج':COUPLE&&COUPLE.relation==='dating'?'لذكرى التعارف':'لذكرى الخطوبة')]")
rep(" if(!on.includes(tab))setTimeout(()=>goTab(on[0]),0)}"," if(tab!=='home'&&!on.includes(tab))setTimeout(()=>goTab('home'),0);try{renderHome()}catch(x){}}")
rep(".g-moments{background:linear-gradient(145deg,#8a63f2,#4b3aa8)}",".g-moments{background:linear-gradient(145deg,#8a63f2,#4b3aa8)}.g-house{background:linear-gradient(145deg,#f2a35e,#c4672a)}.g-wish{background:linear-gradient(145deg,#e66fc9,#8f3aa8)}")
rep("'عم يتصل فيك'+(G[me]==='f'?'ي':'')","'عم يتصل فيك'")
css=open(D+'/features.css',encoding='utf-8').read()+'\n'+open(D+'/paywall.css',encoding='utf-8').read()+'\n'+open(D+'/couple.css',encoding='utf-8').read();js=open(D+'/features.js',encoding='utf-8').read()+'\n'+open(D+'/paywall.js',encoding='utf-8').read()+'\n'+open(D+'/couple.js',encoding='utf-8').read()
js+='\n'+re.sub(r'[\u0600-\u06FF]',lambda m:'\\u%04x'%ord(m.group(0)),open(D+'/pushtext.js',encoding='utf-8').read())
js+='\n'+re.sub(r'[\u0600-\u06FF]',lambda m:'\\u%04x'%ord(m.group(0)),open(D+'/media.js',encoding='utf-8').read())
js+='\n'+re.sub(r'[\u0600-\u06FF]',lambda m:'\\u%04x'%ord(m.group(0)),open(D+'/e2e.js',encoding='utf-8').read())
js+='\n'+re.sub(r'[\u0600-\u06FF]',lambda m:'\\u%04x'%ord(m.group(0)),open(D+'/autosave.js',encoding='utf-8').read())
js+='\n'+re.sub(r'[\u0600-\u06FF]',lambda m:'\\u%04x'%ord(m.group(0)),open(D+'/socialauth.js',encoding='utf-8').read())
i=s.rfind('</style>',0,s.find('</head>'));s=s[:i]+css+s[i:]
i=s.find('<script type="module">');s=s[:i]+'<script>\n'+js+'\n</script>\n'+s[i:]
# ---- native shell (Capacitor) hooks: inert on the web
rep("const pushOK=()=>'serviceWorker' in navigator","const pushOK=()=>!window.__nativePush&&'serviceWorker' in navigator")
rep("function pushIsOn(){return ","function pushIsOn(){if(window.__nativePush)return !!window.__NATPUSH&&!pushOffLocal();return ")
rep("async function enablePush(){try{localStorage.removeItem('hl-push-off')}catch(x){}","async function enablePush(){try{localStorage.removeItem('hl-push-off')}catch(x){}\n if(window.__nativePush){let ok=false;try{ok=await window.__nativePush()}catch(x){}window.__NATPUSH=ok;if(!ok)toast((G[me]==='f'?'اسمحي':'اسمح')+' بالإشعارات من إعدادات الهاتف');pushUI();pushBanner();return}")
rep(" const need=pushOK()?"," const need=window.__nativePush?!window.__NATPUSH:pushOK()?")
rep("const o=other(me),ps=pushSubs[o];if(!ps||!ps.sub||!PUSH_URL","const o=other(me),ps=pushSubs[o];if(!ps||(!ps.sub&&!ps.fcm&&!ps.voip)||!PUSH_URL")
# calls: the partner's iPhone app also gets a VoIP push (system call screen); the worker then skips the FCM notification
rep("body:JSON.stringify({subs:[ps.sub],title,body,","body:JSON.stringify({subs:ps.sub?[ps.sub]:[],fcm:ps.fcm?[ps.fcm]:[],voip:kind&&kind.call&&kind.cid&&ps.voip?{tok:ps.voip,env:ps.venv==='dev'?'dev':'prod',cid:kind.cid,from:me,name:WHO[me]||'',video:!!kind.video,t:Date.now()}:null,open:target||'chat',title,body,")
s=s.replace("const db={uid:null,","window.__dbReady=1;const db={uid:null,",1) if False else s
# ---- account deletion: also wipe the couple's data when the last member leaves
import re as _re
_cols=sorted(set(_re.findall(r"db\.collection\('([A-Za-z]+)'\)",s))|set(_re.findall(r"db\.doc\('([A-Za-z]+)/",s)))
_old="if(db.base.startsWith('couples/')){const cid=db.base.split('/')[1];try{const s=await getDoc(doc(fs,'couples',cid));const m={...(s.data().members||{})};delete m[db.who];await updateDoc(doc(fs,'couples',cid),{members:m})}catch(x){}}"
assert _old in s
_new=("if(db.base.startsWith('couples/')){const cid=db.base.split('/')[1];try{const s=await getDoc(doc(fs,'couples',cid));const cd=s.data()||{},m={...(cd.members||{})};delete m[db.who];"
 "try{await deleteDoc(doc(fs,'couples',cid,'push',db.who))}catch(x){}try{await deleteDoc(doc(fs,'couples',cid,'profiles',db.who))}catch(x){}"
 "if(!Object.keys(m).length){const C="+json.dumps(_cols)+";for(const c of C){try{const r=await getDocs(collection(fs,'couples',cid,c));for(const d of r.docs){try{await deleteDoc(d.ref)}catch(x){}}}catch(x){}}"
 "if(cd.code){try{await deleteDoc(doc(fs,'invites',cd.code))}catch(x){}}try{await deleteDoc(doc(fs,'couples',cid))}catch(x){}}"
 "else await updateDoc(doc(fs,'couples',cid),{members:m})}catch(x){}}")
s=s.replace(_old,_new,1)
# ---- subscription support: couple doc access + plan for app-created couples
_q="const db={uid:null,base:'',collection:p=>mkCol(collection(fs,db.base+p)),doc:p=>mkDoc(doc(fs,db.base+p))};"
assert _q in s
s=s.replace(_q,_q+"\nwindow.__coupleApi={watch:cb=>onSnapshot(doc(fs,'couples',db.base.split('/')[1]),x=>cb(x.data()),()=>{}),set:d=>authed.then(()=>updateDoc(doc(fs,'couples',db.base.split('/')[1]),d))};",1)
rep("plan:'beta',founding:true","plan:window.__NATIVE?'store':'beta',founding:!window.__NATIVE")
# ---- relationship-aware onboarding: planned dates + sections by relationship
rep("<option value=\"dating\">مرتبطين</option></select>'+\n '<div class=\"row\"><div><label class=\"lb\">تاريخكن المميز</label>",
    "<option value=\"dating\">مرتبطين</option></select>'+\n '<div class=\"row\"><div><label class=\"lb\" id=\"o-dl\">تاريخكن المميز</label>")
rep("<div><label class=\"lb\">عيد ميلادك</label><input class=\"in\" id=\"o-bd\" type=\"date\"></div></div>'+",
    "<div><label class=\"lb\">عيد ميلادك</label><input class=\"in\" id=\"o-bd\" type=\"date\"></div></div><div id=\"o-xd\"></div>'+")
rep("document.getElementById('o-lu').onclick=",
    "{const rx=()=>{const r=document.getElementById('o-r').value,X=document.getElementById('o-xd');if(!X)return;const ke={pe:(document.getElementById('o-pe')||{}).value||'',pm:(document.getElementById('o-pm')||{}).value||''};"
    "X.innerHTML=(r==='dating'?'<label class=\"lb\">تاريخ الخطوبة المتوقّع (اختياري)</label><input class=\"in\" id=\"o-pe\" type=\"date\">':'')+(r!=='married'?'<label class=\"lb\">'+(r==='dating'?'تاريخ الزواج المتوقّع (اختياري)':'تاريخ الزواج المقرّر (اختياري)')+'</label><input class=\"in\" id=\"o-pm\" type=\"date\">':'');"
    "const pe=document.getElementById('o-pe'),pm=document.getElementById('o-pm');if(pe)pe.value=ke.pe;if(pm)pm.value=ke.pm;"
    "const dl=document.getElementById('o-dl');if(dl)dl.textContent=r==='married'?'تاريخ زواجكما':r==='dating'?'تاريخ تعارفكما':'تاريخ خطبتكما';"
    "const h=OX.querySelector('.cbx input[value=house]');if(h)h.checked=r!=='dating'};document.getElementById('o-r').onchange=rx;rx()}\n document.getElementById('o-lu').onclick=")
rep("if(d)await setDoc(doc(fs,base+'meta/settings'),{start:d});",
    "{const r=document.getElementById('o-r').value,pe=(document.getElementById('o-pe')||{}).value||'',pm=(document.getElementById('o-pm')||{}).value||'';const dates={dating:'',engaged:'',married:''};dates[r]=d;if(r==='dating'&&pe)dates.engaged=pe;if(r!=='married'&&pm)dates.married=pm;"
    "if(d||pe||pm)await setDoc(doc(fs,base+'meta/settings'),{start:d,dates})}")
rep("relation:$('#c-r').value,sections:sec,",
    "relation:$('#c-r').value,sections:(()=>{const r=$('#c-r').value,o=c.relation||'engaged';let x=sec.slice();if(r!==o){if(r==='dating')x=x.filter(t=>t!=='house');else if(o==='dating'&&!x.includes('house'))x.push('house')}return x.length?x:sec})(),")
# ---- feed ("ماذا حدث اليوم") always follows deletes
rep("db.collection('moments').onSnapshot(s=>{moments=s.docs.map(d=>({...d.data(),id:d.id}));done(s);render();",
    "db.collection('moments').onSnapshot(s=>{moments=s.docs.map(d=>({...d.data(),id:d.id}));queueFeed();done(s);try{render()}catch(x){console.error(x)}")
rep(" try{await fn();ok&&toast(ok)}"," try{await fn();ok&&toast(ok);try{queueFeed()}catch(x){}}")
rep("close();await write(()=>db.collection('moments').doc(m.id).delete());","close();moments=moments.filter(x=>x.id!==m.id);queueFeed();await write(()=>db.collection('moments').doc(m.id).delete());",2)
rep("const copy={...w};delete copy.id;await write(()=>db.collection('weights').doc(w.id).delete());","const copy={...w};delete copy.id;weights=weights.filter(v=>v.id!==w.id);queueFeed();await write(()=>db.collection('weights').doc(w.id).delete());")

# ---- feed: weight entries get their own scale icon (not the dumbbell used for workouts)
rep("weights.forEach(w=>push(w.createdAt,w.by||w.who,'fit',","weights.forEach(w=>push(w.createdAt,w.by||w.who,'scale',")
rep("const FIC={kiss:","const FIC={scale:'<rect x=\"4\" y=\"4\" width=\"16\" height=\"16\" rx=\"4\"/><path d=\"M8.5 9.5a5 5 0 0 1 7 0M12 9.8l1.2-1.6\"/>',kiss:")

# ---- Turkish: push language + deep link
rep("const en=ps.lang==='en',nm=WHO[me]||'';","const en=ps.lang==='tr'?'tr':ps.lang==='en',nm=WHO[me]||'';")
rep("url:(en?'./en.html':'./')+'?open='","url:(en==='tr'?'./tr.html':en?'./en.html':'./')+'?open='")

# ---- performance & smoothness (Hikayatna layer)
# tab entrance: no forced synchronous reflow — restart the stagger on the next frame
rep("items.forEach(el=>el.classList.remove('pop-in'));void sec.offsetWidth;items.forEach((el,i)=>{el.style.animationDelay=(i*35)+'ms';el.classList.add('pop-in')});",
    "items.forEach(el=>el.classList.remove('pop-in'));requestAnimationFrame(()=>requestAnimationFrame(()=>items.forEach((el,i)=>{el.style.animationDelay=(i*35)+'ms';el.classList.add('pop-in')})));")
# moments search: debounce so long lists don't re-render on every keystroke
rep("$('#q').addEventListener('input',e=>{q=e.target.value;renderMoments()});",
    "{let qT=0;$('#q').addEventListener('input',e=>{q=e.target.value;clearTimeout(qT);qT=setTimeout(renderMoments,140)})}")
# album thumbnails decode off the main thread
rep("'<img loading=\"lazy\" alt=\"\" src=\"'+p.thumb+'\">'","'<img loading=\"lazy\" decoding=\"async\" alt=\"\" src=\"'+p.thumb+'\">'")

# ---- mood cards: neutral "(you)" in MSA
rep("(mine?' (إنت'+(f?'ي':'')+')':'')","(mine?' (إنت)':'')")
# chat info panel (v73): locale + simpler "not yet"
if 'function chWhen' in s:
    s=s.replace("d.toLocaleTimeString('ar',","d.toLocaleTimeString(L,").replace("d.toLocaleDateString('ar',{day:'numeric',month:'long'})","d.toLocaleDateString(L,{day:'numeric',month:'long'})")
    s=s.replace("'لسّا ما '+(f?'سمعتها':'سمعها')","'لسّا'")
    s=s.replace("(/لسّا/.test(r[1])?'no':'')","(r[1]===NOTYET?'no':'')")
    s=s.replace("function chWhen(t){","const NOTYET='لسّا';function chWhen(t){")

# ---- profile photos (hasan-leen v100) on top of Hikayatna's own avatar store (meta/avatars, couple.js):
# calls/feed/settings read the same photos; the chat-header tap keeps opening Hikayatna's photo sheet
rep("function avImg(w){const d=chMeta&&chMeta['av_'+w];return d&&typeof d.img==='string'&&d.img.startsWith('data:image/')?d.img:''}",
    "function avImg(w){let u='';try{u=window.__hkAv?window.__hkAv.get(w):''}catch(x){}return typeof u==='string'&&u.startsWith('data:image/')?u:''}")
rep("let avSig='';function avRender(){const sg=['hassan','leen'].map(w=>((chMeta||{})['av_'+w]||{}).t||0).join('|');",
    "let avSig='';function avRender(){const sg=['hassan','leen'].map(w=>avImg(w).length).join('|');")
rep("try{const img=await shrink(f,400,.85,90000,true);const d={img,t:Date.now(),by:me};chMeta['av_'+me]=d;avRender();await db.doc('chatmeta/av_'+me).set(d);",
    "try{const img=await window.__hkAv.shrink(f);await window.__hkAv.set(me,img);avRender();")
rep("async function avRemove(){if(!me||!db)return;const d={img:'',t:Date.now(),by:me};chMeta['av_'+me]=d;avRender();try{await db.doc('chatmeta/av_'+me).set(d);",
    "window.__avRender=()=>{try{avRender()}catch(x){}};\nasync function avRemove(){if(!me||!db||!window.__hkAv)return;try{await window.__hkAv.set(me,null);avRender();")
rep("document.addEventListener('click',e=>{if(e.target.closest('#chav')&&me&&!document.querySelector('.avov'))avView(other(me));else if(",
    "document.addEventListener('click',e=>{if(")
# ---- truth or dare (hasan-leen v110): gendered verb as whole words; English "for <name>" tag
rep("'<p>اختار'+(f?'ي':'')+' صراحة","'<p>'+(f?'اختاري':'اختار')+' صراحة")
rep("'لـ'+WHO[d.by]","(document.documentElement.lang==='en'?'for ':document.documentElement.lang==='tr'?'':'لـ')+WHO[d.by]")
# ---- no welcome splash for anyone (2026-12-01)
if " if(true){spDone=true;" not in s: rep(" if(who==='hassan'&&(!COUPLE||COUPLE.legacy)){spDone=true;"," if(true){spDone=true;")
if '<script>document.documentElement.classList.add("nosp");' not in s: rep('<style>.nosp #splash{display:none!important}</style>','<script>document.documentElement.classList.add("nosp")</script><style>.nosp #splash{display:none!important}</style>')
# ---- chess / dama / uno / secret chat (hasan-leen 2026-12-01)
# push texts follow the receiver's language and gender (pushtext.js kind.bg / kind.secret)
rep("+' — دورك'+(f?'':'ي'),'game-chess','chess')","+' — دورك'+(f?'':'ي'),'game-chess','chess',{bg:'chess',ev:over?(over.w?'won':'draw'):'move',san:m.san})")
rep("ربحتي! 🏆','game-chess','chess')","ربحتي! 🏆','game-chess','chess',{bg:'chess',ev:'resign'})")
rep("+'دورك'+(f?'':'ي'),'game-dama','dama')","+'دورك'+(f?'':'ي'),'game-dama','dama',{bg:'dama',ev:over?'won':'move',caps:m.caps.length})")
rep("ربحتي! 🏆','game-dama','dama')","ربحتي! 🏆','game-dama','dama',{bg:'dama',ev:'resign'})")
rep("(f?'لعبت':'لعب')),'game-uno','uno')","(f?'لعبت':'لعب')),'game-uno','uno',{bg:'uno',ev:d.over?'won':r.eff==='d2'?'d2':r.eff==='d4'?'d4':d.turn===o?'turn':'played'})")
rep("+2','game-uno','uno')","+2','game-uno','uno',{bg:'uno',ev:'caught'})")
rep("'رسالة سرية جديدة','secret','secret')","'رسالة سرية جديدة','secret','secret',{secret:1})")
# gendered fragments -> whole words, so MSA / English / Turkish read naturally
rep("'🏆 ربحت'+(G[me]==='f'?'ي':'')","'🏆 ربحت'",3)
rep("' (استسلمت'+(G[me]==='f'?'ي':'')+')'","' (استسلمت)'",2)
rep("'، اختار'+(G[me]==='f'?'ي':'')+' كرت'","(G[me]==='f'?'، اختاري كرت':'، اختار كرت')")
rep("'<b>اختار'+(G[me]==='f'?'ي':'')+' لون</b>","'<b>'+(G[me]==='f'?'اختاري لون':'اختار لون')+'</b>")
rep("'<span class=\"tn\">دور'+(G[o]==='f'?'ها':'و')+'</span>'","'<span class=\"tn\">'+(G[o]==='f'?'دورها':'دورو')+'</span>'",2)
rep("مسكت'+(fo?'ها':'و')+'! نسي'+(fo?'ت':'')+' تقول أونو 🙊</button>'","'+(fo?'مسكتها! نسيت تقول أونو 🙊':'مسكتو! نسي يقول أونو 🙊')+'</button>'")
rep("(G[meta.by]==='f'?'اختارت':'اختار')+' كلمة السر. اكتب'","(G[meta.by]==='f'?'اختارت كلمة السر':'اختار كلمة السر')+'. اكتب'")
# player row label "إنت" means "you" (not "you are"); back chevrons face left in LTR
rep("av(me)+'<b>إنت</b>","av(me)+'<b>'+(document.documentElement.lang==='en'?'You':document.documentElement.lang==='tr'?'Sen':'أنت')+'</b>",2)
i=s.rfind('</style>',0,s.find('</head>'));s=s[:i]+"\nhtml[dir=ltr] [data-chs=close] svg,html[dir=ltr] [data-dm=close] svg,html[dir=ltr] [data-un=close] svg,html[dir=ltr] [data-sec=close] svg{transform:scaleX(-1)}\n"+s[i:]
# (old spicy female dares CMD.df are no longer drawn: bold cards come from cmGen since 2026-12-10)
# ---- video / audio-file messages need the push worker's /vid route (R2 binding VID):
# uploads carry the Firebase token; the options stay hidden until the worker reports vid:true
rep("function vidUpload0(file,onp){return new Promise((res,rej)=>{const x=new XMLHttpRequest();x.open('POST',PUSH_URL+'/vid');",
    "function vidUpload0(file,onp){return Promise.resolve(window.__idToken?window.__idToken().catch(()=>''):'').then(tok=>new Promise((res,rej)=>{const x=new XMLHttpRequest();x.open('POST',PUSH_URL+'/vid?tmp=1');if(tok)x.setRequestHeader('Authorization','Bearer '+tok);")
rep("x.send(file)})}","x.send(file)}))}")
rep("const PUSH_URL='","const PUSH_URL=window.__PUSH_URL='")
rep('<input type="file" id="chcamf" accept="image/*,video/*"','<input type="file" id="chcamf" accept="image/*"')
# ---- sign in with Google / Apple (socialauth.js uses these through window.__fb)
rep("deleteUser,signOut}","deleteUser,signOut,initializeAuth,indexedDBLocalPersistence,browserLocalPersistence,GoogleAuthProvider,OAuthProvider,signInWithCredential,signInWithPopup,reauthenticateWithCredential,reauthenticateWithPopup,revokeAccessToken}")
rep("const app=initializeApp(firebaseConfig),auth=getAuth(app);","const app=initializeApp(firebaseConfig),auth=(window.Capacitor&&Capacitor.isNativePlatform&&Capacitor.isNativePlatform())?initializeAuth(app,{persistence:[browserLocalPersistence,indexedDBLocalPersistence]}):getAuth(app);window.__fb={auth,GoogleAuthProvider,OAuthProvider,signInWithCredential,signInWithPopup,reauthenticateWithCredential,reauthenticateWithPopup,revokeAccessToken};")
# signing out: the encrypted chat's keys leave this device first (e2e.js wipe), then the social sign-out
rep("window.__logout=()=>signOut(auth)","window.__logout=()=>Promise.race([Promise.resolve(window.__e2e&&window.__e2e.wipe()).catch(()=>{}),new Promise(r=>setTimeout(r,800))]).then(()=>window.__socialSignOut&&window.__socialSignOut()).then(()=>signOut(auth))")
rep("window.__deleteAccount=async()=>{const u=auth.currentUser;if(!u)return;try{","window.__deleteAccount=async()=>{await authed;const u=auth.currentUser;if(!u)return;try{if(window.__socialReauth)await window.__socialReauth(u);")
rep("}catch(x){alert(x&&x.code==='auth/requires-recent-login'","}catch(x){if(x&&x.code==='reauth'){if(x.m)alert(x.m);return}alert(x&&x.code==='auth/requires-recent-login'")
# ---- auto-save received media (store app): hand the partner's fresh messages to autosave.js
rep("if(fresh.length){try{CSnd.recv()}catch(x){}","if(fresh.length){try{window.__autoSave&&window.__autoSave(fresh,db)}catch(x){}try{CSnd.recv()}catch(x){}")
# ---- no personal names in download file names
rep("'hassan-leen-chat-'+(m.t||0)+'.jpg'","'hikayatna-chat-'+(m.t||0)+'.jpg'")
rep("const photoName=(p,i)=>'hassan-leen-'+","const photoName=(p,i)=>'hikayatna-'+")
i=s.rfind('</style>',0,s.find('</head>'));s=s[:i]+"\nhtml.novid #attov [data-att=vid],html.novid #attov [data-att=aud]{display:none!important}\n"+s[i:]
k=s.rfind('</body>')
s=s[:k]+"""<script>(function(){var h=document.documentElement,K='hk-vid';function on(v){h.classList.toggle('novid',!v);var c=document.getElementById('chcamf');if(c)c.accept=v?'image/*,video/*':'image/*';try{localStorage.setItem(K,v?'1':'0')}catch(e){}}
var c0=null;try{c0=localStorage.getItem(K)}catch(e){}on(c0==='1');
setTimeout(function(){try{fetch(window.__PUSH_URL,{cache:'no-store'}).then(function(r){return r.json()}).then(function(j){on(!!(j&&j.vid))}).catch(function(){})}catch(e){}},1500)})();</script>
"""+s[k:]
s=re.sub(r'(<meta name="app-ver" content=")([^"]+)"',lambda m:m.group(1)+m.group(2)+'-h1"',s,count=1)
# WKWebView (iPhone app) reports 'serviceWorker' in navigator but navigator.serviceWorker is undefined:
# the unguarded register() threw at top level and stopped the whole app script (no games, no invite, no "me").
# chat: a message can only be edited within 30 minutes of sending it
rep("(mine&&m.text&&!m.aud&&!m.stk?'<button data-a=\"edit\"","(mine&&m.text&&!m.aud&&!m.stk&&Date.now()-m.t<18e5?'<button data-a=\"edit\"")
rep("function setEdit(m){chReply=null;","function setEdit(m){if(Date.now()-m.t>=18e5){toast(window.__editExpired?window.__editExpired():'');return}chReply=null;")
rep("$('#chsend').onclick=()=>{if(chEdit){const m=chEdit,nt=chin.value.trim();","$('#chsend').onclick=()=>{if(chEdit&&Date.now()-chEdit.t>=18e5){chEdit=null;$('#chrp').hidden=true;chin.value='';chGrow();toast(window.__editExpired?window.__editExpired():'');return}if(chEdit){const m=chEdit,nt=chin.value.trim();")
# Apple 1.2 (user-generated content): filter, report, block
rep("const db={uid:null,base:'',collection:p=>mkCol(collection(fs,db.base+p)),doc:p=>mkDoc(doc(fs,db.base+p))};","const db={uid:null,base:'',collection:p=>mkCol(collection(fs,db.base+p)),doc:p=>mkDoc(doc(fs,db.base+p))};window.__rootCol=p=>mkCol(collection(fs,p));window.__rootDoc=p=>mkDoc(doc(fs,p));")
rep("(mtext?linkify(esc(mtext)):'')","(mtext?linkify(esc(window.__hkClean?window.__hkClean(mtext):mtext)):'')")
rep("(start?chat.slice(start):chat).forEach(m=>{","(start?chat.slice(start):chat).forEach(m=>{if(window.__hkHide&&window.__hkHide(m))return;")
rep("function jumpUI(){","window.__hkRender=()=>{try{renderChat()}catch(x){}};function jumpUI(){")
rep("(mine?'<button data-a=\"del\" class=\"dl\">🗑️ احذف</button>':'')+'</div>';","(mine?'<button data-a=\"del\" class=\"dl\">🗑️ احذف</button>':'<button data-a=\"report\" class=\"dl\">'+(window.__hkT?window.__hkT('report'):'🚩')+'</button>')+'</div>';")
rep("else if(a.dataset.a==='copy'){","else if(a.dataset.a==='report'){window.__hkReport&&window.__hkReport(m)}\n   else if(a.dataset.a==='copy'){")
# version numbers read backwards in RTL ("h1-01.144-12-2026"): isolate them as LTR
rep("'+APP_VER+(me&&","'+'<bdi dir=\"ltr\">'+APP_VER+'</bdi>'+(me&&")
# store app: the push banner must not tell people to open the app "from its Home Screen icon" (that's the web/PWA hint)
assert s.count("if(!pushOK())$('#chpusht')")==1
s=s.replace("if(!pushOK())$('#chpusht')","if(!pushOK()&&!window.__nativePush)$('#chpusht')")
assert s.count("'serviceWorker' in navigator")==3
s=s.replace("'serviceWorker' in navigator","!!navigator.serviceWorker")
open(D+'/merged.html','w',encoding='utf-8').write(s)
print('merged',len(s))
