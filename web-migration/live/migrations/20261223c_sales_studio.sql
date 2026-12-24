CREATE TABLE IF NOT EXISTS sales_settings(
 version INTEGER PRIMARY KEY, actor TEXT NOT NULL, stamp TEXT NOT NULL, config TEXT NOT NULL CHECK(json_valid(config))
);
CREATE TABLE IF NOT EXISTS sales_activity(
 case_id TEXT NOT NULL, kind TEXT NOT NULL, day TEXT NOT NULL, stamp TEXT NOT NULL,
 PRIMARY KEY(case_id,kind,day)
);
CREATE TABLE IF NOT EXISTS sales_delivery(
 case_id TEXT NOT NULL, campaign TEXT NOT NULL, day TEXT NOT NULL, stamp TEXT NOT NULL,
 state TEXT NOT NULL, PRIMARY KEY(case_id,campaign,day)
);
CREATE INDEX IF NOT EXISTS sales_due ON sales_cases(expires) WHERE invitation IS NOT NULL;
