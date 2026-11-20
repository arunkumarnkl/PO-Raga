CREATE TABLE IF NOT EXISTS po_live_mail_settings (
 singleton INTEGER PRIMARY KEY CHECK (singleton=1),
 staffing_from TEXT NOT NULL,
 updated_by TEXT NOT NULL,
 updated_at INTEGER NOT NULL
);
