-- Additive, rerunnable migration. Does not change existing tables or records.
CREATE TABLE IF NOT EXISTS border_designs (
 id TEXT PRIMARY KEY,
 owner_key TEXT NOT NULL,
 name TEXT NOT NULL,
 image TEXT NOT NULL CHECK(length(image)<=45000),
 prompt TEXT NOT NULL DEFAULT '',
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS border_designs_owner ON border_designs(owner_key,created_at);
CREATE TABLE IF NOT EXISTS border_generation_requests (
 id TEXT PRIMARY KEY,
 owner_key TEXT NOT NULL,
 day TEXT NOT NULL,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS border_requests_day_owner ON border_generation_requests(day,owner_key);
