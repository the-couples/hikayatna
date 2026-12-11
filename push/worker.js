// حكايتنا — خادم إرسال الإشعارات (Cloudflare Worker)
// يستقبل طلبًا من التطبيق مع رمز Firebase للمستخدم، ويرسل إشعار Web Push لاشتراكات الشريك.
// ربط Workers AI باسم AI (لتحويل الصوت إلى نص عبر /stt)
// الأسرار المطلوبة (Settings → Variables and Secrets):
//   VAPID_PUBLIC  : المفتاح العام (base64url)
//   VAPID_PRIVATE : المفتاح الخاص (base64url)
//   VAPID_SUBJECT : mailto:you@example.com
//   FIREBASE_PROJECT : hikayatna-app
//   FCM_SA        : مفتاح حساب الخدمة (JSON) لإرسال إشعارات تطبيق الأندرويد عبر FCM
// ربط R2 باسم VID (Bindings → R2 bucket) لتمرير الفيديو والملفات الصوتية وصور الألبوم بين هاتفي الزوجين عبر /vid
// الخادم «ساعي بريد» فقط: الرفع من التطبيق الجديد يكون بـ /vid?tmp=1 (مفتاح يبدأ بـ t)، وهاتف المستلم يحفظ الملف
// عنده ثم يطلب حذفه عبر /vid/done. قاعدة R2 Lifecycle: احذف ما يبدأ بـ t بعد 30 يومًا (للملفات التي لم تُستلم).

const ORIGINS = ['https://the-couples.github.io', 'capacitor://localhost', 'http://localhost', 'https://localhost'];
const te = new TextEncoder();

const b64u = {
  enc(buf) { let s = ''; const b = new Uint8Array(buf); for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); },
  dec(str) { str = str.replace(/-/g, '+').replace(/_/g, '/'); while (str.length % 4) str += '='; const s = atob(str); const b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); return b; },
};
const concat = (...a) => { const n = a.reduce((s, x) => s + x.length, 0); const o = new Uint8Array(n); let p = 0; for (const x of a) { o.set(x, p); p += x.length; } return o; };

function cors(req) {
  const o = req.headers.get('Origin') || '';
  const ok = ORIGINS.includes(o);
  return { 'Access-Control-Allow-Origin': ok ? o : ORIGINS[0], 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type, Authorization, Range', 'Access-Control-Expose-Headers': 'Content-Length, Content-Range, Accept-Ranges', 'Vary': 'Origin' };
}
const json = (req, body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...cors(req) } });

/* ---------- التحقق من رمز Firebase ---------- */
let JWKS = null, JWKS_T = 0;
async function verifyFirebase(token, project) {
  const [h, p, s] = String(token || '').split('.');
  if (!s) throw new Error('bad token');
  const head = JSON.parse(new TextDecoder().decode(b64u.dec(h)));
  const pl = JSON.parse(new TextDecoder().decode(b64u.dec(p)));
  const now = Math.floor(Date.now() / 1000);
  if (pl.aud !== project || pl.iss !== 'https://securetoken.google.com/' + project || !pl.sub || pl.exp < now || pl.iat > now + 300) throw new Error('claims');
  if (!JWKS || Date.now() - JWKS_T > 3600e3) {
    const r = await fetch('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com');
    JWKS = (await r.json()).keys; JWKS_T = Date.now();
  }
  const jwk = JWKS.find(k => k.kid === head.kid);
  if (!jwk) throw new Error('kid');
  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, b64u.dec(s), te.encode(h + '.' + p));
  if (!ok) throw new Error('sig');
  return pl.sub;
}

/* ---------- VAPID ---------- */
async function vapidAuth(endpoint, env) {
  const aud = new URL(endpoint).origin;
  const pub = b64u.dec(env.VAPID_PUBLIC);
  const jwk = { kty: 'EC', crv: 'P-256', x: b64u.enc(pub.slice(1, 33)), y: b64u.enc(pub.slice(33, 65)), d: env.VAPID_PRIVATE, ext: true };
  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const h = b64u.enc(te.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const p = b64u.enc(te.encode(JSON.stringify({ aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: env.VAPID_SUBJECT || 'mailto:admin@example.com' })));
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, te.encode(h + '.' + p));
  return 'vapid t=' + h + '.' + p + '.' + b64u.enc(sig) + ', k=' + env.VAPID_PUBLIC;
}

/* ---------- تشفير الرسالة (RFC 8291 / aes128gcm) ---------- */
async function hkdf(salt, ikm, info, len) {
  const k = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, k, len * 8));
}
async function encrypt(sub, payload) {
  const uaPub = b64u.dec(sub.keys.p256dh), auth = b64u.dec(sub.keys.auth);
  const local = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const asPub = new Uint8Array(await crypto.subtle.exportKey('raw', local.publicKey));
  const uaKey = await crypto.subtle.importKey('raw', uaPub, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: uaKey }, local.privateKey, 256));
  const ikm = await hkdf(auth, shared, concat(te.encode('WebPush: info\0'), uaPub, asPub), 32);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(salt, ikm, te.encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(salt, ikm, te.encode('Content-Encoding: nonce\0'), 12);
  const plain = concat(te.encode(payload), new Uint8Array([2]));
  const k = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, k, plain));
  const rs = new Uint8Array([0, 0, 16, 0]);
  return concat(salt, rs, new Uint8Array([asPub.length]), asPub, ct);
}
async function sendPush(sub, payload, env) {
  const body = await encrypt(sub, payload);
  const r = await fetch(sub.endpoint, {
    method: 'POST',
    headers: { 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', 'TTL': '86400', 'Urgency': 'high', 'Authorization': await vapidAuth(sub.endpoint, env) },
    body,
  });
  return r.status;
}


/* ---------- تحويل الصوت إلى نص ---------- */
function b64(bytes){let s='';for(let i=0;i<bytes.length;i+=0x8000)s+=String.fromCharCode.apply(null,bytes.subarray(i,i+0x8000));return btoa(s)}
async function stt(req,env){
  const buf=new Uint8Array(await req.arrayBuffer());
  if(buf.length<1000)return json(req,{text:''});
  if(buf.length>4e6)return json(req,{error:'too long'},413);
  if(!env.AI)return json(req,{error:'ai not bound'},500);
  try{const out=await env.AI.run('@cf/openai/whisper-large-v3-turbo',{audio:b64(buf)});return json(req,{text:String((out&&out.text)||'').trim()})}
  catch(e){return json(req,{error:String((e&&e.message)||e).slice(0,200)},500)}
}


/* ---------- FCM (تطبيق الأندرويد) ---------- */
let FCM_TOK = null, FCM_EXP = 0;
const saOf = env => { const r = String(env.FCM_SA || '').trim(); return JSON.parse(r.startsWith('{') ? r : new TextDecoder().decode(Uint8Array.from(atob(r), c => c.charCodeAt(0)))); };
async function fcmToken(env) {
  if (FCM_TOK && Date.now() < FCM_EXP - 60e3) return FCM_TOK;
  const sa = saOf(env);
  const pem = sa.private_key.replace(/-----[^-]+-----/g, '').replace(/\s+/g, '');
  const der = Uint8Array.from(atob(pem), c => c.charCodeAt(0));
  const key = await crypto.subtle.importKey('pkcs8', der, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  const now = Math.floor(Date.now() / 1000);
  const h = b64u.enc(te.encode(JSON.stringify({ alg: 'RS256', typ: 'JWT' })));
  const c = b64u.enc(te.encode(JSON.stringify({ iss: sa.client_email, scope: 'https://www.googleapis.com/auth/firebase.messaging', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 })));
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, te.encode(h + '.' + c));
  const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer&assertion=' + h + '.' + c + '.' + b64u.enc(sig) });
  const j = await r.json(); if (!j.access_token) throw new Error('fcm auth');
  FCM_TOK = j.access_token; FCM_EXP = Date.now() + (j.expires_in || 3600) * 1000; return FCM_TOK;
}
async function sendFcm(token, msg, open, env) {
  const sa = saOf(env);
  const r = await fetch('https://fcm.googleapis.com/v1/projects/' + sa.project_id + '/messages:send', {
    method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + await fcmToken(env) },
    body: JSON.stringify({ message: { token, notification: { title: msg.title, body: msg.body }, data: { open: String(open || 'chat') },
      android: { priority: 'high', notification: { tag: msg.tag, sound: 'default' } },
      // calls ring on iPhone for ~30 s with the app's own ringtone (ring.caf in the app bundle), even through Focus
      apns: { headers: Object.assign({ 'apns-priority': '10' }, msg.tag ? { 'apns-collapse-id': String(msg.tag).slice(0, 64) } : {}), payload: { aps: open === 'call' ? { sound: 'ring.caf', 'interruption-level': 'time-sensitive' } : { sound: 'default' } } } } }) });
  // FCM's answer goes back to the phone that sent it (logged there), so a missing notification can be traced
  let err = '';
  if (r.status !== 200) { try { const j = await r.json(); const e = j && j.error || {}; err = String(((e.details || []).find(d => d.errorCode) || {}).errorCode || e.status || '') + ' ' + String(e.message || '').slice(0, 80); } catch (e) { } }
  return { st: r.status, err };
}


/* ---------- فيديو وملفات صوتية في المحادثة (R2) ---------- */
const VID_MAX = 26e6;
async function vidGet(req, env, id) {
  if (!env.VID || !/^t?[a-f0-9-]{36}$/.test(id)) return new Response('not found', { status: 404, headers: cors(req) });
  const rg = req.headers.get('Range');
  const obj = await env.VID.get(id, rg ? { range: req.headers } : undefined);
  if (!obj) return new Response('not found', { status: 404, headers: cors(req) });
  const h = new Headers(cors(req));
  obj.writeHttpMetadata(h);
  h.set('Accept-Ranges', 'bytes'); h.set('Cache-Control', 'private, max-age=31536000, immutable'); h.set('ETag', obj.httpEtag);
  if (rg && obj.range) {
    const off = obj.range.offset || 0, len = obj.range.length != null ? obj.range.length : obj.size - off;
    h.set('Content-Range', 'bytes ' + off + '-' + (off + len - 1) + '/' + obj.size); h.set('Content-Length', String(len));
    return new Response(obj.body, { status: 206, headers: h });
  }
  h.set('Content-Length', String(obj.size));
  return new Response(obj.body, { status: 200, headers: h });
}
async function vidPut(req, env, uid, tmp) {
  if (!env.VID) return json(req, { error: 'no storage' }, 503);
  const ct = (req.headers.get('Content-Type') || '').toLowerCase();
  if (!/^(video|audio|image)\/[a-z0-9.+-]+$/.test(ct)) return json(req, { error: 'type' }, 415);
  const n = +(req.headers.get('Content-Length') || 0);
  if (n > VID_MAX) return json(req, { error: 'size' }, 413);
  const buf = await req.arrayBuffer();
  if (!buf.byteLength) return json(req, { error: 'empty' }, 400);
  if (buf.byteLength > VID_MAX) return json(req, { error: 'size' }, 413);
  const id = (tmp ? 't' : '') + crypto.randomUUID();
  await env.VID.put(id, buf, { httpMetadata: { contentType: ct }, customMetadata: { uid, t: String(Date.now()) } });
  return json(req, { id });
}
/* هاتف المستلم حفظ الملف عنده: احذفه من الخادم (المرسل نفسه لا يستطيع، وفقط الملفات المؤقتة) */
async function vidDone(req, env, uid) {
  if (!env.VID) return json(req, { error: 'no storage' }, 503);
  let d; try { d = await req.json(); } catch (e) { return json(req, { error: 'bad json' }, 400); }
  const id = String(d && d.id || '');
  if (!/^t[a-f0-9-]{36}$/.test(id)) return json(req, { error: 'id' }, 400);
  const h = await env.VID.head(id);
  if (!h) return json(req, { ok: true, gone: true });
  if ((h.customMetadata || {}).uid === uid) return json(req, { error: 'own' }, 403);
  await env.VID.delete(id);
  return json(req, { ok: true });
}

/* ---------- حدّ بسيط لمنع الإساءة ---------- */
const hits = new Map();
function limited(uid) { const now = Date.now(); const a = (hits.get(uid) || []).filter(t => now - t < 60e3); a.push(now); hits.set(uid, a); return a.length > 40; }

export default {
  async fetch(req, env) {
    if (req.method === 'OPTIONS') return new Response(null, { headers: cors(req) });
    const url = new URL(req.url);
    if (req.method === 'GET' && url.pathname.startsWith('/vid/')) return vidGet(req, env, decodeURIComponent(url.pathname.slice(5)));
    if (req.method === 'GET') return json(req, { ok: true, service: 'hikayatna-push', vapid: env.VAPID_PUBLIC || null, vid: !!env.VID });
    if (req.method !== 'POST' || (url.pathname !== '/notify' && url.pathname !== '/stt' && url.pathname !== '/vid' && url.pathname !== '/vid/done')) return json(req, { error: 'not found' }, 404);
    let uid;
    try { uid = await verifyFirebase((req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, ''), env.FIREBASE_PROJECT || 'hikayatna-app'); }
    catch (e) { return json(req, { error: 'unauthorized' }, 401); }
    if (limited(uid)) return json(req, { error: 'slow down' }, 429);
    if (url.pathname === '/stt') return stt(req, env);
    if (url.pathname === '/vid/done') return vidDone(req, env, uid);
    if (url.pathname === '/vid') return vidPut(req, env, uid, url.searchParams.get('tmp') === '1');
    let d; try { d = await req.json(); } catch (e) { return json(req, { error: 'bad json' }, 400); }
    const subs = Array.isArray(d.subs) ? d.subs.slice(0, 6) : [];
    const msg = { title: String(d.title || '').slice(0, 80), body: String(d.body || '').slice(0, 200), tag: String(d.tag || 'hk').slice(0, 30), url: String(d.url || './').slice(0, 200) };
    const payload = JSON.stringify(msg);
    const gone = [], res = [];
    await Promise.all(subs.map(async s => {
      try {
        if (!s || !s.endpoint || !s.keys || !/^https:\/\//.test(s.endpoint)) return;
        const st = await sendPush(s, payload, env);
        res.push('web ' + st);
        if (st === 404 || st === 410) gone.push(s.endpoint);
      } catch (e) { res.push('web error ' + String(e && e.message || e).slice(0, 60)); }
    }));
    const fcm = Array.isArray(d.fcm) ? d.fcm.slice(0, 6) : [];
    if (fcm.length && !env.FCM_SA) res.push('fcm: no FCM_SA');
    if (fcm.length && env.FCM_SA) await Promise.all(fcm.map(async t => {
      try {
        if (typeof t !== 'string' || t.length > 400) return;
        const r = await sendFcm(t, msg, d.open, env);
        res.push('fcm ' + r.st + (r.err ? ' ' + r.err : ''));
        // only a dead address is removed (404 UNREGISTERED, or 400 saying the token itself is invalid), never on other errors
        if (r.st === 404 || (r.st === 400 && /registration token|INVALID_ARGUMENT.*token/i.test(r.err))) gone.push(t);
      } catch (e) { res.push('fcm error ' + String(e && e.message || e).slice(0, 60)); }
    }));
    return json(req, { ok: true, sent: subs.length + fcm.length - gone.length, gone, res });
  },
};
