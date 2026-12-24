CREATE TABLE IF NOT EXISTS event_account_entries (
 account TEXT NOT NULL, revision INTEGER NOT NULL CHECK(revision>0),
 actor TEXT NOT NULL, stamp TEXT NOT NULL, action TEXT NOT NULL,
 reference TEXT COLLATE NOCASE UNIQUE, detail TEXT NOT NULL CHECK(json_valid(detail)),
 PRIMARY KEY(account,revision)
);
