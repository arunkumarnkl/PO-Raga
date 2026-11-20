CREATE TABLE IF NOT EXISTS po_role_policies (
 role TEXT PRIMARY KEY CHECK(role IN ('Admin','GM','Planner','Finance')),
 permissions_json TEXT NOT NULL,
 revision INTEGER NOT NULL CHECK(revision>0),
 updated_by TEXT NOT NULL REFERENCES auth_users(id),
 updated_at INTEGER NOT NULL
);
