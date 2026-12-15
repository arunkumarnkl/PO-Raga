-- Separate revisioned mixer quotations. No existing events or Finance rows are backfilled.
-- Client acceptance alone does not activate a premium format or make it payable.
CREATE TABLE IF NOT EXISTS ops_mixer_upgrade_draft (
 event_id TEXT PRIMARY KEY,
 finance_extra_id TEXT NOT NULL UNIQUE,
 revision INTEGER NOT NULL CHECK(revision>0),
 status TEXT NOT NULL CHECK(status IN ('Draft','Client accepted','Cancelled')),
 payload TEXT NOT NULL CHECK(json_valid(payload) AND json_type(payload)='object'),
 evidence TEXT NOT NULL DEFAULT '',
 updated_by TEXT NOT NULL,
 updated_at INTEGER NOT NULL DEFAULT (unixepoch()),
 CHECK(status<>'Client accepted' OR length(trim(evidence))>0)
);
CREATE TABLE IF NOT EXISTS ops_mixer_upgrade_history (
 event_id TEXT NOT NULL REFERENCES ops_mixer_upgrade_draft(event_id),
 revision INTEGER NOT NULL,
 status TEXT NOT NULL,
 payload TEXT NOT NULL CHECK(json_valid(payload)),
 evidence TEXT NOT NULL,
 actor_id TEXT NOT NULL,
 recorded_at INTEGER NOT NULL,
 PRIMARY KEY(event_id,revision)
);
CREATE TRIGGER IF NOT EXISTS ops_mixer_draft_revision_guard BEFORE UPDATE ON ops_mixer_upgrade_draft
WHEN NEW.revision<>OLD.revision+1 OR NEW.event_id<>OLD.event_id OR NEW.finance_extra_id<>OLD.finance_extra_id
 OR (NEW.status='Client accepted' AND (OLD.status<>'Draft' OR NEW.payload IS NOT OLD.payload))
 OR (NEW.status='Cancelled' AND NEW.payload IS NOT OLD.payload)
BEGIN SELECT RAISE(ABORT,'MIXER_UPGRADE_REVISION_CONFLICT'); END;
CREATE TRIGGER IF NOT EXISTS ops_mixer_draft_no_delete BEFORE DELETE ON ops_mixer_upgrade_draft
BEGIN SELECT RAISE(ABORT,'MIXER_UPGRADE_CANCEL_INSTEAD'); END;
CREATE TRIGGER IF NOT EXISTS ops_mixer_history_no_update BEFORE UPDATE ON ops_mixer_upgrade_history
BEGIN SELECT RAISE(ABORT,'MIXER_UPGRADE_HISTORY_IMMUTABLE'); END;
CREATE TRIGGER IF NOT EXISTS ops_mixer_history_no_delete BEFORE DELETE ON ops_mixer_upgrade_history
BEGIN SELECT RAISE(ABORT,'MIXER_UPGRADE_HISTORY_IMMUTABLE'); END;
CREATE TRIGGER IF NOT EXISTS ops_mixer_draft_insert AFTER INSERT ON ops_mixer_upgrade_draft
BEGIN
 INSERT INTO ops_mixer_upgrade_history VALUES(NEW.event_id,NEW.revision,NEW.status,NEW.payload,NEW.evidence,NEW.updated_by,NEW.updated_at);
 INSERT INTO ops_finance_extras(id,event_id,category,description,quantity,units,unit_cost_pence,unit_sale_pence,vat_basis_points,client_status,note,created_by,updated_by)
 VALUES(NEW.finance_extra_id,NEW.event_id,'Package Upgrade','Mixer format upgrade · '||json_extract(NEW.payload,'$.quote.format'),1,1,0,json_extract(NEW.payload,'$.quote.netPence'),json_extract(NEW.payload,'$.quote.vatBasisPoints'),'Draft','Managed mixer upgrade; not payable until approved and PO integration is released',NEW.updated_by,NEW.updated_by);
END;
CREATE TRIGGER IF NOT EXISTS ops_mixer_draft_update AFTER UPDATE ON ops_mixer_upgrade_draft
BEGIN
 INSERT INTO ops_mixer_upgrade_history VALUES(NEW.event_id,NEW.revision,NEW.status,NEW.payload,NEW.evidence,NEW.updated_by,NEW.updated_at);
 UPDATE ops_finance_extras SET description='Mixer format upgrade · '||json_extract(NEW.payload,'$.quote.format'),
 unit_sale_pence=CASE WHEN NEW.status='Cancelled' THEN 0 ELSE json_extract(NEW.payload,'$.quote.netPence') END,
 vat_basis_points=json_extract(NEW.payload,'$.quote.vatBasisPoints'),
 client_status=CASE WHEN NEW.status='Cancelled' THEN 'Rejected' ELSE 'Draft' END,
 revision=revision+1,updated_by=NEW.updated_by,updated_at=NEW.updated_at WHERE id=NEW.finance_extra_id;
END;
CREATE TRIGGER IF NOT EXISTS ops_mixer_extra_guard BEFORE UPDATE ON ops_finance_extras
WHEN EXISTS(SELECT 1 FROM ops_mixer_upgrade_draft m WHERE m.finance_extra_id=OLD.id AND (
 NEW.id<>OLD.id OR NEW.event_id<>m.event_id OR NEW.category<>'Package Upgrade' OR NEW.quantity<>1 OR NEW.units<>1 OR NEW.unit_cost_pence<>0
 OR NEW.operational_key<>'' OR NEW.operational_target<>'' OR NEW.billing_status<>'Unbilled'
 OR NEW.description IS NOT 'Mixer format upgrade · '||json_extract(m.payload,'$.quote.format')
 OR NEW.unit_sale_pence IS NOT CASE WHEN m.status='Cancelled' THEN 0 ELSE json_extract(m.payload,'$.quote.netPence') END
 OR NEW.vat_basis_points IS NOT json_extract(m.payload,'$.quote.vatBasisPoints')
 OR NEW.client_status IS NOT CASE WHEN m.status='Cancelled' THEN 'Rejected' ELSE 'Draft' END))
BEGIN SELECT RAISE(ABORT,'MIXER_UPGRADE_MANAGED_EXTRA'); END;
CREATE TRIGGER IF NOT EXISTS ops_mixer_extra_no_delete BEFORE DELETE ON ops_finance_extras
WHEN EXISTS(SELECT 1 FROM ops_mixer_upgrade_draft m WHERE m.finance_extra_id=OLD.id)
BEGIN SELECT RAISE(ABORT,'MIXER_UPGRADE_MANAGED_EXTRA'); END;
