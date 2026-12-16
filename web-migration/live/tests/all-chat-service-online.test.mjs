import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {serviceReceiptEvidence} from "../drinks-alcohol-service-policy.mjs";
import {portalAcceptanceSections,normalizePortalAcceptance} from "../client-portal-model.mjs";
const proof="Service agreement "+"a".repeat(64)+": ";
const model={portal:{},permissions:{},drinks:{serviceQuote:{proof}}};
const sections=portalAcceptanceSections(model).map(s=>s.key);
test("Service agreement requires explicit separate review and a commercial quote",()=>{
 assert.ok(sections.includes("alcoholService"));
 assert.throws(()=>normalizePortalAcceptance(sections.filter(s=>s!=="alcoholService"),model));
 assert.throws(()=>serviceReceiptEvidence(model,"accept",{},["drinks"]));
 assert.throws(()=>serviceReceiptEvidence(model,"accept",null,sections));
 assert.equal(serviceReceiptEvidence(model,"changes",{},sections),null);
 assert.deepEqual(serviceReceiptEvidence(model,"accept",{},sections),{proof});
});
test("Receipt records both agreements atomically without releasing service",()=>{
 const db=new DatabaseSync(":memory:");
 try{
 db.exec(`CREATE TABLE ms_design_submissions(id TEXT PRIMARY KEY,menu_event_id TEXT,client_link_id TEXT,status TEXT,design_json TEXT);
 CREATE TABLE ms_client_links(id TEXT,menu_event_id TEXT,revoked_at TEXT,expires_at TEXT,label TEXT);
 CREATE TABLE ops_drinks_package_requests(event_id TEXT,revision INT,payload TEXT);
 CREATE TABLE ops_drinks_commercial(id TEXT,event_id TEXT,revision INT,status TEXT);
 CREATE TABLE ops_event_sheet(event_id TEXT,status TEXT,planner_approved_at TEXT,client_approved_at TEXT);
 CREATE TABLE ops_drinks_commercial_acceptance(commercial_id TEXT,accepted_revision INT,evidence_ref TEXT,recorded_by TEXT,UNIQUE(commercial_id,accepted_revision));
 CREATE TABLE ops_drinks_package_master(singleton INT,revision INT);
 CREATE TABLE weekly_planning_state(singleton INT,revision INT,payload TEXT);
 INSERT INTO weekly_planning_state VALUES(1,3,'{"events":[{"id":"e"}]}');
 INSERT INTO ms_client_links VALUES('l','unified-draft:e',NULL,datetime('now','+1 day'),'{"sharePortal":true,"sectionReviewRequired":true}');
 INSERT INTO ops_drinks_package_requests VALUES('e',2,'{"shareWithClient":true,"masterRevision":0,"alcoholService":{},"commercialWrite":{"version":1,"rows":[{"id":"c"}]}}');
 INSERT INTO ops_drinks_commercial VALUES('c','e',1,'Provisional');`);
 for(const name of ["20261212d_drinks_client_acceptance","20261215_service_acceptance_renewal","20261216l_alcohol_service_online"])db.exec(readFileSync(new URL("../migrations/"+name+".sql",import.meta.url),"utf8"));
 const commercialAcceptance={rows:[{id:"c",revision:1}],draftRevision:2,masterRevision:0,planningRevision:3};
 const save=patch=>db.prepare("INSERT INTO ms_design_submissions VALUES('unified-client-review:r','unified-draft:e','l','submitted',?)").run(JSON.stringify({decision:"accept",acceptedSections:sections,serviceAcceptance:{proof},commercialAcceptance,...patch}));
 for(const patch of [{acceptedSections:["drinks"]},{commercialAcceptance:{...commercialAcceptance,planningRevision:2}},{commercialAcceptance:{...commercialAcceptance,rows:[{id:"c",revision:2}]}}])assert.throws(()=>save(patch));
 assert.equal(db.prepare("SELECT count(*) n FROM ops_drinks_commercial_acceptance").get().n,0);
 save({});
 assert.equal(db.prepare("SELECT rows_json FROM ops_alcohol_service_acceptance WHERE proof=?").get(proof).rows_json,JSON.stringify(commercialAcceptance.rows));
 assert.equal(db.prepare("SELECT evidence_ref FROM ops_drinks_commercial_acceptance").get().evidence_ref,"unified-client-review:r");
 assert.equal(db.prepare("SELECT status FROM ops_drinks_commercial").get().status,"Provisional");
 }finally{db.close();}
});
