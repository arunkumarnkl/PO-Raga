-- Kitchen has an independent policy because the existing PO role-policy table
-- deliberately only accepts Admin / GM / Planner / Finance.
-- Kitchen users remain ordinary authenticated accounts, with assignment recorded
-- in ops_team_access (migration 0019); no risky auth_users table rebuild.
CREATE TABLE IF NOT EXISTS ops_kitchen_role_policies (
 role TEXT PRIMARY KEY CHECK(role='Kitchen'),
 permissions_json TEXT NOT NULL,
 revision INTEGER NOT NULL CHECK(revision>0),
 updated_by TEXT NOT NULL REFERENCES auth_users(id),
 updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_ops_kitchen_access_role
 ON ops_team_access(team_role, user_id);
