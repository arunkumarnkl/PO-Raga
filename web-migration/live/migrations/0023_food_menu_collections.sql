-- Source-of-truth model: exactly one ms_dishes record per approved food recipe.
-- A dish may appear in many menus without duplicating ingredients or allergens.
-- This migration is additive: no changes to existing Menu Studio dishes or print templates.
CREATE TABLE IF NOT EXISTS ms_food_menu_collections (
 id TEXT PRIMARY KEY,
 title TEXT NOT NULL,
 menu_type TEXT NOT NULL DEFAULT 'General',
 source_reference TEXT NOT NULL DEFAULT '',
 notes TEXT NOT NULL DEFAULT '',
 archived INTEGER NOT NULL DEFAULT 0 CHECK(archived IN (0,1)),
 revision INTEGER NOT NULL DEFAULT 1 CHECK(revision>0),
 updated_by TEXT REFERENCES auth_users(id),
 updated_at INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE TABLE IF NOT EXISTS ms_food_menu_items (
 menu_id TEXT NOT NULL REFERENCES ms_food_menu_collections(id) ON DELETE CASCADE,
 dish_id TEXT NOT NULL REFERENCES ms_dishes(id) ON DELETE RESTRICT,
 course TEXT NOT NULL DEFAULT '',
 display_order INTEGER NOT NULL DEFAULT 0,
 card_note TEXT NOT NULL DEFAULT '',
 PRIMARY KEY(menu_id,dish_id)
);
CREATE INDEX IF NOT EXISTS idx_ms_food_item_dish ON ms_food_menu_items(dish_id);
-- Verified naming alternatives reference the same canonical dish ID.
CREATE TABLE IF NOT EXISTS ms_food_dish_aliases (
 alias_key TEXT NOT NULL,
 dish_id TEXT NOT NULL REFERENCES ms_dishes(id) ON DELETE CASCADE,
 verified INTEGER NOT NULL DEFAULT 0 CHECK(verified IN (0,1)),
 source_reference TEXT NOT NULL DEFAULT '',
 PRIMARY KEY(alias_key,dish_id)
);
-- Existing food records and drink cocktail recipes remain in their current masters.
-- No data is imported or inserted by this migration.
