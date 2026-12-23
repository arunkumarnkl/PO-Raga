CREATE TABLE IF NOT EXISTS sales_profiles(
 account TEXT PRIMARY KEY, display_name TEXT NOT NULL, email TEXT NOT NULL, phone TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS sales_cases(
 id TEXT PRIMARY KEY, owner TEXT NOT NULL, rev INTEGER NOT NULL, stage TEXT NOT NULL, data TEXT NOT NULL CHECK(json_valid(data)),
 updated TEXT NOT NULL, invitation TEXT UNIQUE, expires TEXT, event_id TEXT UNIQUE
);
CREATE TABLE IF NOT EXISTS sales_records(
 case_id TEXT NOT NULL, rev INTEGER NOT NULL, actor TEXT NOT NULL, action TEXT NOT NULL, stamp TEXT NOT NULL, document TEXT NOT NULL,
 PRIMARY KEY(case_id,rev)
);
CREATE TABLE IF NOT EXISTS sales_gallery(
 id TEXT PRIMARY KEY, description TEXT NOT NULL, venue TEXT NOT NULL, cuisine TEXT NOT NULL,
 style TEXT NOT NULL, course TEXT NOT NULL, owner TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS sales_receipts(
 reference TEXT PRIMARY KEY, case_id TEXT NOT NULL, amount INTEGER NOT NULL CHECK(amount>0), method TEXT NOT NULL, actor TEXT NOT NULL, stamp TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS sales_owners ON sales_cases(owner,updated);
CREATE INDEX IF NOT EXISTS sales_payments ON sales_receipts(case_id);
CREATE TABLE IF NOT EXISTS sales_checkout(case_id TEXT PRIMARY KEY,reference TEXT UNIQUE NOT NULL,amount INTEGER NOT NULL);
