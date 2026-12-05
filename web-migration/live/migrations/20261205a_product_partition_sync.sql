-- Replace deep view-based write triggers with bounded, staged SQL statements.
-- All staging rows and derived partitions are transaction-local in effect:
-- SQLite executes the trigger in the same atomic source write and clears staging.
-- The authoritative master snapshot, revisions, users and orders are untouched.
DROP TRIGGER IF EXISTS product_master_partition_insert;
DROP TRIGGER IF EXISTS product_master_partition_update;
DROP TRIGGER IF EXISTS product_master_partition_delete;
CREATE TABLE IF NOT EXISTS product_master_sync_header(id_col INTEGER,sku_col INTEGER,category_col INTEGER,name_col INTEGER);
CREATE TABLE IF NOT EXISTS product_master_sync_rows(
 source_row INTEGER PRIMARY KEY,product_id TEXT NOT NULL,sku TEXT NOT NULL,category TEXT NOT NULL,product_name TEXT NOT NULL,
 source_revision INTEGER NOT NULL,row_json TEXT NOT NULL,header_json TEXT NOT NULL,master_type TEXT NOT NULL DEFAULT 'review'
);
CREATE INDEX IF NOT EXISTS product_master_sync_rows_id ON product_master_sync_rows(product_id);
CREATE INDEX IF NOT EXISTS product_master_sync_rows_sku ON product_master_sync_rows(sku);
CREATE TABLE IF NOT EXISTS product_master_sync_categories(category TEXT PRIMARY KEY,letters TEXT NOT NULL,alphanumeric TEXT NOT NULL);
-- Rebuild once from the existing source without changing its bytes or revision.
DELETE FROM product_master_sync_rows;
DELETE FROM product_master_sync_header;
DELETE FROM product_master_sync_categories;
INSERT INTO product_master_sync_header SELECT MIN(CASE WHEN value='id' THEN CAST(key AS INTEGER) END), MIN(CASE WHEN value='sku' THEN CAST(key AS INTEGER) END), MIN(CASE WHEN value='category' THEN CAST(key AS INTEGER) END), MIN(CASE WHEN value='item' THEN CAST(key AS INTEGER) END)
 FROM po_master_snapshots s, json_each(CASE WHEN json_valid(s.payload) THEN json_extract(s.payload,'$[0]') ELSE '[]' END) WHERE s.dataset='ingredients';
INSERT INTO product_master_sync_rows(source_row,product_id,sku,category,product_name,source_revision,row_json,header_json) SELECT CAST(j.key AS INTEGER), trim(COALESCE(CAST(json_extract(j.value,'$['||h.id_col||']') AS TEXT),'')), trim(COALESCE(CAST(json_extract(j.value,'$['||h.sku_col||']') AS TEXT),'')), COALESCE(CAST(json_extract(j.value,'$['||h.category_col||']') AS TEXT),''), COALESCE(CAST(json_extract(j.value,'$['||h.name_col||']') AS TEXT),''), s.revision,j.value,json_extract(s.payload,'$[0]')
 FROM po_master_snapshots s, json_each(CASE WHEN json_valid(s.payload) THEN s.payload ELSE '[]' END) j CROSS JOIN product_master_sync_header h
 WHERE s.dataset='ingredients' AND CAST(j.key AS INTEGER)>0;
INSERT INTO product_master_sync_categories(category,letters,alphanumeric)
 SELECT category,letters,alphanumeric FROM (
 WITH RECURSIVE normalized(category,rest,letters,alphanumeric) AS (
 SELECT DISTINCT category,lower(category),'','' FROM product_master_sync_rows
 UNION ALL
 SELECT category,substr(rest,2),letters||CASE WHEN substr(rest,1,1) GLOB '[a-z]' THEN substr(rest,1,1) ELSE '' END,
 alphanumeric||CASE WHEN substr(rest,1,1) GLOB '[a-z0-9]' THEN substr(rest,1,1) ELSE '' END
 FROM normalized WHERE length(rest)>0
 ) SELECT category,rest,letters,alphanumeric FROM normalized WHERE rest=''
 );
UPDATE product_master_sync_rows SET master_type= CASE
  WHEN product_id='' OR product_id GLOB '*[^0-9]*' OR sku='' OR sku GLOB '*[^0-9]*' THEN 'review'
  WHEN letters IN ('crockery','cutlery','glasses','glassware','servicegears','serviceequipment','coffeetea','teacoffeeequipment','linen','furniture','ice','unitlist','warehouse','equipment','kitchenequipment','disposables','serviceaccessories','servingware','tableware','accessories','warehouseitems') THEN 'cclg'
  WHEN instr(alphanumeric,'alcoholfree')>0 OR instr(alphanumeric,'nonalcoholic')>0 OR instr(alphanumeric,'zeroalcohol')>0
    OR instr(replace(replace(lower(product_name),' ',''),'-',''),'alcoholfree')>0
    OR instr(replace(replace(lower(product_name),' ',''),'-',''),'nonalcoholic')>0
    OR instr(replace(lower(product_name),' ',''),'0.0%')>0 THEN 'review'
  WHEN alphanumeric IN ('alcohol','spirit','spirits','beer','beers','lager','lagers','cider','ciders','wine','wines','redwine','redwines','whitewine','whitewines','rosewine','rosewines','sparklingwine','sparklingwines','sparkling','champagne','champagnes','prosecco','vodka','gin','rum','whisky','whiskey','whiskies','tequila','brandy','cognac','liqueur','liqueurs','bourbon','sambuca','pimms','port','sherry') THEN 'alcohol'
  WHEN alphanumeric IN ('water','juice','juices','syrup','syrups','puree','purees','garnish','garnishes','coffee','tea','cordial','cordials','tonic','energydrinks','drinks') OR alphanumeric LIKE 'softdrinks%' OR alphanumeric LIKE 'mixers%' THEN 'soft'
  ELSE 'review'
 END FROM product_master_sync_categories
 WHERE product_master_sync_rows.category=product_master_sync_categories.category;
UPDATE product_master_sync_rows SET master_type='review'
 WHERE product_id IN (SELECT product_id FROM product_master_sync_rows GROUP BY product_id HAVING COUNT(*)>1)
 OR sku IN (SELECT sku FROM product_master_sync_rows GROUP BY sku HAVING COUNT(*)>1);
DELETE FROM product_master_soft_beverages;
INSERT INTO product_master_soft_beverages(source_row,product_id,sku,category,product_name,source_revision,row_json,header_json) SELECT source_row,product_id,sku,category,product_name,source_revision,row_json,header_json FROM product_master_sync_rows WHERE master_type='soft';
DELETE FROM product_master_alcohol;
INSERT INTO product_master_alcohol(source_row,product_id,sku,category,product_name,source_revision,row_json,header_json) SELECT source_row,product_id,sku,category,product_name,source_revision,row_json,header_json FROM product_master_sync_rows WHERE master_type='alcohol';
DELETE FROM product_master_cclg;
INSERT INTO product_master_cclg(source_row,product_id,sku,category,product_name,source_revision,row_json,header_json) SELECT source_row,product_id,sku,category,product_name,source_revision,row_json,header_json FROM product_master_sync_rows WHERE master_type='cclg';
DELETE FROM product_master_classification_review;
INSERT INTO product_master_classification_review(source_row,product_id,sku,category,product_name,source_revision,row_json,header_json) SELECT source_row,product_id,sku,category,product_name,source_revision,row_json,header_json FROM product_master_sync_rows WHERE master_type='review';
DELETE FROM product_master_sync_rows;
DELETE FROM product_master_sync_header;
DELETE FROM product_master_sync_categories;
-- Chunked fresh seed may write incomplete JSON. Never read or publish partial rows.
CREATE TRIGGER product_master_partition_insert AFTER INSERT ON po_master_snapshots
 WHEN NEW.dataset='ingredients' AND json_valid(NEW.payload)
 BEGIN
DELETE FROM product_master_sync_rows;
DELETE FROM product_master_sync_header;
DELETE FROM product_master_sync_categories;
INSERT INTO product_master_sync_header SELECT MIN(CASE WHEN value='id' THEN CAST(key AS INTEGER) END), MIN(CASE WHEN value='sku' THEN CAST(key AS INTEGER) END), MIN(CASE WHEN value='category' THEN CAST(key AS INTEGER) END), MIN(CASE WHEN value='item' THEN CAST(key AS INTEGER) END) FROM json_each(json_extract(NEW.payload,'$[0]'));
INSERT INTO product_master_sync_rows(source_row,product_id,sku,category,product_name,source_revision,row_json,header_json) SELECT CAST(j.key AS INTEGER), trim(COALESCE(CAST(json_extract(j.value,'$['||h.id_col||']') AS TEXT),'')), trim(COALESCE(CAST(json_extract(j.value,'$['||h.sku_col||']') AS TEXT),'')), COALESCE(CAST(json_extract(j.value,'$['||h.category_col||']') AS TEXT),''), COALESCE(CAST(json_extract(j.value,'$['||h.name_col||']') AS TEXT),''), NEW.revision,j.value,json_extract(NEW.payload,'$[0]') FROM json_each(NEW.payload) AS j CROSS JOIN product_master_sync_header h WHERE CAST(j.key AS INTEGER)>0;
INSERT INTO product_master_sync_categories(category,letters,alphanumeric)
 SELECT category,letters,alphanumeric FROM (
 WITH RECURSIVE normalized(category,rest,letters,alphanumeric) AS (
 SELECT DISTINCT category,lower(category),'','' FROM product_master_sync_rows
 UNION ALL
 SELECT category,substr(rest,2),letters||CASE WHEN substr(rest,1,1) GLOB '[a-z]' THEN substr(rest,1,1) ELSE '' END,
 alphanumeric||CASE WHEN substr(rest,1,1) GLOB '[a-z0-9]' THEN substr(rest,1,1) ELSE '' END
 FROM normalized WHERE length(rest)>0
 ) SELECT category,rest,letters,alphanumeric FROM normalized WHERE rest=''
 );
UPDATE product_master_sync_rows SET master_type= CASE
  WHEN product_id='' OR product_id GLOB '*[^0-9]*' OR sku='' OR sku GLOB '*[^0-9]*' THEN 'review'
  WHEN letters IN ('crockery','cutlery','glasses','glassware','servicegears','serviceequipment','coffeetea','teacoffeeequipment','linen','furniture','ice','unitlist','warehouse','equipment','kitchenequipment','disposables','serviceaccessories','servingware','tableware','accessories','warehouseitems') THEN 'cclg'
  WHEN instr(alphanumeric,'alcoholfree')>0 OR instr(alphanumeric,'nonalcoholic')>0 OR instr(alphanumeric,'zeroalcohol')>0
    OR instr(replace(replace(lower(product_name),' ',''),'-',''),'alcoholfree')>0
    OR instr(replace(replace(lower(product_name),' ',''),'-',''),'nonalcoholic')>0
    OR instr(replace(lower(product_name),' ',''),'0.0%')>0 THEN 'review'
  WHEN alphanumeric IN ('alcohol','spirit','spirits','beer','beers','lager','lagers','cider','ciders','wine','wines','redwine','redwines','whitewine','whitewines','rosewine','rosewines','sparklingwine','sparklingwines','sparkling','champagne','champagnes','prosecco','vodka','gin','rum','whisky','whiskey','whiskies','tequila','brandy','cognac','liqueur','liqueurs','bourbon','sambuca','pimms','port','sherry') THEN 'alcohol'
  WHEN alphanumeric IN ('water','juice','juices','syrup','syrups','puree','purees','garnish','garnishes','coffee','tea','cordial','cordials','tonic','energydrinks','drinks') OR alphanumeric LIKE 'softdrinks%' OR alphanumeric LIKE 'mixers%' THEN 'soft'
  ELSE 'review'
 END FROM product_master_sync_categories
 WHERE product_master_sync_rows.category=product_master_sync_categories.category;
UPDATE product_master_sync_rows SET master_type='review'
 WHERE product_id IN (SELECT product_id FROM product_master_sync_rows GROUP BY product_id HAVING COUNT(*)>1)
 OR sku IN (SELECT sku FROM product_master_sync_rows GROUP BY sku HAVING COUNT(*)>1);
DELETE FROM product_master_soft_beverages;
INSERT INTO product_master_soft_beverages(source_row,product_id,sku,category,product_name,source_revision,row_json,header_json) SELECT source_row,product_id,sku,category,product_name,source_revision,row_json,header_json FROM product_master_sync_rows WHERE master_type='soft';
DELETE FROM product_master_alcohol;
INSERT INTO product_master_alcohol(source_row,product_id,sku,category,product_name,source_revision,row_json,header_json) SELECT source_row,product_id,sku,category,product_name,source_revision,row_json,header_json FROM product_master_sync_rows WHERE master_type='alcohol';
DELETE FROM product_master_cclg;
INSERT INTO product_master_cclg(source_row,product_id,sku,category,product_name,source_revision,row_json,header_json) SELECT source_row,product_id,sku,category,product_name,source_revision,row_json,header_json FROM product_master_sync_rows WHERE master_type='cclg';
DELETE FROM product_master_classification_review;
INSERT INTO product_master_classification_review(source_row,product_id,sku,category,product_name,source_revision,row_json,header_json) SELECT source_row,product_id,sku,category,product_name,source_revision,row_json,header_json FROM product_master_sync_rows WHERE master_type='review';
DELETE FROM product_master_sync_rows;
DELETE FROM product_master_sync_header;
DELETE FROM product_master_sync_categories;
 END;
CREATE TRIGGER product_master_partition_update AFTER UPDATE OF payload,revision ON po_master_snapshots
 WHEN NEW.dataset='ingredients' AND json_valid(NEW.payload)
 BEGIN
DELETE FROM product_master_sync_rows;
DELETE FROM product_master_sync_header;
DELETE FROM product_master_sync_categories;
INSERT INTO product_master_sync_header SELECT MIN(CASE WHEN value='id' THEN CAST(key AS INTEGER) END), MIN(CASE WHEN value='sku' THEN CAST(key AS INTEGER) END), MIN(CASE WHEN value='category' THEN CAST(key AS INTEGER) END), MIN(CASE WHEN value='item' THEN CAST(key AS INTEGER) END) FROM json_each(json_extract(NEW.payload,'$[0]'));
INSERT INTO product_master_sync_rows(source_row,product_id,sku,category,product_name,source_revision,row_json,header_json) SELECT CAST(j.key AS INTEGER), trim(COALESCE(CAST(json_extract(j.value,'$['||h.id_col||']') AS TEXT),'')), trim(COALESCE(CAST(json_extract(j.value,'$['||h.sku_col||']') AS TEXT),'')), COALESCE(CAST(json_extract(j.value,'$['||h.category_col||']') AS TEXT),''), COALESCE(CAST(json_extract(j.value,'$['||h.name_col||']') AS TEXT),''), NEW.revision,j.value,json_extract(NEW.payload,'$[0]') FROM json_each(NEW.payload) AS j CROSS JOIN product_master_sync_header h WHERE CAST(j.key AS INTEGER)>0;
INSERT INTO product_master_sync_categories(category,letters,alphanumeric)
 SELECT category,letters,alphanumeric FROM (
 WITH RECURSIVE normalized(category,rest,letters,alphanumeric) AS (
 SELECT DISTINCT category,lower(category),'','' FROM product_master_sync_rows
 UNION ALL
 SELECT category,substr(rest,2),letters||CASE WHEN substr(rest,1,1) GLOB '[a-z]' THEN substr(rest,1,1) ELSE '' END,
 alphanumeric||CASE WHEN substr(rest,1,1) GLOB '[a-z0-9]' THEN substr(rest,1,1) ELSE '' END
 FROM normalized WHERE length(rest)>0
 ) SELECT category,rest,letters,alphanumeric FROM normalized WHERE rest=''
 );
UPDATE product_master_sync_rows SET master_type= CASE
  WHEN product_id='' OR product_id GLOB '*[^0-9]*' OR sku='' OR sku GLOB '*[^0-9]*' THEN 'review'
  WHEN letters IN ('crockery','cutlery','glasses','glassware','servicegears','serviceequipment','coffeetea','teacoffeeequipment','linen','furniture','ice','unitlist','warehouse','equipment','kitchenequipment','disposables','serviceaccessories','servingware','tableware','accessories','warehouseitems') THEN 'cclg'
  WHEN instr(alphanumeric,'alcoholfree')>0 OR instr(alphanumeric,'nonalcoholic')>0 OR instr(alphanumeric,'zeroalcohol')>0
    OR instr(replace(replace(lower(product_name),' ',''),'-',''),'alcoholfree')>0
    OR instr(replace(replace(lower(product_name),' ',''),'-',''),'nonalcoholic')>0
    OR instr(replace(lower(product_name),' ',''),'0.0%')>0 THEN 'review'
  WHEN alphanumeric IN ('alcohol','spirit','spirits','beer','beers','lager','lagers','cider','ciders','wine','wines','redwine','redwines','whitewine','whitewines','rosewine','rosewines','sparklingwine','sparklingwines','sparkling','champagne','champagnes','prosecco','vodka','gin','rum','whisky','whiskey','whiskies','tequila','brandy','cognac','liqueur','liqueurs','bourbon','sambuca','pimms','port','sherry') THEN 'alcohol'
  WHEN alphanumeric IN ('water','juice','juices','syrup','syrups','puree','purees','garnish','garnishes','coffee','tea','cordial','cordials','tonic','energydrinks','drinks') OR alphanumeric LIKE 'softdrinks%' OR alphanumeric LIKE 'mixers%' THEN 'soft'
  ELSE 'review'
 END FROM product_master_sync_categories
 WHERE product_master_sync_rows.category=product_master_sync_categories.category;
UPDATE product_master_sync_rows SET master_type='review'
 WHERE product_id IN (SELECT product_id FROM product_master_sync_rows GROUP BY product_id HAVING COUNT(*)>1)
 OR sku IN (SELECT sku FROM product_master_sync_rows GROUP BY sku HAVING COUNT(*)>1);
DELETE FROM product_master_soft_beverages;
INSERT INTO product_master_soft_beverages(source_row,product_id,sku,category,product_name,source_revision,row_json,header_json) SELECT source_row,product_id,sku,category,product_name,source_revision,row_json,header_json FROM product_master_sync_rows WHERE master_type='soft';
DELETE FROM product_master_alcohol;
INSERT INTO product_master_alcohol(source_row,product_id,sku,category,product_name,source_revision,row_json,header_json) SELECT source_row,product_id,sku,category,product_name,source_revision,row_json,header_json FROM product_master_sync_rows WHERE master_type='alcohol';
DELETE FROM product_master_cclg;
INSERT INTO product_master_cclg(source_row,product_id,sku,category,product_name,source_revision,row_json,header_json) SELECT source_row,product_id,sku,category,product_name,source_revision,row_json,header_json FROM product_master_sync_rows WHERE master_type='cclg';
DELETE FROM product_master_classification_review;
INSERT INTO product_master_classification_review(source_row,product_id,sku,category,product_name,source_revision,row_json,header_json) SELECT source_row,product_id,sku,category,product_name,source_revision,row_json,header_json FROM product_master_sync_rows WHERE master_type='review';
DELETE FROM product_master_sync_rows;
DELETE FROM product_master_sync_header;
DELETE FROM product_master_sync_categories;
 END;
CREATE TRIGGER product_master_partition_delete AFTER DELETE ON po_master_snapshots
 WHEN OLD.dataset='ingredients'
 BEGIN
DELETE FROM product_master_soft_beverages;
DELETE FROM product_master_alcohol;
DELETE FROM product_master_cclg;
DELETE FROM product_master_classification_review;
DELETE FROM product_master_sync_rows;
DELETE FROM product_master_sync_header;
DELETE FROM product_master_sync_categories;
 END;
-- Keep the diagnostic view contract, now based on the synchronized physical rows.
DROP VIEW IF EXISTS product_master_partition_source;
CREATE VIEW product_master_partition_source AS
 SELECT source_row,product_id,sku,category,product_name,source_revision,row_json,header_json,'soft' AS master_type FROM product_master_soft_beverages
 UNION ALL
 SELECT source_row,product_id,sku,category,product_name,source_revision,row_json,header_json,'alcohol' AS master_type FROM product_master_alcohol
 UNION ALL
 SELECT source_row,product_id,sku,category,product_name,source_revision,row_json,header_json,'cclg' AS master_type FROM product_master_cclg
 UNION ALL
 SELECT source_row,product_id,sku,category,product_name,source_revision,row_json,header_json,'review' AS master_type FROM product_master_classification_review;
