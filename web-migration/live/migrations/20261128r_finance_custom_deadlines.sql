-- Preserve all manually chosen dates and intentionally blank deadlines.
ALTER TABLE ops_finance_custom_task ADD COLUMN deadline_mode TEXT NOT NULL DEFAULT 'fixed' CHECK(deadline_mode IN ('fixed','inherit'));
CREATE TABLE IF NOT EXISTS ops_finance_custom_deadline (
 scope TEXT NOT NULL CHECK(scope IN ('team','user')),
 subject TEXT NOT NULL,
 revision INTEGER NOT NULL CHECK(revision>=1),
 days INTEGER CHECK(days IS NULL OR days BETWEEN 0 AND 365),
 inherit INTEGER NOT NULL DEFAULT 0 CHECK(inherit IN (0,1)),
 updated_by TEXT NOT NULL,
 updated_at INTEGER NOT NULL DEFAULT (unixepoch()),
 PRIMARY KEY(scope,subject),
 CHECK((scope='team' AND subject='Finance' AND inherit=0) OR scope='user'),
 CHECK(inherit=0 OR days IS NULL)
);
