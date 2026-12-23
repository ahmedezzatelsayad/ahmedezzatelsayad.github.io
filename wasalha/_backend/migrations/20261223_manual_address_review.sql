ALTER TABLE orders ADD COLUMN address_status TEXT NOT NULL DEFAULT 'legacy' CHECK(address_status IN ('legacy','pending','manual_verified','spl_verified'));
ALTER TABLE orders ADD COLUMN national_code TEXT;
ALTER TABLE orders ADD COLUMN confirmed_address TEXT;
