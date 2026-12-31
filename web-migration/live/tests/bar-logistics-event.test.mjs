import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {fixture} from "./sales-fixture.mjs";
import {commercialQuoteScopes,commercialQuoteTerms,eventWideBarAllowed} from "../drinks-commercial-quote.mjs";
import {buildCommercialPayload} from "../drinks-commercial-service.mjs";
import {clientCommercialQuote} from "../drinks-commercial-client.mjs";
import {drinksPaymentSummary} from "../drinks-commercial-payments.mjs";
import {mountEventBarLogisticsControls} from "../public/alcohol-logistics-ui.mjs";
import {dinnerCocktailTiming,alcoholLogisticsInput} from "../public/alcohol-staff-logistics.mjs";
const session=(name,pax)=>({name,pax});
const input=(name,extra={})=>({name,tables:0,cocktails:0,minutes:0,wineWaiters:0,barStaff:null,mixologists:null,...extra});
const packages=[{id:"standard-soft",name:"Standard Soft",type:"soft",enabled:true,price:10},{id:"gold",name:"Gold",type:"alcohol",price:20,enabled:true,groups:[]}];
const selection={alcohol:{packageId:"gold",selected:{}},soft:[]};
const sessions=[session("Reception",180),session("Dinner",200)];
const calc={dinnerStart:"21:00",eventFinish:"01:30"};
const policy={cocktailMax:3,cocktails:["one"],mocktails:["not-a-cocktail"],sharedSessions:["Reception","Dinner"],earlyExceptions:[]};
const scope=commercialQuoteScopes(selection,packages,sessions,{eventWide:true,alcoholService:policy,calc}).find(x=>x.eventBar);
const reviewed={classification:"add-on",vatBasis:"inclusive",vatBasisPoints:2000,services:{cocktailMode:"dinner",transport:true,sessions:[input("Reception",{cocktails:3}),input("Dinner",{cocktails:3})]}};
test("dedicated service quote uses one Finance identity and prevents stale PAX/timing collection",async()=>{
 const db=new DatabaseSync(":memory:");
 try{
  db.exec("PRAGMA foreign_keys=ON; CREATE TABLE auth_users(id TEXT PRIMARY KEY); CREATE TABLE weekly_planning_state(singleton INTEGER PRIMARY KEY,payload TEXT NOT NULL,revision INTEGER,updated_by TEXT)");
  const root=new URL("../migrations/",import.meta.url);
  for(const f of ["0019_ops_kitchen_event_finance.sql","20261127c_drinks_package_master.sql","20261201_finance_extra_operational_links.sql","20261212_drinks_commercial.sql","20261212b_drinks_finance_projection.sql","20261212c_drinks_atomic_draft.sql","20261212e_drinks_payments.sql","20261212f_drinks_pax_sync.sql","20261212g_drinks_refunds.sql","20261214_shared_soft_commercial_pax.sql","20261231_bar_logistics_pax_review.sql"])db.exec(readFileSync(new URL(f,root),"utf8"));
  const event=(rec=180,dinner=200,timing=calc)=>({events:[{id:"evt",sessions:[session("Reception",rec),session("Dinner",dinner)],calc:timing}]});
  db.prepare("INSERT INTO weekly_planning_state VALUES(1,?,1,'p')").run(JSON.stringify(event()));
  const terms=commercialQuoteTerms(scope,reviewed),payload={...buildCommercialPayload(terms,{package:scope.name,wine:"Wine"},{package:"00000000-0000-4000-8000-000000000001",wine:"00000000-0000-4000-8000-000000000002"},""),paxOverride:null};
  assert.equal(payload.amounts.grossPence,160000);
  assert.deepEqual(alcoholLogisticsInput(terms.services).cocktailMode,"dinner");
  const id="00000000-0000-4000-8000-000000000003";
  const draft={masterRevision:0,selection,alcoholService:policy,commercialWrite:{version:1,planningRevision:1,draftRevision:1,rows:[{id,type:"soft",slot:"bar-logistics",packageId:"bar-logistics",expectedRevision:0,status:"Provisional",payload}]}};
  db.prepare("INSERT INTO ops_drinks_package_requests VALUES('evt',?,1,'p')").run(JSON.stringify(draft));
  const rec=()=>db.prepare("SELECT * FROM ops_drinks_commercial WHERE id=?").get(id);
  const state=()=>db.prepare("SELECT sync_status FROM ops_drinks_pax_state WHERE id=?").get(id).sync_status;
  const extras=()=>db.prepare("SELECT * FROM ops_finance_extras").all();
  assert.equal(state(),"Current");assert.equal(extras().length,1);assert.equal(extras()[0].unit_sale_pence,payload.amounts.netPence);
  assert.equal(drinksPaymentSummary(rec()).grossPence,160000);
  const D1={prepare(sql){const bind=(...args)=>({first:()=>db.prepare(sql).get(...args),all:()=>({results:db.prepare(sql).all(...args)})});return {bind,...bind()};}};
  const saved={payload:JSON.stringify(draft),revision:1};
  const quote=await clientCommercialQuote(D1,"evt",saved);
  assert.equal(quote.grossPence,160000);assert.equal(quote.rows[0].eventBar,true);
  // No change to an unrelated planning value should have any billing effect.
  const update=db.prepare("UPDATE weekly_planning_state SET payload=?,revision=revision+1,updated_by='p' WHERE singleton=1");
  update.run(JSON.stringify({...event(),other:"unrelated"}));
  assert.equal(state(),"Current");assert.equal(rec().revision,1);
  update.run(JSON.stringify(event(190,200)));
  assert.equal(state(),"Missing PAX");assert.equal(rec().revision,1);assert.equal(extras()[0].unit_sale_pence,payload.amounts.netPence);
  update.run(JSON.stringify(event(180,200,{...calc,eventFinish:"23:30"})));
  await assert.rejects(clientCommercialQuote(D1,"evt",saved),/BAR_SERVICE_REVIEW_REQUIRED/);
  assert.equal(state(),"Missing PAX");assert.equal(rec().revision,1);assert.equal(extras().length,1);
  update.run(JSON.stringify(event()));
  assert.equal(state(),"Current");
  // Existing alcohol-linked staff charges are never silently split into another Finance identity.
  assert.equal(eventWideBarAllowed([{status:"Confirmed",scope_slot:"shared",payload:JSON.stringify(payload)}]),false);
  assert.equal(eventWideBarAllowed([{status:"Confirmed",scope_slot:"bar-logistics",payload:JSON.stringify(payload)}]),true);
 }finally{db.close()}
});
test("Dinner cutoff and next-day clock handling, no guessing",()=>{
 assert.equal(dinnerCocktailTiming({dinnerStart:"21:00",eventFinish:"01:30"}).minutes,180);
 assert.equal(dinnerCocktailTiming({dinnerStart:"19:00",eventFinish:"22:30"}).minutes,150);
 assert.equal(dinnerCocktailTiming({dinnerStart:"23:00",eventFinish:"02:00"}).minutes,120);
 assert.equal(dinnerCocktailTiming({dinnerStart:"21:00"}).minutes,null);
 assert.equal(dinnerCocktailTiming({dinnerStart:"21:00",eventFinish:"20:00"}).minutes,null);
});
test("Bar UI uses one service selector and no separate hours input; shared team override",()=>{
 class Element{
  constructor(tag,doc){this.tagName=tag;this.ownerDocument=doc;this.children=[];this._value="";this.listeners={};this.attrs={};}
  append(n){n.parentElement=this;this.children.push(n);}
  set value(v){this._value=String(v??"");}get value(){return this._value;}
  addEventListener(name,fn){this.listeners[name]=fn;}
  reportValidity(){return true;}
  setAttribute(k,v){this.attrs[k]=v;}
 }
 const doc={createElement:tag=>new Element(tag,doc)},host=doc.createElement("div");
 const controls=mountEventBarLogisticsControls(host,scope),all=n=>[n,...n.children.flatMap(all)];
 const mode=all(host).find(n=>n.tagName==="select"&&n.attrs["aria-label"]==="Cocktail service");
 assert.deepEqual(mode.children.map(n=>n.textContent),["Choose service","No cocktails","Reception only","Dinner service (3 hours)"]);
 assert.equal(all(host).filter(n=>n.tagName==="input"&&/minutes|hours|start|end/i.test(n.parentElement.textContent)).length,0);
 const bars=all(host).filter(n=>n.tagName==="input"&&n.parentElement.textContent==="Bar staff override (blank = suggested)");
 assert.equal(bars.length,1);
 mode.value="dinner";const out=controls.read();assert.equal(out.cocktailMode,"dinner");assert.equal(out.sessions[1].minutes,180);assert.equal(out.sessions[1].cocktails,1);
 bars[0].value=3;assert.deepEqual(controls.read().sessions.map(s=>s.barStaff),[3,3]);
 mode.value="reception";assert.equal(controls.read().sessions[1].cocktails,0);
});


test("assigned Sales may change only the Bar selection before a quote; not the signed proposal or charges",async()=>{
 const {db,api,data,staff}=fixture();
 try{
  db.exec("CREATE TABLE weekly_planning_state(singleton INTEGER PRIMARY KEY,payload TEXT,revision INTEGER,updated_by TEXT,updated_at INTEGER); CREATE TABLE ops_drinks_commercial(event_id TEXT,status TEXT); CREATE TABLE ops_event_sheet(event_id TEXT,status TEXT,planner_approved_at INTEGER,client_approved_at INTEGER); CREATE TABLE ops_operations_audit(id,event_id,record_type,record_id,action,payload,actor_id)");
  const doc=JSON.stringify({...data,planningIds:["evt"],signature:{revision:1}});
  db.prepare("INSERT INTO sales_cases(id,owner,rev,stage,data,updated,event_id) VALUES('case','rep',1,'Confirmed',?,'now','evt')").run(doc);
  db.prepare("INSERT INTO weekly_planning_state VALUES(1,?,1,'old',0)").run(JSON.stringify({events:[{id:"evt",sessions,calc}]}));
  const request={action:"barServiceMode",id:"case",rev:1,eventId:"evt",planningRevision:1,mode:"dinner"};
  const outsider={...staff,session:{id:"other",role:"Standard user"},profileFor:async()=>({display_name:"Another Sales",email:"a@example.test"})};
  assert.ok((await api(request,outsider)).error);
  assert.ok((await api({...request,eventId:"wrong"})).error);
  const result=await api(request);assert.ok(result.ok,JSON.stringify(result));
  assert.equal(JSON.parse(db.prepare("SELECT payload FROM weekly_planning_state").get().payload).events[0].barCocktailMode,"dinner");
  assert.equal(db.prepare("SELECT data FROM sales_cases").get().data,doc);
  assert.equal(db.prepare("SELECT COUNT(*) n FROM ops_operations_audit").get().n,1);
  db.exec("INSERT INTO ops_drinks_commercial VALUES('evt','Provisional')");
  assert.ok((await api({...request,planningRevision:2,mode:"reception"})).error);
  assert.equal(JSON.parse(db.prepare("SELECT payload FROM weekly_planning_state").get().payload).events[0].barCocktailMode,"dinner");
 }finally{db.close()}
});
