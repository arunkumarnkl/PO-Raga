-- Additive Hub workflows. No existing planning or financial tables are altered.
CREATE TABLE IF NOT EXISTS hub_event_conversions (
 record_id TEXT PRIMARY KEY REFERENCES hub_records(id),
 event_id TEXT NOT NULL UNIQUE,
 record_revision INTEGER NOT NULL,
 planning_revision INTEGER NOT NULL,
 created_by TEXT NOT NULL,
 created_at INTEGER NOT NULL
);
CREATE TRIGGER IF NOT EXISTS hub_event_conversion_guard
BEFORE INSERT ON hub_event_conversions
BEGIN
 SELECT CASE WHEN NOT EXISTS (
  SELECT 1 FROM hub_records WHERE id=NEW.record_id AND revision=NEW.record_revision
   AND json_extract(payload,'$.status')='Accepted'
   AND COALESCE(json_extract(payload,'$.eventId'),'')=''
 ) THEN RAISE(ABORT,'HUB_CONVERSION_CONFLICT') END;
 SELECT CASE WHEN COALESCE((SELECT revision FROM weekly_planning_state WHERE singleton=1),0)<>NEW.planning_revision
  THEN RAISE(ABORT,'HUB_CONVERSION_CONFLICT') END;
END;
CREATE TABLE IF NOT EXISTS hub_takeaway_orders (
 id TEXT PRIMARY KEY,
 owner_id TEXT NOT NULL,
 payload TEXT NOT NULL,
 revision INTEGER NOT NULL DEFAULT 1,
 created_at INTEGER NOT NULL,
 updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS hub_takeaway_owner_updated ON hub_takeaway_orders(owner_id,updated_at);
CREATE TABLE IF NOT EXISTS hub_takeaway_audit (
 id TEXT PRIMARY KEY,
 order_id TEXT NOT NULL REFERENCES hub_takeaway_orders(id),
 actor_id TEXT NOT NULL,
 action TEXT NOT NULL,
 created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS hub_takeaway_audit_order ON hub_takeaway_audit(order_id,created_at);
