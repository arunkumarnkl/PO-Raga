-- Additive synchronised physical product masters. The existing ingredients
-- snapshot remains authoritative for all existing calculators until cutover.
-- Preserve source ordinal, complete row/header and all identities; unresolved
-- classifications or duplicate/missing IDs stay in the review table.
CREATE TABLE IF NOT EXISTS product_master_soft_beverages (
 source_row INTEGER PRIMARY KEY CHECK(source_row>0),
 product_id TEXT NOT NULL,
 sku TEXT NOT NULL,
 category TEXT NOT NULL,
 product_name TEXT NOT NULL,
 source_revision INTEGER NOT NULL,
 row_json TEXT NOT NULL CHECK(json_valid(row_json) AND json_type(row_json)='array'),
 header_json TEXT NOT NULL CHECK(json_valid(header_json) AND json_type(header_json)='array')
);
CREATE INDEX IF NOT EXISTS product_master_soft_beverages_id ON product_master_soft_beverages(product_id);
CREATE INDEX IF NOT EXISTS product_master_soft_beverages_sku ON product_master_soft_beverages(sku);
CREATE TABLE IF NOT EXISTS product_master_alcohol (
 source_row INTEGER PRIMARY KEY CHECK(source_row>0),
 product_id TEXT NOT NULL,
 sku TEXT NOT NULL,
 category TEXT NOT NULL,
 product_name TEXT NOT NULL,
 source_revision INTEGER NOT NULL,
 row_json TEXT NOT NULL CHECK(json_valid(row_json) AND json_type(row_json)='array'),
 header_json TEXT NOT NULL CHECK(json_valid(header_json) AND json_type(header_json)='array')
);
CREATE INDEX IF NOT EXISTS product_master_alcohol_id ON product_master_alcohol(product_id);
CREATE INDEX IF NOT EXISTS product_master_alcohol_sku ON product_master_alcohol(sku);
CREATE TABLE IF NOT EXISTS product_master_cclg (
 source_row INTEGER PRIMARY KEY CHECK(source_row>0),
 product_id TEXT NOT NULL,
 sku TEXT NOT NULL,
 category TEXT NOT NULL,
 product_name TEXT NOT NULL,
 source_revision INTEGER NOT NULL,
 row_json TEXT NOT NULL CHECK(json_valid(row_json) AND json_type(row_json)='array'),
 header_json TEXT NOT NULL CHECK(json_valid(header_json) AND json_type(header_json)='array')
);
CREATE INDEX IF NOT EXISTS product_master_cclg_id ON product_master_cclg(product_id);
CREATE INDEX IF NOT EXISTS product_master_cclg_sku ON product_master_cclg(sku);
CREATE TABLE IF NOT EXISTS product_master_classification_review (
 source_row INTEGER PRIMARY KEY CHECK(source_row>0),
 product_id TEXT NOT NULL,
 sku TEXT NOT NULL,
 category TEXT NOT NULL,
 product_name TEXT NOT NULL,
 source_revision INTEGER NOT NULL,
 row_json TEXT NOT NULL CHECK(json_valid(row_json) AND json_type(row_json)='array'),
 header_json TEXT NOT NULL CHECK(json_valid(header_json) AND json_type(header_json)='array')
);
CREATE INDEX IF NOT EXISTS product_master_classification_review_id ON product_master_classification_review(product_id);
CREATE INDEX IF NOT EXISTS product_master_classification_review_sku ON product_master_classification_review(sku);
CREATE VIEW IF NOT EXISTS product_master_partition_source AS
WITH RECURSIVE
 source AS (
  SELECT payload,revision,json_extract(payload,'$[0]') AS header
  FROM po_master_snapshots WHERE dataset='ingredients'
 ),
 header_indexes AS (
  SELECT source.*, (SELECT key FROM json_each(header) WHERE value='id' LIMIT 1) AS id_col,
   (SELECT key FROM json_each(header) WHERE value='sku' LIMIT 1) AS sku_col,
   (SELECT key FROM json_each(header) WHERE value='category' LIMIT 1) AS category_col,
   (SELECT key FROM json_each(header) WHERE value='item' LIMIT 1) AS name_col
  FROM source
 ),
 raw AS (
  SELECT CAST(j.key AS INTEGER) AS source_row,
   trim(COALESCE(CAST(json_extract(j.value,'$['||id_col||']') AS TEXT),'')) AS product_id,
   trim(COALESCE(CAST(json_extract(j.value,'$['||sku_col||']') AS TEXT),'')) AS sku,
   COALESCE(CAST(json_extract(j.value,'$['||category_col||']') AS TEXT),'') AS category,
   COALESCE(CAST(json_extract(j.value,'$['||name_col||']') AS TEXT),'') AS product_name,
   revision AS source_revision,j.value AS row_json,header AS header_json
  FROM header_indexes,json_each(payload) j WHERE CAST(j.key AS INTEGER)>0
 ),
 categories AS (SELECT DISTINCT category FROM raw),
 normalized(category,rest,letters,alphanumeric) AS (
  SELECT category,lower(category),'','' FROM categories
  UNION ALL
  SELECT category,substr(rest,2),
   letters||CASE WHEN substr(rest,1,1) GLOB '[a-z]' THEN substr(rest,1,1) ELSE '' END,
   alphanumeric||CASE WHEN substr(rest,1,1) GLOB '[a-z0-9]' THEN substr(rest,1,1) ELSE '' END
  FROM normalized WHERE length(rest)>0
 ),
 classified AS (
 SELECT raw.*,n.letters,n.alphanumeric,
  COUNT(*) OVER(PARTITION BY product_id) AS id_count,
  COUNT(*) OVER(PARTITION BY sku) AS sku_count
 FROM raw JOIN normalized n ON n.category=raw.category AND n.rest=''
 )
 SELECT source_row,product_id,sku,category,product_name,source_revision,row_json,header_json,
 CASE
  WHEN product_id='' OR product_id GLOB '*[^0-9]*' OR sku='' OR sku GLOB '*[^0-9]*' OR id_count>1 OR sku_count>1 THEN 'review'
  WHEN letters IN ('crockery','cutlery','glasses','glassware','servicegears','serviceequipment','coffeetea','teacoffeeequipment','linen','furniture','ice','unitlist','warehouse','equipment','kitchenequipment','disposables','serviceaccessories','servingware','tableware','accessories','warehouseitems') THEN 'cclg'
  WHEN instr(alphanumeric,'alcoholfree')>0 OR instr(alphanumeric,'nonalcoholic')>0 OR instr(alphanumeric,'zeroalcohol')>0
    OR instr(replace(replace(lower(product_name),' ',''),'-',''),'alcoholfree')>0
    OR instr(replace(replace(lower(product_name),' ',''),'-',''),'nonalcoholic')>0
    OR instr(replace(lower(product_name),' ',''),'0.0%')>0 THEN 'review'
  WHEN alphanumeric IN ('alcohol','spirit','spirits','beer','beers','lager','lagers','cider','ciders','wine','wines','redwine','redwines','whitewine','whitewines','rosewine','rosewines','sparklingwine','sparklingwines','sparkling','champagne','champagnes','prosecco','vodka','gin','rum','whisky','whiskey','whiskies','tequila','brandy','cognac','liqueur','liqueurs','bourbon','sambuca','pimms','port','sherry') THEN 'alcohol'
  WHEN alphanumeric IN ('water','juice','juices','syrup','syrups','puree','purees','garnish','garnishes','coffee','tea','cordial','cordials','tonic','energydrinks','drinks') OR alphanumeric LIKE 'softdrinks%' OR alphanumeric LIKE 'mixers%' THEN 'soft'
  ELSE 'review'
 END AS master_type
 FROM classified;
-- Initial backfill and every source write are atomic with the snapshot update.
INSERT INTO product_master_soft_beverages(source_row,product_id,sku,category,product_name,source_revision,row_json,header_json)
 SELECT source_row,product_id,sku,category,product_name,source_revision,row_json,header_json FROM product_master_partition_source WHERE master_type='soft';
INSERT INTO product_master_alcohol(source_row,product_id,sku,category,product_name,source_revision,row_json,header_json)
 SELECT source_row,product_id,sku,category,product_name,source_revision,row_json,header_json FROM product_master_partition_source WHERE master_type='alcohol';
INSERT INTO product_master_cclg(source_row,product_id,sku,category,product_name,source_revision,row_json,header_json)
 SELECT source_row,product_id,sku,category,product_name,source_revision,row_json,header_json FROM product_master_partition_source WHERE master_type='cclg';
INSERT INTO product_master_classification_review(source_row,product_id,sku,category,product_name,source_revision,row_json,header_json)
 SELECT source_row,product_id,sku,category,product_name,source_revision,row_json,header_json FROM product_master_partition_source WHERE master_type='review';
CREATE TRIGGER IF NOT EXISTS product_master_partition_insert AFTER INSERT ON po_master_snapshots
 WHEN NEW.dataset='ingredients'
 BEGIN
 DELETE FROM product_master_soft_beverages;
DELETE FROM product_master_alcohol;
DELETE FROM product_master_cclg;
DELETE FROM product_master_classification_review;
 INSERT INTO product_master_soft_beverages(source_row,product_id,sku,category,product_name,source_revision,row_json,header_json)
 SELECT source_row,product_id,sku,category,product_name,source_revision,row_json,header_json FROM product_master_partition_source WHERE master_type='soft';
INSERT INTO product_master_alcohol(source_row,product_id,sku,category,product_name,source_revision,row_json,header_json)
 SELECT source_row,product_id,sku,category,product_name,source_revision,row_json,header_json FROM product_master_partition_source WHERE master_type='alcohol';
INSERT INTO product_master_cclg(source_row,product_id,sku,category,product_name,source_revision,row_json,header_json)
 SELECT source_row,product_id,sku,category,product_name,source_revision,row_json,header_json FROM product_master_partition_source WHERE master_type='cclg';
INSERT INTO product_master_classification_review(source_row,product_id,sku,category,product_name,source_revision,row_json,header_json)
 SELECT source_row,product_id,sku,category,product_name,source_revision,row_json,header_json FROM product_master_partition_source WHERE master_type='review';
 END;
CREATE TRIGGER IF NOT EXISTS product_master_partition_update AFTER UPDATE OF payload,revision ON po_master_snapshots
 WHEN NEW.dataset='ingredients'
 BEGIN
 DELETE FROM product_master_soft_beverages;
DELETE FROM product_master_alcohol;
DELETE FROM product_master_cclg;
DELETE FROM product_master_classification_review;
 INSERT INTO product_master_soft_beverages(source_row,product_id,sku,category,product_name,source_revision,row_json,header_json)
 SELECT source_row,product_id,sku,category,product_name,source_revision,row_json,header_json FROM product_master_partition_source WHERE master_type='soft';
INSERT INTO product_master_alcohol(source_row,product_id,sku,category,product_name,source_revision,row_json,header_json)
 SELECT source_row,product_id,sku,category,product_name,source_revision,row_json,header_json FROM product_master_partition_source WHERE master_type='alcohol';
INSERT INTO product_master_cclg(source_row,product_id,sku,category,product_name,source_revision,row_json,header_json)
 SELECT source_row,product_id,sku,category,product_name,source_revision,row_json,header_json FROM product_master_partition_source WHERE master_type='cclg';
INSERT INTO product_master_classification_review(source_row,product_id,sku,category,product_name,source_revision,row_json,header_json)
 SELECT source_row,product_id,sku,category,product_name,source_revision,row_json,header_json FROM product_master_partition_source WHERE master_type='review';
 END;
CREATE TRIGGER IF NOT EXISTS product_master_partition_delete AFTER DELETE ON po_master_snapshots
 WHEN OLD.dataset='ingredients'
 BEGIN
 DELETE FROM product_master_soft_beverages;
DELETE FROM product_master_alcohol;
DELETE FROM product_master_cclg;
DELETE FROM product_master_classification_review;
 END;
CREATE VIEW IF NOT EXISTS product_master_partition_status AS
 SELECT 'soft' AS master_type,COUNT(*) AS record_count,MIN(source_revision) AS min_revision,MAX(source_revision) AS max_revision FROM product_master_soft_beverages
 UNION ALL SELECT 'alcohol',COUNT(*),MIN(source_revision),MAX(source_revision) FROM product_master_alcohol
 UNION ALL SELECT 'cclg',COUNT(*),MIN(source_revision),MAX(source_revision) FROM product_master_cclg
 UNION ALL SELECT 'review',COUNT(*),MIN(source_revision),MAX(source_revision) FROM product_master_classification_review;
