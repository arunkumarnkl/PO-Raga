-- Bounded per-grant request counter. Unknown tokens never create rows.
CREATE TABLE IF NOT EXISTS ops_venue_handover_throttle (
 event_id TEXT PRIMARY KEY,
 grant_revision INTEGER NOT NULL CHECK(grant_revision>=1),
 window_start INTEGER NOT NULL,
 attempts INTEGER NOT NULL CHECK(attempts>=1)
);
