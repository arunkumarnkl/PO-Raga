-- Verified against the production schema supplied 10 November 2026.
-- Execute as ONE transaction/batch during a brief pause in user management.
-- One-time migration. Do not run if role_before_chef already exists.
-- Does not drop/recreate users or any referenced table.
ALTER TABLE users RENAME COLUMN role TO role_before_chef;
ALTER TABLE users ADD COLUMN role TEXT NOT NULL DEFAULT 'planner' CHECK(role IN ('admin','planner','chef'));
UPDATE users SET role=role_before_chef;
ALTER TABLE users DROP COLUMN role_before_chef;
