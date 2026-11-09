-- Additive admin audit and optimistic revision. Does not modify or delete orders/users.
ALTER TABLE po_master_snapshots ADD COLUMN revision INTEGER NOT NULL DEFAULT 0;
CREATE TABLE IF NOT EXISTS po_master_audit (
  audit_id TEXT PRIMARY KEY,
  dataset TEXT NOT NULL,
  operation TEXT NOT NULL,
  record_key TEXT NOT NULL,
  actor_id TEXT NOT NULL,
  before_json TEXT,
  after_json TEXT,
  revision INTEGER NOT NULL,
  changed_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_po_master_audit_dataset ON po_master_audit(dataset, changed_at);
