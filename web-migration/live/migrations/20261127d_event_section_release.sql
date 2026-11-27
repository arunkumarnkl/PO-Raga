CREATE TABLE IF NOT EXISTS ops_event_section_release (
 event_id TEXT NOT NULL, section_id TEXT NOT NULL, fingerprint TEXT NOT NULL,
 state TEXT NOT NULL CHECK(state IN ('released','review')), reason TEXT NOT NULL DEFAULT '',
 updated_by TEXT NOT NULL, updated_at INTEGER NOT NULL DEFAULT (unixepoch()),
 PRIMARY KEY(event_id,section_id)
);
