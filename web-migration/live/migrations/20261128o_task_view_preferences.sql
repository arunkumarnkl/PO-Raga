-- Display preferences cannot grant access or change derived completion.
CREATE TABLE IF NOT EXISTS ops_task_view_preference (
 scope TEXT NOT NULL CHECK(scope IN ('role','user')),
 subject TEXT NOT NULL,
 view_name TEXT NOT NULL CHECK(view_name IN ('planner','finance')),
 revision INTEGER NOT NULL CHECK(revision>=1),
 default_filter TEXT CHECK(default_filter IN ('all','overdue','today','review','no-deadline')),
 categories TEXT CHECK(categories IS NULL OR json_valid(categories)),
 updated_by TEXT NOT NULL,
 updated_at INTEGER NOT NULL DEFAULT (unixepoch()),
 PRIMARY KEY(scope,subject,view_name)
);
