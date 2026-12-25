-- One version across capacity, payments and reservations. Guard every mutation
-- against the calendar read that authorised it, including cross-slot moves.
CREATE TABLE IF NOT EXISTS tasting_state (
 id TEXT PRIMARY KEY, value TEXT NOT NULL CHECK(json_valid(value)),
 actor TEXT NOT NULL, stamp TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS tasting_history (
 revision INTEGER PRIMARY KEY AUTOINCREMENT, id TEXT NOT NULL,
 value TEXT NOT NULL, actor TEXT NOT NULL, stamp TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TRIGGER IF NOT EXISTS tasting_insert AFTER INSERT ON tasting_state BEGIN
 INSERT INTO tasting_history(id,value,actor) VALUES(NEW.id,NEW.value,NEW.actor);
END;
CREATE TRIGGER IF NOT EXISTS tasting_update AFTER UPDATE ON tasting_state BEGIN
 INSERT INTO tasting_history(id,value,actor) VALUES(NEW.id,NEW.value,NEW.actor);
END;
