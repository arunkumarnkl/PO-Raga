-- Move the existing Kitchen service accessory responsibility from Blue to Yellow.
-- Keep ops_blue_* table names/keys intact for backward-compatible D1 history.
-- No DELETE, table rebuild, inventory reset, or quantity recalculation.
UPDATE ops_portfolio_rules
 SET label='Yellow Zone Kitchen Service Accessories',
     category='Warehouse',
     updated_at=unixepoch()
 WHERE task_key='blue_kitchen_accessories'
   AND label='Blue Zone Kitchen Service Accessories';
