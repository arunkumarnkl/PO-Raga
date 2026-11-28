-- One current grant per event. Only digests are stored; no live route is enabled by this migration.
CREATE TABLE IF NOT EXISTS ops_venue_handover_grant (
 event_id TEXT PRIMARY KEY,
 revision INTEGER NOT NULL CHECK(revision>=1),
 recipient_revision INTEGER NOT NULL CHECK(recipient_revision>=1),
 sheet_revision INTEGER NOT NULL CHECK(sheet_revision>=1),
 snapshot_hash TEXT NOT NULL CHECK(length(snapshot_hash)=64),
 token_hash TEXT NOT NULL UNIQUE CHECK(length(token_hash)=64),
 code_hash TEXT NOT NULL CHECK(length(code_hash)=64),
 expires_at INTEGER NOT NULL,
 revoked_at INTEGER,
 created_by TEXT NOT NULL,
 created_at INTEGER NOT NULL DEFAULT (unixepoch())
);
