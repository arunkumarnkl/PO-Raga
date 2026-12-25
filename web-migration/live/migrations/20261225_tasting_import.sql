-- Run once after 20261225_food_tasting.sql. Leave signed event sheets intact.
-- UK summer time runs from 01:00 UTC on the last Sunday of March to
-- 01:00 UTC on the last Sunday of October. Dates with no time need review.
WITH clock AS (
 SELECT strftime('%Y-%m-%dT%H:%M','now',CASE WHEN
  datetime('now')>=datetime('now','start of year','+3 months','-7 days','weekday 0','+1 hour')
  AND datetime('now')<datetime('now','start of year','+10 months','-7 days','weekday 0','+1 hour')
  THEN '+1 hour' ELSE '+0 hours' END) AS stamp
), legacy AS (
 SELECT s.event_id, 'legacy-'||hex(s.event_id) AS rid,
  CASE WHEN c.id IS NULL THEN 'e:'||s.event_id ELSE 's:'||c.id END AS source,
  json_extract(s.payload,'$.tasting.date') AS d,json_extract(s.payload,'$.tasting.time') AS tm,
  json_extract(s.payload,'$.tasting.clientNotes') AS notes,
  coalesce(json_extract(e.value,'$.title'),json_extract(c.data,'$.title'),s.event_id) AS title,
  json_extract(e.value,'$.date') AS eventDate,json_extract(c.data,'$.venue') AS venue,
  (SELECT group_concat(coalesce(json_extract(m.value,'$.course'),'Menu')||' · '||
    CASE WHEN dish.type='text' THEN dish.value ELSE coalesce(json_extract(dish.value,'$.name'),json_extract(dish.value,'$.dish')) END,char(10))
   FROM json_each(s.payload,'$.menus') m,json_each(m.value,'$.dishes') dish) AS menu
 FROM weekly_planning_state p,json_each(p.payload,'$.events') e
 JOIN ops_event_sheet s ON s.event_id=json_extract(e.value,'$.id')
 LEFT JOIN sales_cases c ON c.event_id=s.event_id
 WHERE p.singleton=1 AND NOT coalesce(json_extract(e.value,'$.cancelled'),0)
  AND NOT coalesce(json_extract(e.value,'$.archived'),0)
  AND coalesce(json_extract(e.value,'$.status'),'Booked') IN ('Enquiry','Booking','Booked','Confirmed','Approved','Provisional')
  AND NOT coalesce(json_extract(c.data,'$.archived'),0)
  AND coalesce(json_extract(c.data,'$.lead.status'),'') IN ('','Enquiry','Booking','Booked','Provisional','Confirmed')
  AND (c.id IS NULL OR c.stage IN ('Enquiry','Draft','Shared','Viewed','Changes requested','Signed','Booking','Booked','Confirmed'))
)
INSERT OR IGNORE INTO tasting_state(id,value,actor)
SELECT 'book:'||rid,json_object('id',rid,'key',source,'review',json_object(
 'imported',1,'title',title,'date',eventDate,'venue',venue,'legacyNotes',notes,'menu',coalesce(menu,''),
 'slot',d||'T'||coalesce(nullif(tm,''),'00:00'),'manualTime',coalesce(tm,''),
 'status','Pending','requestedAt',stamp,'notes','')),'event-sheet-import'
FROM legacy,clock
WHERE date(d,'+0 days')=d AND (d>substr(stamp,1,10) OR
 (d=substr(stamp,1,10) AND (coalesce(tm,'')='' OR tm>substr(stamp,12))))
 AND NOT EXISTS (SELECT 1 FROM tasting_state b WHERE b.id LIKE 'book:%'
  AND json_extract(b.value,'$.key') IN (source,'e:'||legacy.event_id));
