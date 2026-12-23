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
