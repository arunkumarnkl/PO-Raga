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
 CASE WHEN master_passed=1 AND four_seasons_events=1 AND four_seasons_sheets=1 AND ambiguous_profile_remaining=0 AND events_remaining_at_32=0 THEN 1 ELSE 0 END AS reconciliation_passed FROM verified;
