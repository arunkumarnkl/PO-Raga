-- Extend only the canonical PAX view; retain the existing recalculation,
-- payment and historical projection triggers. No backfill or record mutation.
DROP VIEW IF EXISTS ops_drinks_pax_state;
CREATE VIEW ops_drinks_pax_state AS
WITH counts AS (
 SELECT c.id,c.event_id,c.scope_type,c.scope_slot,c.payload,c.status,
  (SELECT MAX(CAST(json_extract(s.value,'$.pax') AS INTEGER)) FROM weekly_planning_state p,json_each(p.payload,'$.events') e,json_each(e.value,'$.sessions') s WHERE p.singleton=1 AND json_extract(e.value,'$.id')=c.event_id AND ((c.scope_type='alcohol' AND json_extract(s.value,'$.name') IN ('Reception','Dinner')) OR (c.scope_type='soft' AND c.scope_slot<>'shared' AND json_extract(s.value,'$.name')=c.scope_slot)
   OR (c.scope_type='soft' AND c.scope_slot='shared' AND c.package_id='soft-drinks-mixers'
    AND json_extract(s.value,'$.name') IN ('Reception','Dinner') AND CAST(json_extract(s.value,'$.pax') AS INTEGER)>0
    AND EXISTS(SELECT 1 FROM ops_drinks_package_requests d WHERE d.event_id=c.event_id
     AND json_extract(d.payload,'$.selection.alcohol') IS NULL
     AND NOT EXISTS(SELECT 1 FROM json_each(e.value,'$.sessions') active WHERE json_extract(active.value,'$.name') IN ('Reception','Dinner') AND CAST(json_extract(active.value,'$.pax') AS INTEGER)>0
       AND (SELECT COUNT(*) FROM json_each(d.payload,'$.selection.soft') choice WHERE json_extract(choice.value,'$.session')=json_extract(active.value,'$.name') AND json_extract(choice.value,'$.packageId')='soft-drinks-mixers' AND json_extract(choice.value,'$.mixersRequired')=1)<>1)
     AND (SELECT COUNT(*) FROM json_each(d.payload,'$.selection.soft') choice WHERE json_extract(choice.value,'$.session') IN ('Reception','Dinner') AND json_extract(choice.value,'$.packageId')='soft-drinks-mixers')=(SELECT COUNT(*) FROM json_each(e.value,'$.sessions') active WHERE json_extract(active.value,'$.name') IN ('Reception','Dinner') AND CAST(json_extract(active.value,'$.pax') AS INTEGER)>0))
    AND NOT EXISTS(SELECT 1 FROM ops_drinks_commercial split WHERE split.event_id=c.event_id AND split.scope_type='soft' AND split.scope_slot IN ('Reception','Dinner') AND split.status<>'Cancelled')
   ))) AS event_pax,
  (SELECT MAX(CAST(json_extract(s.value,'$.pax') AS INTEGER)) FROM weekly_planning_state p,json_each(p.payload,'$.events') e,json_each(e.value,'$.sessions') s WHERE p.singleton=1 AND json_extract(e.value,'$.id')=c.event_id AND json_extract(s.value,'$.name')='Dinner') AS dinner_pax
 FROM ops_drinks_commercial c WHERE c.status<>'Cancelled' AND json_extract(c.payload,'$.projectionVersion')=1
), basis AS (
 SELECT *,COALESCE(json_extract(payload,'$.paxOverride'),event_pax) AS target_pax,COALESCE(dinner_pax,event_pax) AS target_wine_pax FROM counts
)
SELECT *,CASE WHEN event_pax IS NULL OR target_pax NOT BETWEEN 0 AND 100000 OR (json_type(payload,'$.terms.wine')='object' AND target_wine_pax NOT BETWEEN 0 AND 100000) THEN 'Missing PAX'
 WHEN target_pax IS NOT json_extract(payload,'$.terms.pax') OR (json_type(payload,'$.terms.wine')='object' AND target_wine_pax IS NOT COALESCE(json_extract(payload,'$.terms.wine.pax'),json_extract(payload,'$.terms.pax'))) THEN 'PAX changed' ELSE 'Current' END AS sync_status
FROM basis;
