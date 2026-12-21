/**
 * وصلها — KSA Drop sync worker
 * Cron: 0 9,21 * * *  (Asia/Cairo — الـcron في Cloudflare UTC؛ 9:00 القاهرة = 06:00 UTC
 * في الشتاء، و21:00 القاهرة = 18:00 UTC. لو التوقيت الصيفي شغّال تختلف ساعة،
 * فالـworker بيتحقق من الساعة المحلية القاهرية قبل ما ينفّذ.)
 *
 * اللي بيعمله:
 *  1. يسجّل دخول على بوابة KSA Drop بالإيميل/الباسورد (secrets).
 *  2. يسحب كل المنتجات (المخزون + سعر الجملة).
 *  3. يبني stock.json ويحدّثه في الريبو عبر GitHub Contents API (توكن كـsecret).
 *  4. يبعت repository_dispatch لو GitHub Actions هو اللي بيبني، أو يعلّم على
 *     commit مباشر لو البناء بيحصل عند الـpush.
 *  5. يسجّل نتيجة كل تشغيل في D1 (sync_runs) ويبعت تنبيه تيليجرام لو فشل.
 */

const PORTAL = 'https://portal.ksadrop.com';
const REPO = 'ahmedezzatelsayad/ahmedezzatelsayad.github.io';
const STOCK_PATH = 'wasalha/_build/stock.json';

export default {
  async scheduled(event, env, ctx) {
    // كل ٣ ساعات: تحديث حالة الأوردرات المفتوحة من تتبع KSA Drop
    if (cairoHour() % 3 === 0) ctx.waitUntil(refreshOpenOrders(env));
    ctx.waitUntil(runSync(env, 'cron'));
  },
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/run' && request.method === 'POST') {
      const key = request.headers.get('x-sync-key') || '';
      if (!env.SYNC_KEY || key !== env.SYNC_KEY) return json({ error: 'unauthorized' }, 401);
      const res = await runSync(env, 'manual');
      return json(res, res.ok ? 200 : 500);
    }
    if (url.pathname === '/health') {
      // فحص قراءة فقط: بيدخل على KSA Drop ويعدّ المنتجات — مش بيكتب ولا بيعمل commit
      try {
        const cookie = await portalLogin(env);
        const rows = await fetchProducts(cookie);
        return json({ ok: true, products: rows.length, sample: rows.slice(0, 2).map((r) => ({ sku: r.variant_sku || r.sku, stock: r.variant_inventory_qty, cost: r.cost_per_item || r.variant_price })) });
      } catch (err) {
        return json({ ok: false, error: String(err && err.message ? err.message : err) }, 500);
      }
    }
    if (url.pathname === '/runs') {
      const { results } = await env.DB.prepare(
        'SELECT * FROM sync_runs ORDER BY id DESC LIMIT 20').all();
      return json({ runs: results });
    }
    return json({ ok: true, worker: 'wasalha-sync' });
  }
};

function json(obj, status = 200) {
  return new Response(JSON.stringify(obj, null, 1), {
    status, headers: { 'content-type': 'application/json; charset=utf-8' }
  });
}

function cairoHour() {
  const now = new Date();
  return Number(new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Cairo', hour: '2-digit', hour12: false
  }).format(now));
}

/* ---------------- KSA Drop ---------------- */
async function portalLogin(env) {
  const jar = [];
  const remember = (res) => {
    let list = [];
    if (typeof res.headers.getSetCookie === 'function') {
      list = res.headers.getSetCookie();
    } else {
      const raw = res.headers.get('set-cookie') || '';
      list = raw.split(/,(?=[^;]+?=)/);
    }
    list.forEach((c) => {
      const pair = String(c).split(';')[0].trim();
      if (!pair.includes('=')) return;
      const name = pair.split('=')[0];
      for (let i = jar.length - 1; i >= 0; i--) if (jar[i].startsWith(name + '=')) jar.splice(i, 1);
      jar.push(pair);
    });
  };
  const cookieHeader = () => jar.join('; ');
  const xsrf = () => {
    const hit = jar.find((c) => c.startsWith('XSRF-TOKEN='));
    return hit ? decodeURIComponent(hit.slice('XSRF-TOKEN='.length)) : '';
  };

  let res = await fetch(PORTAL + '/login', {
    headers: { 'user-agent': 'wasalha-sync/1.0', accept: 'text/html' }
  });
  remember(res);

  res = await fetch(PORTAL + '/login', {
    method: 'POST',
    redirect: 'manual',
    headers: {
      'content-type': 'application/json',
      accept: 'application/json',
      'user-agent': 'wasalha-sync/1.0',
      referer: PORTAL + '/login',
      cookie: cookieHeader(),
      'x-xsrf-token': xsrf()
    },
    body: JSON.stringify({ email: env.KSADROP_EMAIL, password: env.KSADROP_PASSWORD })
  });
  remember(res);
  if (![200, 204, 302].includes(res.status)) {
    const body = await res.text();
    throw new Error('login failed HTTP ' + res.status + ': ' + body.slice(0, 200));
  }
  return cookieHeader();
}

async function fetchProducts(cookie) {
  const rows = [];
  for (let page = 1; page <= 40; page++) {
    const res = await fetch(`${PORTAL}/portal/api/products?per_page=200&page=${page}`, {
      headers: {
        accept: 'application/json',
        'user-agent': 'wasalha-sync/1.0',
        referer: PORTAL + '/',
        cookie
      }
    });
    if (!res.ok) throw new Error('products page ' + page + ' HTTP ' + res.status);
    const payload = await res.json();
    const batch = payload.data || payload;
    if (!Array.isArray(batch) || !batch.length) break;
    rows.push(...batch);
    if (batch.length < 200) break;
  }
  return rows;
}

function num(v) {
  const n = Number(String(v ?? '').replace(/[^\d.-]/g, ''));
  return Number.isFinite(n) ? n : null;
}

function firstImage(v) {
  if (!v) return '';
  if (typeof v === 'string') return v;
  if (Array.isArray(v)) return firstImage(v[0]);
  return v.url || v.src || v.image || '';
}

// بوابة KSA Drop بترجّع الحقول بأسماء Shopify: variant_sku / variant_inventory_qty / variant_price
function toStockMap(rows) {
  const out = {};
  for (const r of rows) {
    const sku = r.variant_sku || r.sku || r.code || r.reference;
    if (!sku) continue;
    const cost = num(r.cost_per_item ?? r.variant_price ?? r.price ?? r.cost ?? r.unit_price);
    const opts = [];
    for (let i = 1; i <= 3; i++) {
      const n = r['option' + i + '_name'];
      const v = r['option' + i + '_value'];
      if (n && v && String(v).trim() && String(v).toLowerCase() !== 'default title') {
        opts.push([String(n), String(v)]);
      }
    }
    out[String(sku)] = {
      stock: num(r.variant_inventory_qty ?? r.stock ?? r.quantity ?? r.qty ?? r.inventory),
      cost: cost,
      price_sa: num(r.price_saudi_arabia),
      vendor: 'ksadrop',
      title: r.title || r.name || '',
      category: r.product_category || r.category || '',
      image: firstImage(r.primary_image) || r.image || r.image_url || '',
      desc: (r.body_html || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 900),
      grams: num(r.variant_grams),
      barcode: r.variant_barcode || '',
      options: opts
    };
  }
  return out;
}

/* ---------------- GitHub ---------------- */
async function ghHeaders(env) {
  return {
    authorization: 'Bearer ' + env.GITHUB_TOKEN,
    accept: 'application/vnd.github+json',
    'user-agent': 'wasalha-sync/1.0',
    'content-type': 'application/json'
  };
}

async function putFile(env, path, contentB64, message) {
  const api = `https://api.github.com/repos/${REPO}/contents/${path}`;
  let sha;
  const cur = await fetch(api + '?ref=main', { headers: await ghHeaders(env) });
  if (cur.ok) {
    const info = await cur.json();
    sha = info.sha;
    if (info.content && info.content.replace(/\n/g, '') === contentB64) return { changed: false };
  }
  const body = { message, content: contentB64, branch: 'main' };
  if (sha) body.sha = sha;
  const res = await fetch(api, {
    method: 'PUT', headers: await ghHeaders(env), body: JSON.stringify(body)
  });
  if (!res.ok) throw new Error('github put ' + res.status + ': ' + (await res.text()).slice(0, 200));
  return { changed: true };
}

async function dispatchBuild(env) {
  if (!env.DISPATCH_EVENT) return { dispatched: false };
  const res = await fetch(`https://api.github.com/repos/${REPO}/dispatches`, {
    method: 'POST',
    headers: await ghHeaders(env),
    body: JSON.stringify({ event_type: env.DISPATCH_EVENT })
  });
  return { dispatched: res.ok, status: res.status };
}

/* ---------------- alerting ---------------- */
async function alert(env, text) {
  if (!env.TELEGRAM_BOT_TOKEN || !env.TELEGRAM_CHAT_ID) return;
  await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ chat_id: env.TELEGRAM_CHAT_ID, text, parse_mode: 'HTML' })
  }).catch(() => {});
}


/* ---------------- تحديث حالة الأوردرات المفتوحة (كل ٣ ساعات) ---------------- */
async function refreshOpenOrders(env) {
  if (!env.DB) return { ok: false, reason: 'no db binding' };
  const STATUS_MAP = { delivered: 'delivered', returned: 'returned', cancelled: 'cancelled',
    shipped: 'shipped', in_transit: 'shipped', out_for_delivery: 'shipped', picked_up: 'shipped' };
  let list = [];
  try {
    const rows = await env.DB.prepare(
      "SELECT id, ksa_order_id, status FROM orders WHERE ksa_order_id IS NOT NULL AND ksa_order_id <> '' AND status IN ('new','confirmed','shipped') LIMIT 60").all();
    list = rows.results || [];
  } catch (e) { return { ok: false, error: String(e && e.message || e) }; }
  let updated = 0;
  for (const o of list) {
    try {
      const r = await fetch('https://portal.ksadrop.com/api/track/' + encodeURIComponent(o.ksa_order_id), { cf: { cacheTtl: 60 } });
      if (!r.ok) continue;
      const d = await r.json();
      const next = STATUS_MAP[String(d && d.status || '').toLowerCase()];
      if (next && next !== o.status) {
        await env.DB.prepare("UPDATE orders SET status = ?, updated_at = datetime('now') WHERE id = ?").bind(next, o.id).run();
        updated++;
      }
    } catch (e) {}
  }
  return { ok: true, checked: list.length, updated };
}

/* ---------------- main run ---------------- */
async function runSync(env, trigger) {
  const started = Date.now();
  const localHour = cairoHour();
  if (trigger === 'cron' && ![9, 21].includes(localHour)) {
    return { ok: true, skipped: true, reason: 'not the local 09:00/21:00 slot (' + localHour + ')' };
  }
  let result = { ok: false, trigger, total: 0, changed: 0, out_of_stock: 0, created: 0 };
  try {
    const cookie = await portalLogin(env);
    const rows = await fetchProducts(cookie);
    if (!rows.length) throw new Error('no products returned');
    const map = toStockMap(rows);
    result.total = Object.keys(map).length;

    // compare with what is in the repo right now
    let previous = {};
    const cur = await fetch(`https://api.github.com/repos/${REPO}/contents/${STOCK_PATH}?ref=main`,
      { headers: await ghHeaders(env) });
    if (cur.ok) {
      const info = await cur.json();
      try { previous = JSON.parse(atob(info.content.replace(/\n/g, ''))); } catch (e) { previous = {}; }
    }
    for (const sku of Object.keys(map)) {
      const prev = previous[sku];
      if (!prev) { result.created++; continue; }
      if (prev.stock !== map[sku].stock || prev.cost !== map[sku].cost) result.changed++;
      if (map[sku].stock === 0 && prev.stock !== 0) result.out_of_stock++;
    }

    // upsert into the unified products table (multi-vendor ready)
    const stmts = [];
    for (const [sku, row] of Object.entries(map)) {
      stmts.push(env.DB.prepare(
        `INSERT INTO products (sku, vendor, name, category, cost, stock, image, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now'))
         ON CONFLICT(sku, vendor) DO UPDATE SET cost = excluded.cost, stock = excluded.stock,
           name = CASE WHEN excluded.name <> '' THEN excluded.name ELSE products.name END,
           category = CASE WHEN excluded.category <> '' THEN excluded.category ELSE products.category END,
           image = CASE WHEN excluded.image <> '' THEN excluded.image ELSE products.image END,
           updated_at = datetime('now')`
      ).bind(sku, row.vendor || 'ksadrop', row.title || '', row.category || '', row.cost, row.stock, row.image || ''));
    }
    for (let i = 0; i < stmts.length; i += 50) {
      await env.DB.batch(stmts.slice(i, i + 50));
    }
    result.products_upserted = stmts.length;

    const jsonText = JSON.stringify(map, null, 1);
    const b64 = btoa(unescape(encodeURIComponent(jsonText)));
    const stamp = new Date().toLocaleString('en-GB', { timeZone: 'Africa/Cairo' });
    const put = await putFile(env, STOCK_PATH, b64,
      `wasalha: stock sync ${stamp} (${result.changed} changed, ${result.out_of_stock} out of stock)`);
    result.committed = put.changed;
    if (put.changed) {
      const d = await dispatchBuild(env).catch(() => ({ dispatched: false }));
      result.dispatched = !!d.dispatched;
    }
    result.ok = true;
  } catch (err) {
    result.error = String(err && err.message ? err.message : err);
    await alert(env, `⚠️ <b>وصلها — فشل مزامنة KSA Drop</b>\n${result.error}`);
  }
  const ms = Date.now() - started;
  try {
    await env.DB.prepare(
      `INSERT INTO sync_runs (trigger, ok, total, changed, out_of_stock, created, committed, ms, error, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`
    ).bind(trigger, result.ok ? 1 : 0, result.total, result.changed, result.out_of_stock,
      result.created, result.committed ? 1 : 0, ms, result.error || null).run();
  } catch (e) { /* logging must never break the run */ }
  if (result.ok && result.changed) {
    await alert(env, `✅ مزامنة وصلها: ${result.total} منتج، ${result.changed} اتغيّر، ${result.out_of_stock} خلص من المخزون.`);
  }
  return result;
}
