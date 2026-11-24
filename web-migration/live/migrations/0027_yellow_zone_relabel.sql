-- Move the existing Kitchen service accessory responsibility from Blue to Yellow.
-- Keep ops_blue_* table names/keys intact for backward-compatible D1 history.
-- No DELETE, table rebuild, inventory reset, or quantity recalculation.
UPDATE ops_portfolio_rules
 SET label='Yellow Zone Kitchen Service Accessories',
     category='Warehouse',
     updated_at=unixepoch()
 WHERE task_key='blue_kitchen_accessories'
   AND label='Blue Zone Kitchen Service Accessories';
-- Preserve historic Purple session inputs for the three Kitchen item IDs
-- already reassigned to the Yellow canapé master by migration 0025.
-- Insert-only: an existing Yellow edit always wins; the Purple history remains.
INSERT OR IGNORE INTO ops_blue_accessory_qty
 (event_id,item_id,session_name,quantity,revision,updated_by)
 SELECT event_id,item_id,session_name,quantity,revision,updated_by
 FROM ops_kitchen_session_qty
 WHERE item_id IN ('KPR-0079','KPR-0082','KPR-0090');
