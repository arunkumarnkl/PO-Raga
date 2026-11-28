-- Additive release history. Existing final sheets remain locked by the application.
-- Legacy capture is explicitly distinguished from a snapshot made at approval time.
CREATE TABLE IF NOT EXISTS ops_event_release_history (
 event_id TEXT NOT NULL,
 sheet_revision INTEGER NOT NULL CHECK(sheet_revision>=1),
 sheet_payload TEXT NOT NULL,
 planning_revision INTEGER,
 planning_event_payload TEXT,
 planner_approved_at INTEGER NOT NULL,
 client_approved_at INTEGER NOT NULL,
 released_by TEXT NOT NULL,
 captured_at INTEGER NOT NULL DEFAULT (unixepoch()),
 provenance TEXT NOT NULL CHECK(provenance IN ('at-final-approval','legacy-capture')),
 PRIMARY KEY(event_id,sheet_revision)
);
INSERT OR IGNORE INTO ops_event_release_history(event_id,sheet_revision,sheet_payload,planning_revision,planning_event_payload,planner_approved_at,client_approved_at,released_by,provenance)
SELECT s.event_id,s.revision,s.payload,p.revision,
 (SELECT e.value FROM json_each(CASE WHEN json_valid(p.payload) THEN p.payload ELSE '{}' END,'$.events') e WHERE json_extract(e.value,'$.id')=s.event_id LIMIT 1),
 s.planner_approved_at,s.client_approved_at,s.updated_by,'legacy-capture'
FROM ops_event_sheet s LEFT JOIN weekly_planning_state p ON p.singleton=1
WHERE s.status='Final' AND s.planner_approved_at IS NOT NULL AND s.client_approved_at IS NOT NULL;
CREATE TRIGGER IF NOT EXISTS ops_capture_final_sheet_insert AFTER INSERT ON ops_event_sheet
WHEN NEW.status='Final' AND NEW.planner_approved_at IS NOT NULL AND NEW.client_approved_at IS NOT NULL
BEGIN
 INSERT OR IGNORE INTO ops_event_release_history(event_id,sheet_revision,sheet_payload,planning_revision,planning_event_payload,planner_approved_at,client_approved_at,released_by,provenance)
 SELECT NEW.event_id,NEW.revision,NEW.payload,p.revision,
  (SELECT e.value FROM json_each(CASE WHEN json_valid(p.payload) THEN p.payload ELSE '{}' END,'$.events') e WHERE json_extract(e.value,'$.id')=NEW.event_id LIMIT 1),
  NEW.planner_approved_at,NEW.client_approved_at,NEW.updated_by,'at-final-approval'
 FROM (SELECT 1) anchor LEFT JOIN weekly_planning_state p ON p.singleton=1;
END;
CREATE TRIGGER IF NOT EXISTS ops_capture_final_sheet_update AFTER UPDATE ON ops_event_sheet
WHEN NEW.status='Final' AND NEW.planner_approved_at IS NOT NULL AND NEW.client_approved_at IS NOT NULL
BEGIN
 INSERT OR IGNORE INTO ops_event_release_history(event_id,sheet_revision,sheet_payload,planning_revision,planning_event_payload,planner_approved_at,client_approved_at,released_by,provenance)
 SELECT NEW.event_id,NEW.revision,NEW.payload,p.revision,
  (SELECT e.value FROM json_each(CASE WHEN json_valid(p.payload) THEN p.payload ELSE '{}' END,'$.events') e WHERE json_extract(e.value,'$.id')=NEW.event_id LIMIT 1),
  NEW.planner_approved_at,NEW.client_approved_at,NEW.updated_by,'at-final-approval'
 FROM (SELECT 1) anchor LEFT JOIN weekly_planning_state p ON p.singleton=1;
END;
