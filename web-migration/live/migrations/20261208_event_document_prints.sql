-- Latest confirmed issue of each recipient-specific Event Sheet.
CREATE TABLE IF NOT EXISTS ops_event_document_prints (
 event_id TEXT NOT NULL,
 kind TEXT NOT NULL CHECK(kind IN ('planner','client','venue','operations','staffing')),
 fingerprint TEXT NOT NULL,
 sheet_revision INTEGER NOT NULL,
 document_revision INTEGER NOT NULL DEFAULT 1,
 printed_at INTEGER NOT NULL,
 printed_by TEXT NOT NULL,
 PRIMARY KEY(event_id,kind)
);
