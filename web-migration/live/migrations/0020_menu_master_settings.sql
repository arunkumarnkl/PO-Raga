-- Unified Menu Studio master editing: additive tables and optimistic revisions.
-- Run only in staging after 0019. Do NOT seed or overwrite the existing Menu Studio D1 database.
CREATE TABLE IF NOT EXISTS ms_dishes (
 id TEXT PRIMARY KEY,
 name TEXT NOT NULL CHECK(length(name) BETWEEN 1 AND 180),
 category TEXT NOT NULL CHECK(length(category) BETWEEN 1 AND 100),
 subcategory TEXT NOT NULL DEFAULT '',
 data_json TEXT NOT NULL CHECK(json_valid(data_json)),
 revision INTEGER NOT NULL DEFAULT 1 CHECK(revision >= 1),
 archived INTEGER NOT NULL DEFAULT 0 CHECK(archived IN (0,1)),
 updated_by_po_user_id TEXT REFERENCES auth_users(id) ON DELETE SET NULL,
 created_at INTEGER NOT NULL DEFAULT (unixepoch()),
 updated_at INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE INDEX IF NOT EXISTS idx_ms_dishes_active ON ms_dishes(archived,category,name);
CREATE INDEX IF NOT EXISTS idx_ms_dishes_modified ON ms_dishes(updated_at DESC);
-- ms_settings was created in 0019. Existing settings are preserved; new rows start revision 1.
ALTER TABLE ms_settings ADD COLUMN revision INTEGER NOT NULL DEFAULT 1 CHECK(revision >= 1);
