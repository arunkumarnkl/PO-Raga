-- Independent planner-to-Finance extra-charge handover. No financial posting.
CREATE TABLE IF NOT EXISTS r22_extra_charge_releases (
 event_id TEXT PRIMARY KEY,
 fingerprint TEXT NOT NULL,
 released_by TEXT NOT NULL,
 released_at INTEGER NOT NULL DEFAULT (unixepoch())
);
