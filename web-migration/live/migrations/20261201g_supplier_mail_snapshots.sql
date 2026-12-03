CREATE TABLE IF NOT EXISTS ops_supplier_mail_snapshots (
 dispatch_key TEXT NOT NULL,
 order_id TEXT NOT NULL,
 order_kind TEXT NOT NULL,
 recipient_key TEXT NOT NULL,
 recipient TEXT NOT NULL,
 snapshot_json TEXT NOT NULL,
 PRIMARY KEY(dispatch_key,order_id,order_kind,recipient_key)
);
CREATE INDEX IF NOT EXISTS ops_supplier_mail_scope ON ops_supplier_mail_snapshots(order_id,order_kind,recipient_key);
