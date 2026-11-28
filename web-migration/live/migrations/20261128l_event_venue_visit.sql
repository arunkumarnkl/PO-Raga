-- Internal appointment record; no change to approved Event Sheet payloads.
CREATE TABLE IF NOT EXISTS ops_event_venue_visit (
 event_id TEXT PRIMARY KEY,
 venue_id TEXT NOT NULL,
 revision INTEGER NOT NULL CHECK(revision>=1),
 status TEXT NOT NULL CHECK(status IN ('not-required','requested','booked','completed')),
 visit_date TEXT,
 visit_time TEXT NOT NULL DEFAULT '',
 note TEXT NOT NULL DEFAULT '',
 evidence TEXT NOT NULL DEFAULT '',
 updated_by TEXT NOT NULL,
 updated_at INTEGER NOT NULL DEFAULT (unixepoch()),
 CHECK((status IN ('booked','completed') AND visit_date IS NOT NULL) OR
 (status IN ('not-required','requested') AND visit_date IS NULL AND visit_time='')),
 CHECK((status='completed' AND length(trim(evidence))>0) OR (status<>'completed' AND evidence=''))
);
