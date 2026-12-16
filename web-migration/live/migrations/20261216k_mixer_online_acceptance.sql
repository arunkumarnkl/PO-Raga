-- The final client portal receipt is the immutable online agreement.
-- This transition leaves the Finance extra in Draft and cannot activate procurement.
CREATE TRIGGER IF NOT EXISTS ops_mixer_online_receipt
AFTER INSERT ON ms_design_submissions
WHEN NEW.id LIKE 'unified-client-review:%' AND NEW.status='submitted'
 AND json_type(NEW.design_json,'$.mixerAcceptance')='object'
BEGIN
 SELECT CASE WHEN json_extract(NEW.design_json,'$.decision') IS NOT 'accept'
 OR json_type(NEW.design_json,'$.commercialAcceptance') IS NOT 'object'
 OR NOT EXISTS(SELECT 1 FROM json_each(NEW.design_json,'$.acceptedSections') WHERE value='drinks')
 OR NOT EXISTS(SELECT 1 FROM ms_client_links l WHERE l.id=NEW.client_link_id AND l.menu_event_id=NEW.menu_event_id AND l.revoked_at IS NULL AND julianday(l.expires_at)>julianday('now') AND json_extract(l.label,'$.sharePortal')=1 AND json_extract(l.label,'$.sectionReviewRequired')=1 AND json_extract(l.label,'$.permissions.drinks') IS NOT 'hidden' AND json_extract(l.label,'$.permissions.extras') IS NOT 'hidden')
 OR NOT EXISTS(
 SELECT 1 FROM ops_mixer_upgrade_draft m
 JOIN ops_drinks_package_requests d ON d.event_id=m.event_id
 JOIN weekly_planning_state w ON w.singleton=1
 JOIN json_each(w.payload,'$.events') v
 WHERE NEW.menu_event_id='unified-draft:'||m.event_id
 AND json_extract(v.value,'$.id')=m.event_id
 AND json_extract(v.value,'$.clientPortalSettings.permissions.drinks') IS NOT 'hidden'
 AND json_extract(v.value,'$.clientPortalSettings.permissions.extras') IS NOT 'hidden'
 AND json_extract(d.payload,'$.shareWithClient')=1
 AND d.revision=json_extract(NEW.design_json,'$.mixerAcceptance.draftRevision')
 AND d.revision=json_extract(m.payload,'$.draftRevision')
 AND json_extract(m.payload,'$.masterRevision')=json_extract(NEW.design_json,'$.mixerAcceptance.masterRevision')
 AND json_extract(m.payload,'$.masterRevision')=COALESCE((SELECT revision FROM ops_drinks_package_master WHERE singleton=1),0)
 AND w.revision=json_extract(NEW.design_json,'$.commercialAcceptance.planningRevision')
 AND json_extract(m.payload,'$.quote.format')=json_extract(NEW.design_json,'$.mixerAcceptance.format')
 AND json_extract(m.payload,'$.quote.grossPence')=json_extract(NEW.design_json,'$.mixerAcceptance.grossPence')
 AND json_extract(m.payload,'$.quote.grossPence')>0
 AND NOT EXISTS(SELECT 1 FROM ops_mixer_upgrade_activation a WHERE a.event_id=m.event_id)
 AND ((m.status='Draft' AND m.revision=json_extract(NEW.design_json,'$.mixerAcceptance.revision'))
 OR (m.status='Client accepted' AND m.revision=json_extract(NEW.design_json,'$.mixerAcceptance.revision')+1
 AND EXISTS(SELECT 1 FROM ops_mixer_upgrade_history h WHERE h.event_id=m.event_id AND h.revision=m.revision-1 AND h.status='Draft' AND h.payload=m.payload)))
 ) THEN RAISE(ABORT,'MIXER_ONLINE_ACCEPTANCE_STALE') END;
 UPDATE ops_mixer_upgrade_draft SET status='Client accepted',revision=revision+1,evidence=NEW.id,updated_by='client-portal',updated_at=unixepoch()
 WHERE NEW.menu_event_id='unified-draft:'||event_id AND status='Draft' AND revision=json_extract(NEW.design_json,'$.mixerAcceptance.revision');
END;
