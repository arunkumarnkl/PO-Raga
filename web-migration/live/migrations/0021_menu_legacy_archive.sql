-- Additive archive tables for the original Menu Studio live D1.
-- Never import password hashes, salts or active staff sessions.
-- Invitation hashes are preserved ONLY as legacy audit metadata; unified login
-- and client redemptions must not use them until route permissions are verified.
CREATE TABLE IF NOT EXISTS ms_legacy_users (
 id TEXT PRIMARY KEY,
 email TEXT NOT NULL,
 display_name TEXT NOT NULL,
 role TEXT NOT NULL,
 active INTEGER NOT NULL,
 created_at TEXT,
 updated_at TEXT,
 imported_at INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE INDEX IF NOT EXISTS idx_ms_legacy_users_email ON ms_legacy_users(email);

CREATE TABLE IF NOT EXISTS ms_legacy_staff_invites (
 id TEXT PRIMARY KEY,
 token_hash TEXT NOT NULL,
 role TEXT NOT NULL,
 label TEXT NOT NULL,
 max_uses INTEGER NOT NULL,
 use_count INTEGER NOT NULL DEFAULT 0,
 expires_at TEXT NOT NULL,
 revoked_at TEXT,
 created_by_legacy_id TEXT,
 created_at TEXT,
 imported_at INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE TABLE IF NOT EXISTS ms_legacy_staff_registrations (
 id TEXT PRIMARY KEY,
 invite_id TEXT,
 legacy_user_id TEXT,
 email TEXT,
 display_name TEXT,
 status TEXT NOT NULL,
 reviewed_at TEXT,
 reviewed_by_legacy_id TEXT,
 created_at TEXT,
 imported_at INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE TABLE IF NOT EXISTS ms_border_designs (
 id TEXT PRIMARY KEY,
 owner_key TEXT NOT NULL,
 name TEXT NOT NULL,
 image TEXT NOT NULL,
 prompt TEXT NOT NULL DEFAULT '',
 created_at TEXT
);
CREATE TABLE IF NOT EXISTS ms_border_generation_requests (
 id TEXT PRIMARY KEY,
 owner_key TEXT NOT NULL,
 day TEXT NOT NULL,
 created_at TEXT
);
-- Keep all historically referenced user IDs even if they are not mapped to PO users.
ALTER TABLE ms_events ADD COLUMN legacy_created_by TEXT;
ALTER TABLE ms_events ADD COLUMN legacy_updated_by TEXT;
ALTER TABLE ms_design_submissions ADD COLUMN legacy_reviewed_by TEXT;
ALTER TABLE ms_audit_log ADD COLUMN legacy_actor_user_id TEXT;
ALTER TABLE ms_audit_log ADD COLUMN legacy_actor_role TEXT;
ALTER TABLE ms_audit_log ADD COLUMN legacy_created_at TEXT;
-- Source settings may be arrays and string JSON values as well as objects.
-- Preserve original keys without replacing or overwriting existing PO settings.
