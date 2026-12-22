/* Hikayatna native bridge (Android/iOS shell only; not used on the web build) */
(function(){
  var C=window.Capacitor;if(!C||!C.isNativePlatform||!C.isNativePlatform())return;
  var P=C.Plugins||{},App=P.App,Push=P.PushNotifications;
  /* an app page never zooms: no pinch and no double-tap zoom (a double tap on a chat message zoomed the whole app,
     2026-12-20). The app's web view honours this (Safari does not); taps also reach the page at once. The photo and
     video viewers do their own zooming. */
  var vp=document.querySelector('meta[name=viewport]');if(vp&&!/user-scalable/.test(vp.content))vp.setAttribute('content',vp.content+',maximum-scale=1,user-scalable=no');
  var css=document.createElement('style');
  css.textContent='#inst,.inst{display:none!important}'+
    /* feel like an app, not a web page: no long-press link/image previews, no grey tap flash, no double-tap zoom delay, no accidental text selection on controls */
    'html.native img,html.native a,html.native button,html.native [role=button]{-webkit-touch-callout:none}'+
    'html.native *{-webkit-tap-highlight-color:transparent}'+
    'html.native body{touch-action:manipulation}'+
    'html.native button,html.native .chip,html.native .btn,html.native .nav,html.native .bnav,html.native label,html.native .card h3{-webkit-user-select:none;user-select:none}';
  /* iOS only shows :active (the press-down scale on buttons/cards) when the page listens for touches */
  document.addEventListener('touchstart',function(){},{passive:true});
  document.head.appendChild(css);
  document.documentElement.classList.add('native');

  function q(s){return document.querySelector(s)}
  function isOpen(el){return el&&el.offsetParent!==null}

  /* Android back button: close whatever is on top, else go home, else minimize */
  /* leaving / coming back to the app: tell the partner's phone right away (their messages then come as notifications),
     and check that this phone's notification address is still saved */
  if(App&&App.addListener){
    App.addListener('appStateChange',function(s){
      var on=!!(s&&s.isActive);window.__hkAppActive=on;
      try{if(typeof fgPing==='function')fgPing(on)}catch(e){}
      if(on&&window.__hkPushHeal)setTimeout(window.__hkPushHeal,1500);
    });
  }
  if(App&&App.addListener){
    App.addListener('backButton',function(){
      try{
        var menu=q('.chmenu');if(menu){menu.click();return}
        var dd=q('#chdd');if(dd&&!dd.hidden){dd.hidden=true;var mb=q('#chmore');if(mb)mb.setAttribute('aria-expanded','false');return}
        var gv=q('#chsv.on,#dmv.on,#unv.on,#secv.on');if(gv){var gb=gv.querySelector('[data-chs="close"],[data-dm="close"],[data-un="close"],[data-sec="close"]');if(gb){gb.click();return}}
        var scrim=q('.scrim.on');if(scrim){document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}));return}
        if(document.body.classList.contains('chat-open')){var x=q('#chx');if(x){x.click();return}}
        var cur=q('.tabs [aria-selected="true"]');
        if(cur&&cur.dataset.t&&cur.dataset.t!=='home'&&window.__app){window.__app.goTab('home');return}
      }catch(e){}
      App.minimizeApp&&App.minimizeApp();
    });
  }

  /* Native push (FCM). Only active when the build includes Firebase config. */
  /* iOS: AppDelegate converts the APNs token to an FCM token, so both platforms register the same way. */
  if(Push&&window.__FCM&&C.getPlatform&&(C.getPlatform()==='android'||C.getPlatform()==='ios')){
    var lang=({en:'en',tr:'tr'})[document.documentElement.lang]||'ar';
    /* two addresses in push/<me>: fcm (notifications) and, in the iPhone app, voip (calls on the system call screen,
       HKCallKit.swift; venv = dev for Xcode builds, prod for App Store builds). Each save keeps the other one. */
    var fcmTok='',vTok='',vEnv='';
    /* One record per person, so the device in it is the one that gets the notifications and calls. A person who also opens
       the app on an iPad keeps them on the iPhone: the iPad (pad:1) saves its addresses only when there is no iPhone in the
       record, or that iPhone hasn't been opened for 30 days (it renews its record every 3 days). The iPhone always may. */
    var pad=C.getPlatform()==='ios'&&!/iPhone|iPod/.test(navigator.userAgent);window.__hkPad=pad;
    function mine(cur){return !!cur&&((fcmTok&&cur.fcm===fcmTok)||(vTok&&cur.voip===vTok))}
    function phoneHas(cur){return !!cur&&!cur.pad&&!!(cur.fcm||cur.voip)&&!mine(cur)&&Date.now()-(cur.t||0)<30*864e5}
    /* turning notifications off here may only erase this device's own record */
    window.__hkPushOwn=function(){var me=window.__app&&window.__app.me,s=window.__hkPushSubs;return !(pad&&s&&phoneHas(s[me]))};
    function put(db,me,cur){
      if(pad&&phoneHas(cur))return;
      /* the iPhone takes the record back from an iPad once its notifications work (fcm), not with the call address alone */
      if(!pad&&cur&&cur.pad&&!fcmTok)return;
      var k=cur&&!!cur.pad===pad?cur:null;
      var f=fcmTok||(k&&k.fcm)||'',v=vTok||(k&&k.voip)||'',ve=v?(vEnv||(k&&k.venv)||'prod'):'';
      if(!f&&!v)return;
      /* already saved (same addresses, recent): nothing to write */
      if(k&&(k.fcm||'')===f&&(k.voip||'')===v&&(k.venv||'')===ve&&k.fgq&&Date.now()-(k.t||0)<3*864e5)return;
      /* fgq: this app shows no notification while it is open (capacitor.config presentationOptions []), so the partner
         sends every notification instead of guessing whether we are in the app */
      var d={t:Date.now(),lang:lang,platform:C.getPlatform(),fgq:1};if(pad)d.pad=1;if(f)d.fcm=f;if(v){d.voip=v;d.venv=ve}
      db.doc('push/'+me).set(d).catch(function(){});
    }
    function save(){
      var t0=Date.now(),iv=setInterval(function(){
        var a=window.__app,me=a&&a.me,db=a&&a.db;
        var off=false;try{off=localStorage.getItem('hl-push-off')==='1'}catch(e){}
        /* the Xcode simulator: never save (it would take over the account's real iPhone: MainViewController __hkSim) */
        if(off||window.__hkSim){clearInterval(iv);return}
        /* wait for the saved addresses to load (a few s at most) so a save never wipes the other address */
        if(me&&db&&db.base&&(window.__hkPushSubs||Date.now()-t0>8000)){clearInterval(iv);
          /* partner blocked: no address, so nothing (notification or call) can reach this phone from them */
          try{if(window.__hkBlocked&&window.__hkBlocked())return}catch(e){}
          var cur=null;try{cur=window.__hkPushSubs&&window.__hkPushSubs[me]}catch(e){}
          /* an iPad asks the server first: the list may not be loaded yet, and it must not push the iPhone out */
          if(pad)db.doc('push/'+me).get().then(function(s){put(db,me,s.exists?s.data():null)}).catch(function(){});
          else put(db,me,cur);
        }else if(Date.now()-t0>60000)clearInterval(iv);
      },1000);
    }
    Push.addListener('registration',function(r){if(r&&r.value){fcmTok=r.value;save()}});
    /* the app's VoIP address (answers op "tok"; also sent by itself when iOS gives a new one) */
    var CK=null;try{CK=window.webkit&&window.webkit.messageHandlers&&window.webkit.messageHandlers.hkck}catch(e){}
    window.__hkVoip=function(tok,env){if(!tok)return;vTok=tok;vEnv=env==='dev'?'dev':'prod';save()};
    function askVoip(){if(CK)try{CK.postMessage({op:'tok'})}catch(e){}}
    askVoip();
    Push.addListener('pushNotificationActionPerformed',function(a){
      try{var d=(a.notification&&a.notification.data)||{},o=d.open||'chat';
        /* open it in the page that is already running (no reload: reloading while iOS brings the app back
           broke the layout); reload only if this page has no opener */
        if(window.__hkGo){window.__hkGo(o);return}
        var u=(lang==='en'?'en.html':lang==='tr'?'tr.html':'index.html')+'?open='+encodeURIComponent(o);if(window.__hkNav)window.__hkNav(u);else location.href=u;}catch(e){}
    });
    window.__nativePush=function(){
      return Push.checkPermissions().then(function(p){
        if(p.receive==='granted')return p;return Push.requestPermissions();
      }).then(function(p){if(p.receive==='granted'){Push.register();return true}return false});
    };
    // register silently if already allowed
    Push.checkPermissions().then(function(p){if(p.receive==='granted'){window.__NATPUSH=true;Push.register()}});
    /* the address can be erased (a refused notification deletes it on the partner's side): ask iOS/Android for it
       again, which saves it back (at most once every 20 s) */
    var healT=0;
    window.__hkPushHeal=function(force){
      var off=false;try{off=localStorage.getItem('hl-push-off')==='1'}catch(e){}
      if(off||(!force&&Date.now()-healT<20000))return;healT=Date.now();
      askVoip();
      Push.checkPermissions().then(function(p){if(p.receive==='granted'){window.__NATPUSH=true;Push.register()}}).catch(function(){});
    };
  }
})();
