-- Event-owned task deadlines; reset keeps the revision to reject stale edits.
CREATE TABLE IF NOT EXISTS ops_event_task_deadline_override (
 event_id TEXT NOT NULL,
 task_key TEXT NOT NULL CHECK(length(task_key) BETWEEN 1 AND 256),
 revision INTEGER NOT NULL CHECK(revision>=1),
 mode TEXT NOT NULL CHECK(mode IN ('inherit','fixed','relative','none')),
 due_date TEXT,
 days_before INTEGER,
 updated_by TEXT NOT NULL,
 updated_at INTEGER NOT NULL DEFAULT (unixepoch()),
 PRIMARY KEY(event_id,task_key),
 CHECK((mode='fixed' AND due_date IS NOT NULL AND days_before IS NULL) OR
 (mode='relative' AND due_date IS NULL AND days_before BETWEEN 0 AND 365 AND days_before IS NOT NULL) OR
 (mode IN ('inherit','none') AND due_date IS NULL AND days_before IS NULL))
);
