-- Explicit account-bound reminder settings; absence of settings means disabled.
CREATE TABLE IF NOT EXISTS ops_task_email_reminder (
 user_id TEXT NOT NULL,
 view_name TEXT NOT NULL CHECK(view_name IN ('planner','finance')),
 revision INTEGER NOT NULL CHECK(revision>=1),
 enabled INTEGER NOT NULL CHECK(enabled IN (0,1)),
 recipient TEXT NOT NULL,
 local_hour INTEGER NOT NULL CHECK(local_hour BETWEEN 0 AND 23),
 weekdays_only INTEGER NOT NULL CHECK(weekdays_only IN (0,1)),
 include_overdue INTEGER NOT NULL CHECK(include_overdue IN (0,1)),
 include_today INTEGER NOT NULL CHECK(include_today IN (0,1)),
 scope_binding TEXT NOT NULL CHECK(length(scope_binding)=64),
 updated_by TEXT NOT NULL,
 updated_at INTEGER NOT NULL DEFAULT (unixepoch()),
 PRIMARY KEY(user_id,view_name),
 CHECK(enabled=0 OR (length(recipient)>0 AND (include_overdue=1 OR include_today=1)))
);
CREATE INDEX IF NOT EXISTS ops_task_email_reminder_due ON ops_task_email_reminder(enabled,local_hour,user_id);

-- Daily claim prevents repeated processing and keeps uncertain submissions visible.
CREATE TABLE IF NOT EXISTS ops_task_email_reminder_run (
 user_id TEXT NOT NULL,
 view_name TEXT NOT NULL,
 local_date TEXT NOT NULL,
 settings_revision INTEGER NOT NULL,
 state TEXT NOT NULL CHECK(state IN ('checking','empty','submitted','review')),
 reason TEXT NOT NULL DEFAULT '',
 updated_at INTEGER NOT NULL DEFAULT (unixepoch()),
 PRIMARY KEY(user_id,view_name,local_date)
);
