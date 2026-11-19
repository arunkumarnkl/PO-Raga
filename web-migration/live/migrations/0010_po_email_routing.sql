CREATE TABLE IF NOT EXISTS po_email_routing (
 singleton INTEGER PRIMARY KEY CHECK (singleton = 1),
 staffing_to TEXT NOT NULL DEFAULT 'Kumar@ragasaan.com',
 po_to TEXT NOT NULL DEFAULT 'eventsteam4@ragasaan.com',
 updated_by TEXT REFERENCES auth_users(id),
 updated_at INTEGER NOT NULL
);
INSERT OR IGNORE INTO po_email_routing (singleton,staffing_to,po_to,updated_by,updated_at)
VALUES (1,'Kumar@ragasaan.com','eventsteam4@ragasaan.com',NULL,0);
