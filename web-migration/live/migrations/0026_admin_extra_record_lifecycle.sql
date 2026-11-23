-- Universal additional-record lifecycle: permanent catalogue records or
-- event/date-limited temporary records. Existing master data is preserved.
-- Native warehouse/kitchen item types are linked through the immutable item_id.
CREATE TABLE IF NOT EXISTS ops_admin_extra_records (
 id TEXT PRIMARY KEY,
 record_type TEXT NOT NULL CHECK(record_type IN
  ('Blue Zone','Purple Zone','Green Zone','Products','Food Dishes','Drinks Recipes','Venues','Suppliers','Staff Contacts','Other')),
 record_name TEXT NOT NULL,
 name_key TEXT NOT NULL,
 category TEXT NOT NULL DEFAULT '',
 unit TEXT NOT NULL DEFAULT 'Each',
 description TEXT NOT NULL DEFAULT '',
 record_scope TEXT NOT NULL CHECK(record_scope IN ('Permanent','Temporary')),
 event_id TEXT,
 valid_from TEXT,
 valid_to TEXT,
 native_status TEXT NOT NULL CHECK(native_status IN ('Integrated','Reference Only')),
 active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1)),
 revision INTEGER NOT NULL DEFAULT 1 CHECK(revision>=1),
 created_by TEXT NOT NULL REFERENCES auth_users(id),
 updated_by TEXT NOT NULL REFERENCES auth_users(id),
 created_at INTEGER NOT NULL DEFAULT (unixepoch()),
 updated_at INTEGER NOT NULL DEFAULT (unixepoch()),
 CHECK(record_scope='Temporary' OR (event_id IS NULL AND valid_from IS NULL AND valid_to IS NULL)),
 CHECK(record_scope='Permanent' OR (event_id IS NOT NULL OR valid_to IS NOT NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_extra_record_unique
 ON ops_admin_extra_records(record_type,name_key,record_scope,COALESCE(event_id,''),COALESCE(valid_from,''),COALESCE(valid_to,''))
 WHERE active=1;
CREATE INDEX IF NOT EXISTS idx_extra_record_visibility
 ON ops_admin_extra_records(record_type,record_scope,event_id,valid_from,valid_to,active);
-- Existing Blue Zone inventory (0025) and Kitchen catalogue (0019) are not reset.
