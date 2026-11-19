-- Admin-editable company profile used in branded purchase-order documents.
CREATE TABLE IF NOT EXISTS po_company_profile (
  singleton INTEGER PRIMARY KEY CHECK(singleton=1),
  company_name TEXT NOT NULL DEFAULT '',
  address TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  website TEXT NOT NULL DEFAULT '',
  vat_number TEXT NOT NULL DEFAULT '',
  registration_number TEXT NOT NULL DEFAULT '',
  purchasing_contact TEXT NOT NULL DEFAULT '',
  po_footer TEXT NOT NULL DEFAULT '',
  updated_by TEXT REFERENCES auth_users(id),
  updated_at INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS po_mail_dispatch (
 dispatch_key TEXT PRIMARY KEY, sender TEXT NOT NULL, recipients TEXT NOT NULL,
 actor TEXT NOT NULL, state TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
