CREATE TABLE IF NOT EXISTS po_workspace_settings (
 singleton INTEGER PRIMARY KEY CHECK (singleton = 1),
 navigation TEXT NOT NULL CHECK (navigation IN ('tabs','wizard','workbench')),
 theme TEXT NOT NULL CHECK (theme IN ('plum','sage','gold')),
 updated_by TEXT NOT NULL REFERENCES auth_users(id),
 updated_at INTEGER NOT NULL
);
