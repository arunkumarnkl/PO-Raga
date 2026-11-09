-- Draft PO records with unique yearly numbering and revision snapshots.
CREATE TABLE IF NOT EXISTS po_number_counters (
  year INTEGER PRIMARY KEY,
  last_value INTEGER NOT NULL CHECK(last_value>=0)
);
CREATE TABLE IF NOT EXISTS po_orders (
  id TEXT PRIMARY KEY,
  po_number TEXT NOT NULL UNIQUE,
  created_by TEXT NOT NULL REFERENCES auth_users(id),
  event_name TEXT NOT NULL,
  event_date TEXT NOT NULL,
  venue TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Draft' CHECK(status IN ('Draft','Cancelled')),
  plan_json TEXT NOT NULL,
  snapshot_json TEXT NOT NULL,
  revision INTEGER NOT NULL DEFAULT 1 CHECK(revision>=1),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_po_orders_owner ON po_orders(created_by,updated_at);
CREATE INDEX IF NOT EXISTS idx_po_orders_number ON po_orders(po_number);
CREATE TABLE IF NOT EXISTS po_order_revisions (
  order_id TEXT NOT NULL REFERENCES po_orders(id),
  revision INTEGER NOT NULL,
  changed_by TEXT NOT NULL REFERENCES auth_users(id),
  plan_json TEXT NOT NULL,
  snapshot_json TEXT NOT NULL,
  changed_at INTEGER NOT NULL,
  PRIMARY KEY(order_id,revision)
);
