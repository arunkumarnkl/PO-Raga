-- Review 22 additive storage. No legacy records are copied or rewritten here.
-- API activation requires separate authorisation, migration rehearsal and acceptance.
CREATE TABLE IF NOT EXISTS r22_user_policy_overrides (
 user_id TEXT PRIMARY KEY REFERENCES auth_users(id),
 policy_role TEXT NOT NULL,
 permissions_json TEXT NOT NULL CHECK(json_valid(permissions_json) AND json_type(permissions_json)='object'),
 revision INTEGER NOT NULL DEFAULT 1 CHECK(revision>0),
 updated_by TEXT NOT NULL REFERENCES auth_users(id),
 updated_at INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE TABLE IF NOT EXISTS r22_staffing_plans (
 event_id TEXT NOT NULL,
 department TEXT NOT NULL CHECK(department IN ('operations','kitchen')),
 revision INTEGER NOT NULL DEFAULT 1 CHECK(revision>0),
 status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','confirmed','review_required','finance_finalised')),
 payload TEXT NOT NULL DEFAULT '{}' CHECK(json_valid(payload) AND json_type(payload)='object'),
 updated_by TEXT NOT NULL REFERENCES auth_users(id),
 updated_at INTEGER NOT NULL DEFAULT (unixepoch()),
 PRIMARY KEY(event_id,department)
);
CREATE TABLE IF NOT EXISTS r22_cash_accounts (
 id TEXT PRIMARY KEY,
 name TEXT NOT NULL,
 currency TEXT NOT NULL DEFAULT 'GBP' CHECK(currency='GBP'),
 active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1))
);
CREATE TABLE IF NOT EXISTS r22_cash_weeks (
 account_id TEXT NOT NULL REFERENCES r22_cash_accounts(id),
 week_start TEXT NOT NULL CHECK(length(week_start)=10 AND date(week_start) IS NOT NULL AND date(week_start,'+0 days')=week_start AND strftime('%w',week_start)='1'),
 opening_pence INTEGER NOT NULL CHECK(typeof(opening_pence)='integer' AND opening_pence>=0),
 physical_pence INTEGER CHECK(physical_pence IS NULL OR (typeof(physical_pence)='integer' AND physical_pence>=0)),
 status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open','closed')),
 revision INTEGER NOT NULL DEFAULT 1 CHECK(revision>0),
 closed_by TEXT REFERENCES auth_users(id),
 closed_at INTEGER,
 CHECK(status='open' OR (physical_pence IS NOT NULL AND closed_by IS NOT NULL AND closed_at IS NOT NULL)),
 PRIMARY KEY(account_id,week_start)
);
CREATE TABLE IF NOT EXISTS r22_cash_entries (
 id TEXT PRIMARY KEY,
 account_id TEXT NOT NULL,
 week_start TEXT NOT NULL,
 entry_date TEXT NOT NULL CHECK(length(entry_date)=10 AND date(entry_date) IS NOT NULL AND date(entry_date,'+0 days')=entry_date AND entry_date>=week_start AND entry_date<=date(week_start,'+6 days')),
 kind TEXT NOT NULL CHECK(kind IN ('top_up','direct_expense','advance_issue','advance_return','advance_expense')),
 amount_pence INTEGER NOT NULL CHECK(typeof(amount_pence)='integer' AND amount_pence>0),
 event_id TEXT,
 category TEXT NOT NULL DEFAULT '',
 department TEXT NOT NULL DEFAULT '',
 description TEXT NOT NULL DEFAULT '',
 payee TEXT NOT NULL DEFAULT '',
 advance_id TEXT,
 receipt_ref TEXT,
 source_cost_ref TEXT,
 actor_id TEXT NOT NULL REFERENCES auth_users(id),
 created_at INTEGER NOT NULL DEFAULT (unixepoch()),
 CHECK((kind IN ('advance_issue','advance_return','advance_expense') AND advance_id IS NOT NULL) OR (kind IN ('top_up','direct_expense') AND advance_id IS NULL)),
 FOREIGN KEY(account_id,week_start) REFERENCES r22_cash_weeks(account_id,week_start),
 UNIQUE(account_id,source_cost_ref)
);
CREATE UNIQUE INDEX IF NOT EXISTS r22_advance_issue_unique ON r22_cash_entries(account_id,advance_id) WHERE kind='advance_issue';
CREATE INDEX IF NOT EXISTS r22_cash_entries_week ON r22_cash_entries(account_id,week_start,entry_date);
CREATE INDEX IF NOT EXISTS r22_cash_entries_event ON r22_cash_entries(event_id);
-- Closed weeks reject direct entry edits. Reopening requires an authorised API and audit.
CREATE TRIGGER IF NOT EXISTS r22_cash_closed_insert BEFORE INSERT ON r22_cash_entries
 WHEN EXISTS(SELECT 1 FROM r22_cash_weeks WHERE account_id=NEW.account_id AND week_start=NEW.week_start AND status='closed')
 BEGIN SELECT RAISE(ABORT,'CASH_WEEK_CLOSED'); END;
CREATE TRIGGER IF NOT EXISTS r22_cash_closed_update BEFORE UPDATE ON r22_cash_entries
 WHEN EXISTS(SELECT 1 FROM r22_cash_weeks WHERE account_id=OLD.account_id AND week_start=OLD.week_start AND status='closed')
 OR EXISTS(SELECT 1 FROM r22_cash_weeks WHERE account_id=NEW.account_id AND week_start=NEW.week_start AND status='closed')
 BEGIN SELECT RAISE(ABORT,'CASH_WEEK_CLOSED'); END;
CREATE TRIGGER IF NOT EXISTS r22_cash_closed_delete BEFORE DELETE ON r22_cash_entries
 WHEN EXISTS(SELECT 1 FROM r22_cash_weeks WHERE account_id=OLD.account_id AND week_start=OLD.week_start AND status='closed')
 BEGIN SELECT RAISE(ABORT,'CASH_WEEK_CLOSED'); END;
-- Catalogue references are stable IDs validated against existing JSON master snapshots by the future API.
CREATE TABLE IF NOT EXISTS r22_supplier_offers (
 supplier_id TEXT NOT NULL,
 offer_id TEXT NOT NULL,
 master_sku TEXT NOT NULL,
 supplier_code TEXT NOT NULL DEFAULT '',
 supplier_name TEXT NOT NULL DEFAULT '',
 variety TEXT NOT NULL DEFAULT '',
 calculation_code TEXT,
 pack_size INTEGER NOT NULL CHECK(typeof(pack_size)='integer' AND pack_size>0),
 minimum_quantity INTEGER NOT NULL DEFAULT 0 CHECK(typeof(minimum_quantity)='integer' AND minimum_quantity>=0),
 pack_price_pence INTEGER CHECK(pack_price_pence IS NULL OR (typeof(pack_price_pence)='integer' AND pack_price_pence>=0)),
 price_basis TEXT NOT NULL CHECK(price_basis IN ('hire','purchase')),
 available INTEGER NOT NULL DEFAULT 1 CHECK(available IN (0,1)),
 effective_date TEXT NOT NULL,
 revision INTEGER NOT NULL DEFAULT 1 CHECK(revision>0),
 updated_by TEXT NOT NULL REFERENCES auth_users(id),
 updated_at INTEGER NOT NULL DEFAULT (unixepoch()),
 PRIMARY KEY(supplier_id,offer_id)
);
CREATE INDEX IF NOT EXISTS r22_supplier_offers_master ON r22_supplier_offers(master_sku,supplier_id);
CREATE TABLE IF NOT EXISTS r22_supplier_offer_history (
 supplier_id TEXT NOT NULL,
 offer_id TEXT NOT NULL,
 revision INTEGER NOT NULL CHECK(revision>0),
 snapshot TEXT NOT NULL CHECK(json_valid(snapshot) AND json_type(snapshot)='object'),
 actor_id TEXT NOT NULL REFERENCES auth_users(id),
 recorded_at INTEGER NOT NULL DEFAULT (unixepoch()),
 PRIMARY KEY(supplier_id,offer_id,revision),
 FOREIGN KEY(supplier_id,offer_id) REFERENCES r22_supplier_offers(supplier_id,offer_id)
);
CREATE TABLE IF NOT EXISTS r22_audit (
 id TEXT PRIMARY KEY,
 actor_id TEXT NOT NULL REFERENCES auth_users(id),
 record_type TEXT NOT NULL,
 record_id TEXT NOT NULL,
 action TEXT NOT NULL,
 details_json TEXT NOT NULL DEFAULT '{}' CHECK(json_valid(details_json)),
 recorded_at INTEGER NOT NULL DEFAULT (unixepoch())
);
