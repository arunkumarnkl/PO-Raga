-- An activation is immutable and references the accepted quotation exactly.
-- There is no backfill, and no existing PO is edited by this migration.
CREATE TABLE IF NOT EXISTS ops_mixer_upgrade_activation (
 event_id TEXT PRIMARY KEY REFERENCES ops_mixer_upgrade_draft(event_id),
 mixer_revision INTEGER NOT NULL CHECK(mixer_revision>0),
 payload TEXT NOT NULL CHECK(json_valid(payload) AND json_type(payload)='object'),
 approved_by TEXT NOT NULL,
 approved_at INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE TRIGGER IF NOT EXISTS ops_mixer_activation_guard BEFORE INSERT ON ops_mixer_upgrade_activation
WHEN NOT EXISTS(
 SELECT 1 FROM ops_mixer_upgrade_draft m JOIN ops_finance_extras e ON e.id=m.finance_extra_id
 WHERE m.event_id=NEW.event_id AND m.revision=NEW.mixer_revision AND m.status='Client accepted' AND length(trim(m.evidence))>0
 AND json_extract(NEW.payload,'$.revision')=m.revision
 AND json_extract(NEW.payload,'$.draftRevision')=json_extract(m.payload,'$.draftRevision')
 AND json_extract(NEW.payload,'$.masterRevision')=json_extract(m.payload,'$.masterRevision')
 AND json_extract(NEW.payload,'$.quote')=json_extract(m.payload,'$.quote')
 AND e.client_status='Draft' AND e.billing_status='Unbilled'
 AND e.unit_sale_pence=json_extract(m.payload,'$.quote.netPence')
 AND e.vat_basis_points=json_extract(m.payload,'$.quote.vatBasisPoints')
 AND EXISTS(SELECT 1 FROM weekly_planning_state w,json_each(w.payload,'$.events') v
  WHERE w.singleton=1 AND json_extract(v.value,'$.id')=NEW.event_id
   AND json_extract(v.value,'$.approvedDrinksPackages.mixerActivation')=json(NEW.payload)
   AND json_extract(v.value,'$.approvedDrinksPackages.draftRevision')=json_extract(m.payload,'$.draftRevision')
   AND json_extract(v.value,'$.approvedDrinksPackages.masterRevision')=json_extract(m.payload,'$.masterRevision'))
 AND NOT EXISTS(SELECT 1 FROM weekly_planning_po_links l WHERE l.event_id=NEW.event_id)
)
BEGIN SELECT RAISE(ABORT,'MIXER_ACTIVATION_REVIEW_REQUIRED'); END;
CREATE TRIGGER IF NOT EXISTS ops_mixer_activation_no_update BEFORE UPDATE ON ops_mixer_upgrade_activation
BEGIN SELECT RAISE(ABORT,'MIXER_ACTIVATION_AMENDMENT_REQUIRED'); END;
CREATE TRIGGER IF NOT EXISTS ops_mixer_activation_no_delete BEFORE DELETE ON ops_mixer_upgrade_activation
BEGIN SELECT RAISE(ABORT,'MIXER_ACTIVATION_AMENDMENT_REQUIRED'); END;
CREATE TRIGGER IF NOT EXISTS ops_mixer_activated_draft_guard BEFORE UPDATE ON ops_mixer_upgrade_draft
WHEN EXISTS(SELECT 1 FROM ops_mixer_upgrade_activation a WHERE a.event_id=OLD.event_id)
BEGIN SELECT RAISE(ABORT,'MIXER_ACTIVATION_AMENDMENT_REQUIRED'); END;

-- Keep all existing projection guards, extending client status only for the
-- exact activated charge. Payment collection and amendments are separate.
DROP TRIGGER IF EXISTS ops_mixer_extra_guard;
CREATE TRIGGER ops_mixer_extra_guard BEFORE UPDATE ON ops_finance_extras
WHEN EXISTS(SELECT 1 FROM ops_mixer_upgrade_draft m WHERE m.finance_extra_id=OLD.id AND (
 NEW.id<>OLD.id OR NEW.event_id<>m.event_id OR NEW.category<>'Package Upgrade' OR NEW.quantity<>1 OR NEW.units<>1 OR NEW.unit_cost_pence<>0
 OR NEW.operational_key<>'' OR NEW.operational_target<>'' OR NEW.billing_status<>'Unbilled'
 OR NEW.description IS NOT 'Mixer format upgrade · '||json_extract(m.payload,'$.quote.format')
 OR NEW.unit_sale_pence IS NOT CASE WHEN m.status='Cancelled' THEN 0 ELSE json_extract(m.payload,'$.quote.netPence') END
 OR NEW.vat_basis_points IS NOT json_extract(m.payload,'$.quote.vatBasisPoints')
 OR NEW.client_status IS NOT CASE WHEN m.status='Cancelled' THEN 'Rejected' WHEN EXISTS(SELECT 1 FROM ops_mixer_upgrade_activation a WHERE a.event_id=m.event_id) THEN 'Accepted' ELSE 'Draft' END))
BEGIN SELECT RAISE(ABORT,'MIXER_UPGRADE_MANAGED_EXTRA'); END;
CREATE TRIGGER IF NOT EXISTS ops_mixer_activation_finance AFTER INSERT ON ops_mixer_upgrade_activation
BEGIN
 UPDATE ops_finance_extras SET client_status='Accepted',note=note||' · Planner approved premium format; verified client acceptance recorded',revision=revision+1,updated_by=NEW.approved_by,updated_at=NEW.approved_at
 WHERE id=(SELECT finance_extra_id FROM ops_mixer_upgrade_draft WHERE event_id=NEW.event_id);
END;

-- Do not allow a subsequent unrelated planning write to remove or replace
-- the approved activation. The dedicated amendment workflow is not yet open.
CREATE TRIGGER IF NOT EXISTS ops_mixer_activated_planning_guard BEFORE UPDATE OF payload ON weekly_planning_state
WHEN EXISTS(SELECT 1 FROM ops_mixer_upgrade_activation a WHERE NOT EXISTS(
 SELECT 1 FROM json_each(NEW.payload,'$.events') v WHERE json_extract(v.value,'$.id')=a.event_id
 AND json_extract(v.value,'$.approvedDrinksPackages.mixerActivation')=json(a.payload)
))
BEGIN SELECT RAISE(ABORT,'MIXER_ACTIVATION_AMENDMENT_REQUIRED'); END;
