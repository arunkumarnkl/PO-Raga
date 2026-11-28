-- Separate amendment workspace: never unlock or overwrite active final records.
CREATE TABLE IF NOT EXISTS ops_event_amendment_drafts (
 event_id TEXT PRIMARY KEY,
 base_revision INTEGER NOT NULL CHECK(base_revision>=1),
 revision INTEGER NOT NULL CHECK(revision>=1),
 reason TEXT NOT NULL,
 patch TEXT NOT NULL CHECK(json_valid(patch)),
 updated_by TEXT NOT NULL,
 updated_at INTEGER NOT NULL DEFAULT (unixepoch()),
 FOREIGN KEY(event_id,base_revision) REFERENCES ops_event_release_history(event_id,sheet_revision)
);
