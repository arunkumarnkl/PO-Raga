CREATE TABLE IF NOT EXISTS ops_sheet_history (
 event_id TEXT NOT NULL, revision INTEGER NOT NULL, status TEXT NOT NULL, payload TEXT NOT NULL,
 planner_approved_at INTEGER, client_approved_at INTEGER, updated_by TEXT NOT NULL, updated_at INTEGER NOT NULL,
 PRIMARY KEY(event_id,revision)
);
INSERT OR IGNORE INTO ops_sheet_history SELECT event_id,revision,status,payload,planner_approved_at,client_approved_at,updated_by,updated_at FROM ops_event_sheet;
CREATE TRIGGER IF NOT EXISTS sheet_history_insert AFTER INSERT ON ops_event_sheet BEGIN
 INSERT INTO ops_sheet_history VALUES(NEW.event_id,NEW.revision,NEW.status,NEW.payload,NEW.planner_approved_at,NEW.client_approved_at,NEW.updated_by,NEW.updated_at)
 ON CONFLICT(event_id,revision) DO NOTHING;
END;
CREATE TRIGGER IF NOT EXISTS sheet_history_update AFTER UPDATE ON ops_event_sheet WHEN NEW.revision>OLD.revision BEGIN
 INSERT INTO ops_sheet_history VALUES(NEW.event_id,NEW.revision,NEW.status,NEW.payload,NEW.planner_approved_at,NEW.client_approved_at,NEW.updated_by,NEW.updated_at);
END;
CREATE TRIGGER IF NOT EXISTS sheet_history_delete AFTER DELETE ON ops_event_sheet BEGIN
 DELETE FROM ops_sheet_history WHERE event_id=OLD.event_id;
END;
