-- Staging ONLY. Rehearse on a fresh local copy of the remote QA backup first.
-- One atomic guarded update; unexpected schema, IDs, names, tiers or references
-- cause an error or zero changed rows. Never override the guards.
UPDATE po_master_snapshots
SET payload=json_set(json_set(json_set(payload,'$[32][2]','','$[61][0]','61','$[61][2]','','$[62][0]','62','$[62][2]','','$[63][0]','63','$[63][2]',''),'$[64][0]','64','$[64][2]','','$[65][0]','65','$[65][2]','','$[66][0]','66','$[66][2]','','$[67][0]','67','$[67][2]',''),'$[68][0]','68','$[68][2]','','$[69][0]','69','$[69][2]','','$[70][0]','70','$[70][2]',''),
    revision=revision+1,
    imported_at=CURRENT_TIMESTAMP
WHERE
 dataset='venue'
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
 AND json_extract(payload,'$[70][2]')='Elite'
 AND NOT EXISTS(SELECT 1 FROM weekly_planning_state s,json_each(s.payload,'$.events') e WHERE CAST(json_extract(e.value,'$.venueId') AS TEXT) IN ('32','61','62','63','64','65','66','67','68','69','70'))
 AND NOT EXISTS(SELECT 1 FROM weekly_planning_state s,json_each(s.payload,'$.venueProfiles') p WHERE CAST(p.key AS TEXT) IN ('32','61','62','63','64','65','66','67','68','69','70'))
 AND NOT EXISTS(SELECT 1 FROM weekly_planning_state s,json_each(s.payload,'$.venueArchive') p WHERE CAST(p.key AS TEXT) IN ('32','61','62','63','64','65','66','67','68','69','70'))
 AND NOT EXISTS(SELECT 1 FROM weekly_planning_state s,json_each(s.payload,'$.temporaryVenues') v WHERE CAST(json_extract(v.value,'$.id') AS TEXT) IN ('32','61','62','63','64','65','66','67','68','69','70'))
 AND NOT EXISTS(SELECT 1 FROM ops_routing_rules WHERE CAST(venue_id AS TEXT) IN ('32','61','62','63','64','65','66','67','68','69','70'))
 AND NOT EXISTS(SELECT 1 FROM ops_event_sheet d,json_tree(d.payload) j WHERE lower(j.key) IN ('venueid','venue_id') AND CAST(j.atom AS TEXT) IN ('32','61','62','63','64','65','66','67','68','69','70'))
 AND NOT EXISTS(SELECT 1 FROM ms_events d,json_tree(d.event_json) j WHERE lower(j.key) IN ('venueid','venue_id') AND CAST(j.atom AS TEXT) IN ('32','61','62','63','64','65','66','67','68','69','70'))
 AND NOT EXISTS(SELECT 1 FROM po_orders d,json_tree(d.plan_json) j WHERE lower(j.key) IN ('venueid','venue_id') AND CAST(j.atom AS TEXT) IN ('32','61','62','63','64','65','66','67','68','69','70'))
 AND NOT EXISTS(SELECT 1 FROM po_orders d,json_tree(d.snapshot_json) j WHERE lower(j.key) IN ('venueid','venue_id') AND CAST(j.atom AS TEXT) IN ('32','61','62','63','64','65','66','67','68','69','70'))
 AND NOT EXISTS(SELECT 1 FROM po_order_revisions d,json_tree(d.plan_json) j WHERE lower(j.key) IN ('venueid','venue_id') AND CAST(j.atom AS TEXT) IN ('32','61','62','63','64','65','66','67','68','69','70'))
 AND NOT EXISTS(SELECT 1 FROM po_order_revisions d,json_tree(d.snapshot_json) j WHERE lower(j.key) IN ('venueid','venue_id') AND CAST(j.atom AS TEXT) IN ('32','61','62','63','64','65','66','67','68','69','70'))
 AND NOT EXISTS(SELECT 1 FROM cclg_orders d,json_tree(d.payload) j WHERE lower(j.key) IN ('venueid','venue_id') AND CAST(j.atom AS TEXT) IN ('32','61','62','63','64','65','66','67','68','69','70'))
 AND NOT EXISTS(SELECT 1 FROM ops_event_removal_archive d,json_tree(d.event_json) j WHERE lower(j.key) IN ('venueid','venue_id') AND CAST(j.atom AS TEXT) IN ('32','61','62','63','64','65','66','67','68','69','70'))
 AND NOT EXISTS(SELECT 1 FROM ops_event_removal_archive d,json_tree(d.sheet_json) j WHERE lower(j.key) IN ('venueid','venue_id') AND CAST(j.atom AS TEXT) IN ('32','61','62','63','64','65','66','67','68','69','70'))
 AND NOT EXISTS(SELECT 1 FROM ops_event_removal_archive WHERE CAST(json_extract(venue_json,'$.venue.id') AS TEXT) IN ('32','61','62','63','64','65','66','67','68','69','70'));
