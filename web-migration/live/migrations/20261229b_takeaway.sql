CREATE TABLE takeaway_orders (
 id INTEGER PRIMARY KEY AUTOINCREMENT, owner TEXT NOT NULL, event_id TEXT, due TEXT NOT NULL,
 state TEXT NOT NULL, revision INTEGER NOT NULL, payload TEXT NOT NULL, actor TEXT NOT NULL
);
CREATE INDEX takeaway_week ON takeaway_orders(state,due);
CREATE TABLE takeaway_log (
 order_id INTEGER NOT NULL, revision INTEGER NOT NULL, state TEXT NOT NULL,
 actor TEXT NOT NULL, saved INTEGER DEFAULT(unixepoch()), payload TEXT NOT NULL,
 PRIMARY KEY(order_id,revision)
);
CREATE TRIGGER takeaway_new AFTER INSERT ON takeaway_orders BEGIN
 INSERT INTO takeaway_log(order_id,revision,state,actor,payload) VALUES(NEW.id,NEW.revision,NEW.state,NEW.actor,NEW.payload);
END;
CREATE TRIGGER takeaway_change AFTER UPDATE ON takeaway_orders BEGIN
 INSERT INTO takeaway_log(order_id,revision,state,actor,payload) VALUES(NEW.id,NEW.revision,NEW.state,NEW.actor,NEW.payload);
END;
CREATE TABLE takeaway_receipts(reference TEXT PRIMARY KEY COLLATE NOCASE,order_id INTEGER NOT NULL,amount INTEGER NOT NULL,actor TEXT NOT NULL,revision INTEGER NOT NULL);
