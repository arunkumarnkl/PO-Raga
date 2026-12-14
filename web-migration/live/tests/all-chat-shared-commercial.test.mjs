import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {DatabaseSync} from "node:sqlite";
import {commercialQuoteScopes,previewCommercialQuote} from "../drinks-commercial-quote.mjs";
import {prepareCommercialDraft} from "../drinks-commercial-draft.mjs";
import {clientCommercialQuote} from "../drinks-commercial-client.mjs";

const sessions=[{name:"Lunch",pax:80},{name:"Reception",pax:300},{name:"Dinner",pax:250}];
const selection={alcohol:null,soft:[{session:"Lunch",packageId:"standard-soft"},...sessions.slice(1).map(s=>({session:s.name,packageId:"soft-drinks-mixers",mixersRequired:true}))]};
const packages=[{id:"standard-soft",name:"Standard Soft",type:"soft",price:5},{id:"soft-drinks-mixers",name:"Soft Drinks + Mixers",type:"soft",price:8}];
const scopes=commercialQuoteScopes(selection,packages,sessions);
const inputs=scopes.map(s=>({type:s.type,slot:s.slot,expectedCommercialRevision:0,classification:"add-on",vatBasis:"exclusive",vatBasisPoints:2000}));
const event={id:"event-1",sessions};
const prepared=(records=[],override={})=>prepareCommercialDraft({event,scopes,inputs,records,legacyExtras:[],actor:{role:"Planner",id:"p1",plannerDiscountAuthorised:true},planningRevision:1,draftRevision:1,...override});

test("shared soft/mixer service charges maximum evening PAX once, while Lunch remains independent",()=>{
 assert.equal(scopes.length,2);
 const shared=scopes.find(s=>s.slot==="shared");
 assert.equal(shared.type,"soft");
 assert.equal(shared.pax,300);
 assert.equal(shared.paxReview,true);
 assert.deepEqual(shared.sessions,sessions.slice(1));
 assert.equal(previewCommercialQuote(shared,inputs[0]).grossPence,288000);
 assert.equal(previewCommercialQuote(shared,{...inputs[0],paxOverride:275,overrideReason:"Agreed billable guests"}).grossPence,264000);
 assert.throws(()=>previewCommercialQuote(shared,{...inputs[0],paxOverride:275}),/DRINKS_PAX_OVERRIDE_REASON_REQUIRED/);
 assert.equal(scopes.find(s=>s.slot==="Lunch").pax,80);
});
test("existing split evening charges and historic package upgrades fail closed",()=>{
 assert.throws(()=>prepared([{scope_type:"soft",scope_slot:"Dinner",status:"Confirmed"}]),/DRINKS_SHARED_SOFT_EXISTING_SCOPE_REVIEW_REQUIRED/);
 assert.throws(()=>prepared([],{event:{...event,approvedDrinksPackages:{scopes:[{type:"soft",packageId:"old",sessions:["Reception"]}]}}}),/DRINKS_UPGRADE_BASELINE_REVIEW_REQUIRED/);
 assert.throws(()=>commercialQuoteScopes({...selection,soft:selection.soft.filter(s=>s.session!=="Dinner")},packages,sessions),/SHARED_SOFT_SCOPE_INCOMPLETE/);
});
test("client sees one shared quote; changed coverage and stale PAX do not masquerade as an accepted amount",async()=>{
 const write=prepared(),draft={revision:1,payload:JSON.stringify({selection,masterRevision:1,commercialWrite:write})};
 const records=write.rows.map(r=>({id:r.id,revision:1,status:r.status,scope_type:r.type,scope_slot:r.slot,package_id:r.packageId,payload:JSON.stringify(r.payload)}));
 const dbFor=(current,rows=records)=>({prepare(sql){return {first:async()=>({revision:2,payload:JSON.stringify({events:[current]})}),bind(){return {all:async()=>({results:rows})}}};}});
 const q=await clientCommercialQuote(dbFor(event),event.id,draft);
 assert.equal(q.rows.length,2);
 assert.equal(q.grossPence,336000);
 await assert.rejects(()=>clientCommercialQuote(dbFor({...event,sessions:sessions.map(s=>s.name==="Reception"?{...s,pax:310}:s)}),event.id,draft),/DRINKS_COMMERCIAL_STALE_CONTEXT/);
 await assert.rejects(()=>clientCommercialQuote(dbFor({...event,sessions:sessions.filter(s=>s.name!=="Dinner")}),event.id,draft),/DRINKS_COMMERCIAL_STALE_CONTEXT/);
});
test("forward SQL migration calculates the shared maximum, preserves override, flags changed or incomplete scope",()=>{
 const db=new DatabaseSync(":memory:");
 try{
  db.exec("CREATE TABLE weekly_planning_state(singleton INTEGER,payload TEXT); CREATE TABLE ops_drinks_commercial(id TEXT,event_id TEXT,scope_type TEXT,scope_slot TEXT,package_id TEXT,payload TEXT,status TEXT); CREATE TABLE ops_drinks_package_requests(event_id TEXT,payload TEXT); CREATE VIEW ops_drinks_pax_state AS SELECT id FROM ops_drinks_commercial;");
  db.exec(readFileSync(new URL("../migrations/20261214_shared_soft_commercial_pax.sql",import.meta.url),"utf8"));
  const write=prepared(),shared=write.rows.find(r=>r.slot==="shared");
  const saveEvent=xs=>db.prepare("UPDATE weekly_planning_state SET payload=?").run(JSON.stringify({events:[{...event,sessions:xs}]}));
  db.prepare("INSERT INTO weekly_planning_state VALUES(1,?)").run(JSON.stringify({events:[event]}));
  db.prepare("INSERT INTO ops_drinks_package_requests VALUES(?,?)").run(event.id,JSON.stringify({selection}));
  db.prepare("INSERT INTO ops_drinks_commercial VALUES(?,?,?,?,?,?,?)").run(shared.id,event.id,"soft","shared",shared.packageId,JSON.stringify(shared.payload),"Provisional");
  const read=()=>db.prepare("SELECT event_pax,target_pax,sync_status FROM ops_drinks_pax_state WHERE id=?").get(shared.id);
  assert.deepEqual({...read()},{event_pax:300,target_pax:300,sync_status:"Current"});
  saveEvent(sessions.map(s=>s.name==="Reception"?{...s,pax:325}:s));
  assert.equal(read().target_pax,325);assert.equal(read().sync_status,"PAX changed");
  db.prepare("UPDATE ops_drinks_commercial SET payload=? WHERE id=?").run(JSON.stringify({...shared.payload,paxOverride:300}),shared.id);
  assert.equal(read().target_pax,300);assert.equal(read().sync_status,"Current");
  saveEvent(sessions.filter(s=>s.name!=="Dinner"));assert.equal(read().sync_status,"Missing PAX");
  saveEvent(sessions);
  db.prepare("INSERT INTO ops_drinks_commercial VALUES(?,?,?,?,?,?,?)").run("old",event.id,"soft","Dinner","standard-soft",JSON.stringify(shared.payload),"Confirmed");
  assert.equal(read().sync_status,"Missing PAX");
 }finally{db.close();}
});
