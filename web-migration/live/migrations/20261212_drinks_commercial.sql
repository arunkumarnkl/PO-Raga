-- Additive schema. No legacy packages are automatically classified or billed.
CREATE TABLE IF NOT EXISTS ops_drinks_commercial (
  id TEXT PRIMARY KEY,
  event_id TEXT NOT NULL,
  scope_type TEXT NOT NULL CHECK(scope_type IN ('alcohol','soft')),
  scope_slot TEXT NOT NULL CHECK(length(scope_slot) BETWEEN 1 AND 120),
  package_id TEXT NOT NULL CHECK(length(package_id)>0),
  classification TEXT NOT NULL CHECK(classification IN ('contract','add-on','complimentary')),
  status TEXT NOT NULL DEFAULT 'Provisional' CHECK(status IN ('Provisional','Confirmed','Cancelled')),
  payload TEXT NOT NULL CHECK(json_valid(payload) AND json_type(payload)='object'),
  revision INTEGER NOT NULL DEFAULT 1 CHECK(revision>0),
  updated_by TEXT NOT NULL,
  updated_at INTEGER NOT NULL DEFAULT (unixepoch()),
  CHECK(scope_type<>'alcohol' OR scope_slot='shared'),
  UNIQUE(event_id,scope_type,scope_slot)
);
CREATE TABLE IF NOT EXISTS ops_drinks_commercial_history (
  commercial_id TEXT NOT NULL REFERENCES ops_drinks_commercial(id),
  revision INTEGER NOT NULL,
  package_id TEXT NOT NULL,
  classification TEXT NOT NULL,
  status TEXT NOT NULL,
  payload TEXT NOT NULL CHECK(json_valid(payload)),
  actor_id TEXT NOT NULL,
  recorded_at INTEGER NOT NULL,
  PRIMARY KEY(commercial_id,revision)
);
CREATE TRIGGER IF NOT EXISTS ops_drinks_commercial_insert_history
AFTER INSERT ON ops_drinks_commercial BEGIN
  INSERT INTO ops_drinks_commercial_history VALUES(NEW.id,NEW.revision,NEW.package_id,NEW.classification,NEW.status,NEW.payload,NEW.updated_by,NEW.updated_at);
END;
CREATE TRIGGER IF NOT EXISTS ops_drinks_commercial_revision_guard
BEFORE UPDATE ON ops_drinks_commercial
WHEN NEW.revision<>OLD.revision+1 OR NEW.id<>OLD.id OR NEW.event_id<>OLD.event_id OR NEW.scope_type<>OLD.scope_type OR NEW.scope_slot<>OLD.scope_slot
BEGIN SELECT RAISE(ABORT,'DRINKS_COMMERCIAL_REVISION_OR_IDENTITY'); END;
CREATE TRIGGER IF NOT EXISTS ops_drinks_commercial_update_history
AFTER UPDATE ON ops_drinks_commercial BEGIN
  INSERT INTO ops_drinks_commercial_history VALUES(NEW.id,NEW.revision,NEW.package_id,NEW.classification,NEW.status,NEW.payload,NEW.updated_by,NEW.updated_at);
END;
CREATE TRIGGER IF NOT EXISTS ops_drinks_commercial_no_delete
BEFORE DELETE ON ops_drinks_commercial BEGIN SELECT RAISE(ABORT,'DRINKS_COMMERCIAL_CANCEL_INSTEAD'); END;
CREATE TRIGGER IF NOT EXISTS ops_drinks_history_no_update
BEFORE UPDATE ON ops_drinks_commercial_history BEGIN SELECT RAISE(ABORT,'DRINKS_HISTORY_IMMUTABLE'); END;
CREATE TRIGGER IF NOT EXISTS ops_drinks_history_no_delete
BEFORE DELETE ON ops_drinks_commercial_history BEGIN SELECT RAISE(ABORT,'DRINKS_HISTORY_IMMUTABLE'); END;
-- Acceptance references an immutable commercial revision, not the mutable current values.
CREATE TABLE IF NOT EXISTS ops_drinks_commercial_acceptance (
  commercial_id TEXT NOT NULL,
  accepted_revision INTEGER NOT NULL,
  evidence_ref TEXT NOT NULL CHECK(length(trim(evidence_ref))>0),
  recorded_by TEXT NOT NULL,
  recorded_at INTEGER NOT NULL DEFAULT (unixepoch()),
  PRIMARY KEY(commercial_id,accepted_revision),
  FOREIGN KEY(commercial_id,accepted_revision) REFERENCES ops_drinks_commercial_history(commercial_id,revision)
);
CREATE TRIGGER IF NOT EXISTS ops_drinks_acceptance_no_update
BEFORE UPDATE ON ops_drinks_commercial_acceptance BEGIN SELECT RAISE(ABORT,'DRINKS_ACCEPTANCE_IMMUTABLE'); END;
CREATE TRIGGER IF NOT EXISTS ops_drinks_acceptance_no_delete
BEFORE DELETE ON ops_drinks_commercial_acceptance BEGIN SELECT RAISE(ABORT,'DRINKS_ACCEPTANCE_IMMUTABLE'); END;
-- Reuse existing Finance extra rows: one row per commercial record and charge kind.
CREATE TABLE IF NOT EXISTS ops_drinks_commercial_finance_link (
  commercial_id TEXT NOT NULL REFERENCES ops_drinks_commercial(id),
  line_kind TEXT NOT NULL CHECK(line_kind IN ('package','wine')),
  extra_id TEXT NOT NULL UNIQUE REFERENCES ops_finance_extras(id),
  PRIMARY KEY(commercial_id,line_kind)
);
CREATE TRIGGER IF NOT EXISTS ops_drinks_finance_link_event_guard
BEFORE INSERT ON ops_drinks_commercial_finance_link
WHEN NOT EXISTS(SELECT 1 FROM ops_drinks_commercial c JOIN ops_finance_extras e ON e.event_id=c.event_id WHERE c.id=NEW.commercial_id AND e.id=NEW.extra_id AND e.category IN ('Drinks','Package Upgrade'))
BEGIN SELECT RAISE(ABORT,'DRINKS_FINANCE_LINK_EVENT_MISMATCH'); END;
CREATE TRIGGER IF NOT EXISTS ops_drinks_finance_link_no_update
BEFORE UPDATE ON ops_drinks_commercial_finance_link BEGIN SELECT RAISE(ABORT,'DRINKS_FINANCE_LINK_IMMUTABLE'); END;
CREATE TRIGGER IF NOT EXISTS ops_drinks_finance_link_no_delete
BEFORE DELETE ON ops_drinks_commercial_finance_link BEGIN SELECT RAISE(ABORT,'DRINKS_FINANCE_LINK_IMMUTABLE'); END;
