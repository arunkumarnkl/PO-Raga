-- Keep account IDs for purchase-order and revision ownership while revoking access.
CREATE TABLE IF NOT EXISTS auth_user_deletions (
  user_id TEXT PRIMARY KEY REFERENCES auth_users(id),
  deleted_by TEXT NOT NULL REFERENCES auth_users(id),
  deleted_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS auth_role_permissions (
  role TEXT PRIMARY KEY CHECK (role IN ('Standard user','Bartenders')),
  permissions_json TEXT NOT NULL CHECK (json_valid(permissions_json)),
  revision INTEGER NOT NULL CHECK (revision >= 1),
  updated_by TEXT NOT NULL REFERENCES auth_users(id),
  updated_at INTEGER NOT NULL
);
