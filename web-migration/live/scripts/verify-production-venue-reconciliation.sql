WITH master AS (
 SELECT row_count,
  (SELECT COUNT(*) FROM json_each(payload) r WHERE r.key>0) AS venue_rows,
  (SELECT COUNT(DISTINCT CAST(json_extract(r.value,'$[0]') AS TEXT)) FROM json_each(payload) r WHERE r.key>0) AS unique_ids,
  (SELECT MAX(CAST(json_extract(r.value,'$[0]') AS INTEGER)) FROM json_each(payload) r WHERE r.key>0) AS highest_id,
  (SELECT COUNT(*) FROM json_each(json_array(json_array(32,'32','Intercontinental London - The O2'),json_array(61,'61','The Dilly London'),json_array(62,'62','The Grand Brighton'),json_array(63,'63','The Langham Hotel'),json_array(64,'64','The Old Sessions House'),json_array(65,'65','The Royal Horse Guards Hotel'),json_array(66,'66','Thistle London Heathrow'),json_array(67,'67','Victoria & Alburt Museum'),json_array(68,'68','Waddesdon Manor'),json_array(69,'69','Four Seasons'),json_array(70,'70','Mandarin Oriental HydePark'))) m WHERE
 CAST(json_extract(payload,'$['||json_extract(m.value,'$[0]')||'][0]') AS TEXT)=json_extract(m.value,'$[1]')
 AND json_extract(payload,'$['||json_extract(m.value,'$[0]')||'][1]')=json_extract(m.value,'$[2]')
 AND json_extract(payload,'$['||json_extract(m.value,'$[0]')||'][2]')='') AS exact_matches
 FROM po_master_snapshots WHERE dataset='venue'
), event_result AS (
 SELECT json_extract(e.value,'$.id') AS event_id FROM weekly_planning_state s,json_each(s.payload,'$.events') e
 WHERE s.singleton=1 AND json_extract(e.value,'$.date')='2026-12-16' AND CAST(json_extract(e.value,'$.no') AS TEXT)='1' AND CAST(json_extract(e.value,'$.venueId') AS TEXT)='69'
), verified AS (
 SELECT m.*,
 (SELECT COUNT(*) FROM event_result) AS four_seasons_events,
 (SELECT COUNT(*) FROM ops_event_sheet WHERE event_id IN (SELECT event_id FROM event_result) AND CAST(json_extract(payload,'$.eventInfo.venueId') AS TEXT)='69' AND json_extract(payload,'$.eventInfo.venueName')='Four Seasons' AND status='Draft') AS four_seasons_sheets,
 (SELECT COUNT(*) FROM weekly_planning_state WHERE json_type(payload,'$.venueProfiles.32') IS NOT NULL) AS ambiguous_profile_remaining,
 (SELECT COUNT(*) FROM weekly_planning_state s,json_each(s.payload,'$.events') e WHERE CAST(json_extract(e.value,'$.venueId') AS TEXT)='32') AS events_remaining_at_32
 FROM master m
)
SELECT venue_rows,unique_ids,highest_id,four_seasons_events,four_seasons_sheets,ambiguous_profile_remaining,events_remaining_at_32,
 CASE WHEN row_count=70 AND venue_rows=70 AND unique_ids=70 AND highest_id=70 AND exact_matches=11 AND four_seasons_events=1 AND four_seasons_sheets=1 AND ambiguous_profile_remaining=0 AND events_remaining_at_32=0 THEN 1 ELSE 0 END AS reconciliation_passed FROM verified;
