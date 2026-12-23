ALTER TABLE orders ADD COLUMN address_status TEXT NOT NULL DEFAULT 'legacy' CHECK(address_status IN ('legacy','pending','manual_verified','spl_verified'));
ALTER TABLE orders ADD COLUMN national_code TEXT;
ALTER TABLE orders ADD COLUMN confirmed_address TEXT;
CREATE TRIGGER IF NOT EXISTS block_unverified_fulfillment
BEFORE UPDATE OF status, ksa_order_id, ksa_order_number ON orders
WHEN OLD.address_status='pending' AND NEW.address_status='pending'
 AND (NEW.status IN ('confirmed','shipped','delivered') OR coalesce(NEW.ksa_order_id,'')<>'' OR coalesce(NEW.ksa_order_number,'')<>'')
BEGIN SELECT RAISE(ABORT, 'address verification required'); END;
