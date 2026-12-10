-- Completion tracks the existing Kitchen quantity basis, not a second quantity ledger.
CREATE TABLE IF NOT EXISTS r22_mise_en_place_completion (
 event_id TEXT PRIMARY KEY,
 fingerprint TEXT NOT NULL,
 completed INTEGER NOT NULL CHECK(completed IN (0,1)),
 revision INTEGER NOT NULL CHECK(revision>=1),
 updated_by TEXT NOT NULL,
 updated_at INTEGER NOT NULL DEFAULT (unixepoch())
);
