-- Additive internal departmental notification configuration; no default recipients.
CREATE TABLE IF NOT EXISTS ops_handover_email_settings (
 singleton INTEGER PRIMARY KEY CHECK(singleton=1),
 revision INTEGER NOT NULL CHECK(revision>=1),
 recipients TEXT NOT NULL CHECK(json_valid(recipients)),
 automatic_departments TEXT NOT NULL DEFAULT '[]' CHECK(json_valid(automatic_departments)),
 updated_by TEXT NOT NULL,
 updated_at INTEGER NOT NULL DEFAULT (unixepoch())
);
