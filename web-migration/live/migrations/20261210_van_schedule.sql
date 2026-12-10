-- One transport record per planning event; preserve independent transport overrides.
CREATE TABLE IF NOT EXISTS r22_van_schedule (
 event_id TEXT PRIMARY KEY,
 revision INTEGER NOT NULL CHECK(revision>=1),
 payload TEXT NOT NULL,
 updated_by TEXT NOT NULL,
 updated_at INTEGER NOT NULL DEFAULT (unixepoch())
);
