/* نص الإشعار بلغة الشريك المستقبِل (fem: المرسل أنثى، ofem: المستقبِل أنثى) */
window.__pushText=(kind,en,nm,fem,ofem)=>{
 if(en==='tr'){
  if(kind==='kiss')return ['💋 '+nm,nm+' sana kocaman bir öpücük gönderdi 😘'];
  if(!kind)return null;
  if(kind.chat){const m=kind.chat;const b=m.stk?'🌟 Çıkartma':m.aud?'🎤 Sesli mesaj':m.afile?'🎵 '+String(m.aname||'Ses dosyası').slice(0,80):m.dfile?'📄 '+String(m.dname||'Belge').slice(0,80):m.loc?'📍 Konum':m.live?'📡 Canlı konum':m.vid?(m.text?'🎥 '+m.text:'🎥 Video'):m.img?(m.text?'📷 '+m.text:'📷 Fotoğraf'):String(m.text||'').slice(0,160);return ['💬 '+nm,b]}
  if(kind.game){const G={wyr:'Hangisini seçerdin',draw:'Hadi çizelim 🎨',touch:'Uzaktan dokunuş 🤍',tod:'Doğruluk mu cesaret mi 🎲',ludo:'Ludo 🎲',love:'Romantik zar 💞',chess:'Satranç',dama:'Dama',uno:'Son Kart 🃏',wheel:'Sıra kimde? 🎡'}[kind.game]||'bir oyun';return ['🎮 '+nm,nm+' «'+G+'» oyununu açtı, gel birlikte oynayalım']}
  if(kind.points!==undefined){const p=kind.points,k=Math.abs(p);return [(p>0?'⭐ ':'🔻 ')+nm,nm+(p>0?' sana '+k+' puan verdi':' senden '+k+' puan aldı')+' · '+(kind.reason||'')]}
  if(kind.note){const th=kind.note==='thanks',t=String(kind.text||'').slice(0,120);return [(th?'💐 ':'📝 ')+nm,nm+(th?' sana teşekkür etti: ':' sana bir not yazdı: ')+t]}
  if(kind.call){const v=!!kind.video;return [(v?'📹 ':'📞 ')+nm,nm+(v?' seni görüntülü arıyor, cevaplamak için dokun':' seni arıyor, cevaplamak için dokun')]}
  if(kind.plike){const r=kind.reason?' · '+kind.reason:'';return ['❤️ '+nm,nm+' verdiğin puanları beğendi'+r]}
  if(kind.secret)return ['🔒 '+nm,'Yeni gizli mesaj'];
  if(kind.bg){const b=kind.bg,e=kind.ev,I={chess:'♟️ ',dama:'⚫⚪ ',uno:'🃏 ',ludo:'🎲 '}[b]||'🎮 ',N={chess:'satranç',dama:'dama',uno:'UNO',ludo:'Ludo'}[b]||'';
   const t=e==='won'?(b==='uno'?nm+' UNO elini kazandı! 😏':nm+(b==='chess'?' seni şah matla yendi! 😏':b==='ludo'?' seni Ludo’da yendi! 😏':' seni damada yendi! 😏')):e==='draw'?'Oyun berabere bitti 🤝':e==='resign'?nm+' '+N+' oyununda pes etti, kazandın! 🏆':e==='caught'?nm+' seni yakaladı! UNO demeyi unuttun, +2':e==='d2'||e==='d4'?nm+' sana '+(e==='d2'?'+2':'+4')+' çektirdi 😈':e==='played'?nm+' oynadı':b==='chess'&&kind.san?nm+' '+kind.san+' oynadı — sıra sende':kind.caps?nm+' '+kind.caps+' taş aldı — sıra sende':'Sıra sende';
   return [(e==='caught'?'🙊 ':I)+nm,t]}
  if(kind.missed)return ['📞 '+nm,'Cevapsız arama'];
  if(kind.morn){const k=kind.morn;return k==='cup'?['☕ '+nm,'Bugünkü fincanınız dolu: '+(kind.a||'')+' + '+(kind.b||'')]:['🌅 '+nm,k==='half'?nm+' güneşin yarısını doğurdu, diğer yarısı sende':k==='box'?'Güneşiniz doğdu, seni bir sürpriz bekliyor 🎁':'Bugün güneşiniz birlikte doğdu ☀️']}
  if(kind.wheel)return ['🎡 '+nm,nm+' çarkı çevirdi: '+(kind.you?'sıra sende 😄':'sıra onda')+(kind.q?' · '+String(kind.q).slice(0,60):'')];
  return null}
 if(kind==='kiss')return en?['💋 '+nm,nm+' sent you a big kiss 😘']:['💋 '+nm,(fem?'أرسلت':'أرسل')+' لك قبلة قوية 😘'];
 if(!kind)return null;
 if(kind.chat){const m=kind.chat;
  const b=m.stk?(en?'🌟 Sticker':'🌟 ملصق'):m.aud?(en?'🎤 Voice message':'🎤 رسالة صوتية'):m.afile?'🎵 '+String(m.aname||(en?'Audio file':'ملف صوتي')).slice(0,80):m.dfile?'📄 '+String(m.dname||(en?'Document':'مستند')).slice(0,80):m.loc?(en?'📍 Location':'📍 موقع'):m.live?(en?'📡 Live location':'📡 موقع مباشر'):m.vid?(m.text?'🎥 '+m.text:(en?'🎥 Video':'🎥 فيديو')):m.img?(m.text?'📷 '+m.text:(en?'📷 Photo':'📷 صورة')):String(m.text||'').slice(0,160);
  return ['💬 '+nm,b]}
 if(kind.game){const G={wyr:['ماذا تفضّل؟','Would you rather'],draw:['نرسم معًا 🎨','Let us draw 🎨'],touch:['لمسة عن بُعد 🤍','Remote touch 🤍'],tod:['صراحة أم جرأة 🎲','Truth or dare 🎲'],ludo:['لودو 🎲','Ludo 🎲'],love:['النرد الرومانسي 💞','Romantic dice 💞'],chess:['الشطرنج','Chess'],dama:['الداما','Checkers'],uno:['ورقة أخيرة 🃏','Last Card 🃏'],wheel:['دور مَن؟ 🎡','Whose turn? 🎡']}[kind.game]||['لعبة','a game'];
  return en?['🎮 '+nm,nm+' opened «'+G[1]+'», come play together']:['🎮 '+nm,(fem?'دخلت':'دخل')+' إلى لعبة «'+G[0]+'»، '+(ofem?'تعالي والعبي':'تعال والعب')+' '+(fem?'معها':'معه')]}
 if(kind.points!==undefined){const p=kind.points,k=Math.abs(p);
  if(en)return [(p>0?'⭐ ':'🔻 ')+nm,nm+(p>0?' gave you ':' took ')+k+(k===1?' point':' points')+(p>0?'':' from you')+' · '+(kind.reason||'')];
  const u=k===1?'نقطة':k===2?'نقطتين':k+' نقاط';
  return [(p>0?'⭐ ':'🔻 ')+nm,(p>0?(fem?'أعطتك ':'أعطاك ')+u:(fem?'خصمت منك ':'خصم منك ')+u)+' · '+(kind.reason||'')]}
 if(kind.note){const th=kind.note==='thanks',t=String(kind.text||'').slice(0,120);
  if(en)return [(th?'💐 ':'📝 ')+nm,(th?nm+' sent you a thank-you: ':nm+' wrote you a note: ')+t];
  return [(th?'💐 ':'📝 ')+nm,(th?(fem?'أرسلت لك شكرًا: ':'أرسل لك شكرًا: '):(fem?'كتبت لك ملاحظة: ':'كتب لك ملاحظة: '))+t]}
 if(kind.call){const v=!!kind.video,ic=v?'📹 ':'📞 ';return en?[ic+nm,nm+(v?' is video calling you, tap to answer':' is calling you, tap to answer')]:[ic+nm,(v?'مكالمة فيديو · ':'')+(fem?'تتصل':'يتصل')+' بك، '+(ofem?'اضغطي':'اضغط')+' للرد']}
 if(kind.plike){const r=kind.reason?' · '+kind.reason:'';return en?['❤️ '+nm,nm+' loved the points you gave'+r]:['❤️ '+nm,(fem?'أعجبتها':'أعجبته')+' النقاط التي منحتها'+r]}
 if(kind.secret)return en?['🔒 '+nm,'New secret message']:['🔒 '+nm,'رسالة سرية جديدة'];
 if(kind.bg){const b=kind.bg,e=kind.ev,I={chess:'♟️ ',dama:'⚫⚪ ',uno:'🃏 ',ludo:'🎲 '}[b]||'🎮 ',ti=(e==='caught'?'🙊 ':I)+nm;
  if(en){const t=e==='won'?(b==='uno'?nm+' won the UNO round! 😏':nm+(b==='chess'?' beat you by checkmate! 😏':b==='ludo'?' beat you at Ludo! 😏':' beat you at Dama! 😏')):e==='draw'?'The game ended in a draw 🤝':e==='resign'?nm+' resigned, you win! 🏆':e==='caught'?nm+' caught you! You forgot to say UNO, +2':e==='d2'||e==='d4'?nm+' made you draw '+(e==='d2'?'+2':'+4')+' 😈':e==='played'?nm+' played':b==='chess'&&kind.san?nm+' played '+kind.san+' — your turn':kind.caps?nm+' captured '+kind.caps+(kind.caps>1?' pieces':' piece')+' — your turn':'Your turn';return [ti,t]}
  const F=(f,m)=>fem?f:m,k=kind.caps,t=e==='won'?(b==='uno'?F('فازت','فاز')+' بجولة أونو! 😏':F('فازت','فاز')+(b==='chess'?' عليك بكش مات! 😏':b==='ludo'?' عليك في لودو! 😏':' عليك في الداما! 😏')):e==='draw'?'انتهت اللعبة بالتعادل 🤝':e==='resign'?F('استسلمت','استسلم')+(b==='dama'?' في الداما':b==='ludo'?' في لودو':'')+'، لقد فزت! 🏆':e==='caught'?F('أمسكت','أمسك')+' بك! نسيت أن تقول أونو، +2':e==='d2'||e==='d4'?F('جعلتك','جعلك')+' تسحب '+(e==='d2'?'+2':'+4')+' 😈':e==='played'?F('لعبت','لعب'):b==='chess'&&kind.san?F('لعبت ','لعب ')+kind.san+' — حان دورك':k?F('أكلت ','أكل ')+(k===1?'حجرًا':k===2?'حجرين':k+(k<=10?' أحجار':' حجرًا'))+' — حان دورك':'حان دورك';
  return [ti,t]}
 if(kind.morn){const k=kind.morn;if(k==='cup')return ['☕ '+nm,(en?'Your cup for today is full: ':'فنجانكما اليوم كامل: ')+(kind.a||'')+' + '+(kind.b||'')];
  return ['🌅 '+nm,k==='half'?(en?nm+' raised half of the sun, the other half is yours':(fem?'أشرق نصف الشمس بلمستها':'أشرق نصف الشمس بلمسته')+'، والنصف الآخر لك'):k==='box'?(en?'Your sunrise is complete, and a surprise is waiting for you 🎁':'اكتمل شروقكما، وهناك مفاجأة بانتظارك 🎁'):(en?'Your sun rose together today ☀️':'اكتمل شروقكما اليوم ☀️')]}
 if(kind.missed)return en?['📞 '+nm,'Missed call']:['📞 '+nm,'مكالمة فائتة'];
 if(kind.wheel){const q=kind.q?' · '+String(kind.q).slice(0,60):'';return en?['🎡 '+nm,nm+' spun the wheel: '+(kind.you?'it’s your turn 😄':'it’s '+(fem?'her':'his')+' turn')+q]:['🎡 '+nm,(fem?'أدارت':'أدار')+' عجلة الدور: '+(kind.you?'الدور عليك 😄':(fem?'الدور عليها':'الدور عليه'))+q]}
 return null};
