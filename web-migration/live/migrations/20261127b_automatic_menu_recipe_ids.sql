CREATE TABLE ms_card_recipe_keys(seq INTEGER PRIMARY KEY AUTOINCREMENT, code TEXT NOT NULL, category TEXT NOT NULL, name TEXT NOT NULL, UNIQUE(code,category,name));
CREATE TRIGGER ms_master_assign_uid AFTER INSERT ON ms_dishes WHEN NEW.master_uid IS NULL
BEGIN
 UPDATE ms_dishes SET master_uid='REC-'||substr(hex(upper(NEW.category)),1,12)||'-'||lower(hex(randomblob(12))) WHERE id=NEW.id;
END;
UPDATE ms_dishes SET master_uid='REC-'||substr(hex(upper(category)),1,12)||'-'||lower(hex(randomblob(12))) WHERE master_uid IS NULL;
CREATE TRIGGER ms_card_assign_insert AFTER INSERT ON ms_workbook_card_items WHEN NEW.master_uid IS NULL AND NEW.match_status='Create recipe' BEGIN

  INSERT INTO ms_card_recipe_keys(code,category,name)
  VALUES(NEW.code,upper(trim(coalesce(NEW.section,''))),lower(trim(NEW.display_name)))
  ON CONFLICT(code,category,name) DO NOTHING;
  INSERT INTO ms_dishes(id,master_uid,name,category,subcategory,data_json)
  SELECT 'card-recipe-'||k.seq,k.code||'-'||substr(hex(k.category),1,12)||'-'||printf('%06d',k.seq),
    NEW.display_name,c.title,coalesce(NEW.subsection,''),
    '{"allergens":[],"mayContain":[],"dietaryType":"not_specified"}'
  FROM ms_card_recipe_keys k JOIN ms_workbook_cards c ON c.code=k.code
  WHERE k.code=NEW.code AND k.category=upper(trim(coalesce(NEW.section,''))) AND k.name=lower(trim(NEW.display_name))
    AND NOT EXISTS(SELECT 1 FROM ms_dishes WHERE id='card-recipe-'||k.seq);
  UPDATE ms_workbook_card_items SET master_uid=(
    SELECT d.master_uid FROM ms_card_recipe_keys k JOIN ms_dishes d ON d.id='card-recipe-'||k.seq
    WHERE k.code=NEW.code AND k.category=upper(trim(coalesce(NEW.section,''))) AND k.name=lower(trim(NEW.display_name))
  ),match_status='Review' WHERE entry_id=NEW.entry_id;
END;
CREATE TRIGGER ms_card_assign_update AFTER UPDATE OF match_status ON ms_workbook_card_items WHEN NEW.master_uid IS NULL AND NEW.match_status='Create recipe' BEGIN

  INSERT INTO ms_card_recipe_keys(code,category,name)
  VALUES(NEW.code,upper(trim(coalesce(NEW.section,''))),lower(trim(NEW.display_name)))
  ON CONFLICT(code,category,name) DO NOTHING;
  INSERT INTO ms_dishes(id,master_uid,name,category,subcategory,data_json)
  SELECT 'card-recipe-'||k.seq,k.code||'-'||substr(hex(k.category),1,12)||'-'||printf('%06d',k.seq),
    NEW.display_name,c.title,coalesce(NEW.subsection,''),
    '{"allergens":[],"mayContain":[],"dietaryType":"not_specified"}'
  FROM ms_card_recipe_keys k JOIN ms_workbook_cards c ON c.code=k.code
  WHERE k.code=NEW.code AND k.category=upper(trim(coalesce(NEW.section,''))) AND k.name=lower(trim(NEW.display_name))
    AND NOT EXISTS(SELECT 1 FROM ms_dishes WHERE id='card-recipe-'||k.seq);
  UPDATE ms_workbook_card_items SET master_uid=(
    SELECT d.master_uid FROM ms_card_recipe_keys k JOIN ms_dishes d ON d.id='card-recipe-'||k.seq
    WHERE k.code=NEW.code AND k.category=upper(trim(coalesce(NEW.section,''))) AND k.name=lower(trim(NEW.display_name))
  ),match_status='Review' WHERE entry_id=NEW.entry_id;
END;
UPDATE ms_workbook_card_items SET match_status='Create recipe' WHERE master_uid IS NULL;
