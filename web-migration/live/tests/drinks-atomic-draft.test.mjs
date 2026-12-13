import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {prepareCommercialDraft} from "../drinks-commercial-draft.mjs";
import {commercialQuoteScopes} from "../drinks-commercial-quote.mjs";

test("managed package draft and finance projection share one transaction",()=>{
 const db=new DatabaseSync(":memory:");
 try{
  db.exec("PRAGMA foreign_keys=ON; CREATE TABLE auth_users(id TEXT PRIMARY KEY); CREATE TABLE weekly_planning_state(singleton INTEGER PRIMARY KEY,revision INTEGER); INSERT INTO weekly_planning_state VALUES(1,8)");
  const root=new URL("../migrations/",import.meta.url);
  for(const name of ["0019_ops_kitchen_event_finance.sql","20261127c_drinks_package_master.sql","20261201_finance_extra_operational_links.sql","20261212_drinks_commercial.sql","20261212b_drinks_finance_projection.sql","20261212c_drinks_atomic_draft.sql"])db.exec(readFileSync(new URL(name,root),"utf8"));
  const event={id:"evt"},selection={alcohol:{packageId:"gold",tableWine:true},soft:[]};
  const packages=[{id:"gold",name:"Gold",type:"alcohol",price:15,tableWineAddOn:2}];
  const sessions=[{name:"Reception",pax:300},{name:"Dinner",pax:300}];
  const scopes=commercialQuoteScopes(selection,packages,sessions);
  const terms={type:"alcohol",slot:"shared",expectedCommercialRevision:0,classification:"add-on",wineClassification:"add-on",vatBasis:"exclusive",vatBasisPoints:2000};
  const records=()=>db.prepare("SELECT * FROM ops_drinks_commercial").all();
  const finance=()=>db.prepare("SELECT * FROM ops_finance_extras ORDER BY id").all();
  const prepare=(revision,inputs=[terms],planningRevision=8)=>JSON.stringify({selection,masterRevision:0,commercialWrite:prepareCommercialDraft({event,scopes,inputs,records:records(),legacyExtras:[],actor:{role:"Planner",id:"p"},planningRevision,draftRevision:revision})});
  const insert=db.prepare("INSERT INTO ops_drinks_package_requests(event_id,payload,revision,updated_by) VALUES('evt',?,1,'p')");
  const update=db.prepare("UPDATE ops_drinks_package_requests SET payload=?,revision=revision+1 WHERE event_id='evt'");
  insert.run(prepare(1));
  assert.equal(records().length,1);assert.equal(finance().length,2);
  assert.equal(finance().reduce((n,x)=>n+x.unit_sale_pence,0),510000);
  const ids=finance().map(x=>x.id);
  const next={...terms,expectedCommercialRevision:1,paxOverride:250,overrideReason:"Agreed chargeable count",wineClassification:"contract"};
  update.run(prepare(2,[next]));
  assert.deepEqual(finance().map(x=>x.id),ids);
  assert.equal(finance().reduce((n,x)=>n+x.unit_sale_pence,0),375000);
  const second={...next,expectedCommercialRevision:2};
  assert.throws(()=>update.run(prepare(3,[second],7)),/DRINKS_COMMERCIAL_STALE_CONTEXT/);
  assert.throws(()=>update.run(JSON.stringify({selection,masterRevision:0})),/DRINKS_COMMERCIAL_SAVE_REQUIRED/);
  assert.equal(db.prepare("SELECT revision FROM ops_drinks_package_requests").get().revision,2);
  assert.equal(records()[0].revision,2);
  assert.deepEqual(finance().map(x=>x.id),ids);
  assert.throws(()=>prepare(3,[{...second,expectedCommercialRevision:1}]),/DRINKS_COMMERCIAL_REVISION_CONFLICT/);
  assert.throws(()=>prepare(3,[]),/DRINKS_CLASSIFICATION_REQUIRED/);
 }finally{db.close();}
});
