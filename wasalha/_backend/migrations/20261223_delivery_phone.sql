-- Run once on an existing D1 database. New databases already have this column in schema.sql.
ALTER TABLE accounts ADD COLUMN delivery_phone TEXT;
