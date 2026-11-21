-- Resumable, bounded SQL fragment staging for oversized Menu Studio settings.
-- Original Menu Studio D1 is unchanged; no client invitation records are staged.
CREATE TABLE IF NOT EXISTS ms_import_setting_fragments (
 setting_key TEXT NOT NULL,
 chunk_index INTEGER NOT NULL CHECK(chunk_index>=0),
 chunk_text TEXT NOT NULL,
 PRIMARY KEY(setting_key,chunk_index)
);
