CREATE TABLE IF NOT EXISTS po_email_accounts (
 singleton INTEGER PRIMARY KEY CHECK (singleton=1),
 gmail_address TEXT NOT NULL DEFAULT '',
 outlook_address TEXT NOT NULL DEFAULT 'kumar@ragasaan.com',
 internal_to TEXT NOT NULL DEFAULT '',
 gmail_refresh_sealed TEXT,
 revision INTEGER NOT NULL DEFAULT 0,
 last_test_at INTEGER NOT NULL DEFAULT 0
);
INSERT OR IGNORE INTO po_email_accounts (singleton,gmail_address) VALUES (1,'arun86nkl@gmail.com');

CREATE TABLE IF NOT EXISTS po_email_google_state (
 state_hash TEXT PRIMARY KEY,
 browser_hash TEXT NOT NULL,
 verifier TEXT NOT NULL,
 session_hash TEXT NOT NULL REFERENCES auth_sessions(token_hash) ON DELETE CASCADE,
 config_revision INTEGER NOT NULL,
 expires_at INTEGER NOT NULL
);
