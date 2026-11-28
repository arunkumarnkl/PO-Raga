-- Owner-specific deadline rules are independent of viewer preferences.
CREATE TABLE IF NOT EXISTS ops_task_owner_deadline (
 scope TEXT NOT NULL CHECK(scope IN ('role','planner')),
 subject TEXT NOT NULL,
 revision INTEGER NOT NULL CHECK(revision>=1),
 rules TEXT NOT NULL CHECK(json_valid(rules)),
 updated_by TEXT NOT NULL,
 updated_at INTEGER NOT NULL DEFAULT (unixepoch()),
 PRIMARY KEY(scope,subject)
);
