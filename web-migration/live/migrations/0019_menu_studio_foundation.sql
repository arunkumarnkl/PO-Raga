-- Menu Studio integration, stage 1: ADDITIVE TABLES ONLY.
-- The Menu Studio Security Worker database remains intact; no cross-D1 access,
-- credentials, session tokens, passwords, or client invitation secrets are copied.
-- Run only after D1 backup/Time Travel bookmark, with approved event/user mappings.
CREATE TABLE IF NOT EXISTS ms_events (
 id TEXT PRIMARY KEY,
 planning_event_id TEXT,
 legacy_planner_user_id TEXT,
 owner_po_user_id TEXT REFERENCES auth_users(id) ON DELETE SET NULL,
 name TEXT NOT NULL,
 event_date TEXT,
 venue TEXT,
 party_no TEXT,
 status TEXT NOT NULL DEFAULT 'draft'
   CHECK(status IN ('draft','review','approved','archived')),
 event_json TEXT NOT NULL CHECK(json_valid(event_json)),
 legacy_created_at TEXT,
 legacy_updated_at TEXT,
 imported_at INTEGER NOT NULL DEFAULT (unixepoch()),
 updated_at INTEGER NOT NULL DEFAULT (unixepoch()),
 revision INTEGER NOT NULL DEFAULT 1 CHECK(revision>0)
);
CREATE INDEX IF NOT EXISTS idx_ms_events_planning ON ms_events(planning_event_id);
CREATE INDEX IF NOT EXISTS idx_ms_events_owner ON ms_events(owner_po_user_id,updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_ms_events_date ON ms_events(event_date);

-- Manual, audited identity mapping; never guess from display name or email.
-- Legacy login hashes/sessions are NOT imported to the unified PO authentication.
CREATE TABLE IF NOT EXISTS ms_user_mappings (
 legacy_user_id TEXT PRIMARY KEY,
 po_user_id TEXT NOT NULL REFERENCES auth_users(id) ON DELETE RESTRICT,
 verified_by TEXT NOT NULL REFERENCES auth_users(id),
 verified_at INTEGER NOT NULL DEFAULT (unixepoch()),
 note TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_ms_user_mapping_po ON ms_user_mappings(po_user_id);

-- Hashed invitations retained only for continuity and explicit server validation.
-- Legacy links remain on the old Worker until the new client endpoint is verified.
CREATE TABLE IF NOT EXISTS ms_client_links (
 id TEXT PRIMARY KEY,
 menu_event_id TEXT NOT NULL REFERENCES ms_events(id) ON DELETE CASCADE,
 token_hash TEXT NOT NULL UNIQUE,
 label TEXT,
 expires_at TEXT NOT NULL,
 revoked_at TEXT,
 legacy_created_by TEXT,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_ms_client_links_event ON ms_client_links(menu_event_id);

CREATE TABLE IF NOT EXISTS ms_design_submissions (
 id TEXT PRIMARY KEY,
 menu_event_id TEXT NOT NULL REFERENCES ms_events(id) ON DELETE CASCADE,
 client_link_id TEXT REFERENCES ms_client_links(id) ON DELETE SET NULL,
 revision INTEGER NOT NULL DEFAULT 1 CHECK(revision>0),
 design_json TEXT NOT NULL CHECK(json_valid(design_json)),
 status TEXT NOT NULL DEFAULT 'submitted'
   CHECK(status IN ('draft','submitted','approved','changes_requested','rejected')),
 submitted_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 reviewed_at TEXT,
 reviewed_by_po_user_id TEXT REFERENCES auth_users(id) ON DELETE SET NULL,
 review_note TEXT
);
CREATE INDEX IF NOT EXISTS idx_ms_design_submissions_event ON ms_design_submissions(menu_event_id,submitted_at DESC);

CREATE TABLE IF NOT EXISTS ms_settings (
 key TEXT PRIMARY KEY,
 value_json TEXT NOT NULL CHECK(json_valid(value_json)),
 updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 updated_by_po_user_id TEXT REFERENCES auth_users(id) ON DELETE SET NULL
);
CREATE TABLE IF NOT EXISTS ms_audit_log (
 id TEXT PRIMARY KEY,
 menu_event_id TEXT REFERENCES ms_events(id) ON DELETE SET NULL,
 actor_po_user_id TEXT REFERENCES auth_users(id) ON DELETE SET NULL,
 actor_type TEXT NOT NULL CHECK(actor_type IN ('admin','staff','client','migration')),
 action TEXT NOT NULL,
 target_type TEXT,
 target_id TEXT,
 details_json TEXT NOT NULL DEFAULT '{}' CHECK(json_valid(details_json)),
 created_at INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE INDEX IF NOT EXISTS idx_ms_audit_event ON ms_audit_log(menu_event_id,created_at DESC);

CREATE TABLE IF NOT EXISTS ms_import_batches (
 id TEXT PRIMARY KEY,
 status TEXT NOT NULL DEFAULT 'staged'
   CHECK(status IN ('staged','verified','committed','rolled_back')),
 source_schema_version TEXT,
 source_event_count INTEGER NOT NULL DEFAULT 0,
 source_client_link_count INTEGER NOT NULL DEFAULT 0,
 source_design_count INTEGER NOT NULL DEFAULT 0,
 notes TEXT NOT NULL DEFAULT '',
 created_by TEXT NOT NULL REFERENCES auth_users(id),
 created_at INTEGER NOT NULL DEFAULT (unixepoch()),
 committed_at INTEGER
);
