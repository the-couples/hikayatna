import json,re,sys,os
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from extract import units,chunks_of
D=os.path.dirname(os.path.abspath(__file__))
keys=json.load(open(D+'/keys.json',encoding='utf-8'))
tr={}
for f in ['tr1.tsv','tr2.tsv','tr3.tsv','tr4.tsv','tr5.tsv','tr6.tsv','tr7.tsv','tr8.tsv','tr9.tsv','tr10.tsv','tr11.tsv','tr12.tsv','tr13.tsv','tr14.tsv','tr15.tsv','tr16.tsv','tr17.tsv','tr18.tsv','tr19.tsv','tr20.tsv','tr21.tsv','tr22.tsv','tr23.tsv','tr24.tsv','tr25.tsv','tr26.tsv']:
    for line in open(D+'/'+f,encoding='utf-8').read().split('\n'):
        if not line.strip(): continue
        p=line.split('\t')
        i=int(p[0]);ar=p[1] if len(p)>1 else '=';en=p[2] if len(p)>2 else ''
        k=keys[i]
        tr[k]=(k if ar=='=' else ar, k if en=='=' else en)
import glob
trk={}
for f in sorted(glob.glob(D+'/tk/out*.tsv')):
    for line in open(f,encoding='utf-8').read().split('\n'):
        if not line.strip(): continue
        p=line.split('\t',1);i=int(p[0]);v=p[1] if len(p)>1 else ''
        trk[keys[i]]=v
for k in list(tr):
    v=trk.get(k,'=')
    tr[k]=(tr[k][0],tr[k][1],tr[k][1] if v=='=' else v)
missing=[k for k in keys if k not in tr]
if missing: print('MISSING',len(missing),missing[:5]);sys.exit(1)
src=open(D+'/merged.html',encoding='utf-8').read()
ARDIG=str.maketrans('٠١٢٣٤٥٦٧٨٩','0123456789')
def localize(s,li):
    out=[];pos=0
    for a,b,t in units(s):
        q=s[a-1] if a>0 else ''
        out.append(s[pos:a])
        new=[];p=0
        for x,y in chunks_of(t):
            k=t[x:y];v=tr.get(k,(k,k,k))[li]
            # a fragment that continues a sentence (string starts with a space) starts lowercase in en/tr
            if li>=1 and x>0 and t[:x].strip()=='' and '<' not in t[:x] and v[:1].isupper() and not v[:2].isupper():
                v=({'I':'ı','İ':'i'}.get(v[0],v[0].lower()) if li==2 else v[0].lower())+v[1:]
            if li>=1: v=v.replace("'",'’')
            else: v=v.translate(ARDIG)  # the app shows Western digits everywhere (dates, counters), so text does too
            if q in "'`" and q in v: v=v.replace(q,'’')
            new.append(t[p:x]);new.append(v);p=y
        new.append(t[p:]);out.append(''.join(new));pos=b
    out.append(s[pos:]);return ''.join(out)
LANGSW='''<script>(function(){try{var w=localStorage.getItem('hk-lang'),here=document.documentElement.lang;if(w&&w!==here&&!/[?&]stay/.test(location.search)){location.replace(w==='en'?'en.html':w==='tr'?'tr.html':'./');}}catch(e){}})();window.__setLang=function(l){try{localStorage.setItem('hk-lang',l)}catch(e){}var u=l==='en'?'en.html':l==='tr'?'tr.html':'./';if(window.__hkNav)window.__hkNav(u);else location.href=u};</script>'''
def common(s,lang):
    s=s.replace('<meta charset="utf-8">','<meta charset="utf-8">\n'+LANGSW,1)
    return s
ar=common(localize(src,0),'ar')
# big MSA card bank (cmx.js: truths, dares, would-you-rather) is Arabic only; en/tr keep the built-in translated banks
assert ar.count("let cmxP=Promise.resolve();function cmxLoad(){")==1
ar=ar.replace("let cmxP=Promise.resolve();function cmxLoad(){","let cmxP=null;function cmxLoad(){")
def ltr(x,lang,loc,man):
    x=x.replace('<html lang="ar" dir="rtl">','<html lang="'+lang+'" dir="ltr">',1)
    assert "const L='ar-u-nu-latn'" in x
    x=x.replace("const L='ar-u-nu-latn'","const L='"+loc+"'")
    x=x.replace('href="manifest.json"','href="'+man+'"')
    fx=[("' &'+","' & '+"),
        ("'<!DOCTYPE html><html lang=\"ar\" dir=\"rtl\">","'<!DOCTYPE html><html lang=\""+lang+"\" dir=\"ltr\">"),
        (".fvi{display:block;text-align:right",".fvi{display:block;text-align:start"),
        (".cb.tx .tm{position:absolute;left:10px;",".cb.tx .tm{position:absolute;right:10px;"),
        (".favrm{position:absolute;top:9px;left:10px;",".favrm{position:absolute;top:9px;right:10px;"),
        (".fvi .fh{padding-left:78px}",".fvi .fh{padding-right:78px}"),
        ("padding:4px 2px 2px;direction:rtl}","padding:4px 2px 2px;direction:ltr}")]
    if lang=='en':
        fx=[("(e.years===1?' first':' the'+e.years)","(' ('+e.years+')')"),
            ("relLbl().replace('Date','Anniversary')","relLbl().replace(' date',' anniversary').replace('Date we met','Anniversary of meeting')")]+fx
    for o,n in fx:
        c=x.count(o)
        assert c>=1,(lang,o)
        x=x.replace(o,n)
    # Arabic feminine suffix fragments have no meaning outside Arabic
    x=re.sub(r"\((?:G\[[a-z.()]+\]==='f'|f)\?'ي':''\)","''",x)
    x=x.replace("+(f?'':'ي'),","+'',").replace("+(f?'':'ي'):","+'':")
    # count words: Arabic dual/plural rule only fits Arabic; English n!==1, Turkish keeps the singular after numbers
    o2="function arN(n,a,b,d){return n===2&&d?d:n+' '+(n===0||n>=3&&n<=10?b:a)}"
    assert x.count(o2)==1
    x=x.replace(o2,"function arN(n,a,b,d){const w=n===1?a:b;return n+' '+w.charAt(0).toLowerCase()+w.slice(1)}" if lang=='en' else "function arN(n,a,b,d){return n+' '+a.charAt(0).toLocaleLowerCase('tr')+a.slice(1)}")
    # day phrases: Arabic picks dual/plural forms; other languages need their own word order
    x,c1=re.subn(r"function inDays\(n\)\{[^\n]*?\}\n",("function inDays(n){return n===1?'tomorrow':'in '+n+' days'}\n" if lang=='en' else "function inDays(n){return n===1?'yarın':n+' gün sonra'}\n"),x,count=1)
    x,c2=re.subn(r"function lateDays\(n\)\{[^\n]*?\}\n",("function lateDays(n){return 'Overdue by '+n+(n===1?' day':' days')}\n" if lang=='en' else "function lateDays(n){return n+' gün gecikti'}\n"),x,count=1)
    assert c1==1 and c2==1,'days'
    if lang=='tr':
        x,c=re.subn(r"\(e\.years===1\?' [^']*':' [^']*'\+e\.years\)","(' ('+e.years+'.)')",x)
        assert c>=1,'years'
    return x
en=ltr(localize(src,1),'en','en-GB','manifest-en.json')
trh=ltr(localize(src,2),'tr','tr-TR','manifest-tr.json')
en=common(en,'en')
trh=common(trh,'tr')
# language switch buttons (the two other languages)
NAMES={'ar':'العربية','en':'English','tr':'Türkçe'}
def sw(s,name):
    others=[l for l in ['ar','en','tr'] if l!=name]
    o='<button type="button" class="lsw" id="l-fg" style="opacity:.7">'
    assert o in s, 'no l-fg in '+name
    b1=''.join('<button type="button" class="lsw" onclick="__setLang(\''+l+'\')" style="text-decoration:none;opacity:.85;margin:0 6px">🌐 '+NAMES[l]+'</button>' for l in others)
    s=s.replace('</form></div><div class="onb"','<br>'+b1+'</form></div><div class="onb"',1)
    b2=' '.join('<button type="button" class="chip" onclick="__setLang(\\\''+l+'\\\')">🌐 '+NAMES[l]+'</button>' for l in others)
    s=s.replace('<p class="small" style="opacity:.6">','<p class="small">'+b2+'</p><p class="small" style="opacity:.6">',1)
    return s
ar=sw(ar,'ar');en=sw(en,'en');trh=sw(trh,'tr')

# ---- "Last card": the UNO-style game ships under a generic name (UNO is a Mattel trademark), with an indirect hint
DEUNO=[
 ("أن تقول أونو","أن تقول «ورقة أخيرة»"),("أن يقول أونو","أن يقول «ورقة أخيرة»"),("بجولة أونو","بجولة «ورقة أخيرة»"),
 ("قوانين أونو","قوانين «ورقة أخيرة»"),('"مونوبولي", "أونو"','"مونوبولي", "دومينو"'),("ورق، أونو، أو أحجية","ورق، دومينو، أو أحجية"),
 ("أونو","ورقة أخيرة"),
 ("forgot to say UNO",'forgot to say "Last card"'),("won the UNO round","won the Last Card round"),("UNO rules","Last Card rules"),
 ("«UNO!»","«Last card!»"),(">UNO!<",">Last card!<"),("'UNO! 🔥'","'Last card! 🔥'"),("UNO 🃏","Last Card 🃏"),
 ("notifyGame('uno','Uno')","notifyGame('uno','Last Card')"),('"Monopoly", "Uno"','"Monopoly", "Domino"'),
 ("cards, Uno or a puzzle","cards, dominoes or a puzzle"),("kartlar, Uno veya yapboz","kartlar, domino veya yapboz"),
 ("UNO demeyi unuttu","«Son kart» demeyi unuttu"),("UNO elini kazandı","Son Kart elini kazandı"),("UNO kuralları","Son Kart kuralları"),
 ("uno:'UNO'","uno:'Son Kart'"),
]
TRUNO=[("«Last card!»","«Son kart!»"),(">Last card!<",">Son kart!<"),("'Last card! 🔥'","'Son kart! 🔥'"),("Last Card 🃏","Son Kart 🃏"),("notifyGame('uno','Last Card')","notifyGame('uno','Son Kart')")]
UNHINT={'ar':'لعبة الأوراق الملوّنة الشهيرة التي تعرفانها… باسمٍ جديد 😉',
        'en':'The famous colorful card game you already know… with a new name 😉',
        'tr':'Zaten bildiğiniz o meşhur renkli kart oyunu… yeni bir isimle 😉'}
def deuno(x,lang):
    for a,b in DEUNO: x=x.replace(a,b)
    if lang=='tr':
        for a,b in TRUNO: x=x.replace(a,b)
    o='<div class="chsp" id="unop"></div>'
    assert x.count(o)==1,'unop'
    x=x.replace(o,'<div class="unhint">'+UNHINT[lang]+'</div>'+o)
    left=re.findall(r'(?<![A-Za-z0-9+/])(?:UNO|Uno)(?![A-Za-z0-9+/])|أونو',x)
    assert not left,(lang,left)
    return x
ar=deuno(ar,'ar');en=deuno(en,'en');trh=deuno(trh,'tr')
# the web version is retired: on the public site (anything but the store app or a local test server) send people to the store page.
# TEMPORARY (until the App Store release): web apps already on a home screen, and browsers opened once with ?web=1, still get in.
def noweb(x,lang):
  g='<script>(function(){var C=window.Capacitor;if(C&&C.isNativePlatform&&C.isNativePlatform())return;var h=location.hostname;if(!h||h==="localhost"||h==="127.0.0.1")return;try{var q=location.search;if(/[?&]web=1/.test(q))localStorage.setItem("hk-web","1");if(/[?&]web=0/.test(q))localStorage.removeItem("hk-web");if(navigator.standalone===true||matchMedia("(display-mode: standalone)").matches||localStorage.getItem("hk-web")==="1")return}catch(e){}try{navigator.serviceWorker&&navigator.serviceWorker.getRegistrations().then(function(r){r.forEach(function(x){x.unregister()})});window.caches&&caches.keys().then(function(k){k.forEach(function(n){caches.delete(n)})})}catch(e){}location.replace("get.html?lang=%s"+(location.search.indexOf("c=")>-1?"&"+location.search.slice(1):""))})()</script>'%lang
  i=x.index('<head>')+6
  return x[:i]+g+x[i:]
ar,en,trh=noweb(ar,'ar'),noweb(en,'en'),noweb(trh,'tr')
open(D+'/../index.html','w',encoding='utf-8').write(ar)
open(D+'/../en.html','w',encoding='utf-8').write(en)
open(D+'/../tr.html','w',encoding='utf-8').write(trh)
print('ok',len(ar),len(en),len(trh))
