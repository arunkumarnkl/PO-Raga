-- Narrow release only: Regular -> first premium activation, unlinked order,
-- editable Event Sheet and unchanged approved package. Existing financial and
-- procurement commitments require a separate amendment workflow.
CREATE TABLE IF NOT EXISTS ops_mixer_amendment_release (
 request_id TEXT PRIMARY KEY REFERENCES ops_drinks_amendment_acceptance(request_id),
 event_id TEXT NOT NULL UNIQUE,
 quote_payload TEXT NOT NULL CHECK(json_valid(quote_payload)),
 activation TEXT NOT NULL CHECK(json_valid(activation)),
 finance_extra_id TEXT NOT NULL UNIQUE,
 planning_revision INTEGER NOT NULL,
 approved_by TEXT NOT NULL,
 approved_at INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE TRIGGER IF NOT EXISTS ops_mixer_amendment_first_release_guard BEFORE INSERT ON ops_mixer_amendment_release
WHEN NOT EXISTS(
 SELECT 1 FROM ops_drinks_amendment_request r
 JOIN ops_drinks_amendment_quote q ON q.request_id=r.id AND q.event_id=r.event_id
 JOIN ops_drinks_amendment_acceptance c ON c.request_id=q.request_id AND c.quote_payload=q.payload
 JOIN ops_drinks_package_requests d ON d.event_id=r.event_id
 JOIN weekly_planning_state w ON w.singleton=1
 JOIN json_each(w.payload,'$.events') v
 WHERE r.id=NEW.request_id AND r.event_id=NEW.event_id AND r.kind='Mixer format'
 AND q.payload=NEW.quote_payload AND json_extract(q.payload,'$.previous.format')='Regular'
 AND json_extract(q.payload,'$.next.format') IN ('Canned','Glass Btl')
 AND json_extract(q.payload,'$.next.approvalRequired')=1 AND json_extract(q.payload,'$.next.grossPence')>0
 AND json_extract(NEW.activation,'$.quote')=json_extract(q.payload,'$.next')
 AND json_extract(NEW.activation,'$.revision')=1
 AND w.revision=NEW.planning_revision AND w.revision=json_extract(r.basis,'$.planningRevision')
 AND d.revision=json_extract(r.basis,'$.packageRevision')
 AND d.revision=json_extract(NEW.activation,'$.draftRevision')
 AND COALESCE((SELECT revision FROM ops_drinks_package_master WHERE singleton=1),0)=json_extract(NEW.activation,'$.masterRevision')
 AND json_extract(v.value,'$.id')=NEW.event_id
 AND json_extract(v.value,'$.approvedDrinksPackages')=json_extract(r.basis,'$.approved')
 AND json_extract(v.value,'$.approvedDrinksPackages.draftRevision')=d.revision
 AND json_extract(v.value,'$.approvedDrinksPackages.masterRevision')=json_extract(NEW.activation,'$.masterRevision')
 AND json_extract(v.value,'$.approvedDrinksPackages.alcoholService') IS NULL
 AND json_extract(v.value,'$.approvedDrinksPackages.mixerActivation') IS NULL
 AND NOT EXISTS(SELECT 1 FROM ops_mixer_upgrade_draft m WHERE m.event_id=NEW.event_id)
 AND NOT EXISTS(SELECT 1 FROM ops_mixer_upgrade_activation m WHERE m.event_id=NEW.event_id)
 AND NOT EXISTS(SELECT 1 FROM weekly_planning_po_links l WHERE l.event_id=NEW.event_id)
 AND NOT EXISTS(SELECT 1 FROM ops_event_sheet s WHERE s.event_id=NEW.event_id AND (s.status<>'Draft' OR s.planner_approved_at IS NOT NULL OR s.client_approved_at IS NOT NULL))
 AND EXISTS(SELECT 1 FROM ops_drinks_commercial k WHERE k.event_id=NEW.event_id AND k.scope_type='alcohol' AND k.status='Confirmed' AND k.package_id=json_extract(q.payload,'$.next.packageId'))
 AND NOT EXISTS(SELECT 1 FROM ops_drinks_commercial k WHERE k.event_id=NEW.event_id AND k.status='Provisional')
)
BEGIN SELECT RAISE(ABORT,'MIXER_AMENDMENT_FIRST_RELEASE_REQUIRED'); END;

CREATE TRIGGER IF NOT EXISTS ops_mixer_amendment_first_release_apply AFTER INSERT ON ops_mixer_amendment_release
BEGIN
 INSERT INTO ops_mixer_upgrade_draft(event_id,finance_extra_id,revision,status,payload,evidence,updated_by)
 VALUES(NEW.event_id,NEW.finance_extra_id,1,'Client accepted',
 json_object('quote',json_extract(NEW.activation,'$.quote'),'masterRevision',json_extract(NEW.activation,'$.masterRevision'),'draftRevision',json_extract(NEW.activation,'$.draftRevision')),
 'Verified amendment agreement · '||NEW.request_id,NEW.approved_by);
 UPDATE weekly_planning_state SET payload=json_set(payload,
  '$.events['||(SELECT key FROM json_each(payload,'$.events') WHERE json_extract(value,'$.id')=NEW.event_id)||'].approvedDrinksPackages.mixerActivation',json(NEW.activation),
  '$.events['||(SELECT key FROM json_each(payload,'$.events') WHERE json_extract(value,'$.id')=NEW.event_id)||'].readyRevision',0,
  '$.events['||(SELECT key FROM json_each(payload,'$.events') WHERE json_extract(value,'$.id')=NEW.event_id)||'].readyStamp','',
  '$.events['||(SELECT key FROM json_each(payload,'$.events') WHERE json_extract(value,'$.id')=NEW.event_id)||'].dispatch',
  CASE (SELECT json_extract(value,'$.dispatch') FROM json_each(payload,'$.events') WHERE json_extract(value,'$.id')=NEW.event_id)
  WHEN 'Printed' THEN 'Needs reprint' WHEN 'Prepared' THEN 'Needs review'
  ELSE COALESCE((SELECT json_extract(value,'$.dispatch') FROM json_each(payload,'$.events') WHERE json_extract(value,'$.id')=NEW.event_id),'') END),
 revision=revision+1,updated_by=NEW.approved_by,updated_at=NEW.approved_at
 WHERE singleton=1 AND revision=NEW.planning_revision;
 SELECT CASE WHEN changes()<>1 THEN RAISE(ABORT,'DRINKS_AMENDMENT_REVISION_CONFLICT') END;
 INSERT INTO ops_mixer_upgrade_activation(event_id,mixer_revision,payload,approved_by)
 VALUES(NEW.event_id,1,NEW.activation,NEW.approved_by);
 INSERT INTO ops_operations_audit(id,event_id,record_type,record_id,action,payload,actor_id)
 VALUES('mixer-amendment:'||NEW.request_id,NEW.event_id,'mixer-amendment',NEW.request_id,'first-premium-release',NEW.activation,NEW.approved_by);
END;
CREATE TRIGGER IF NOT EXISTS ops_mixer_amendment_release_no_update BEFORE UPDATE ON ops_mixer_amendment_release
BEGIN SELECT RAISE(ABORT,'MIXER_AMENDMENT_RELEASE_IMMUTABLE'); END;
CREATE TRIGGER IF NOT EXISTS ops_mixer_amendment_release_no_delete BEFORE DELETE ON ops_mixer_amendment_release
BEGIN SELECT RAISE(ABORT,'MIXER_AMENDMENT_RELEASE_IMMUTABLE'); END;
