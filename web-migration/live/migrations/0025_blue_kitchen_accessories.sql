-- Blue Zone accessories: Kitchen enters session quantities; Operations dispatches.
-- One Blue allocation per canonical item; no inserts into Products or duplicate ms_dishes.
-- Existing matching Kitchen IDs KPR-0079, KPR-0082, KPR-0090 remain unchanged
-- in ops_kitchen_items for audit/history and are excluded from NEW Purple UI.
CREATE TABLE IF NOT EXISTS ops_blue_accessories (
 item_id TEXT PRIMARY KEY,
 item_name TEXT NOT NULL,
 department TEXT NOT NULL DEFAULT 'Canapé & Service Accessories',
 source_kitchen_item_id TEXT REFERENCES ops_kitchen_items(item_id),
 product_sku TEXT,
 unit TEXT NOT NULL DEFAULT 'Each',
 active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1)),
 updated_at INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_blue_source_kitchen_item ON ops_blue_accessories(source_kitchen_item_id) WHERE source_kitchen_item_id IS NOT NULL;
CREATE TABLE IF NOT EXISTS ops_blue_accessory_qty (
 event_id TEXT NOT NULL,
 item_id TEXT NOT NULL REFERENCES ops_blue_accessories(item_id),
 session_name TEXT NOT NULL,
 quantity INTEGER CHECK(quantity IS NULL OR (quantity>=0 AND quantity<=1000000)),
 revision INTEGER NOT NULL DEFAULT 1,
 updated_by TEXT NOT NULL REFERENCES auth_users(id),
 updated_at INTEGER NOT NULL DEFAULT (unixepoch()),
 PRIMARY KEY(event_id,item_id,session_name)
);
CREATE INDEX IF NOT EXISTS idx_blue_qty_event ON ops_blue_accessory_qty(event_id);
CREATE TABLE IF NOT EXISTS ops_blue_accessory_required (
 event_id TEXT NOT NULL,
 item_id TEXT NOT NULL REFERENCES ops_blue_accessories(item_id),
 required INTEGER CHECK(required IS NULL OR required IN (0,1)),
 updated_by TEXT NOT NULL REFERENCES auth_users(id),
 updated_at INTEGER NOT NULL DEFAULT (unixepoch()),
 PRIMARY KEY(event_id,item_id)
);
CREATE TABLE IF NOT EXISTS ops_blue_accessory_handover (
 event_id TEXT PRIMARY KEY,
 status TEXT NOT NULL DEFAULT 'Draft' CHECK(status IN ('Draft','Ready for Operations','Changes Requested')),
 version INTEGER NOT NULL DEFAULT 1,
 reviewed_by TEXT NOT NULL REFERENCES auth_users(id),
 reviewed_at INTEGER NOT NULL DEFAULT (unixepoch()),
 note TEXT NOT NULL DEFAULT ''
);
INSERT OR IGNORE INTO ops_blue_accessories(item_id,item_name,department,source_kitchen_item_id,product_sku,unit) VALUES('WBA-0001','Wooden Katoris','Canapé & Service Accessories',NULL,NULL,'Each');
INSERT OR IGNORE INTO ops_blue_accessories(item_id,item_name,department,source_kitchen_item_id,product_sku,unit) VALUES('WBA-0002','Wooden Small Plates','Canapé & Service Accessories',NULL,NULL,'Each');
INSERT OR IGNORE INTO ops_blue_accessories(item_id,item_name,department,source_kitchen_item_id,product_sku,unit) VALUES('KPR-0082','Silver Spoons','Canapé & Service Accessories','KPR-0082',NULL,'Each');
INSERT OR IGNORE INTO ops_blue_accessories(item_id,item_name,department,source_kitchen_item_id,product_sku,unit) VALUES('WBA-0003','Wooden Small Spoons','Canapé & Service Accessories',NULL,NULL,'Each');
INSERT OR IGNORE INTO ops_blue_accessories(item_id,item_name,department,source_kitchen_item_id,product_sku,unit) VALUES('WBA-0004','Wooden Big Cones','Canapé & Service Accessories',NULL,NULL,'Each');
INSERT OR IGNORE INTO ops_blue_accessories(item_id,item_name,department,source_kitchen_item_id,product_sku,unit) VALUES('WBA-0005','Wooden Small Cones','Canapé & Service Accessories',NULL,NULL,'Each');
INSERT OR IGNORE INTO ops_blue_accessories(item_id,item_name,department,source_kitchen_item_id,product_sku,unit) VALUES('WBA-0006','Bamboo Boats','Canapé & Service Accessories',NULL,NULL,'Each');
INSERT OR IGNORE INTO ops_blue_accessories(item_id,item_name,department,source_kitchen_item_id,product_sku,unit) VALUES('WBA-0007','HOT Towel/tongs','Canapé & Service Accessories',NULL,NULL,'Each');
INSERT OR IGNORE INTO ops_blue_accessories(item_id,item_name,department,source_kitchen_item_id,product_sku,unit) VALUES('WBA-0008','Wooden Shot Cups Small','Canapé & Service Accessories',NULL,NULL,'Each');
INSERT OR IGNORE INTO ops_blue_accessories(item_id,item_name,department,source_kitchen_item_id,product_sku,unit) VALUES('WBA-0009','Wooden Cups Big','Canapé & Service Accessories',NULL,NULL,'Each');
INSERT OR IGNORE INTO ops_blue_accessories(item_id,item_name,department,source_kitchen_item_id,product_sku,unit) VALUES('WBA-0010','Triangular Dish','Canapé & Service Accessories',NULL,NULL,'Each');
INSERT OR IGNORE INTO ops_blue_accessories(item_id,item_name,department,source_kitchen_item_id,product_sku,unit) VALUES('WBA-0011','Flower shot glass','Canapé & Service Accessories',NULL,NULL,'Each');
INSERT OR IGNORE INTO ops_blue_accessories(item_id,item_name,department,source_kitchen_item_id,product_sku,unit) VALUES('KPR-0090','Plastic Shot Glasses','Canapé & Service Accessories','KPR-0090',NULL,'Each');
INSERT OR IGNORE INTO ops_blue_accessories(item_id,item_name,department,source_kitchen_item_id,product_sku,unit) VALUES('WBA-0012','Wooden Cocktail Sticks','Canapé & Service Accessories',NULL,NULL,'Each');
INSERT OR IGNORE INTO ops_blue_accessories(item_id,item_name,department,source_kitchen_item_id,product_sku,unit) VALUES('KPR-0079','Cocktail Sticks','Canapé & Service Accessories','KPR-0079',NULL,'Each');
INSERT OR IGNORE INTO ops_blue_accessories(item_id,item_name,department,source_kitchen_item_id,product_sku,unit) VALUES('WBA-0013','Newspaper cones','Canapé & Service Accessories',NULL,NULL,'Each');
INSERT OR IGNORE INTO ops_blue_accessories(item_id,item_name,department,source_kitchen_item_id,product_sku,unit) VALUES('WBA-0014','Special Trays','Canapé & Service Accessories',NULL,NULL,'Each');
INSERT OR IGNORE INTO ops_blue_accessories(item_id,item_name,department,source_kitchen_item_id,product_sku,unit) VALUES('WBA-0015','Rectangular Trays','Canapé & Service Accessories',NULL,NULL,'Each');
INSERT OR IGNORE INTO ops_blue_accessories(item_id,item_name,department,source_kitchen_item_id,product_sku,unit) VALUES('WBA-0016','Special Round Trays','Canapé & Service Accessories',NULL,NULL,'Each');
INSERT OR IGNORE INTO ops_blue_accessories(item_id,item_name,department,source_kitchen_item_id,product_sku,unit) VALUES('WBA-0017','Square Trays','Canapé & Service Accessories',NULL,NULL,'Each');
INSERT OR IGNORE INTO ops_blue_accessories(item_id,item_name,department,source_kitchen_item_id,product_sku,unit) VALUES('WBA-0018','Black Serving Slates','Canapé & Service Accessories',NULL,NULL,'Each');
-- Separate Kitchen input responsibility, reviewed by Operations.
INSERT OR IGNORE INTO ops_portfolio_rules(task_key,label,category,owner_role,reviewer_role,due_label,requirement)
VALUES('blue_kitchen_accessories','Blue Zone Kitchen Service Accessories','Warehouse','Kitchen','Operations','Before Tuesday Blue Zone dispatch','When required');
