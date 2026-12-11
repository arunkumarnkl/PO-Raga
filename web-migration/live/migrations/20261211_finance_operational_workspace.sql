CREATE TABLE IF NOT EXISTS ops_finance_event_cashbooks (
 event_id TEXT NOT NULL,
 plan_id TEXT NOT NULL,
 period_start TEXT NOT NULL,
 period_end TEXT NOT NULL,
 revision INTEGER NOT NULL DEFAULT 1 CHECK(revision > 0),
 payload TEXT NOT NULL,
 updated_by TEXT NOT NULL,
 updated_at INTEGER NOT NULL DEFAULT (unixepoch()),
 PRIMARY KEY(event_id,plan_id)
);
CREATE TABLE IF NOT EXISTS ops_finance_po_references (
 report_key TEXT PRIMARY KEY,
 event_id TEXT NOT NULL,
 invoice_reference TEXT NOT NULL DEFAULT '',
 revision INTEGER NOT NULL DEFAULT 1 CHECK(revision > 0),
 updated_by TEXT NOT NULL,
 updated_at INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE INDEX IF NOT EXISTS ops_finance_po_references_event ON ops_finance_po_references(event_id);
