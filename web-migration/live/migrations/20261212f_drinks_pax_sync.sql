-- Shared PAX source for managed commercial records; no historic rows are backfilled.
CREATE VIEW IF NOT EXISTS ops_drinks_pax_state AS
WITH counts AS (
 SELECT c.id,c.event_id,c.scope_type,c.scope_slot,c.payload,c.status,
  (SELECT MAX(CAST(json_extract(s.value,'$.pax') AS INTEGER)) FROM weekly_planning_state p,json_each(p.payload,'$.events') e,json_each(e.value,'$.sessions') s WHERE p.singleton=1 AND json_extract(e.value,'$.id')=c.event_id AND ((c.scope_type='alcohol' AND json_extract(s.value,'$.name') IN ('Reception','Dinner')) OR (c.scope_type='soft' AND json_extract(s.value,'$.name')=c.scope_slot))) AS event_pax,
  (SELECT MAX(CAST(json_extract(s.value,'$.pax') AS INTEGER)) FROM weekly_planning_state p,json_each(p.payload,'$.events') e,json_each(e.value,'$.sessions') s WHERE p.singleton=1 AND json_extract(e.value,'$.id')=c.event_id AND json_extract(s.value,'$.name')='Dinner') AS dinner_pax
 FROM ops_drinks_commercial c WHERE c.status<>'Cancelled' AND json_extract(c.payload,'$.projectionVersion')=1
), basis AS (
 SELECT *,COALESCE(json_extract(payload,'$.paxOverride'),event_pax) AS target_pax,COALESCE(dinner_pax,event_pax) AS target_wine_pax FROM counts
)
SELECT *,CASE WHEN event_pax IS NULL OR target_pax NOT BETWEEN 0 AND 100000 OR (json_type(payload,'$.terms.wine')='object' AND target_wine_pax NOT BETWEEN 0 AND 100000) THEN 'Missing PAX'
 WHEN target_pax IS NOT json_extract(payload,'$.terms.pax') OR (json_type(payload,'$.terms.wine')='object' AND target_wine_pax IS NOT COALESCE(json_extract(payload,'$.terms.wine.pax'),json_extract(payload,'$.terms.pax'))) THEN 'PAX changed' ELSE 'Current' END AS sync_status
FROM basis;
-- A changed headcount is never collected at a stale quoted amount.
CREATE TRIGGER IF NOT EXISTS ops_drinks_payment_pax_guard
BEFORE INSERT ON ops_drinks_payment_allocation
WHEN EXISTS(SELECT 1 FROM ops_drinks_pax_state p WHERE p.id=NEW.commercial_id AND p.sync_status<>'Current')
BEGIN SELECT RAISE(ABORT,'DRINKS_COMMERCIAL_PAX_REVIEW_REQUIRED'); END;
-- Recompute both lines with exactly the same rounding as the integer-pence JS calculator.
CREATE VIEW IF NOT EXISTS ops_drinks_pax_reprice AS
WITH lines AS (
 SELECT s.id,'package' AS kind,s.target_pax AS pax,json_extract(s.payload,'$.terms.classification') AS classification,
 json_extract(s.payload,'$.terms.ratePence')-COALESCE(json_extract(s.payload,'$.terms.upgradeBaselinePence'),0) AS rate,
 json_extract(s.payload,'$.terms.discount.kind') AS discount_kind,json_extract(s.payload,'$.terms.discount.value') AS discount_value,
 json_extract(s.payload,'$.terms.vatBasis') AS basis,json_extract(s.payload,'$.terms.vatBasisPoints') AS vat
 FROM ops_drinks_pax_state s WHERE s.sync_status='PAX changed'
 UNION ALL
 SELECT s.id,'wine',s.target_wine_pax,json_extract(s.payload,'$.terms.wine.classification'),json_extract(s.payload,'$.terms.wine.ratePence'),json_extract(s.payload,'$.terms.wine.discount.kind'),json_extract(s.payload,'$.terms.wine.discount.value'),json_extract(s.payload,'$.terms.vatBasis'),json_extract(s.payload,'$.terms.vatBasisPoints')
 FROM ops_drinks_pax_state s WHERE s.sync_status='PAX changed' AND json_type(s.payload,'$.terms.wine')='object'
), subtotals AS (
 SELECT *,CASE WHEN classification='add-on' THEN pax*rate ELSE 0 END AS subtotal FROM lines
), discounts AS (
 SELECT *,CASE discount_kind WHEN 'percent' THEN (subtotal*discount_value+5000)/10000 WHEN 'fixed' THEN discount_value ELSE 0 END AS discount FROM subtotals
), taxes AS (
 SELECT *,subtotal-discount AS amount,CASE WHEN basis='inclusive' THEN ((subtotal-discount)*vat+(10000+vat)/2)/(10000+vat) ELSE ((subtotal-discount)*vat+5000)/10000 END AS tax FROM discounts
), totals AS (
 SELECT *,CASE WHEN basis='inclusive' THEN amount-tax ELSE amount END AS net FROM taxes
)
SELECT id,kind,pax,discount>subtotal OR discount<0 AS invalid,
 json_object('classification',classification,'pax',pax,'ratePence',rate,'subtotalPence',subtotal,'discountPence',discount,'netPence',net,'vatPence',tax,'grossPence',net+tax) AS line,
 net,tax,net+tax AS gross
FROM totals;
CREATE VIEW IF NOT EXISTS ops_drinks_pax_payload AS
SELECT s.id,
 json_set(
  CASE WHEN w.id IS NULL THEN json_set(s.payload,'$.terms.pax',s.target_pax)
   ELSE json_set(s.payload,'$.terms.pax',s.target_pax,'$.terms.wine.pax',s.target_wine_pax) END,
  '$.amounts.package',json(p.line),'$.amounts.wine',json(COALESCE(w.line,'null')),
  '$.amounts.netPence',p.net+COALESCE(w.net,0),'$.amounts.vatPence',p.tax+COALESCE(w.tax,0),'$.amounts.grossPence',p.gross+COALESCE(w.gross,0),
  '$.reason','Automatic event PAX synchronisation'
 ) AS payload,
 p.invalid OR COALESCE(w.invalid,0) AS invalid
FROM ops_drinks_pax_state s JOIN ops_drinks_pax_reprice p ON p.id=s.id AND p.kind='package'
LEFT JOIN ops_drinks_pax_reprice w ON w.id=s.id AND w.kind='wine';
-- Unlocked, unbilled drafts sync atomically with the same Planning write.
-- Locked/invoiced/invalid scopes remain visible for explicit Finance review.
CREATE TRIGGER IF NOT EXISTS ops_drinks_planning_pax_sync
AFTER UPDATE OF payload ON weekly_planning_state
WHEN NEW.singleton=1 AND NEW.payload IS NOT OLD.payload
BEGIN
 UPDATE ops_drinks_package_requests SET
  payload=json_set(ops_drinks_package_requests.payload,'$.commercialWrite.planningRevision',NEW.revision,'$.commercialWrite.draftRevision',ops_drinks_package_requests.revision+1,'$.commercialWrite.rows',
   json((SELECT json_group_array(json(json_set(j.value,'$.expectedRevision',c.revision,'$.status',c.status,'$.payload',json(COALESCE(p.payload,c.payload)))))
    FROM json_each(ops_drinks_package_requests.payload,'$.commercialWrite.rows') j JOIN ops_drinks_commercial c ON c.id=json_extract(j.value,'$.id') LEFT JOIN ops_drinks_pax_payload p ON p.id=c.id))),
  revision=ops_drinks_package_requests.revision+1,updated_by=NEW.updated_by
 WHERE json_extract(ops_drinks_package_requests.payload,'$.commercialWrite.version')=1
 AND EXISTS(SELECT 1 FROM ops_drinks_pax_state s WHERE s.event_id=ops_drinks_package_requests.event_id AND s.sync_status='PAX changed')
 AND NOT EXISTS(SELECT 1 FROM ops_drinks_pax_state s WHERE s.event_id=ops_drinks_package_requests.event_id AND s.sync_status='Missing PAX')
 AND NOT EXISTS(SELECT 1 FROM ops_drinks_pax_payload p JOIN ops_drinks_commercial c ON c.id=p.id WHERE c.event_id=ops_drinks_package_requests.event_id AND p.invalid)
 AND json_extract(ops_drinks_package_requests.payload,'$.masterRevision')=COALESCE((SELECT revision FROM ops_drinks_package_master WHERE singleton=1),0)
 AND NOT EXISTS(SELECT 1 FROM ops_event_sheet s WHERE s.event_id=ops_drinks_package_requests.event_id AND (s.status<>'Draft' OR s.planner_approved_at IS NOT NULL OR s.client_approved_at IS NOT NULL))
 AND NOT EXISTS(SELECT 1 FROM ops_drinks_commercial c JOIN ops_drinks_commercial_finance_link l ON l.commercial_id=c.id JOIN ops_finance_extras f ON f.id=l.extra_id WHERE c.event_id=ops_drinks_package_requests.event_id AND f.billing_status<>'Unbilled')
 AND NOT EXISTS(SELECT 1 FROM json_each(ops_drinks_package_requests.payload,'$.commercialWrite.rows') j WHERE NOT EXISTS(SELECT 1 FROM ops_drinks_commercial c WHERE c.id=json_extract(j.value,'$.id') AND c.event_id=ops_drinks_package_requests.event_id AND c.status<>'Cancelled' AND json(c.payload)=json(json_extract(j.value,'$.payload'))))
 AND NOT EXISTS(SELECT 1 FROM ops_drinks_commercial c WHERE c.event_id=ops_drinks_package_requests.event_id AND c.status<>'Cancelled' AND NOT EXISTS(SELECT 1 FROM json_each(ops_drinks_package_requests.payload,'$.commercialWrite.rows') j WHERE json_extract(j.value,'$.id')=c.id));
END;
