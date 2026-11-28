-- Event-scoped recipient review only. No public access, credentials or email transmission.
CREATE TABLE IF NOT EXISTS ops_venue_handover_recipient (
 event_id TEXT PRIMARY KEY,
 revision INTEGER NOT NULL CHECK(revision>=1),
 sheet_revision INTEGER NOT NULL CHECK(sheet_revision>=1),
 snapshot_hash TEXT NOT NULL CHECK(length(snapshot_hash)=64),
 recipient_email TEXT NOT NULL,
 status TEXT NOT NULL CHECK(status IN ('reviewed','revoked')),
 updated_by TEXT NOT NULL,
 updated_at INTEGER NOT NULL DEFAULT (unixepoch())
);
