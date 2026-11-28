-- Finance-only manual tasks; never mutate invoices, payments or planner task records.
CREATE TABLE IF NOT EXISTS ops_finance_custom_task (
 event_id TEXT NOT NULL,
 id TEXT NOT NULL,
 revision INTEGER NOT NULL CHECK(revision>=1),
 title TEXT NOT NULL CHECK(length(title) BETWEEN 1 AND 160),
 note TEXT NOT NULL DEFAULT '',
 due_date TEXT,
 status TEXT NOT NULL CHECK(status IN ('pending','completed')),
 completion_evidence TEXT,
 completed_by TEXT,
 completed_at INTEGER,
 created_by TEXT NOT NULL,
 created_at INTEGER NOT NULL DEFAULT (unixepoch()),
 updated_by TEXT NOT NULL,
 updated_at INTEGER NOT NULL DEFAULT (unixepoch()),
 PRIMARY KEY(event_id,id),
 CHECK((status='pending' AND completion_evidence IS NULL AND completed_by IS NULL AND completed_at IS NULL) OR
 (status='completed' AND completion_evidence IS NOT NULL AND completed_by IS NOT NULL AND completed_at IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS ops_finance_custom_task_status ON ops_finance_custom_task(event_id,status);
