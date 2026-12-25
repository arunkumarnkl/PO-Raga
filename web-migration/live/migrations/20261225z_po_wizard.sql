-- Optional defaults for newly created POs. Existing orders retain their line settings.
CREATE TABLE IF NOT EXISTS po_wizard_defaults (
 singleton INTEGER PRIMARY KEY CHECK(singleton=1),
 advisory INTEGER NOT NULL DEFAULT 1 CHECK(advisory IN (0,1)),
 reuse_ids TEXT NOT NULL DEFAULT '["SG10","SG22","SG11","SG19","SG20"]'
);
