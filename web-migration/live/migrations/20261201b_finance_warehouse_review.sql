CREATE TABLE IF NOT EXISTS ops_finance_warehouse_review (
 event_id TEXT NOT NULL,zone TEXT NOT NULL CHECK(zone IN ('BLUE','YELLOW','PURPLE','GREEN')),
 extra_id TEXT NOT NULL,source_revision INTEGER NOT NULL,review_revision INTEGER NOT NULL DEFAULT 1,
 item_name TEXT NOT NULL,quantity INTEGER NOT NULL CHECK(quantity>0),unit TEXT NOT NULL,hall TEXT NOT NULL,
 reviewed_by TEXT NOT NULL,reviewed_at INTEGER NOT NULL DEFAULT (unixepoch()),
 PRIMARY KEY(event_id,zone,extra_id)
);
