-- Additive, global relative-date rules. No deadlines imposed by migration.
CREATE TABLE IF NOT EXISTS ops_task_deadline_settings (
 singleton INTEGER PRIMARY KEY CHECK(singleton=1),
 revision INTEGER NOT NULL CHECK(revision>=1),
 rules TEXT NOT NULL CHECK(json_valid(rules)),
 updated_by TEXT NOT NULL,
 updated_at INTEGER NOT NULL DEFAULT (unixepoch())
);
