-- Additive-only operational tables; no destructive changes to existing PO/Event/Menu Studio data.
CREATE TABLE IF NOT EXISTS ops_kitchen_items (
 item_id TEXT PRIMARY KEY,
 zone TEXT NOT NULL CHECK (zone IN ('GREEN','PURPLE')),
 department TEXT NOT NULL,
 item_name TEXT NOT NULL,
 unit TEXT NOT NULL DEFAULT 'Each',
 product_sku TEXT,
 active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1)),
 updated_at INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE TABLE IF NOT EXISTS ops_kitchen_session_qty (
 event_id TEXT NOT NULL,
 item_id TEXT NOT NULL REFERENCES ops_kitchen_items(item_id),
 session_name TEXT NOT NULL,
 quantity INTEGER CHECK (quantity IS NULL OR quantity BETWEEN 0 AND 1000000),
 revision INTEGER NOT NULL DEFAULT 1,
 updated_by TEXT NOT NULL,
 updated_at INTEGER NOT NULL DEFAULT (unixepoch()),
 PRIMARY KEY(event_id,item_id,session_name)
);
CREATE INDEX IF NOT EXISTS idx_ops_kitchen_qty_event ON ops_kitchen_session_qty(event_id);
CREATE TABLE IF NOT EXISTS ops_kitchen_section_review (
 event_id TEXT NOT NULL, zone TEXT NOT NULL CHECK(zone IN ('GREEN','PURPLE')),
 department TEXT NOT NULL, required INTEGER CHECK(required IN (0,1)),
 reviewed_at INTEGER, reviewed_by TEXT,
 PRIMARY KEY(event_id,zone,department)
);
CREATE TABLE IF NOT EXISTS ops_event_sheet (
 event_id TEXT PRIMARY KEY, revision INTEGER NOT NULL DEFAULT 1,
 status TEXT NOT NULL DEFAULT 'Draft' CHECK(status IN ('Draft','Planner Reviewed','Client Approved','Final')),
 payload TEXT NOT NULL DEFAULT '{}',
 planner_approved_at INTEGER, client_approved_at INTEGER,
 updated_by TEXT NOT NULL, updated_at INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE TABLE IF NOT EXISTS ops_finance_extras (
 id TEXT PRIMARY KEY, event_id TEXT NOT NULL,
 category TEXT NOT NULL, description TEXT NOT NULL,
 quantity INTEGER NOT NULL DEFAULT 1 CHECK(quantity>0 AND quantity<=1000000),
 units INTEGER NOT NULL DEFAULT 1 CHECK(units>0 AND units<=1000000),
 unit_cost_pence INTEGER NOT NULL DEFAULT 0 CHECK(unit_cost_pence>=0),
 unit_sale_pence INTEGER NOT NULL DEFAULT 0 CHECK(unit_sale_pence>=0),
 vat_basis_points INTEGER NOT NULL DEFAULT 0 CHECK(vat_basis_points IN (0,500,2000)),
 client_status TEXT NOT NULL DEFAULT 'Draft' CHECK(client_status IN ('Draft','Sent','Accepted','Rejected')),
 billing_status TEXT NOT NULL DEFAULT 'Unbilled' CHECK(billing_status IN ('Unbilled','Invoiced','Credited')),
 note TEXT NOT NULL DEFAULT '', revision INTEGER NOT NULL DEFAULT 1,
 created_by TEXT NOT NULL, updated_by TEXT NOT NULL,
 created_at INTEGER NOT NULL DEFAULT (unixepoch()), updated_at INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE INDEX IF NOT EXISTS idx_ops_finance_extras_event ON ops_finance_extras(event_id);
CREATE TABLE IF NOT EXISTS ops_finance_ledger (
 id TEXT PRIMARY KEY, event_id TEXT NOT NULL,
 entry_type TEXT NOT NULL CHECK(entry_type IN ('Invoice','Payment','Credit','Supplier Bill','Supplier Payment')),
 amount_pence INTEGER NOT NULL CHECK(amount_pence>0),
 reference TEXT NOT NULL DEFAULT '', description TEXT NOT NULL DEFAULT '',
 entry_date TEXT NOT NULL CHECK(entry_date GLOB '????-??-??'),
 created_by TEXT NOT NULL, created_at INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE INDEX IF NOT EXISTS idx_ops_finance_ledger_event ON ops_finance_ledger(event_id,entry_date);
CREATE TABLE IF NOT EXISTS ops_routing_rules (
 id TEXT PRIMARY KEY, product_sku TEXT NOT NULL,
 venue_id TEXT NOT NULL DEFAULT '', hire_type TEXT NOT NULL DEFAULT '',
 source TEXT NOT NULL, priority INTEGER NOT NULL DEFAULT 0,
 enabled INTEGER NOT NULL DEFAULT 1 CHECK(enabled IN (0,1)),
 updated_by TEXT NOT NULL, updated_at INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE INDEX IF NOT EXISTS idx_ops_routing_match ON ops_routing_rules(product_sku,venue_id,hire_type,enabled);
CREATE TABLE IF NOT EXISTS ops_venue_miseenplace (
 event_id TEXT PRIMARY KEY, revision INTEGER NOT NULL DEFAULT 1,
 payload TEXT NOT NULL DEFAULT '{}',
 status TEXT NOT NULL DEFAULT 'Draft' CHECK(status IN ('Draft','Reviewed','Sent','Acknowledged','Changes Requested')),
 recipient_email TEXT NOT NULL DEFAULT '', sent_at INTEGER,
 updated_by TEXT NOT NULL, updated_at INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE TABLE IF NOT EXISTS ops_operations_audit (
 id TEXT PRIMARY KEY, event_id TEXT NOT NULL DEFAULT '',
 record_type TEXT NOT NULL, record_id TEXT NOT NULL, action TEXT NOT NULL,
 payload TEXT NOT NULL DEFAULT '{}', actor_id TEXT NOT NULL,
 recorded_at INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE INDEX IF NOT EXISTS idx_ops_audit_event ON ops_operations_audit(event_id,recorded_at);

CREATE TABLE IF NOT EXISTS ops_kitchen_event_packing (
 event_id TEXT NOT NULL, item_id TEXT NOT NULL REFERENCES ops_kitchen_items(item_id),
 required INTEGER CHECK(required IN (0,1)),
 prepare_qty INTEGER CHECK(prepare_qty IS NULL OR prepare_qty BETWEEN 0 AND 1000000),
 override_reason TEXT NOT NULL DEFAULT '',
 updated_by TEXT NOT NULL, updated_at INTEGER NOT NULL DEFAULT (unixepoch()),
 PRIMARY KEY(event_id,item_id)
);
CREATE TABLE IF NOT EXISTS ops_finance_contracts (
 event_id TEXT PRIMARY KEY,
 original_sale_pence INTEGER NOT NULL CHECK(original_sale_pence>=0),
 original_cost_pence INTEGER NOT NULL DEFAULT 0 CHECK(original_cost_pence>=0),
 reference TEXT NOT NULL DEFAULT '', note TEXT NOT NULL DEFAULT '',
 revision INTEGER NOT NULL DEFAULT 1, updated_by TEXT NOT NULL,
 updated_at INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE TABLE IF NOT EXISTS ops_team_access (
 user_id TEXT PRIMARY KEY REFERENCES auth_users(id) ON DELETE CASCADE,
 team_role TEXT NOT NULL CHECK(team_role IN ('Kitchen')),
 granted_by TEXT NOT NULL, granted_at INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE TABLE IF NOT EXISTS ops_document_refs (
 id TEXT PRIMARY KEY, event_id TEXT NOT NULL, category TEXT NOT NULL,
 filename TEXT NOT NULL, storage_key TEXT, revision INTEGER NOT NULL,
 created_by TEXT NOT NULL, created_at INTEGER NOT NULL DEFAULT (unixepoch())
);

-- Original item identifiers remain stable; Kitchen SKUs are NOT duplicated as Products.
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0001','GREEN','Starters','Aloo Bonda (No)','No');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0002','GREEN','Starters','Aloo Tikki (No)','No');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0003','GREEN','Starters','Baingan Dutch (Box)','Box');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0004','GREEN','Starters','Baingan Small (Box)','Box');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0005','GREEN','Starters','Benarsi Kofta (No)','No');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0006','GREEN','Starters','Bhindi (Box)','Box');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0007','GREEN','Starters','Cauliflower (Box)','Box');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0008','GREEN','Starters','Chilly Paneer (Kg)','Kg');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0009','GREEN','Starters','Dahi Vada (No)','No');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0010','GREEN','Starters','Dosa (No)','No');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0011','GREEN','Starters','IDLI','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0012','GREEN','Starters','Fish Amritsari (Kg)','Kg');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0013','GREEN','Starters','Hara Bhara Kebab (No)','No');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0014','GREEN','Starters','Karela (Box)','Box');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0015','GREEN','Starters','Malai Corn Kebab (No)','No');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0016','GREEN','Starters','Malai Kofta (No)','No');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0017','GREEN','Starters','Mix Pakora (Kg)','Kg');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0018','GREEN','Starters','Mogo Masala (Box)','Box');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0019','GREEN','Starters','Mushroom (Box)','Box');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0020','GREEN','Starters','Palak Kofta (No)','No');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0021','GREEN','Starters','Palak Patta (No)','No');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0022','GREEN','Starters','Paneer Pasanda (Kg)','Kg');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0023','GREEN','Starters','Manchurian Veg','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0024','GREEN','Starters','Peas Pattice (No)','No');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0025','GREEN','Starters','Paneer Roll (No)','No');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0026','GREEN','Starters','Bullet Kebab (No)','No');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0027','GREEN','Starters','Sabudana Tikki (No)','No');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0028','GREEN','Starters','Samosa Gujarati (No)','No');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0029','GREEN','Starters','Samosa Punjabi (No)','No');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0030','GREEN','Starters','Samosa Thin Pastry (No)','No');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0031','GREEN','Starters','Shammi Kebab (No)','No');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0032','GREEN','Starters','Spring Rolls (No)','No');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0033','GREEN','Starters','Veg  Kathi (No)','No');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0034','GREEN','Starters','Veg Dumplings (No)','No');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0035','GREEN','Starters','Veg Kofta (No)','No');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0036','GREEN','Starters','Lamb Pitta Pockets (No)','No');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0037','GREEN','Starters','Vegetable Puff (No)','No');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0038','GREEN','Tandoor','Bread Nans (No)','No');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0039','GREEN','Tandoor','Bread Parantha (No)','No');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0040','GREEN','Tandoor','Chicken  Tangri (Kg)','Kg');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0041','GREEN','Tandoor','Chicken Achari Tikka (Kg)','Kg');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0042','GREEN','Tandoor','Chicken Breast (No)','No');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0043','GREEN','Tandoor','Chicken Chilly Tikka (Kg)','Kg');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0044','GREEN','Tandoor','Chicken Roast (No)','No');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0045','GREEN','Tandoor','Chicken Donor (Kg)','Kg');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0046','GREEN','Tandoor','Chicken Hariyali Tikka (Kg)','Kg');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0047','GREEN','Tandoor','Chicken Jeera Tikka (Kg)','Kg');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0048','GREEN','Tandoor','Chicken Malai Tikka (Kg)','Kg');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0049','GREEN','Tandoor','Chicken Methi (Kg)','Kg');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0050','GREEN','Tandoor','Chicken Popcorn (Kg)','Kg');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0051','GREEN','Tandoor','Chicken Chinese 65 (Kg)','Kg');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0052','GREEN','Tandoor','Chicken Shaslik Tikka (Kg)','Kg');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0053','GREEN','Tandoor','Chicken Shredded (Kg)','Kg');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0054','GREEN','Tandoor','Chicken Skewers (No)','No');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0055','GREEN','Tandoor','Chicken Strips (Kg)','Kg');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0056','GREEN','Tandoor','Chicken Tandoori (No)','No');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0057','GREEN','Tandoor','Chicken Tikka (Kg)','Kg');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0058','GREEN','Tandoor','Chicken LOLLYPOP (Kg)','Kg');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0059','GREEN','Tandoor','Chutney Green Mint  (Buckets)','Buckets');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0060','GREEN','Tandoor','Chutney Red (Buckets)','Buckets');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0061','GREEN','Tandoor','Lamb Chops (Kg)','Kg');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0062','GREEN','Tandoor','Lamb Raan (No)','No');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0063','GREEN','Tandoor','Lamb Tikka (Kg)','Kg');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0064','GREEN','Tandoor','Leg Of Lamb (No)','No');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0065','GREEN','Tandoor','Paneer Tikka (Kg)','Kg');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0066','GREEN','Tandoor','Patrani Machi (Kg)','Kg');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0067','GREEN','Tandoor','Reshmi Kebab (Kg)','Kg');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0068','GREEN','Tandoor','Seekh Kebab (Kg)','Kg');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0069','GREEN','Tandoor','Popcorn Chicken','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0070','GREEN','Mains','Aloo (Bombay Aloo)','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0071','GREEN','Mains','Aloo (Dum Aloo)','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0072','GREEN','Mains','Aloo (Jeera Aloo)','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0073','GREEN','Mains','Chicken (Chilly Chicken)','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0074','GREEN','Mains','Chicken (Jeera Chicken)','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0075','GREEN','Mains','Chicken (Raga)','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0076','GREEN','Mains','Dal (Banjara)','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0077','GREEN','Mains','Dal (Bukhara)','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0078','GREEN','Mains','Dal (Tadka)','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0079','GREEN','Mains','Dal (Makhni)','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0080','GREEN','Mains','Fish (Fish Curry)','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0081','GREEN','Mains','Gravy (Achari Gravy)','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0082','GREEN','Mains','Gravy (Karahi)','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0083','GREEN','Mains','Gravy (Kofta )','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0084','GREEN','Mains','Gravy (Korma)','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0085','GREEN','Mains','Gravy (Makhni)','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0086','GREEN','Mains','Gravy (Palak Kofta)','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0087','GREEN','Mains','Gravy (Pasanda)','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0088','GREEN','Mains','Gravy (Tawa)','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0089','GREEN','Mains','Lamb (Boneless)(Kg)','Kg');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0090','GREEN','Mains','Lamb (With Bone)(Kg)','Kg');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0091','GREEN','Mains','Lamb (Chop Masala)','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0092','GREEN','Mains','Chicken Changezi (Curry)','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0093','GREEN','Mains','Lamb (Gooler)','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0094','GREEN','Mains','Lamb (Keema)','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0095','GREEN','Mains','Lamb (Rada)','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0096','GREEN','Mains','Paneer (Chilly Paneer)','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0097','GREEN','Mains','Paneer (Matar Paneer)','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0098','GREEN','Mains','Prawn (Bhuna)','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0099','GREEN','Mains','Veg (Arbi Ajwaini)','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0100','GREEN','Mains','Veg (Baingan Bharta)','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0101','GREEN','Mains','Veg (Channa)','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0102','GREEN','Mains','Veg (Gobi Manchurian)','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0103','GREEN','Mains','Veg (Kaju Corn)','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0104','GREEN','Mains','Veg (Methi)','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0105','GREEN','Mains','Veg (Mogo)','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0106','GREEN','Mains','Veg (Palak)','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0107','GREEN','Mains','Veg (Pao Bhaji)','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0108','GREEN','Mains','Veg (Rajmah)','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0109','GREEN','Mains','Veg (Sarson Ka Saag)','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0110','GREEN','Sweets & Savouries','Afghani Halwa','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0111','GREEN','Sweets & Savouries','Angoori Mix Jamun (No)','No');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0112','GREEN','Sweets & Savouries','Angoori Rasgulla (No)','No');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0113','GREEN','Sweets & Savouries','Angoori Rasmalai (No)','No');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0114','GREEN','Sweets & Savouries','Gajjar Halwa Sqr (No)','No');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0115','GREEN','Sweets & Savouries','Gajar Halwa (Kg)','Kg');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0116','GREEN','Sweets & Savouries','Gulab Jamun (No)','No');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0117','GREEN','Sweets & Savouries','Habshi Halwa (Kg)','Kg');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0118','GREEN','Sweets & Savouries','Jalebi  (Kg)','Kg');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0119','GREEN','Sweets & Savouries','Jamun Skewer (No)','No');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0120','GREEN','Sweets & Savouries','Kaju Katli (Kg)','Kg');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0121','GREEN','Sweets & Savouries','Kala Jamun (No)','No');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0122','GREEN','Sweets & Savouries','Kalakand Rabdi (Kg)','Kg');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0123','GREEN','Sweets & Savouries','Kheer (Kg)','Kg');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0124','GREEN','Sweets & Savouries','Kulfi Chocolate Cup (No)','No');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0125','GREEN','Sweets & Savouries','Kulfi Mango (No)','No');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0126','GREEN','Sweets & Savouries','Kulfi Paan (No)','No');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0127','GREEN','Sweets & Savouries','Kulfi Shot Glass (No)','No');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0128','GREEN','Sweets & Savouries','Malai Pooda (No)','No');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0129','GREEN','Sweets & Savouries','Mango Malai (No)','No');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0130','GREEN','Sweets & Savouries','Mix Mithai (Kg)','Kg');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0131','GREEN','Sweets & Savouries','Mohanthal (Kg)','Kg');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0132','GREEN','Sweets & Savouries','Mong Dal Halwa (Kg)','Kg');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0133','GREEN','Sweets & Savouries','Papdi  (Kg)','Kg');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0134','GREEN','Sweets & Savouries','Rabari (Kg)','Kg');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0135','GREEN','Sweets & Savouries','Rasgulla (No)','No');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0136','GREEN','Sweets & Savouries','Rasmalai (No)','No');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0137','GREEN','Sweets & Savouries','Savoury Bhelpuri Chat (Kg)','Kg');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0138','GREEN','Sweets & Savouries','Savoury Papadi Chat  (Kg)','Kg');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0139','GREEN','Sweets & Savouries','Savoury Raj Kachori (No)','No');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0140','GREEN','Sweets & Savouries','Shahi Tukra (No)','No');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0141','GREEN','Sweets & Savouries','Sheer Korma (Kg)','Kg');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0142','GREEN','Ancillary Food Prep','Bev Coffee (Bottle)','Bottle');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0143','GREEN','Ancillary Food Prep','Bev Milk (Gallon)','Gallon');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0144','GREEN','Ancillary Food Prep','Bev Sugar (Packet)','Packet');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0145','GREEN','Ancillary Food Prep','Bev Tea (Packet)','Packet');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0146','GREEN','Ancillary Food Prep','Bhel Puri ( Box)','Box');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0147','GREEN','Ancillary Food Prep','BOondi (Packet)','Packet');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0148','GREEN','Ancillary Food Prep','Bread Brown (Loaf)','Loaf');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0149','GREEN','Ancillary Food Prep','Bread White (Loaf)','Loaf');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0150','GREEN','Ancillary Food Prep','Brown Onions (Packet)','Packet');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0151','GREEN','Ancillary Food Prep','Cooking Oil (Tin)','Tin');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0152','GREEN','Ancillary Food Prep','Dry Atta (Bucket)','Bucket');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0153','GREEN','Ancillary Food Prep','Masala (Box)','Box');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0154','GREEN','Ancillary Food Prep','Methi Roti (Box)','Box');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0155','GREEN','Ancillary Food Prep','Paani Puri (Box)','Box');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0156','GREEN','Ancillary Food Prep','Paneer Chips (Packet)','Packet');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0157','GREEN','Ancillary Food Prep','Paneer Tikka  (Packet)','Packet');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0158','GREEN','Ancillary Food Prep','Paneer Diced (Packet)','Packet');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0159','GREEN','Ancillary Food Prep','Pickle (Bottles)','Bottles');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0160','GREEN','Ancillary Food Prep','Profiteroles (Packets)','Packets');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0161','GREEN','Ancillary Food Prep','Red Sauce','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0162','GREEN','Ancillary Food Prep','Green Sauce','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0163','GREEN','Ancillary Food Prep','canape box','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0164','GREEN','Ancillary Food Prep','bar garnish','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0165','GREEN','Ancillary Food Prep','Sauce Chilly Garlic (Bottle)','Bottle');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0166','GREEN','Ancillary Food Prep','Sauce Sweet Chilly (Bottle)','Bottle');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0167','GREEN','Ancillary Food Prep','Yogurt (Bucket)','Bucket');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0168','GREEN','Gujarati','Khandvi','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0169','GREEN','Gujarati','Patra','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0170','GREEN','Gujarati','Pea’s Kachori','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0171','GREEN','Gujarati','Daal Kachori','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0172','GREEN','Gujarati','Peas Pattice','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0173','GREEN','Gujarati','Mixed Bhajia','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0174','GREEN','Gujarati','Dhokra','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0175','GREEN','Gujarati','Kaju Corn Roll','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0176','GREEN','Gujarati','Pettis','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0177','GREEN','Gujarati','Gujarati Samosa','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0178','GREEN','Gujarati','Batata Rasawala Saak','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0179','GREEN','Gujarati','Batata Suki Bhaji Saak','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0180','GREEN','Gujarati','Undhiu','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0181','GREEN','Gujarati','Turvar & Ringan Saak','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0182','GREEN','Gujarati','Pea’s Ringan & Batata Saak','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0183','GREEN','Gujarati','Turya Patra Saak','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0184','GREEN','Gujarati','Rajama Sweetcorn Saak','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0185','GREEN','Gujarati','Kaju & Sweetcorn Saak','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0186','GREEN','Gujarati','Methi Corn Saak','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0187','GREEN','Gujarati','Tindora Capsicum Saak','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0188','GREEN','Gujarati','Kala Channa Saak','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0189','GREEN','Gujarati','Vaal Saak','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0190','GREEN','Gujarati','Gujarati Daal','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0191','GREEN','Gujarati','Kadhi','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0192','GREEN','Gujarati','Poori & Methi Roti','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0193','GREEN','Gujarati','Sambaro','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0194','GREEN','Gujarati','Kacha Achaar','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KGR-0195','GREEN','Gujarati','Shrikhand','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KPR-0001','PURPLE','Kitchen Equipment','GAZEBO','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KPR-0002','PURPLE','Kitchen Equipment','Burner Spanners','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KPR-0003','PURPLE','Kitchen Equipment','Burners','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KPR-0004','PURPLE','Kitchen Equipment','Griller','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KPR-0005','PURPLE','Kitchen Equipment','Deep fat fryer','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KPR-0006','PURPLE','Kitchen Equipment','PASTA MACHINE','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KPR-0007','PURPLE','Kitchen Equipment','Chopping Board White','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KPR-0008','PURPLE','Kitchen Equipment','Dori','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KPR-0009','PURPLE','Kitchen Equipment','Camping Burner','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KPR-0010','PURPLE','Kitchen Equipment','Frying Karahi Large','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KPR-0011','PURPLE','Kitchen Equipment','Frying Karahi Small','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KPR-0012','PURPLE','Kitchen Equipment','Frying Pans','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KPR-0013','PURPLE','Kitchen Equipment','Gastronomes / Food Pans','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KPR-0014','PURPLE','Kitchen Equipment','HOT PLATE','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KPR-0015','PURPLE','Kitchen Equipment','Jalebi Tawa','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KPR-0016','PURPLE','Kitchen Equipment','Large Cooking Pot','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KPR-0017','PURPLE','Kitchen Equipment','Palta''s','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KPR-0018','PURPLE','Kitchen Equipment','Poori Palta','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KPR-0019','PURPLE','Kitchen Equipment','Spider/Filter','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KPR-0020','PURPLE','Kitchen Equipment','INDUCTION','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KPR-0021','PURPLE','Kitchen Equipment','GANTRY','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KPR-0022','PURPLE','Kitchen Equipment','Tandoor','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KPR-0023','PURPLE','Kitchen Equipment','Tandoor Jodi','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KPR-0024','PURPLE','Kitchen Equipment','ROTI MACHINE','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KPR-0025','PURPLE','Kitchen Disposables','Aluminium Foil','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KPR-0026','PURPLE','Kitchen Disposables','Black Bin Bags','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KPR-0027','PURPLE','Kitchen Disposables','Black Napkins','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KPR-0028','PURPLE','Kitchen Disposables','Blue Rolls','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KPR-0029','PURPLE','Kitchen Disposables','Brooms','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KPR-0030','PURPLE','Kitchen Disposables','Chef Hats','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KPR-0031','PURPLE','Kitchen Disposables','Cling Film','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KPR-0032','PURPLE','Kitchen Disposables','Disposable Glasses','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KPR-0033','PURPLE','Kitchen Disposables','Disposable Plastic Cutlery','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KPR-0034','PURPLE','Kitchen Disposables','Disposable Plates','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KPR-0035','PURPLE','Kitchen Disposables','Fairy Liquid','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KPR-0036','PURPLE','Kitchen Disposables','Floor Protector','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KPR-0037','PURPLE','Kitchen Disposables','Mop Buckets','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KPR-0038','PURPLE','Kitchen Disposables','Mops','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KPR-0039','PURPLE','Kitchen Disposables','White Napkins','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KPR-0040','PURPLE','Serving Equipment','Big Tawa - Rectangular','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KPR-0041','PURPLE','Serving Equipment','Big Tawa - Round','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KPR-0042','PURPLE','Serving Equipment','Chafing Dish Inners','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KPR-0043','PURPLE','Serving Equipment','Chafing Dishes','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KPR-0044','PURPLE','Serving Equipment','Flower Pots','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KPR-0045','PURPLE','Serving Equipment','BROWN Bowls Large','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KPR-0046','PURPLE','Serving Equipment','BROWN Bowls Medium','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KPR-0047','PURPLE','Serving Equipment','Glass Bowls Small','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KPR-0048','PURPLE','Serving Equipment','INDUCTION POTS','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KPR-0049','PURPLE','Serving Equipment','LASSI MACHINE','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KPR-0050','PURPLE','Serving Equipment','Karahi Stands','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KPR-0051','PURPLE','Serving Equipment','CERAMIC Bowls','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KPR-0052','PURPLE','Serving Equipment','VITAMIX BLENDER','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KPR-0053','PURPLE','Serving Equipment','Mutka','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KPR-0054','PURPLE','Serving Equipment','Mutka Stands','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KPR-0055','PURPLE','Serving Equipment','Service Trays','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KPR-0056','PURPLE','Serving Equipment','Serving Jars Large','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KPR-0057','PURPLE','Serving Equipment','Serving Jars Small','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KPR-0058','PURPLE','Serving Equipment','Serving Spoons','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KPR-0059','PURPLE','Serving Equipment','Serving Spoons Long','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KPR-0060','PURPLE','Serving Equipment','Curry Laddle','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KPR-0061','PURPLE','Serving Equipment','Serving Tawa','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KPR-0062','PURPLE','Serving Equipment','Serving Tawa Stands','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KPR-0063','PURPLE','Serving Equipment','SS Refill Bowls','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KPR-0064','PURPLE','Serving Equipment','Tongs','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KPR-0065','PURPLE','Serving Equipment','Turntable Candle Bowls','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KPR-0066','PURPLE','Serving Equipment','Turntable SS Bowls','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KPR-0067','PURPLE','Fuels','Camping Burner Fuel','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KPR-0068','PURPLE','Fuels','Chaffing Gel','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KPR-0069','PURPLE','Fuels','Charcoal','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KPR-0070','PURPLE','Fuels','Gas Cylinder','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KPR-0071','PURPLE','Fuels','Tandoor Fuel','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KPR-0072','PURPLE','Fuels','Tea Lights','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KPR-0073','PURPLE','Turn Tables & Service Accessories','Turn Tables Crystal','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KPR-0074','PURPLE','Turn Tables & Service Accessories','Turn Tables Emerald','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KPR-0075','PURPLE','Turn Tables & Service Accessories','Turn Tables Leaf','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KPR-0076','PURPLE','Turn Tables & Service Accessories','S.Steel Riserss for buffet','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KPR-0077','PURPLE','Turn Tables & Service Accessories','Canape Platters Black','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KPR-0078','PURPLE','Turn Tables & Service Accessories','Bamboo baskets for chat/ Paani Poori','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KPR-0079','PURPLE','Turn Tables & Service Accessories','Cocktail Sticks','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KPR-0080','PURPLE','Turn Tables & Service Accessories','Bamboo Bowls','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KPR-0081','PURPLE','Turn Tables & Service Accessories','Bamboo Plates','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KPR-0082','PURPLE','Turn Tables & Service Accessories','Silver Spoons','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KPR-0083','PURPLE','Turn Tables & Service Accessories','Cones','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KPR-0084','PURPLE','Turn Tables & Service Accessories','Buffet decor','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KPR-0085','PURPLE','Turn Tables & Service Accessories','Glass canape holders (Candle stands etc)','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KPR-0086','PURPLE','Turn Tables & Service Accessories','Straws','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KPR-0087','PURPLE','Turn Tables & Service Accessories','EPNS Thali','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KPR-0088','PURPLE','Turn Tables & Service Accessories','Brown Cups','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KPR-0089','PURPLE','Turn Tables & Service Accessories','Foil Cups','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KPR-0090','PURPLE','Turn Tables & Service Accessories','Plastic shot glass','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KPR-0091','PURPLE','Turn Tables & Service Accessories','Bread Baskets','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KPR-0092','PURPLE','Turn Tables & Service Accessories','Cone slotted platters','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KPR-0093','PURPLE','Turn Tables & Service Accessories','Special Platters','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KPR-0094','PURPLE','Turn Tables & Service Accessories','Wooden/ Plastic/ Bamboo Risers','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KPR-0095','PURPLE','Turn Tables & Service Accessories','Boats','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KPR-0096','PURPLE','Kitchen Equipment','Steel Thali','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KPR-0097','PURPLE','Kitchen Equipment','Compartment Thali','Each');
INSERT OR IGNORE INTO ops_kitchen_items (item_id,zone,department,item_name,unit) VALUES ('KPR-0098','PURPLE','Kitchen Equipment','Copper Thali','Each');
