-- Review 15: additive settings. Legacy palettes and navigation remain untouched.
CREATE TABLE IF NOT EXISTS ops_appearance_defaults (
 singleton INTEGER PRIMARY KEY CHECK(singleton=1),
 mode TEXT NOT NULL DEFAULT 'system' CHECK(mode IN ('system','light','dark','legacy')),
 density TEXT NOT NULL DEFAULT 'compact' CHECK(density IN ('compact','comfortable')),
 accent TEXT NOT NULL DEFAULT '#293c50' CHECK(length(accent)=7 AND substr(accent,1,1)='#' AND substr(accent,2) NOT GLOB '*[^0-9A-Fa-f]*'),
 updated_by TEXT NOT NULL REFERENCES auth_users(id),
 updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS ops_user_appearance (
 user_id TEXT PRIMARY KEY REFERENCES auth_users(id) ON DELETE CASCADE,
 mode TEXT NOT NULL DEFAULT 'inherit' CHECK(mode IN ('inherit','system','light','dark')),
 density TEXT NOT NULL DEFAULT 'inherit' CHECK(density IN ('inherit','compact','comfortable')),
 updated_at INTEGER NOT NULL
);
