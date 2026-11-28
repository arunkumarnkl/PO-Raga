-- Additive, no existing rows modified. A receipt only covers the exact saved packing snapshot.
CREATE TABLE IF NOT EXISTS ops_dispatch_review_receipts (
 event_id TEXT NOT NULL,
 zone TEXT NOT NULL CHECK(zone IN ('GREEN','PURPLE')),
 fingerprint TEXT NOT NULL,
 prepared_at INTEGER NOT NULL,
 prepared_by TEXT NOT NULL,
 printed_at INTEGER,
 printed_by TEXT,
 PRIMARY KEY(event_id,zone)
);
