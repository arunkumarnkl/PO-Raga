-- Ragasaan Purchase Order Normalized D1 Schema
-- Separates clean item names from unit sizes and packaging for uniform conversion.

CREATE TABLE IF NOT EXISTS ingredients (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL,                  -- Clean name (e.g., "Coke", "Absolute Vodka")
    category TEXT NOT NULL,              -- Grouping (e.g., "SoftDrinks Plastic Big", "Spirits")
    base_unit TEXT NOT NULL,             -- 'ml', 'g', or 'pc'
    unit_size REAL NOT NULL,             -- Volume/weight/count per single bottle/piece (e.g., 1750, 750, 1)
    yield_pct REAL DEFAULT 1.0,          -- Usable ratio (1.0 for sealed, <1.0 for prep waste)
    pack_qty INTEGER NOT NULL,           -- Units per supplier case/pack (6 for case of 1.75L, 1 for bottle)
    order_unit_label TEXT NOT NULL,      -- Display label ('Case', 'Pack', 'Bottle', 'Each')
    unit_price REAL NOT NULL,            -- Price per price_basis
    price_basis TEXT NOT NULL,           -- 'Pack' or 'Single'
    source TEXT NOT NULL                 -- Default supplier ('Supplier', 'Majestics', 'Champers', 'Unit')
);

CREATE TABLE IF NOT EXISTS recipes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT UNIQUE NOT NULL,
    category TEXT NOT NULL,
    image_url TEXT,
    attribution TEXT
);

CREATE TABLE IF NOT EXISTS recipe_ingredients (
    recipe_id INTEGER,
    ingredient_id INTEGER,
    qty REAL NOT NULL,                   -- Quantity in ingredient's base unit
    unit TEXT NOT NULL,                  -- 'ml', 'g', 'pc'
    PRIMARY KEY (recipe_id, ingredient_id),
    FOREIGN KEY (recipe_id) REFERENCES recipes(id),
    FOREIGN KEY (ingredient_id) REFERENCES ingredients(id)
);

CREATE TABLE IF NOT EXISTS po_rules (
    rule_id TEXT PRIMARY KEY,
    meal TEXT NOT NULL,                  -- 'Breakfast', 'Lunch', 'Dinner', 'Any'
    group_name TEXT NOT NULL,            -- 'Soft Drinks', 'Water', 'Mixers', 'Juices'
    package_type TEXT NOT NULL,          -- 'Any', 'Regular', 'Glass', 'Canned'
    ingredient_id INTEGER,
    driver TEXT NOT NULL,                -- 'GUESTS', 'TABLES', 'FIXED'
    divisor REAL NOT NULL,               -- Mathematical divisor (e.g., 14 for GST/14/PACK)
    output_unit TEXT NOT NULL,           -- 'PACK' (cases) or 'BASE_UNIT' (individual bottles/ml)
    rounding_mode TEXT NOT NULL,         -- 'CEIL' (soft drinks/water cases) or 'EXACT' (alcohol bottles)
    enabled BOOLEAN DEFAULT TRUE,
    FOREIGN KEY (ingredient_id) REFERENCES ingredients(id)
);

CREATE TABLE IF NOT EXISTS alcohol_matrix (
    code TEXT PRIMARY KEY,
    category TEXT NOT NULL,
    service TEXT NOT NULL,
    bottles_per_guide_unit REAL NOT NULL,
    guide_unit TEXT NOT NULL,
    g_100 REAL DEFAULT 0,
    g_200 REAL DEFAULT 0,
    g_300 REAL DEFAULT 0,
    g_400 REAL DEFAULT 0,
    g_500 REAL DEFAULT 0,
    g_600 REAL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS supplier_prices (
    source TEXT,
    ingredient_id INTEGER,
    net_price REAL NOT NULL,
    price_basis TEXT NOT NULL,
    updated_at TEXT,
    PRIMARY KEY (source, ingredient_id),
    FOREIGN KEY (ingredient_id) REFERENCES ingredients(id)
);

CREATE TABLE IF NOT EXISTS po_settings (
    setting_key TEXT PRIMARY KEY,
    setting_value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS users (
    username TEXT PRIMARY KEY,
    password TEXT NOT NULL,
    role TEXT NOT NULL
);
