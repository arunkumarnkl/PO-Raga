CREATE TABLE IF NOT EXISTS ops_temporary_menu_drafts (
 id TEXT PRIMARY KEY,
 owner_id TEXT NOT NULL,
 title TEXT NOT NULL,
 revision INTEGER NOT NULL CHECK(revision>=1),
 payload TEXT NOT NULL CHECK(json_valid(payload)),
 updated_at INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE INDEX IF NOT EXISTS ops_temporary_menu_owner ON ops_temporary_menu_drafts(owner_id,updated_at);
