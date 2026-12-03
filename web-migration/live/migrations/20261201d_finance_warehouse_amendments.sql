-- Cancellation is a retained review state, not deletion.
ALTER TABLE ops_finance_warehouse_review ADD COLUMN cancelled INTEGER NOT NULL DEFAULT 0 CHECK(cancelled IN (0,1));
ALTER TABLE ops_finance_warehouse_review ADD COLUMN change_reason TEXT NOT NULL DEFAULT '';
CREATE TABLE IF NOT EXISTS ops_finance_warehouse_history (
 event_id TEXT NOT NULL,zone TEXT NOT NULL,extra_id TEXT NOT NULL,review_revision INTEGER NOT NULL,
 snapshot TEXT NOT NULL,archived_at INTEGER NOT NULL DEFAULT (unixepoch()),
 PRIMARY KEY(event_id,zone,extra_id,review_revision)
);
CREATE TRIGGER IF NOT EXISTS ops_finance_warehouse_archive_before_update
BEFORE UPDATE ON ops_finance_warehouse_review
BEGIN
 INSERT INTO ops_finance_warehouse_history(event_id,zone,extra_id,review_revision,snapshot)
 VALUES(OLD.event_id,OLD.zone,OLD.extra_id,OLD.review_revision,
 json_object('sourceRevision',OLD.source_revision,'sourceKey',OLD.source_key,'name',OLD.item_name,'quantity',OLD.quantity,'unit',OLD.unit,'hall',OLD.hall,'cancelled',OLD.cancelled,'reason',OLD.change_reason,'reviewedBy',OLD.reviewed_by,'reviewedAt',OLD.reviewed_at));
END;
