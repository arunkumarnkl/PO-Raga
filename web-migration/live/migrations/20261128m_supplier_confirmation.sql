-- Evidence is bound to one saved supplier-specific order fingerprint.
CREATE TABLE IF NOT EXISTS ops_supplier_confirmation (
 event_id TEXT NOT NULL,
 kind TEXT NOT NULL CHECK(kind IN ('CCLG','Linen','Furniture','Ice')),
 supplier_key TEXT NOT NULL,
 order_hash TEXT NOT NULL CHECK(length(order_hash)=64),
 revision INTEGER NOT NULL CHECK(revision>=1),
 status TEXT NOT NULL CHECK(status IN ('confirmed','revoked')),
 evidence TEXT NOT NULL,
 updated_by TEXT NOT NULL,
 updated_at INTEGER NOT NULL DEFAULT (unixepoch()),
 PRIMARY KEY(event_id,kind,supplier_key,order_hash)
);
