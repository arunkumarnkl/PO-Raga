CREATE TABLE IF NOT EXISTS manual_whatsapp_status (
 message_key TEXT PRIMARY KEY,
 document_kind TEXT NOT NULL,
 recipient_id TEXT NOT NULL,
 event_ids TEXT NOT NULL,
 sent_by TEXT NOT NULL,
 sent_at TEXT NOT NULL,
 acknowledged_by TEXT,
 acknowledged_at TEXT
);

CREATE TABLE IF NOT EXISTS manual_whatsapp_templates (
 singleton INTEGER PRIMARY KEY CHECK(singleton=1),
 templates TEXT NOT NULL,
 updated_by TEXT NOT NULL,
 updated_at TEXT NOT NULL
);
