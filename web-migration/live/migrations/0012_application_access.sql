-- Add Finance membership and explicit login-to-planner mapping without changing
-- existing auth IDs, hashes, orders, or the legacy role constraints.
CREATE TABLE IF NOT EXISTS auth_staff_access (
 user_id TEXT PRIMARY KEY REFERENCES auth_users(id) ON DELETE CASCADE,
 finance INTEGER NOT NULL DEFAULT 0 CHECK(finance IN (0,1)),
 planner_contact_id TEXT NOT NULL DEFAULT ''
);
CREATE UNIQUE INDEX IF NOT EXISTS auth_staff_access_unique_contact
 ON auth_staff_access(planner_contact_id) WHERE planner_contact_id<>'';
