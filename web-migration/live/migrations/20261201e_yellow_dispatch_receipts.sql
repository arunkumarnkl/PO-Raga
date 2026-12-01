-- Separate Yellow receipts; existing Green/Purple receipt constraints and data remain intact.
CREATE TABLE IF NOT EXISTS ops_yellow_dispatch_receipts (
 event_id TEXT PRIMARY KEY,
 fingerprint TEXT NOT NULL,
 prepared_at INTEGER NOT NULL,
 prepared_by TEXT NOT NULL,
 printed_at INTEGER,
 printed_by TEXT,
 last_printed_fingerprint TEXT
);
