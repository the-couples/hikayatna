/* Hikayatna native bridge (Android/iOS shell only; not used on the web build) */
(function(){
  var C=window.Capacitor;if(!C||!C.isNativePlatform||!C.isNativePlatform())return;
  var P=C.Plugins||{},App=P.App,Push=P.PushNotifications;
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
    function save(tok){
      var t0=Date.now(),iv=setInterval(function(){
        var a=window.__app,me=a&&a.me,db=a&&a.db;
        var off=false;try{off=localStorage.getItem('hl-push-off')==='1'}catch(e){}
        if(off){clearInterval(iv);return}
        if(me&&db&&db.base){clearInterval(iv);
          /* already saved (same address, recent): nothing to write */
          try{var cur=window.__hkPushSubs&&window.__hkPushSubs[me];if(cur&&cur.fcm===tok&&Date.now()-(cur.t||0)<3*864e5)return}catch(e){}
          db.doc('push/'+me).set({fcm:tok,t:Date.now(),lang:lang,platform:C.getPlatform()}).catch(function(){});
        }else if(Date.now()-t0>60000)clearInterval(iv);
      },1000);
    }
    Push.addListener('registration',function(r){if(r&&r.value)save(r.value)});
    Push.addListener('pushNotificationActionPerformed',function(a){
      try{var d=(a.notification&&a.notification.data)||{},o=d.open||'chat';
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
    window.__hkPushHeal=function(){
      var off=false;try{off=localStorage.getItem('hl-push-off')==='1'}catch(e){}
      if(off||Date.now()-healT<20000)return;healT=Date.now();
      Push.checkPermissions().then(function(p){if(p.receive==='granted'){window.__NATPUSH=true;Push.register()}}).catch(function(){});
    };
  }
})();
