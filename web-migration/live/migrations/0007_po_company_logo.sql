CREATE TABLE IF NOT EXISTS po_company_logo (
 singleton INTEGER PRIMARY KEY CHECK (singleton = 1),
 data_url TEXT NOT NULL CHECK (length(data_url) <= 524320),
 updated_by TEXT NOT NULL REFERENCES auth_users(id),
 updated_at INTEGER NOT NULL
);
