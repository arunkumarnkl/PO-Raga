-- Additive only. Apply to a test database before any production migration.
CREATE TABLE IF NOT EXISTS hub_records (
 id TEXT PRIMARY KEY,
 owner_id TEXT NOT NULL,
 payload TEXT NOT NULL,
 revision INTEGER NOT NULL DEFAULT 1,
 created_at INTEGER NOT NULL,
 updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS hub_records_owner_updated ON hub_records(owner_id,updated_at);
CREATE TABLE IF NOT EXISTS hub_record_audit (
 id TEXT PRIMARY KEY,
 record_id TEXT NOT NULL REFERENCES hub_records(id),
 actor_id TEXT NOT NULL,
 action TEXT NOT NULL,
 created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS hub_record_audit_record ON hub_record_audit(record_id,created_at);
