-- Record the exact service agreement in the same statement as the quote receipt.
-- Existing commercial and service guards independently validate the row revisions.
CREATE TRIGGER IF NOT EXISTS ops_service_online_receipt
AFTER INSERT ON ms_design_submissions
WHEN NEW.id LIKE 'unified-client-review:%' AND NEW.status='submitted'
 AND json_type(NEW.design_json,'$.serviceAcceptance')='object'
BEGIN
 SELECT CASE WHEN json_extract(NEW.design_json,'$.decision') IS NOT 'accept'
 OR json_type(NEW.design_json,'$.commercialAcceptance.rows') IS NOT 'array'
 OR json_extract(NEW.design_json,'$.serviceAcceptance.proof') IS NULL
 OR length(json_extract(NEW.design_json,'$.serviceAcceptance.proof'))<>84
 OR json_extract(NEW.design_json,'$.serviceAcceptance.proof') NOT GLOB 'Service agreement *: '
 OR NOT EXISTS(SELECT 1 FROM json_each(NEW.design_json,'$.acceptedSections') WHERE value='drinks')
 OR NOT EXISTS(SELECT 1 FROM json_each(NEW.design_json,'$.acceptedSections') WHERE value='alcoholService')
 OR NOT EXISTS(SELECT 1 FROM ms_client_links l WHERE l.id=NEW.client_link_id AND l.menu_event_id=NEW.menu_event_id
  AND l.revoked_at IS NULL AND julianday(l.expires_at)>julianday('now')
  AND json_extract(l.label,'$.sharePortal')=1 AND json_extract(l.label,'$.sectionReviewRequired')=1
  AND json_extract(l.label,'$.permissions.drinks') IS NOT 'hidden' AND json_extract(l.label,'$.permissions.extras') IS NOT 'hidden')
 OR NOT EXISTS(SELECT 1 FROM ops_drinks_package_requests d JOIN weekly_planning_state w ON w.singleton=1 JOIN json_each(w.payload,'$.events') v
  WHERE NEW.menu_event_id='unified-draft:'||d.event_id AND json_extract(v.value,'$.id')=d.event_id
  AND json_extract(v.value,'$.clientPortalSettings.permissions.drinks') IS NOT 'hidden'
  AND json_extract(v.value,'$.clientPortalSettings.permissions.extras') IS NOT 'hidden'
  AND json_extract(v.value,'$.approvedDrinksPackages') IS NULL
  AND json_extract(d.payload,'$.shareWithClient')=1
  AND d.revision=json_extract(NEW.design_json,'$.commercialAcceptance.draftRevision')
  AND json_extract(d.payload,'$.masterRevision')=json_extract(NEW.design_json,'$.commercialAcceptance.masterRevision')
  AND w.revision=json_extract(NEW.design_json,'$.commercialAcceptance.planningRevision'))
 THEN RAISE(ABORT,'SERVICE_ONLINE_ACCEPTANCE_STALE') END;
 INSERT INTO ops_alcohol_service_acceptance(event_id,draft_revision,proof,rows_json,evidence_ref,recorded_by)
 SELECT event_id,revision,json_extract(NEW.design_json,'$.serviceAcceptance.proof'),
 json_extract(NEW.design_json,'$.commercialAcceptance.rows'),NEW.id,'client-portal'
 FROM ops_drinks_package_requests WHERE NEW.menu_event_id='unified-draft:'||event_id
 ON CONFLICT(event_id,draft_revision,proof) DO NOTHING;
END;
