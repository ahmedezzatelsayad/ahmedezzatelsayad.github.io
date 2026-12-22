/**
 * وصلها — API worker (أوردرات + لوحة تحكم + صلاحيات + تتبع server-side)
 * نفس الـworker اللي فيه المزامنة ممكن يشيل ده كمان؛ الملف ده مستقل عشان تقدر تنشره لوحده.
 *
 * Routes
 *   POST /api/order                  إنشاء أوردر (عام — مش محتاج حساب)
 *   GET  /api/order/:code            حالة أوردر (برقم الطلب + آخر ٤ من الجوال)
 *   POST /api/auth/login             دخول الفريق (email + password)
 *   POST /api/auth/logout
 *   GET  /api/auth/me
 *   GET  /api/admin/orders           قائمة الأوردرات (فلاتر: status, q, from, to)
 *   PATCH/api/admin/orders/:id       تغيير حالة/ملاحظة
 *   GET  /api/admin/stats            أرقام سريعة
 *   GET  /api/admin/users            قائمة المستخدمين
 *   POST /api/admin/users            إنشاء مستخدم فريق
 *   PATCH/api/admin/users/:id        تغيير دور/إيقاف
 *   GET  /api/admin/audit            سجل التغييرات
 *   GET  /api/admin/settings         إعدادات التتبع
 *   PUT  /api/admin/settings         تحديث إعدادات التتبع
 *   POST /api/account/otp/request    كود تحقق للعميل على الجوال
 *   POST /api/account/otp/verify     تحقق + جلسة عميل ٣٠ يوم
 *   POST /api/track                  استقبال حدث من المتجر وإرساله server-side
 *
 * الأدوار: owner (كل حاجة) · manager (أوردرات + إعدادات + تقارير) · orders (أوردرات) · viewer (قراءة)
 * كل كتابة على أوردر/إعداد/مستخدم بتتسجل في audit_log.
 */

const CORS_ORIGINS = [
  'https://ahmedezzatelsayad.github.io',
  'http://localhost:8080'
];
const SESSION_DAYS_STAFF = 7;
const SESSION_DAYS_CUSTOMER = 30;
const ROLE_RANK = { viewer: 1, orders: 2, manager: 3, owner: 4 };


/* ---------- تتبع الشيبمنت للعميل: WSH-xxxxxx -> حالة KSA Drop بالعربي ---------- */
var TRACK_AR = {
  processed: 'تم استلام الطلب من المتجر',
  in_transit: 'في الشحن',
  shipping: 'في الشحن',
  out_for_delivery: 'مع المندوب',
  delivered: 'تم التسليم',
  returning: 'مرتجع — بنتواصل معك',
  returned: 'مرتجع — بنتواصل معك',
  cancelled: 'ملغي',
  pending: 'قيد المتابعة'
};
var STATION_AR = [
  ['Riyadh Collection Station', 'مركز تجميع الرياض'],
  ['Riyadh Return Center', 'مركز مرتجعات الرياض'],
  ['Riyadh Distribution Center', 'مركز توزيع الرياض'],
  ['Collection Station', 'مركز التجميع'],
  ['Distribution Center', 'مركز التوزيع'],
  ['Return Center', 'مركز المرتجعات'],
  ['Out for delivery', 'خرج مع المندوب'],
  ['Delivered', 'تم التسليم'],
  ['Shipment received', 'تم استلام الشيبمنت'],
  ['Shipment returned to origin', 'تم إرجاع الشيبمنت للمصدر'],
  ['Shipment returned to', 'تم إرجاع الشيبمنت إلى'],
  ['Order Closed', 'تم إغلاق الطلب'],
  ['Back To DS', 'رجع لمحطة التوزيع'],
  ['Not scheduled successfully', 'تعذر الجدولة'],
  ['Uncontactable', 'تعذر التواصل مع العميل']
];
function trStation(txt) {
  var out = String(txt || '');
  for (var i = 0; i < STATION_AR.length; i++) {
    out = out.split(STATION_AR[i][0]).join(STATION_AR[i][1]);
  }
  return out;
}
async function trackLookup(request, env, url) {
  var code = (url.searchParams.get('code') || '').trim().toUpperCase();
  if (!code) return json({ error: 'أدخل رقم الطلب' }, 400);
  var row = null;
  try {
    row = await env.DB.prepare('SELECT * FROM orders WHERE UPPER(id) = ?').bind(code).first();
  } catch (e) { row = null; }
  if (!row) return json({ error: 'ما لقينا طلب بهذا الرقم' }, 404);
  var ksaId = row.ksa_order_id || row.ksa_order_number || '';
  if (!ksaId) {
    return json({ code: code, status: 'pending', status_ar: 'قيد المتابعة',
      note: 'طلبك مسجل عندنا وبيتجهز للشحن.', updates: [] });
  }
  var data = null;
  try {
    var r = await fetch('https://portal.ksadrop.com/api/track/' + encodeURIComponent(ksaId), { cf: { cacheTtl: 300 } });
    if (r.ok) data = await r.json();
  } catch (e) { data = null; }
  if (!data) return json({ code: code, status: 'pending', status_ar: 'قيد المتابعة',
    note: 'بنحدّث حالة الشحنة، جرّب بعد شوي.', updates: [] });
  var hist = (data.tracking_history || []).slice(0, 3).map(function (h) {
    return { text: trStation(h.description), place: trStation(h.location), at: h.timestamp };
  });
  return json({
    code: code,
    status: data.status || 'pending',
    status_ar: TRACK_AR[data.status] || 'قيد المتابعة',
    courier_ar: (String(data.courier || '').toLowerCase().indexOf('imile') > -1) ? 'iMile' : 'J&T Express',
    shipped_at: data.shipped_at || null,
    delivered_at: data.delivered_at || null,
    eta: data.delivered_at ? null : 'خلال ٢–٥ أيام عمل',
    updates: hist
  }, 200);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = request.headers.get('origin') || '';
    const cors = corsHeaders(origin);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    try {
      const res = await route(request, env, url);
      const out = new Response(res.body, res);
      Object.entries(cors).forEach(([k, v]) => out.headers.set(k, v));
      return out;
    } catch (err) {
      const status = err.status || 500;
      return json({ error: err.message || 'server error' }, status, cors);
    }
  }
};

function corsHeaders(origin) {
  const allow = CORS_ORIGINS.includes(origin) ? origin : CORS_ORIGINS[0];
  return {
    'access-control-allow-origin': allow,
    'access-control-allow-headers': 'content-type, authorization, x-store-session',
    'access-control-allow-methods': 'GET, POST, PATCH, PUT, OPTIONS',
    'access-control-allow-credentials': 'true',
    'vary': 'origin'
  };
}

function json(obj, status = 200, extra = {}) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', ...extra }
  });
}

function bad(msg, status = 400) {
  const e = new Error(msg);
  e.status = status;
  return e;
}

async function readJson(request) {
  try { return await request.json(); } catch (e) { throw bad('invalid json'); }
}

/* ---------------- crypto helpers ---------------- */
const enc = new TextEncoder();

function b64(bytes) {
  let s = '';
  bytes.forEach((b) => { s += String.fromCharCode(b); });
  return btoa(s);
}

function hex(buf) {
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function sha256(text) {
  return hex(await crypto.subtle.digest('SHA-256', enc.encode(text)));
}

async function pbkdf2(password, saltB64, iterations = 100000) {
  const salt = Uint8Array.from(atob(saltB64), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' }, key, 256);
  return b64(new Uint8Array(bits));
}

async function hashPassword(password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const saltB64 = b64(salt);
  const hash = await pbkdf2(password, saltB64);
  return `pbkdf2$sha256$100000$${saltB64}$${hash}`;
}

async function verifyPassword(password, stored) {
  const parts = String(stored || '').split('$');
  if (parts.length !== 5) return false;
  const [, , iter, saltB64, hash] = parts;
  const got = await pbkdf2(password, saltB64, Number(iter) || 100000);
  return timingSafeEqual(got, hash);
}

function timingSafeEqual(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function newToken() {
  return b64(crypto.getRandomValues(new Uint8Array(32))).replace(/[+/=]/g, '').slice(0, 40);
}

function orderCode() {
  const n = crypto.getRandomValues(new Uint32Array(1))[0] % 900000 + 100000;
  return 'WSH-' + n;
}

function isoIn(days) {
  return new Date(Date.now() + days * 86400000).toISOString();
}

/* ---------------- sessions ---------------- */
function bearer(request) {
  const h = request.headers.get('authorization') || '';
  if (h.startsWith('Bearer ')) return h.slice(7).trim();
  return request.headers.get('x-store-session') || '';
}

async function currentSession(request, env, kinds = ['staff']) {
  const raw = bearer(request);
  if (!raw) return null;
  const tokenHash = await sha256(raw);
  const row = await env.DB.prepare(
    `SELECT s.token, s.kind, s.expires_at, a.id, a.name, a.email, a.phone, a.role, a.status, a.kind AS account_kind
       FROM sessions s JOIN accounts a ON a.id = s.account_id
      WHERE s.token = ?`).bind(tokenHash).first();
  if (!row) return null;
  if (row.status !== 'active') return null;
  if (new Date(row.expires_at).getTime() < Date.now()) {
    await env.DB.prepare('DELETE FROM sessions WHERE token = ?').bind(tokenHash).run();
    return null;
  }
  if (!kinds.includes(row.kind)) return null;
  return row;
}

async function requireRole(request, env, minRole) {
  const s = await currentSession(request, env, ['staff']);
  if (!s) throw bad('unauthorized', 401);
  if ((ROLE_RANK[s.role] || 0) < ROLE_RANK[minRole]) throw bad('forbidden', 403);
  return s;
}

async function createSession(env, accountId, kind, request) {
  const raw = newToken();
  const tokenHash = await sha256(raw);
  const days = kind === 'staff' ? SESSION_DAYS_STAFF : SESSION_DAYS_CUSTOMER;
  await env.DB.prepare(
    `INSERT INTO sessions (token, account_id, kind, expires_at, ip, user_agent)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).bind(tokenHash, accountId, kind, isoIn(days),
    request.headers.get('cf-connecting-ip') || '',
    (request.headers.get('user-agent') || '').slice(0, 200)).run();
  return raw;
}

async function audit(env, actor, action, target, before, after, request) {
  await env.DB.prepare(
    `INSERT INTO audit_log (actor_id, actor_label, action, target, before, after, ip)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).bind(actor ? actor.id : null,
    actor ? (actor.email || actor.name || actor.id) : 'system',
    action, target || null,
    before == null ? null : JSON.stringify(before),
    after == null ? null : JSON.stringify(after),
    request.headers.get('cf-connecting-ip') || '').run();
}

/* ---------------- router ---------------- */
async function route(request, env, url) {
  const p = url.pathname.replace(/\/+$/, '') || '/';
  const m = request.method;

  if (p === '/' && m === 'GET') return json({ ok: true, worker: 'wasalha-api' });

  if (p === '/api/order' && m === 'POST') return createOrder(request, env);
  if (p.startsWith('/api/order/') && m === 'GET') return orderStatus(request, env, p.split('/')[3]);

  if (p === '/api/setup/owner' && m === 'POST') return setupOwner(request, env);
  if (p === '/api/auth/login' && m === 'POST') return staffLogin(request, env);
  if (p === '/api/auth/logout' && m === 'POST') return logout(request, env);
  if (p === '/api/auth/me' && m === 'GET') return me(request, env);

  if (p === '/api/account/register' && m === 'POST') return customerRegister(request, env);
  if (p === '/api/account/login' && m === 'POST') return customerLogin(request, env);
  if (p === '/api/account/me' && m === 'GET') return customerMe(request, env);
  if (p === '/api/account/profile' && m === 'PATCH') return customerProfileUpdate(request, env);
  if (p === '/api/account/avatar' && m === 'POST') return customerAvatarSet(request, env);
  if (p.startsWith('/api/account/avatar/') && m === 'GET') return avatarGet(env, p.split('/')[4]);
  if (p === '/api/account/address' && m === 'POST') return customerAddressAdd(request, env);
  if (p.startsWith('/api/account/address/') && m === 'PATCH') return customerAddressUpdate(request, env, p.split('/')[4]);
  if (p.startsWith('/api/account/address/') && m === 'DELETE') return customerAddressDelete(request, env, p.split('/')[4]);
  if (p === '/api/account/google/start') return googleStart(request, env);
  if (p === '/api/account/google/callback') return googleCallback(request, env);
  if (p === '/api/account/otp/request' && m === 'POST') return otpRequest(request, env);
  if (p === '/api/account/otp/verify' && m === 'POST') return otpVerify(request, env);

  if (p === '/api/track' && m === 'POST') return trackEvent(request, env);
  if (p === '/api/track' && m === 'GET') return trackLookup(request, env, url);

  if (p === '/api/admin/orders' && m === 'GET') return listOrders(request, env, url);
  if (p.startsWith('/api/admin/orders/') && m === 'PATCH') return patchOrder(request, env, p.split('/')[4]);
  if (p === '/api/admin/stats' && m === 'GET') return stats(request, env);
  if (p === '/api/admin/products' && m === 'GET') return listProducts(request, env, url);
  if (p.startsWith('/api/admin/orders/') && m === 'GET') return orderDetail(request, env, p.split('/')[4]);
  if (p.startsWith('/api/admin/customers/') && p.endsWith('/phone') && m === 'PATCH') return adminPhoneStatus(request, env, p.split('/')[4]);
  if (p === '/api/admin/users' && m === 'GET') return listUsers(request, env);
  if (p === '/api/admin/users' && m === 'POST') return createUser(request, env);
  if (p.startsWith('/api/admin/users/') && m === 'PATCH') return patchUser(request, env, p.split('/')[4]);
  if (p === '/api/admin/audit' && m === 'GET') return listAudit(request, env, url);
  if (p === '/api/admin/settings' && m === 'GET') return getSettings(request, env);
  if (p === '/api/admin/settings' && m === 'PUT') return putSettings(request, env);

  throw bad('not found', 404);
}

/* ---------------- orders (public) ---------------- */
async function createOrder(request, env) {
  const body = await readJson(request);
  const name = String(body.name || '').trim();
  const phone = String(body.phone || '').replace(/[^\d]/g, '');
  const address = String(body.address || '').trim();
  if (name.length < 3) throw bad('name required');
  if (!/^(966|0)?5\d{8}$/.test(phone)) throw bad('valid Saudi mobile required');
  if (address.length < 8) throw bad('address required');

  const items = Array.isArray(body.items) && body.items.length ? body.items : [{
    sku: body.sku, name: body.name_product || body.product || 'منتج', qty: Number(body.qty) || 1, price: Number(body.price) || 0
  }];
  const clean = items.map((i) => ({
    sku: String(i.sku || '').slice(0, 60),
    name: String(i.name || '').slice(0, 160),
    qty: Math.max(1, Math.min(20, Number(i.qty) || 1)),
    price: Math.max(0, Number(i.price) || 0),
    kind: i.kind === 'bump' ? 'bump' : 'item',
    vendor: String(i.vendor || body.vendor || 'ksadrop').slice(0, 20)
  })).filter((i) => i.sku);

  const subtotal = clean.reduce((a, i) => a + i.price * i.qty, 0);
  // الخصم والشحن بيتحسبوا على السيرفر — مفيش ثقة في أرقام جاية من المتصفح
  const coupon = String(body.coupon || '').toUpperCase().slice(0, 40);
  const freeShipCoupons = String(env.FREE_SHIP_COUPONS || 'SHIP19').split(',').map((c) => c.trim().toUpperCase());
  const discount = 0;
  const shipping = (freeShipCoupons.includes(coupon) || subtotal - discount >= 149) ? 0 : 19;
  const total = Math.max(0, subtotal - discount) + shipping;

  // حساب العميل: يتعمل تلقائيًا من بيانات الطلب — الطلب ما بيتوقفش على تسجيل دخول أبدًا
  let account = await env.DB.prepare('SELECT id FROM accounts WHERE phone = ?').bind(phone).first();
  if (!account) {
    const id = 'acc_' + crypto.randomUUID();
    await env.DB.prepare(
      `INSERT INTO accounts (id, kind, name, phone) VALUES (?, 'customer', ?, ?)`
    ).bind(id, name, phone).run();
    account = { id };
  }

  const id = orderCode();
  await env.DB.prepare(
    `INSERT INTO orders (id, account_id, name, phone, city, address, subtotal, discount, shipping, total,
                         coupon, source, status, note, event_id, ip, user_agent)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'new', ?, ?, ?, ?)`
  ).bind(id, account.id, name, phone, String(body.city || '').slice(0, 60), address,
    subtotal, discount, shipping, total,
    String(body.coupon || '').slice(0, 40), String(body.source || 'store').slice(0, 40),
    String(body.note || '').slice(0, 400), String(body.event_id || '').slice(0, 80),
    request.headers.get('cf-connecting-ip') || '',
    (request.headers.get('user-agent') || '').slice(0, 200)).run();

  for (const i of clean) {
    await env.DB.prepare(
      'INSERT INTO order_items (order_id, sku, name, qty, price, kind, vendor) VALUES (?, ?, ?, ?, ?, ?, ?)'
    ).bind(id, i.sku, i.name, i.qty, i.price, i.kind, i.vendor).run();
  }
  await audit(env, null, 'order.create', id, null, { total, items: clean.length }, request);

  const eventId = body.event_id || ('wsh_' + id);
  await trackEvent(request, env, {
    event_name: 'Purchase', event_id: eventId, value: total, currency: 'SAR',
    content_ids: clean.map((i) => i.sku), num_items: clean.reduce((a, i) => a + i.qty, 0),
    phone, city: body.city || ''
  }, true).catch(() => {});

  return json({ code: id, total, shipping, status: 'new' }, 201);
}

async function orderStatus(request, env, code) {
  const url = new URL(request.url);
  const tail = (url.searchParams.get('phone') || '').replace(/[^\d]/g, '').slice(-4);
  const order = await env.DB.prepare('SELECT * FROM orders WHERE id = ?').bind(code).first();
  if (!order) throw bad('order not found', 404);
  if (tail && order.phone.slice(-4) !== tail) throw bad('phone mismatch', 403);
  const items = await env.DB.prepare('SELECT sku, name, qty, price FROM order_items WHERE order_id = ?').bind(code).all();
  return json({
    code: order.id, status: order.status, total: order.total,
    created_at: order.created_at, items: items.results
  });
}

/* ---------------- first run: create the owner ---------------- */
async function setupOwner(request, env) {
  const existing = await env.DB.prepare("SELECT count(*) AS n FROM accounts WHERE kind = 'staff'").first();
  if (existing && existing.n > 0) throw bad('setup already done', 409);
  const body = await readJson(request);
  const email = String(body.email || '').trim().toLowerCase();
  const password = String(body.password || '');
  const name = String(body.name || '').slice(0, 80);
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw bad('valid email required');
  if (password.length < 10) throw bad('password must be at least 10 characters');
  const id = 'acc_' + crypto.randomUUID();
  await env.DB.prepare(
    `INSERT INTO accounts (id, kind, name, email, password_hash, role, status)
     VALUES (?, 'staff', ?, ?, ?, 'owner', 'active')`
  ).bind(id, name, email, await hashPassword(password)).run();
  await audit(env, null, 'user.create', id, null, { email, role: 'owner', first_run: true }, request);
  const token = await createSession(env, id, 'staff', request);
  return json({ token, user: { id, name, email, role: 'owner' } }, 201);
}

/* ---------------- staff auth ---------------- */
async function staffLogin(request, env) {
  const body = await readJson(request);
  const email = String(body.email || '').trim().toLowerCase();
  const password = String(body.password || '');
  const acc = await env.DB.prepare(
    "SELECT * FROM accounts WHERE lower(email) = ? AND kind = 'staff'").bind(email).first();
  if (!acc || acc.status !== 'active' || !acc.password_hash) throw bad('invalid credentials', 401);
  if (!(await verifyPassword(password, acc.password_hash))) throw bad('invalid credentials', 401);
  const token = await createSession(env, acc.id, 'staff', request);
  await env.DB.prepare("UPDATE accounts SET last_login_at = datetime('now') WHERE id = ?").bind(acc.id).run();
  await audit(env, acc, 'auth.login', acc.id, null, null, request);
  return json({ token, user: { id: acc.id, name: acc.name, email: acc.email, role: acc.role } });
}

async function logout(request, env) {
  const raw = bearer(request);
  if (raw) await env.DB.prepare('DELETE FROM sessions WHERE token = ?').bind(await sha256(raw)).run();
  return json({ ok: true });
}

async function me(request, env) {
  const s = await currentSession(request, env, ['staff', 'customer']);
  if (!s) throw bad('unauthorized', 401);
  return json({ user: { id: s.id, name: s.name, email: s.email, phone: s.phone, role: s.role, kind: s.kind } });
}

/* ---------------- customer accounts (OTP, never blocks an order) ---------------- */
function normPhone(v) {
  const d = String(v || '').replace(/[^\d]/g, '');
  if (/^05\d{8}$/.test(d)) return '966' + d.slice(1);
  if (/^5\d{8}$/.test(d)) return '966' + d;
  if (/^9665\d{8}$/.test(d)) return d;
  return '';
}

async function customerSession(request, env) {
  const auth = request.headers.get('authorization') || '';
  const token = auth.replace(/^Bearer\s+/i, '').trim();
  if (!token) return null;
  const row = await env.DB.prepare(
    "SELECT s.account_id, a.name, a.phone, a.email FROM sessions s JOIN accounts a ON a.id = s.account_id WHERE s.token = ? AND s.kind = 'customer' AND s.expires_at > datetime('now')"
  ).bind(await sha256(token)).first();
  return row || null;
}

/* ---------------- الدخول بجوجل (OAuth 2.0) ----------------
   السر GOOGLE_CLIENT_SECRET محفوظ كـ secret على الـworker — مش في الكود ولا في الفرونت. */
const GOOGLE_CLIENT_ID = '577043825272-9mono4p4ma1sqc1u0147bm4rkn20f901.apps.googleusercontent.com';
const SITE_URL = 'https://ahmedezzatelsayad.github.io/wasalha/';

async function hmacHex(key, msg) {
  const enc = new TextEncoder();
  const k = await crypto.subtle.importKey('raw', enc.encode(String(key)), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', k, enc.encode(String(msg)));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function googleRedirectUri(request) {
  return new URL(request.url).origin + '/api/account/google/callback';
}

async function googleStart(request, env) {
  if (!env.GOOGLE_CLIENT_SECRET) throw bad('google not configured', 500);
  const ts = String(Date.now());
  const state = ts + '.' + (await hmacHex(env.GOOGLE_CLIENT_SECRET, ts));
  const q = new URLSearchParams({
    client_id: GOOGLE_CLIENT_ID,
    redirect_uri: googleRedirectUri(request),
    response_type: 'code',
    scope: 'openid email profile',
    state,
    prompt: 'select_account',
  });
  return Response.redirect('https://accounts.google.com/o/oauth2/v2/auth?' + q.toString(), 302);
}

function googleBack(qs) {
  return Response.redirect(SITE_URL + 'login.html?' + qs, 302);
}

async function googleCallback(request, env) {
  const url = new URL(request.url);
  const code = url.searchParams.get('code') || '';
  const state = url.searchParams.get('state') || '';
  const [ts, sig] = state.split('.');
  if (!code || !ts || !sig) return googleBack('g=err&r=state');
  if (Date.now() - Number(ts) > 10 * 60 * 1000) return googleBack('g=err&r=expired');
  if ((await hmacHex(env.GOOGLE_CLIENT_SECRET, ts)) !== sig) return googleBack('g=err&r=state');

  const form = new URLSearchParams({
    code, client_id: GOOGLE_CLIENT_ID, client_secret: env.GOOGLE_CLIENT_SECRET,
    redirect_uri: googleRedirectUri(request), grant_type: 'authorization_code',
  });
  const tr = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: form,
  });
  if (!tr.ok) return googleBack('g=err&r=token');
  const tok = await tr.json();
  const ur = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
    headers: { Authorization: 'Bearer ' + tok.access_token },
  });
  if (!ur.ok) return googleBack('g=err&r=profile');
  const ui = await ur.json();
  const email = String(ui.email || '').trim().toLowerCase();
  if (!email) return googleBack('g=err&r=email');

  let acc = await env.DB.prepare('SELECT id, name, phone FROM accounts WHERE email = ?').bind(email).first();
  if (!acc) {
    const id = 'acc_' + crypto.randomUUID();
    await env.DB.prepare("INSERT INTO accounts (id, kind, name, email) VALUES (?, 'customer', ?, ?)")
      .bind(id, String(ui.name || '').slice(0, 80), email).run();
    acc = { id, name: String(ui.name || ''), phone: null };
  }
  const token = await createSession(env, acc.id, 'customer', request);
  return Response.redirect(SITE_URL + 'account.html#t=' + encodeURIComponent(token), 302);
}

async function customerRegister(request, env) {
  const body = await readJson(request);
  const name = String(body.name || '').trim();
  const phone = normPhone(body.phone);
  const password = String(body.password || '');
  if (name.length < 3) throw bad('الاسم مطلوب');
  if (!phone) throw bad('رقم جوال سعودي صحيح مطلوب');
  if (password.length < 6) throw bad('كلمة السر ٦ حروف على الأقل');
  const exists = await env.DB.prepare('SELECT id FROM accounts WHERE phone = ?').bind(phone).first();
  if (exists) {
    const full = await env.DB.prepare('SELECT password_hash FROM accounts WHERE id = ?').bind(exists.id).first();
    if (full && full.password_hash) throw bad('الرقم مسجّل بالفعل — سجّل الدخول', 409);
    await env.DB.prepare('UPDATE accounts SET name = ?, password_hash = ? WHERE id = ?')
      .bind(name, await hashPassword(password), exists.id).run();
    const token0 = await createSession(env, exists.id, 'customer', request);
    return json({ token: token0, user: { id: exists.id, name, phone } });
  }
  const id = 'acc_' + crypto.randomUUID();
  await env.DB.prepare("INSERT INTO accounts (id, kind, name, phone, password_hash) VALUES (?, 'customer', ?, ?, ?)")
    .bind(id, name, phone, await hashPassword(password)).run();
  const token = await createSession(env, id, 'customer', request);
  return json({ token, user: { id, name, phone } });
}

async function customerLogin(request, env) {
  const body = await readJson(request);
  const phone = normPhone(body.phone);
  const password = String(body.password || '');
  if (!phone || !password) throw bad('أدخل الرقم وكلمة السر');
  const acc = await env.DB.prepare("SELECT * FROM accounts WHERE phone = ? AND kind = 'customer'").bind(phone).first();
  if (!acc || !acc.password_hash || !(await verifyPassword(password, acc.password_hash))) throw bad('الرقم أو كلمة السر غير صحيحة', 401);
  if (acc.status !== 'active') throw bad('الحساب موقوف', 403);
  const token = await createSession(env, acc.id, 'customer', request);
  await env.DB.prepare("UPDATE accounts SET last_login_at = datetime('now') WHERE id = ?").bind(acc.id).run();
  return json({ token, user: { id: acc.id, name: acc.name, phone: acc.phone } });
}

async function customerMe(request, env) {
  const sess = await customerSession(request, env);
  if (!sess) throw bad('unauthorized', 401);
  const orders = await env.DB.prepare(
    'SELECT id, status, total, created_at, city, address FROM orders WHERE account_id = ? ORDER BY created_at DESC LIMIT 50'
  ).bind(sess.account_id).all();
  const list = orders.results || [];
  let lines = [];
  try {
    if (list.length) {
      const ids = list.map((o) => o.id);
      const ph = ids.map(() => '?').join(',');
      const r = await env.DB.prepare('SELECT order_id, name, qty FROM order_items WHERE order_id IN (' + ph + ')')
        .bind(...ids).all();
      lines = r.results || [];
    }
  } catch (e) { lines = []; }
  const byOrder = {};
  for (const it of lines) { (byOrder[it.order_id] = byOrder[it.order_id] || []).push(it); }
  for (const o of list) {
    const its = byOrder[o.id] || [];
    o.items = its.map((i) => ({ name: i.name, qty: Number(i.qty) || 1 }));
    o.qty = its.reduce((n, i) => n + (Number(i.qty) || 1), 0);
  }
  let addresses = { results: [] };
  try {
    addresses = await env.DB.prepare('SELECT * FROM addresses WHERE account_id = ? ORDER BY is_default DESC, created_at DESC')
      .bind(sess.account_id).all();
  } catch (e) { addresses = { results: [] }; }
  let extra = { has_avatar: 0, phone_status: 'none', avatar_v: 0 };
  try {
    const acc = await env.DB.prepare("SELECT avatar_mime, phone_status, COALESCE(avatar_v, 0) AS avatar_v FROM accounts WHERE id = ?")
      .bind(sess.account_id).first();
    if (acc) extra = { has_avatar: acc.avatar_mime ? 1 : 0, phone_status: acc.phone_status || 'none', avatar_v: Number(acc.avatar_v) || 0 };
  } catch (e) { /* الأعمدة الجديدة لسه مش موجودة */ }
  return json({ user: {
      id: sess.account_id, name: sess.name, phone: sess.phone, email: sess.email,
      has_avatar: extra.has_avatar, phone_status: extra.phone_status,
      avatar_url: extra.has_avatar ? '/api/account/avatar/' + sess.account_id + '?v=' + extra.avatar_v : null
    },
    orders: list, addresses: addresses.results || [] });
}

async function customerAddressAdd(request, env) {
  const sess = await customerSession(request, env);
  if (!sess) throw bad('unauthorized', 401);
  const b = await readJson(request);
  const id = 'adr_' + crypto.randomUUID();
  const isDef = b.is_default ? 1 : 0;
  if (isDef) await env.DB.prepare('UPDATE addresses SET is_default = 0 WHERE account_id = ?').bind(sess.account_id).run();
  await env.DB.prepare(
    `INSERT INTO addresses (id, account_id, label, region, city, district, street, building, zip, extra, is_default)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).bind(id, sess.account_id, String(b.label || ''), String(b.region || ''), String(b.city || ''), String(b.district || ''),
    String(b.street || ''), String(b.building || ''), String(b.zip || ''), String(b.extra || ''), isDef).run();
  return json({ ok: true, id });
}

async function customerAddressDelete(request, env, id) {
  const sess = await customerSession(request, env);
  if (!sess) throw bad('unauthorized', 401);
  await env.DB.prepare('DELETE FROM addresses WHERE id = ? AND account_id = ?').bind(id, sess.account_id).run();
  return json({ ok: true });
}

/* ---------------- الملف الشخصي: تعديل البيانات + الصورة + تعديل العنوان ---------------- */
const AVATAR_MAX = 400 * 1024; /* ٤٠٠ كيلوبايت كافية لصورة ٤٠٠×٤٠٠ webp */

async function customerProfileUpdate(request, env) {
  const sess = await customerSession(request, env);
  if (!sess) throw bad('unauthorized', 401);
  const b = await readJson(request);
  const name = String(b.name || '').trim().replace(/\s+/g, ' ');
  if (name.length < 3) throw bad('اكتب اسمك كامل (٣ حروف على الأقل)', 400);
  if (name.length > 60) throw bad('الاسم طويل — ٦٠ حرف أقصى', 400);
  const email = String(b.email || '').trim().toLowerCase();
  if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(email)) throw bad('الإيميل غير صحيح', 400);
  if (email) {
    const dup = await env.DB.prepare('SELECT id FROM accounts WHERE email = ? AND id <> ?').bind(email, sess.account_id).first();
    if (dup) throw bad('الإيميل مستخدم في حساب ثاني', 409);
  }
  await env.DB.prepare('UPDATE accounts SET name = ?, email = ? WHERE id = ?')
    .bind(name, email || null, sess.account_id).run();
  await audit(env, { id: sess.account_id, name: name }, 'account.profile', sess.account_id, null, { name: name, email: email }, request);
  return json({ ok: true, user: { id: sess.account_id, name: name, email: email, phone: sess.phone } });
}

async function customerAvatarSet(request, env) {
  const sess = await customerSession(request, env);
  if (!sess) throw bad('unauthorized', 401);
  const b = await readJson(request);
  const raw = String(b.image || '');
  const m = /^data:(image\/(?:webp|jpeg|png));base64,([A-Za-z0-9+/=]+)$/.exec(raw);
  if (!m) throw bad('الصورة لازم تكون webp أو jpg أو png', 400);
  const bytes = Math.floor(m[2].length * 3 / 4);
  if (bytes > AVATAR_MAX) throw bad('الصورة كبيرة — أقصى حجم ٤٠٠ كيلوبايت', 413);
  if (bytes < 600) throw bad('الصورة فاضية — جرّب صورة ثانية', 400);
  await env.DB.prepare('UPDATE accounts SET avatar = ?, avatar_mime = ?, avatar_v = COALESCE(avatar_v, 0) + 1 WHERE id = ?')
    .bind(m[2], m[1], sess.account_id).run();
  const row = await env.DB.prepare('SELECT COALESCE(avatar_v, 0) AS v FROM accounts WHERE id = ?').bind(sess.account_id).first();
  return json({ ok: true, url: '/api/account/avatar/' + sess.account_id + '?v=' + (row ? row.v : Date.now()), bytes: bytes });
}

async function avatarGet(env, id) {
  if (!/^acc_[A-Za-z0-9-]{6,}$/.test(String(id || ''))) return new Response('', { status: 404 });
  const row = await env.DB.prepare('SELECT avatar, avatar_mime FROM accounts WHERE id = ?').bind(id).first();
  if (!row || !row.avatar) return new Response('', { status: 404 });
  const bin = Uint8Array.from(atob(row.avatar), (c) => c.charCodeAt(0));
  return new Response(bin, {
    status: 200,
    headers: { 'content-type': row.avatar_mime || 'image/webp', 'cache-control': 'public, max-age=86400' }
  });
}

async function customerAddressUpdate(request, env, id) {
  const sess = await customerSession(request, env);
  if (!sess) throw bad('unauthorized', 401);
  const own = await env.DB.prepare('SELECT id FROM addresses WHERE id = ? AND account_id = ?').bind(id, sess.account_id).first();
  if (!own) throw bad('العنوان غير موجود', 404);
  const b = await readJson(request);
  const isDef = b.is_default ? 1 : 0;
  if (isDef) await env.DB.prepare('UPDATE addresses SET is_default = 0 WHERE account_id = ?').bind(sess.account_id).run();
  await env.DB.prepare(
    `UPDATE addresses SET label = ?, region = ?, city = ?, district = ?, street = ?, building = ?, zip = ?, extra = ?, is_default = ?
     WHERE id = ? AND account_id = ?`
  ).bind(String(b.label || ''), String(b.region || ''), String(b.city || ''), String(b.district || ''),
    String(b.street || ''), String(b.building || ''), String(b.zip || ''), String(b.extra || ''), isDef,
    id, sess.account_id).run();
  return json({ ok: true, id: id });
}

async function otpRequest(request, env) {
  const body = await readJson(request);
  const phone = String(body.phone || '').replace(/[^\d]/g, '');
  if (!/^(966|0)?5\d{8}$/.test(phone)) throw bad('valid Saudi mobile required');
  const code = String(Math.floor(100000 + Math.random() * 900000));
  await env.DB.prepare(
    `INSERT INTO otp_codes (phone, code_hash, expires_at, attempts) VALUES (?, ?, ?, 0)
     ON CONFLICT(phone) DO UPDATE SET code_hash = excluded.code_hash, expires_at = excluded.expires_at, attempts = 0`
  ).bind(phone, await sha256(code), new Date(Date.now() + 5 * 60000).toISOString()).run();
  let sent = false;
  if (env.SMS_WEBHOOK_URL) {
    sent = await fetch(env.SMS_WEBHOOK_URL, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ phone, message: `كود وصلها: ${code}` })
    }).then((r) => r.ok).catch(() => false);
  }
  return json({ ok: true, sent, expires_in: 300, dev_code: env.OTP_DEBUG === '1' ? code : undefined });
}

async function otpVerify(request, env) {
  const body = await readJson(request);
  const phone = String(body.phone || '').replace(/[^\d]/g, '');
  const code = String(body.code || '');
  const row = await env.DB.prepare('SELECT * FROM otp_codes WHERE phone = ?').bind(phone).first();
  if (!row) throw bad('request a code first', 400);
  if (row.attempts >= 5) throw bad('too many attempts', 429);
  if (new Date(row.expires_at).getTime() < Date.now()) throw bad('code expired', 400);
  if (!timingSafeEqual(await sha256(code), row.code_hash)) {
    await env.DB.prepare('UPDATE otp_codes SET attempts = attempts + 1 WHERE phone = ?').bind(phone).run();
    throw bad('wrong code', 400);
  }
  await env.DB.prepare('DELETE FROM otp_codes WHERE phone = ?').bind(phone).run();
  let acc = await env.DB.prepare('SELECT * FROM accounts WHERE phone = ?').bind(phone).first();
  if (!acc) {
    const id = 'acc_' + crypto.randomUUID();
    await env.DB.prepare("INSERT INTO accounts (id, kind, name, phone) VALUES (?, 'customer', '', ?)").bind(id, phone).run();
    acc = { id, name: '', phone };
  }
  const token = await createSession(env, acc.id, 'customer', request);
  return json({ token, user: { id: acc.id, name: acc.name, phone: acc.phone } });
}

/* ---------------- server-side tracking ---------------- */
async function settingsMap(env) {
  const { results } = await env.DB.prepare('SELECT key, value FROM settings').all();
  const out = {};
  (results || []).forEach((r) => { out[r.key] = r.value; });
  return out;
}

async function trackEvent(request, env, payload, internal) {
  let data = payload;
  if (!internal) data = await readJson(request);
  const cfg = await settingsMap(env).catch(() => ({}));
  if (!internal && cfg.tracking_enabled !== '1') return json({ ok: true, skipped: 'tracking off' });
  const eventId = data.event_id || ('wsh_' + Date.now().toString(36));
  const value = Number(data.value) || 0;
  const ids = Array.isArray(data.content_ids) ? data.content_ids : [];
  const sent = {};

  if (env.META_CAPI_TOKEN && cfg.meta_pixel_id) {
    sent.meta = await fetch(`https://graph.facebook.com/v21.0/${cfg.meta_pixel_id}/events`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        data: [{
          event_name: data.event_name || 'Purchase',
          event_time: Math.floor(Date.now() / 1000),
          event_id: eventId,
          action_source: 'website',
          user_data: {
            ph: data.phone ? [await sha256(normalizePhone(data.phone))] : undefined,
            country: [await sha256('sa')],
            client_ip_address: request.headers.get('cf-connecting-ip') || undefined,
            client_user_agent: request.headers.get('user-agent') || undefined
          },
          custom_data: { currency: data.currency || 'SAR', value, content_ids: ids, num_items: data.num_items || 1 }
        }],
        access_token: env.META_CAPI_TOKEN
      })
    }).then((r) => r.ok).catch(() => false);
  }

  if (env.TIKTOK_EVENTS_TOKEN && cfg.tiktok_pixel_id) {
    sent.tiktok = await fetch('https://business-api.tiktok.com/open_api/v1.3/event/track/', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'Access-Token': env.TIKTOK_EVENTS_TOKEN },
      body: JSON.stringify({
        event_source: 'web', event_source_id: cfg.tiktok_pixel_id,
        data: [{
          event: (data.event_name || 'Purchase').toLowerCase(),
          event_time: Math.floor(Date.now() / 1000),
          event_id: eventId,
          user: {
            phone: data.phone ? await sha256(normalizePhone(data.phone)) : undefined,
            ip: request.headers.get('cf-connecting-ip') || undefined,
            user_agent: request.headers.get('user-agent') || undefined
          },
          properties: { currency: data.currency || 'SAR', value, contents: ids.map((id) => ({ content_id: id, quantity: 1 })) }
        }]
      })
    }).then((r) => r.ok).catch(() => false);
  }

  if (cfg.ga4_id) {
    const mp = 'https://www.google-analytics.com/mp/collect?measurement_id=' +
      encodeURIComponent(cfg.ga4_id) + '&api_secret=' + encodeURIComponent(env.GA4_API_SECRET || '');
    if (env.GA4_API_SECRET) {
      sent.ga4 = await fetch(mp, {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          client_id: eventId, events: [{ name: data.event_name || 'purchase', params: { value, currency: data.currency || 'SAR', items: ids } }]
        })
      }).then((r) => r.ok).catch(() => false);
    }
  }
  return json({ ok: true, event_id: eventId, sent });
}

function normalizePhone(p) {
  let d = String(p || '').replace(/[^\d]/g, '');
  if (d.startsWith('0')) d = '966' + d.slice(1);
  if (!d.startsWith('966')) d = '966' + d;
  return d;
}

/* ---------------- admin ---------------- */
async function listProducts(request, env, url) {
  const actor = await requireRole(request, env, 'viewer');
  const vendor = url.searchParams.get('vendor') || '';
  const q = (url.searchParams.get('q') || '').trim();
  const limit = Math.min(500, Number(url.searchParams.get('limit')) || 100);
  let sql = 'SELECT * FROM products WHERE 1=1';
  const args = [];
  if (vendor) { sql += ' AND vendor = ?'; args.push(vendor); }
  if (q) { sql += ' AND (sku LIKE ? OR name LIKE ?)'; args.push('%' + q + '%', '%' + q + '%'); }
  sql += ' ORDER BY vendor, sku LIMIT ?';
  args.push(limit);
  const { results } = await env.DB.prepare(sql).bind(...args).all();
  const vendors = await env.DB.prepare('SELECT vendor, count(*) AS n FROM products GROUP BY vendor').all();
  return json({ role: actor.role, products: results, vendors: vendors.results });
}

async function orderDetail(request, env, id) {
  await requireRole(request, env, 'viewer');
  const order = await env.DB.prepare('SELECT * FROM orders WHERE id = ?').bind(id).first();
  if (!order) throw bad('order not found', 404);
  const items = await env.DB.prepare('SELECT sku, name, qty, price, kind, vendor FROM order_items WHERE order_id = ?').bind(id).all();
  return json({ order, items: items.results });
}

async function listOrders(request, env, url) {
  const actor = await requireRole(request, env, 'viewer');
  const status = url.searchParams.get('status') || '';
  const q = (url.searchParams.get('q') || '').trim();
  const limit = Math.min(200, Number(url.searchParams.get('limit')) || 50);
  let sql = `SELECT o.*, (SELECT count(*) FROM order_items i WHERE i.order_id = o.id) AS items
               FROM orders o WHERE 1=1`;
  const args = [];
  if (status) { sql += ' AND o.status = ?'; args.push(status); }
  if (q) { sql += ' AND (o.id LIKE ? OR o.phone LIKE ? OR o.name LIKE ?)'; args.push('%' + q + '%', '%' + q + '%', '%' + q + '%'); }
  sql += ' ORDER BY o.created_at DESC LIMIT ?';
  args.push(limit);
  const { results } = await env.DB.prepare(sql).bind(...args).all();
  return json({ role: actor.role, orders: results });
}

async function patchOrder(request, env, id) {
  const actor = await requireRole(request, env, 'orders');
  const body = await readJson(request);
  const before = await env.DB.prepare('SELECT * FROM orders WHERE id = ?').bind(id).first();
  if (!before) throw bad('order not found', 404);
  const status = body.status || before.status;
  const allowed = ['new', 'confirmed', 'shipped', 'delivered', 'cancelled', 'returned'];
  if (!allowed.includes(status)) throw bad('invalid status');
  const ksaId = body.ksa_order_id != null ? String(body.ksa_order_id).replace(/[^\w-]/g, '').slice(0, 40) : (before.ksa_order_id || '');
  const ksaNo = body.ksa_order_number != null ? String(body.ksa_order_number).replace(/[^\w-]/g, '').slice(0, 40) : (before.ksa_order_number || '');
  await env.DB.prepare("UPDATE orders SET status = ?, note = ?, ksa_order_id = ?, ksa_order_number = ?, updated_at = datetime('now') WHERE id = ?")
    .bind(status, body.note != null ? String(body.note).slice(0, 400) : before.note, ksaId || null, ksaNo || null, id).run();
  await audit(env, actor, 'order.status', id, { status: before.status, ksa: before.ksa_order_id || null }, { status, ksa: ksaId || null }, request);
  return json({ ok: true, id, status });
}

async function stats(request, env) {
  await requireRole(request, env, 'viewer');
  const rows = await env.DB.prepare(
    `SELECT status, count(*) AS n, sum(total) AS revenue FROM orders GROUP BY status`).all();
  const today = await env.DB.prepare(
    `SELECT count(*) AS n, coalesce(sum(total),0) AS revenue FROM orders WHERE date(created_at) = date('now')`).first();
  return json({ by_status: rows.results, today });
}

async function listUsers(request, env) {
  await requireRole(request, env, 'manager');
  const { results } = await env.DB.prepare(
    `SELECT id, name, email, phone, role, status, created_at, last_login_at
       FROM accounts WHERE kind = 'staff' ORDER BY created_at`).all();
  return json({ users: results });
}

async function createUser(request, env) {
  const actor = await requireRole(request, env, 'owner');
  const body = await readJson(request);
  const email = String(body.email || '').trim().toLowerCase();
  const role = String(body.role || 'viewer');
  if (!email || !body.password) throw bad('email and password required');
  if (!ROLE_RANK[role]) throw bad('invalid role');
  const id = 'acc_' + crypto.randomUUID();
  await env.DB.prepare(
    `INSERT INTO accounts (id, kind, name, email, password_hash, role, status)
     VALUES (?, 'staff', ?, ?, ?, ?, 'active')`
  ).bind(id, String(body.name || '').slice(0, 80), email, await hashPassword(String(body.password)), role).run();
  await audit(env, actor, 'user.create', id, null, { email, role }, request);
  return json({ ok: true, id }, 201);
}

async function patchUser(request, env, id) {
  const actor = await requireRole(request, env, 'owner');
  const body = await readJson(request);
  const before = await env.DB.prepare("SELECT * FROM accounts WHERE id = ? AND kind = 'staff'").bind(id).first();
  if (!before) throw bad('user not found', 404);
  const role = body.role || before.role;
  const status = body.status || before.status;
  if (!ROLE_RANK[role]) throw bad('invalid role');
  if (!['active', 'disabled'].includes(status)) throw bad('invalid status');
  if (before.id === actor.id && status === 'disabled') throw bad('cannot disable yourself');
  await env.DB.prepare('UPDATE accounts SET role = ?, status = ? WHERE id = ?').bind(role, status, id).run();
  await audit(env, actor, 'user.update', id, { role: before.role, status: before.status }, { role, status }, request);
  return json({ ok: true });
}

/* توكيد الجوال يدويًا من الدعم: none | manual | otp */
async function adminPhoneStatus(request, env, id) {
  const actor = await requireRole(request, env, 'orders');
  const body = await readJson(request);
  const st = String(body.status || '');
  if (!['none', 'manual', 'otp'].includes(st)) throw bad('status must be none|manual|otp', 400);
  const acc = await env.DB.prepare("SELECT id, phone, phone_status FROM accounts WHERE id = ? AND kind = 'customer'").bind(id).first();
  if (!acc) throw bad('customer not found', 404);
  await env.DB.prepare('UPDATE accounts SET phone_status = ? WHERE id = ?').bind(st, id).run();
  await audit(env, actor, 'account.phone_status', id, { phone_status: acc.phone_status }, { phone_status: st }, request);
  return json({ ok: true, id: id, phone_status: st });
}

async function listAudit(request, env, url) {
  await requireRole(request, env, 'manager');
  const limit = Math.min(500, Number(url.searchParams.get('limit')) || 100);
  const { results } = await env.DB.prepare(
    'SELECT * FROM audit_log ORDER BY id DESC LIMIT ?').bind(limit).all();
  return json({ entries: results });
}

async function getSettings(request, env) {
  await requireRole(request, env, 'manager');
  const cfg = await settingsMap(env);
  const secrets = {
    meta_capi_token: !!env.META_CAPI_TOKEN,
    tiktok_events_token: !!env.TIKTOK_EVENTS_TOKEN,
    ga4_api_secret: !!env.GA4_API_SECRET
  };
  return json({ settings: cfg, secrets });
}

async function putSettings(request, env) {
  const actor = await requireRole(request, env, 'manager');
  const body = await readJson(request);
  const allowed = ['meta_pixel_id', 'tiktok_pixel_id', 'ga4_id', 'gtm_id', 'tracking_enabled',
    'free_shipping_at', 'shipping_fee'];
  const before = await settingsMap(env);
  for (const [k, v] of Object.entries(body || {})) {
    if (!allowed.includes(k)) continue;
    await env.DB.prepare(
      `INSERT INTO settings (key, value, updated_at, updated_by) VALUES (?, ?, datetime('now'), ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now'), updated_by = excluded.updated_by`
    ).bind(k, String(v).slice(0, 200), actor.email || actor.id).run();
  }
  await audit(env, actor, 'settings.update', 'settings', before, body, request);
  return json({ ok: true });
}
