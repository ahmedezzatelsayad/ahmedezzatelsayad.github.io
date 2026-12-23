-- وصلها — D1 schema (Cloudflare D1 / SQLite)
-- يُنفَّذ مرة واحدة:  wrangler d1 execute wasalha --file=./schema.sql --remote

PRAGMA foreign_keys = ON;

-- الحسابات: عملاء + فريق المتجر. كلمة السر للفريق بس (PBKDF2 عبر WebCrypto).
CREATE TABLE IF NOT EXISTS accounts (
  id            TEXT PRIMARY KEY,
  kind          TEXT NOT NULL DEFAULT 'customer',   -- customer | staff
  name          TEXT NOT NULL DEFAULT '',
  phone         TEXT UNIQUE,                        -- E.164 بدون + (مثال 201033514479)
  email         TEXT UNIQUE,
  delivery_phone TEXT,                              -- contact only, never used for sign-in or account matching
  password_hash TEXT,                               -- staff فقط: pbkdf2$sha256$iter$salt$hash
  role          TEXT NOT NULL DEFAULT 'viewer',     -- owner | manager | orders | viewer
  status        TEXT NOT NULL DEFAULT 'active',     -- active | disabled
  created_at    TEXT NOT NULL DEFAULT (datetime('now')),
  last_login_at TEXT
);

CREATE TABLE IF NOT EXISTS sessions (
  token       TEXT PRIMARY KEY,                     -- sha256(raw token)
  account_id  TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  kind        TEXT NOT NULL DEFAULT 'staff',        -- staff | customer
  expires_at  TEXT NOT NULL,
  created_at  TEXT NOT NULL DEFAULT (datetime('now')),
  ip          TEXT,
  user_agent  TEXT
);
CREATE INDEX IF NOT EXISTS idx_sessions_account ON sessions(account_id);

CREATE TABLE IF NOT EXISTS otp_codes (
  phone      TEXT PRIMARY KEY,
  code_hash  TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  attempts   INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS orders (
  id             TEXT PRIMARY KEY,                  -- WSH-XXXXXX
  account_id     TEXT REFERENCES accounts(id),
  name           TEXT NOT NULL,
  phone          TEXT NOT NULL,
  city           TEXT,
  address        TEXT NOT NULL,
  subtotal       REAL NOT NULL DEFAULT 0,
  discount       REAL NOT NULL DEFAULT 0,
  shipping       REAL NOT NULL DEFAULT 0,
  total          REAL NOT NULL DEFAULT 0,
  coupon         TEXT,
  source         TEXT,                              -- wasalha-store | wasalha-cart | landing
  status         TEXT NOT NULL DEFAULT 'new',       -- new | confirmed | shipped | delivered | cancelled | returned
  note           TEXT,
  event_id       TEXT,
  ip             TEXT,
  user_agent     TEXT,
  created_at     TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at     TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_phone ON orders(phone);

CREATE TABLE IF NOT EXISTS order_items (
  id       INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  sku      TEXT NOT NULL,
  name     TEXT NOT NULL,
  qty      INTEGER NOT NULL DEFAULT 1,
  price    REAL NOT NULL DEFAULT 0,
  cost     REAL,
  kind     TEXT NOT NULL DEFAULT 'item',            -- item | bump
  vendor   TEXT NOT NULL DEFAULT 'ksadrop'           -- ksadrop | gulfcod | other
);
CREATE INDEX IF NOT EXISTS idx_items_order ON order_items(order_id);

-- سجل التغييرات: كل كتابة على الأوردرات أو الإعدادات أو المستخدمين
CREATE TABLE IF NOT EXISTS audit_log (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  actor_id    TEXT,
  actor_label TEXT,
  action      TEXT NOT NULL,                        -- order.status | settings.update | user.create | user.role | auth.login ...
  target      TEXT,
  before      TEXT,
  after       TEXT,
  ip          TEXT,
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_log(created_at DESC);

-- إعدادات التتبع (المعرّفات غير السرية). التوكنات السرية تتخزن كـWorker secrets.
CREATE TABLE IF NOT EXISTS settings (
  key        TEXT PRIMARY KEY,
  value      TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_by TEXT
);

INSERT OR IGNORE INTO settings(key, value) VALUES
  ('meta_pixel_id', ''),
  ('tiktok_pixel_id', ''),
  ('ga4_id', ''),
  ('gtm_id', ''),
  ('tracking_enabled', '0'),
  ('store_currency', 'SAR'),
  ('free_shipping_at', '149'),
  ('shipping_fee', '19');

-- سجل تشغيل المزامنة (يكتبه sync-worker)
CREATE TABLE IF NOT EXISTS sync_runs (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  trigger      TEXT NOT NULL DEFAULT 'cron',
  ok           INTEGER NOT NULL DEFAULT 0,
  total        INTEGER NOT NULL DEFAULT 0,
  changed      INTEGER NOT NULL DEFAULT 0,
  out_of_stock INTEGER NOT NULL DEFAULT 0,
  created      INTEGER NOT NULL DEFAULT 0,
  committed    INTEGER NOT NULL DEFAULT 0,
  ms           INTEGER NOT NULL DEFAULT 0,
  error        TEXT,
  created_at   TEXT NOT NULL DEFAULT (datetime('now'))
);

-- جدول منتجات موحّد لكل المصادر (يكتبه الـsync من أي vendor)
CREATE TABLE IF NOT EXISTS products (
  sku        TEXT NOT NULL,
  vendor     TEXT NOT NULL DEFAULT 'ksadrop',
  name       TEXT NOT NULL DEFAULT '',
  category   TEXT NOT NULL DEFAULT '',
  cost       REAL,
  stock      INTEGER,
  image      TEXT,
  price      REAL,
  status     TEXT NOT NULL DEFAULT 'live',   -- live | review | hidden
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (sku, vendor)
);
CREATE INDEX IF NOT EXISTS idx_products_vendor ON products(vendor, status);

-- عناوين العملاء (العنوان الوطني)
CREATE TABLE IF NOT EXISTS addresses (
  id         TEXT PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  label      TEXT DEFAULT '',
  region     TEXT DEFAULT '',
  city       TEXT DEFAULT '',
  district   TEXT DEFAULT '',
  street     TEXT DEFAULT '',
  building   TEXT DEFAULT '',
  zip        TEXT DEFAULT '',
  extra      TEXT DEFAULT '',
  is_default INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_addresses_account ON addresses(account_id);

-- الملف الشخصي: صورة + تحقق الجوال (ترحيل ٢٠٢٦-١٢-٢٢)
ALTER TABLE accounts ADD COLUMN avatar TEXT;                 -- base64 لصورة ٤٠٠×٤٠٠ webp (٤٠٠ كيلوبايت أقصى)
ALTER TABLE accounts ADD COLUMN avatar_mime TEXT;
ALTER TABLE accounts ADD COLUMN avatar_v INTEGER NOT NULL DEFAULT 0;
ALTER TABLE accounts ADD COLUMN phone_verified INTEGER NOT NULL DEFAULT 0; -- قديم
ALTER TABLE accounts ADD COLUMN phone_status TEXT NOT NULL DEFAULT 'none'; -- none | manual | otp

-- ربط طلب المتجر بطلب KSA Drop للتتبع
ALTER TABLE orders ADD COLUMN ksa_order_id TEXT;
ALTER TABLE orders ADD COLUMN ksa_order_number TEXT;


-- عدّاد رسائل المساعد الذكي (حد لكل IP في الساعة)
CREATE TABLE IF NOT EXISTS chat_hits (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ip TEXT,
  ts TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_chat_hits_ip ON chat_hits(ip, ts);


-- أسعار المتجر (المصدر الوحيد لحساب الطلبات) — sku قد يكون كود المورد أو المعرّف العام WS-XXXXXX
CREATE TABLE IF NOT EXISTS catalog (
  sku        TEXT PRIMARY KEY,
  price      REAL NOT NULL,
  active     INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS recommendation_consent (
  account_id TEXT PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,
  notice TEXT NOT NULL,
  enabled_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS recommendation_events (
  account_id TEXT NOT NULL REFERENCES recommendation_consent(account_id) ON DELETE CASCADE,
  sku TEXT NOT NULL,
  action TEXT NOT NULL CHECK (action IN ('view','add','order')),
  seen_at INTEGER NOT NULL,
  PRIMARY KEY(account_id,sku,action)
);
CREATE INDEX IF NOT EXISTS idx_rec_account_time ON recommendation_events(account_id,seen_at DESC);
CREATE INDEX IF NOT EXISTS idx_rec_expiry ON recommendation_events(seen_at);

-- Checkout: local collection and verified fulfillment data.
ALTER TABLE orders ADD COLUMN address_status TEXT NOT NULL DEFAULT 'legacy' CHECK(address_status IN ('legacy','pending','manual_verified','spl_verified'));
ALTER TABLE orders ADD COLUMN national_code TEXT;
ALTER TABLE orders ADD COLUMN confirmed_address TEXT;
CREATE TRIGGER IF NOT EXISTS block_unverified_fulfillment
BEFORE UPDATE OF status, ksa_order_id, ksa_order_number ON orders
WHEN OLD.address_status='pending' AND NEW.address_status='pending'
 AND (NEW.status IN ('confirmed','shipped','delivered') OR coalesce(NEW.ksa_order_id,'')<>'' OR coalesce(NEW.ksa_order_number,'')<>'')
BEGIN SELECT RAISE(ABORT, 'address verification required'); END;
