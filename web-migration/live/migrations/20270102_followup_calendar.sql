CREATE TABLE IF NOT EXISTS raga_followup_tasks (
 id TEXT PRIMARY KEY,
 scope_key TEXT NOT NULL,
 revision INTEGER NOT NULL CHECK(revision>0),
 title TEXT NOT NULL,
 task_type TEXT NOT NULL,
 owner_role TEXT NOT NULL CHECK(owner_role IN ('Sales','Planner')),
 starts_local TEXT NOT NULL,
 ends_local TEXT NOT NULL,
 reminder_local TEXT,
 notes TEXT NOT NULL DEFAULT '',
 status TEXT NOT NULL CHECK(status IN ('Open','Completed','Deleted')),
 created_by TEXT NOT NULL,
 updated_by TEXT NOT NULL,
 created_at INTEGER NOT NULL DEFAULT (unixepoch()),
 updated_at INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE INDEX IF NOT EXISTS raga_followup_scope ON raga_followup_tasks(scope_key,status,starts_local);
CREATE TABLE IF NOT EXISTS studio_records(kind TEXT,id TEXT,data TEXT,rev TEXT,actor TEXT,PRIMARY KEY(kind,id));
CREATE TABLE IF NOT EXISTS studio_consent(contact TEXT,status TEXT,evidence TEXT,at INTEGER,actor TEXT);
CREATE INDEX IF NOT EXISTS raga_crm_consent_contact ON studio_consent(contact,at);
