-- Recoverable, explicitly selected event removal. Never delete financial,
-- issued, approved or client evidence. Files in private storage are retained.
CREATE TABLE IF NOT EXISTS ops_event_removal_archive (
 id TEXT PRIMARY KEY,
 event_id TEXT NOT NULL,
 event_json TEXT NOT NULL CHECK(json_valid(event_json)),
 venue_json TEXT,
 plan_json TEXT NOT NULL CHECK(json_valid(plan_json)),
 sheet_json TEXT,
 sheet_action TEXT NOT NULL CHECK(sheet_action IN ('keep','sheet','files')),
 menu_id TEXT,
 menu_revision INTEGER,
 menu_status TEXT,
 menu_archived INTEGER NOT NULL DEFAULT 0 CHECK(menu_archived IN (0,1)),
 po_id TEXT,
 po_revision INTEGER,
 po_status TEXT,
 po_archived INTEGER NOT NULL DEFAULT 0 CHECK(po_archived IN (0,1)),
 po_stamp TEXT,
 removed_by TEXT NOT NULL,
 removed_at INTEGER NOT NULL DEFAULT (unixepoch()),
 restored_by TEXT,
 restored_at INTEGER,
 restore_token TEXT
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_ops_event_removal_active ON ops_event_removal_archive(event_id) WHERE restored_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_ops_event_removal_po ON ops_event_removal_archive(po_id,restored_at);
