CREATE TABLE IF NOT EXISTS po_email_templates (
 singleton INTEGER PRIMARY KEY CHECK(singleton=1),
 templates TEXT NOT NULL CHECK(json_valid(templates)),
 updated_by TEXT NOT NULL REFERENCES auth_users(id),
 updated_at INTEGER NOT NULL
);
