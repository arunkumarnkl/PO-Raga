-- Private staged imports. No product or offer rows are modified by this migration.
CREATE TABLE IF NOT EXISTS ops_supplier_matching_drafts (
 actor_id TEXT PRIMARY KEY,
 revision INTEGER NOT NULL DEFAULT 1 CHECK(revision>=1),
 payload TEXT NOT NULL,
 updated_at INTEGER NOT NULL DEFAULT (unixepoch())
);
