-- Production ONLY: explicit approval for the test event on 2026-12-16 no. 1.
-- Must be run from one D1 atomic SQL file import, never as separate commands.
-- Requires a fresh production backup and successful local rehearsal. Fails closed.
CREATE TABLE _po_raga_venue_reconcile_20261217 (
 ok INTEGER NOT NULL CHECK(ok=1),
 event_id TEXT NOT NULL CHECK(length(event_id)>0),
 event_path TEXT NOT NULL CHECK(length(event_path)>0)
);
WITH target AS (
SELECT json_extract(e.value,'$.id') AS event_id,
       '$.events['||e.key||']' AS event_path
FROM weekly_planning_state s,json_each(s.payload,'$.events') e
WHERE s.singleton=1
AND CAST(json_extract(e.value,'$.venueId') AS TEXT)='32'
AND json_extract(e.value,'$.date')='2026-12-16'
AND CAST(json_extract(e.value,'$.no') AS TEXT)='1'
)
INSERT INTO _po_raga_venue_reconcile_20261217(ok,event_id,event_path)
SELECT CASE WHEN
 (SELECT COUNT(*) FROM target)=1
 AND (SELECT COUNT(*) FROM po_master_snapshots WHERE  dataset='venue'
 AND row_count=70
 AND json_array_length(payload)=71
 AND lower(json_extract(payload,'$[0][0]'))='id'
 AND lower(json_extract(payload,'$[0][1]'))='name'
 AND lower(json_extract(payload,'$[0][2]'))='hall_name'
 AND (SELECT COUNT(DISTINCT CAST(json_extract(r.value,'$[0]') AS TEXT)) FROM json_each(payload) r WHERE r.key>0)=60
 AND (SELECT MAX(CAST(json_extract(r.value,'$[0]') AS INTEGER)) FROM json_each(payload) r WHERE r.key>0)=60
 AND CAST(json_extract(payload,'$[32][0]') AS TEXT)='32'
 AND json_extract(payload,'$[32][1]')='Intercontinental London - The O2'
 AND json_extract(payload,'$[32][2]')='Elite'
 AND CAST(json_extract(payload,'$[61][0]') AS TEXT)='32'
 AND json_extract(payload,'$[61][1]')='The Dilly London'
 AND json_extract(payload,'$[61][2]')='Premium'
 AND CAST(json_extract(payload,'$[62][0]') AS TEXT)='32'
 AND json_extract(payload,'$[62][1]')='The Grand Brighton'
 AND json_extract(payload,'$[62][2]')='Premium'
 AND CAST(json_extract(payload,'$[63][0]') AS TEXT)='32'
 AND json_extract(payload,'$[63][1]')='The Langham Hotel'
 AND json_extract(payload,'$[63][2]')='Elite'
 AND CAST(json_extract(payload,'$[64][0]') AS TEXT)='32'
 AND json_extract(payload,'$[64][1]')='The Old Sessions House'
 AND json_extract(payload,'$[64][2]')='Premium'
 AND CAST(json_extract(payload,'$[65][0]') AS TEXT)='32'
 AND json_extract(payload,'$[65][1]')='The Royal Horse Guards Hotel'
 AND json_extract(payload,'$[65][2]')='Premium'
 AND CAST(json_extract(payload,'$[66][0]') AS TEXT)='32'
 AND json_extract(payload,'$[66][1]')='Thistle London Heathrow'
 AND json_extract(payload,'$[66][2]')='Premium'
 AND CAST(json_extract(payload,'$[67][0]') AS TEXT)='32'
 AND json_extract(payload,'$[67][1]')='Victoria & Alburt Museum'
 AND json_extract(payload,'$[67][2]')='Elite'
 AND CAST(json_extract(payload,'$[68][0]') AS TEXT)='32'
 AND json_extract(payload,'$[68][1]')='Waddesdon Manor'
 AND json_extract(payload,'$[68][2]')='Premium'
 AND CAST(json_extract(payload,'$[69][0]') AS TEXT)='32'
 AND json_extract(payload,'$[69][1]')='Four Seasons'
 AND json_extract(payload,'$[69][2]')='Elite'
 AND CAST(json_extract(payload,'$[70][0]') AS TEXT)='32'
 AND json_extract(payload,'$[70][1]')='Mandarin Oriental HydePark'
 AND json_extract(payload,'$[70][2]')='Elite')=1
 AND (SELECT COUNT(*) FROM weekly_planning_state s,json_each(s.payload,'$.events') e WHERE CAST(json_extract(e.value,'$.venueId') AS TEXT) IN ('32','61','62','63','64','65','66','67','68','69','70'))=1
 AND (SELECT COUNT(*) FROM weekly_planning_state s,json_each(s.payload,'$.venueProfiles') p WHERE CAST(p.key AS TEXT) IN ('32','61','62','63','64','65','66','67','68','69','70'))=1
 AND (SELECT COUNT(*) FROM weekly_planning_state WHERE singleton=1 AND json_extract(payload,'$.venueProfiles.32.band')='Premium' AND COALESCE(json_extract(payload,'$.venueProfiles.32.name'),'')='' AND json_array_length(payload,'$.venueProfiles.32.halls')=0)=1
 AND NOT EXISTS(SELECT 1 FROM weekly_planning_state s,json_each(s.payload,'$.venueArchive') p WHERE CAST(p.key AS TEXT) IN ('32','61','62','63','64','65','66','67','68','69','70'))
 AND NOT EXISTS(SELECT 1 FROM weekly_planning_state s,json_each(s.payload,'$.temporaryVenues') v WHERE CAST(json_extract(v.value,'$.id') AS TEXT) IN ('32','61','62','63','64','65','66','67','68','69','70'))
 AND NOT EXISTS(SELECT 1 FROM ops_routing_rules WHERE CAST(venue_id AS TEXT) IN ('32','61','62','63','64','65','66','67','68','69','70'))
 AND NOT EXISTS(SELECT 1 FROM weekly_planning_po_links WHERE event_id IN (SELECT event_id FROM target))
 AND NOT EXISTS(SELECT 1 FROM ms_events WHERE planning_event_id IN (SELECT event_id FROM target))
 AND (SELECT COUNT(*) FROM ops_event_sheet WHERE event_id IN (SELECT event_id FROM target) AND status='Draft' AND planner_approved_at IS NULL AND client_approved_at IS NULL AND CAST(json_extract(payload,'$.eventInfo.venueId') AS TEXT)='32' AND COALESCE(json_extract(payload,'$.eventInfo.venueName'),'')='')=1
 AND NOT EXISTS(SELECT 1 FROM ops_event_sheet d,json_tree(d.payload) j WHERE lower(j.key) IN ('venueid','venue_id') AND CAST(j.atom AS TEXT) IN ('32','61','62','63','64','65','66','67','68','69','70') AND d.event_id NOT IN (SELECT event_id FROM target))
 AND NOT EXISTS(SELECT 1 FROM ms_events d,json_tree(d.event_json) j WHERE lower(j.key) IN ('venueid','venue_id') AND CAST(j.atom AS TEXT) IN ('32','61','62','63','64','65','66','67','68','69','70'))
 AND NOT EXISTS(SELECT 1 FROM po_orders d,json_tree(d.plan_json) j WHERE lower(j.key) IN ('venueid','venue_id') AND CAST(j.atom AS TEXT) IN ('32','61','62','63','64','65','66','67','68','69','70'))
 AND NOT EXISTS(SELECT 1 FROM po_orders d,json_tree(d.snapshot_json) j WHERE lower(j.key) IN ('venueid','venue_id') AND CAST(j.atom AS TEXT) IN ('32','61','62','63','64','65','66','67','68','69','70'))
 AND NOT EXISTS(SELECT 1 FROM po_order_revisions d,json_tree(d.plan_json) j WHERE lower(j.key) IN ('venueid','venue_id') AND CAST(j.atom AS TEXT) IN ('32','61','62','63','64','65','66','67','68','69','70'))
 AND NOT EXISTS(SELECT 1 FROM po_order_revisions d,json_tree(d.snapshot_json) j WHERE lower(j.key) IN ('venueid','venue_id') AND CAST(j.atom AS TEXT) IN ('32','61','62','63','64','65','66','67','68','69','70'))
 AND NOT EXISTS(SELECT 1 FROM cclg_orders d,json_tree(d.payload) j WHERE lower(j.key) IN ('venueid','venue_id') AND CAST(j.atom AS TEXT) IN ('32','61','62','63','64','65','66','67','68','69','70'))
 AND NOT EXISTS(SELECT 1 FROM sqlite_schema WHERE type='table' AND name='ops_event_removal_archive')
 THEN 1 ELSE 0 END,
 COALESCE((SELECT event_id FROM target LIMIT 1),''),
 COALESCE((SELECT event_path FROM target LIMIT 1),'');
-- Preserve the approved scope and pre-repair profile in the existing private audit trail.
INSERT INTO po_master_audit(audit_id,dataset,operation,record_key,actor_id,before_json,after_json,revision,changed_at)
SELECT 'venue-id-reconcile-20261217','venue','reconcile:venue-identities','32','manual-authorised-venue-reconciliation',
 json_object('shared_id','32','event_id',(SELECT event_id FROM _po_raga_venue_reconcile_20261217),'profile',(SELECT json_extract(payload,'$.venueProfiles.32') FROM weekly_planning_state WHERE singleton=1)),
 json_object('retained_id','32','four_seasons_id','69','ambiguous_profile_cleared',1),
 revision+1,CURRENT_TIMESTAMP FROM po_master_snapshots WHERE dataset='venue';
UPDATE ops_event_sheet
SET payload=json_set(payload,'$.eventInfo.venueId','69','$.eventInfo.venueName','Four Seasons'),
 revision=revision+1,updated_at=unixepoch()
WHERE event_id=(SELECT event_id FROM _po_raga_venue_reconcile_20261217);
UPDATE weekly_planning_state
SET payload=json_remove(json_set(payload,(SELECT event_path FROM _po_raga_venue_reconcile_20261217)||'.venueId','69'),'$.venueProfiles.32'),
 revision=revision+1,updated_at=unixepoch()
WHERE singleton=1;
UPDATE po_master_snapshots
SET payload=json_set(json_set(json_set(payload,'$[32][2]','','$[61][0]','61','$[61][2]','','$[62][0]','62','$[62][2]','','$[63][0]','63','$[63][2]',''),'$[64][0]','64','$[64][2]','','$[65][0]','65','$[65][2]','','$[66][0]','66','$[66][2]','','$[67][0]','67','$[67][2]',''),'$[68][0]','68','$[68][2]','','$[69][0]','69','$[69][2]','','$[70][0]','70','$[70][2]',''),revision=revision+1,imported_at=CURRENT_TIMESTAMP
WHERE dataset='venue';
-- Verify the complete outcome before the import transaction can commit.
UPDATE _po_raga_venue_reconcile_20261217 SET ok=COALESCE((SELECT reconciliation_passed FROM (
WITH master_result AS (
SELECT (SELECT COUNT(*) FROM json_each(payload) r WHERE r.key>0) AS venue_rows,
 (SELECT COUNT(DISTINCT CAST(json_extract(r.value,'$[0]') AS TEXT)) FROM json_each(payload) r WHERE r.key>0) AS unique_ids,
 (SELECT MAX(CAST(json_extract(r.value,'$[0]') AS INTEGER)) FROM json_each(payload) r WHERE r.key>0) AS highest_id,
 CASE WHEN row_count=70 AND json_array_length(payload)=71 AND (SELECT COUNT(DISTINCT CAST(json_extract(r.value,'$[0]') AS TEXT)) FROM json_each(payload) r WHERE r.key>0)=70
 AND CAST(json_extract(payload,'$[32][0]') AS TEXT)='32'
 AND json_extract(payload,'$[32][1]')='Intercontinental London - The O2'
 AND json_extract(payload,'$[32][2]')=''
 AND CAST(json_extract(payload,'$[61][0]') AS TEXT)='61'
 AND json_extract(payload,'$[61][1]')='The Dilly London'
 AND json_extract(payload,'$[61][2]')=''
 AND CAST(json_extract(payload,'$[62][0]') AS TEXT)='62'
 AND json_extract(payload,'$[62][1]')='The Grand Brighton'
 AND json_extract(payload,'$[62][2]')=''
 AND CAST(json_extract(payload,'$[63][0]') AS TEXT)='63'
 AND json_extract(payload,'$[63][1]')='The Langham Hotel'
 AND json_extract(payload,'$[63][2]')=''
 AND CAST(json_extract(payload,'$[64][0]') AS TEXT)='64'
 AND json_extract(payload,'$[64][1]')='The Old Sessions House'
 AND json_extract(payload,'$[64][2]')=''
 AND CAST(json_extract(payload,'$[65][0]') AS TEXT)='65'
 AND json_extract(payload,'$[65][1]')='The Royal Horse Guards Hotel'
 AND json_extract(payload,'$[65][2]')=''
 AND CAST(json_extract(payload,'$[66][0]') AS TEXT)='66'
 AND json_extract(payload,'$[66][1]')='Thistle London Heathrow'
 AND json_extract(payload,'$[66][2]')=''
 AND CAST(json_extract(payload,'$[67][0]') AS TEXT)='67'
 AND json_extract(payload,'$[67][1]')='Victoria & Alburt Museum'
 AND json_extract(payload,'$[67][2]')=''
 AND CAST(json_extract(payload,'$[68][0]') AS TEXT)='68'
 AND json_extract(payload,'$[68][1]')='Waddesdon Manor'
 AND json_extract(payload,'$[68][2]')=''
 AND CAST(json_extract(payload,'$[69][0]') AS TEXT)='69'
 AND json_extract(payload,'$[69][1]')='Four Seasons'
 AND json_extract(payload,'$[69][2]')=''
 AND CAST(json_extract(payload,'$[70][0]') AS TEXT)='70'
 AND json_extract(payload,'$[70][1]')='Mandarin Oriental HydePark'
 AND json_extract(payload,'$[70][2]')=''
 THEN 1 ELSE 0 END AS reconciliation_passed FROM po_master_snapshots WHERE dataset='venue'
), event_result AS (
 SELECT json_extract(e.value,'$.id') AS event_id FROM weekly_planning_state s,json_each(s.payload,'$.events') e
 WHERE s.singleton=1 AND json_extract(e.value,'$.date')='2026-12-16' AND CAST(json_extract(e.value,'$.no') AS TEXT)='1' AND CAST(json_extract(e.value,'$.venueId') AS TEXT)='69'
), verified AS (
 SELECT m.venue_rows,m.unique_ids,m.highest_id,m.reconciliation_passed AS master_passed,
 (SELECT COUNT(*) FROM event_result) AS four_seasons_events,
 (SELECT COUNT(*) FROM ops_event_sheet WHERE event_id IN (SELECT event_id FROM event_result) AND CAST(json_extract(payload,'$.eventInfo.venueId') AS TEXT)='69' AND json_extract(payload,'$.eventInfo.venueName')='Four Seasons' AND status='Draft') AS four_seasons_sheets,
 (SELECT COUNT(*) FROM weekly_planning_state WHERE json_type(payload,'$.venueProfiles.32') IS NOT NULL) AS ambiguous_profile_remaining,
 (SELECT COUNT(*) FROM weekly_planning_state s,json_each(s.payload,'$.events') e WHERE CAST(json_extract(e.value,'$.venueId') AS TEXT)='32') AS events_remaining_at_32
 FROM master_result m
)
SELECT venue_rows,unique_ids,highest_id,four_seasons_events,four_seasons_sheets,ambiguous_profile_remaining,events_remaining_at_32,
 CASE WHEN master_passed=1 AND four_seasons_events=1 AND four_seasons_sheets=1 AND ambiguous_profile_remaining=0 AND events_remaining_at_32=0 THEN 1 ELSE 0 END AS reconciliation_passed FROM verified
)),0);
DROP TABLE _po_raga_venue_reconcile_20261217;
