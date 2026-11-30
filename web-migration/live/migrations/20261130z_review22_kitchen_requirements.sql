-- Separate operational requests; no issued PO, catalogue or allocation rewrite.
CREATE TABLE IF NOT EXISTS r22_kitchen_requirements (
 event_id TEXT PRIMARY KEY,
 revision INTEGER NOT NULL CHECK(revision>0),
 payload TEXT NOT NULL CHECK(json_valid(payload) AND json_type(payload)='array'),
 updated_by TEXT NOT NULL REFERENCES auth_users(id),
 updated_at INTEGER NOT NULL DEFAULT (unixepoch())
);
