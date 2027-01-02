import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {DatabaseSync} from "node:sqlite";
import {sha256Hex} from "../auth.mjs";
import worker from "../worker.mjs";
import "../public/planning-import.mjs";
const ROOT="admin-test",DIRECTOR="director-test",PLANNER="planner-test",BART="bar-test";
const now=()=>Math.floor(Date.now()/1000), host="https://ragasaan.example";
const templates={
 venue:[["id","name","hall_name","address","hire_type","ice","tables"],[1,"Test venue","Main Hall","Venue address","Dry Hire","no","yes"]],
 contacts:[["id","name","phone","email"],[2,"Test planner","07123456789","private@example.org"]],
 vendor_data:[["id","vendor_name","category"],[1,"Test Drinks","Drinks"],[2,"Test Ice","Ice"]],
 ingredients:[["id","item","category","Bottle Size","unit","Source","Yield","case size","unit_price","price_basis"],
  [54,"Hildon 1 L","Water",1000,"ml","Supplier",1000,12,12,"Pack"],[705,"Grey Goose","Vodka",700,"ml","Supplier",700,1,30,"Single"]],
 recipe:[["category","ID No:","54"],["category","Names","Hildon Water 1L"]],
 po_rules:[["rule_id","meal","group","package","ingredient_id","formula","enabled","quantity_basis"],["B-W","Breakfast","Water","Any","54","TBL*2","TRUE","Individual"]],
 po_settings:[["Setting","Value"],["Tables_Per_Guests",12],["Default_VAT_Percent",20]],
 po_alcohol_matrix:[["code","category","service","bottles_per_guide_unit","guide_unit","100","200"]],
 po_supplier_prices:[["Source","ingredient_id","net_price","price_basis"]]
};
async function fixture(){
 const sql=new DatabaseSync(":memory:");
 sql.exec("PRAGMA foreign_keys=ON");
 for(const name of fs.readdirSync(new URL("../migrations/",import.meta.url)).sort())if(name.endsWith(".sql")){
  const s=fs.readFileSync(new URL("../migrations/"+name,import.meta.url),"utf8");sql.exec(s);
  if(name==="0009_weekly_planning.sql")sql.exec(s);
 }
 const DB={
  prepare(query){
   const stmt=sql.prepare(query);
   const make=args=>({bind(...values){return make(values);},first:async()=>stmt.get(...args)||null,all:async()=>({results:stmt.all(...args)}),run:async()=>({meta:{changes:Number(stmt.run(...args).changes)}})});
   return make([]);
  },
  async batch(stmts){sql.exec("BEGIN");try{const out=[];for(const stmt of stmts)out.push(await stmt.run());sql.exec("COMMIT");return out;}catch(e){sql.exec("ROLLBACK");throw e;}}
 };
 for(const [id,role] of [[ROOT,"Admin"],[DIRECTOR,"Standard user"],[PLANNER,"Standard user"],[BART,"Bartenders"]]){
  sql.prepare("INSERT INTO auth_users VALUES (?,?,?,?,?,?)").run(id,id,"not used by session fixture",role,0,now());
  sql.prepare("INSERT INTO auth_sessions VALUES (?,?,?,?,?)").run(await sha256Hex(id+"-token-"+("T".repeat(43))),id,id+"-csrf-"+("C".repeat(43)),now()+3600,now());
 }
 for(const [key,row] of Object.entries(templates))sql.prepare("INSERT INTO po_master_snapshots (dataset,payload,row_count,imported_at) VALUES (?,?,?,CURRENT_TIMESTAMP)").run(key,JSON.stringify(row),row.length-1);
 const request=(path,id,data,method=data?"POST":"GET",csrf=true)=>worker.fetch(new Request(host+path,{
  method,headers:{Origin:host,...(id?{Cookie:"ragasaan_session="+id+"-token-"+("T".repeat(43)),...(csrf?{"X-CSRF-Token":id+"-csrf-"+("C".repeat(43))}:{})}:{}),...(data?{"Content-Type":"application/json"}:{})},...(data?{body:JSON.stringify(data)}:{})
 }),{DB});
 return {sql,request,DB};
}
const planners=(request)=>Promise.all([[DIRECTOR,"GM"],[PLANNER,"Planner"]].map(([userId,role])=>request("/api/planning/access",ROOT,{userId,role})));
const load=async(request,id=ROOT)=>(await request("/api/planning",id)).json();
const event=(state)=>({
 id:"event-example",planId:state.plans[0].id,date:state.plans[0].start,venueId:"1",plannerId:"2",dayContactId:"2",dayName:"Test planner",dayPhone:"07123456789",
 title:"Test Event",sessions:[{name:"Breakfast",pax:120,hall:"Main Hall"}],
 drinkPackages:{"Breakfast + Lunch":{base:"Soft Drink Package",alcohol:true}},
 extras:[{itemId:"unit-ramekins",qty:16,hall:"Main Hall"}],
 staffing:{status:"Planned"},
});
const save=async(request,doc,id=ROOT,staffingDirectoryEdit=false)=>request("/api/planning",id,{revision:doc.revision,state:{...doc.state,suppliers:doc.state.supplierProfiles},...(staffingDirectoryEdit?{staffingDirectoryEdit:true}:{})});
test("Venue master classifies legacy profiles at read time, flags shared IDs, and preserves explicit overrides",async()=>{
 const {sql,request}=await fixture();
 try{
  const rows=[...templates.venue,[2,"Legacy Premium","Premium"],[3,"Legacy Elite","Elite"],[4,"Named Hall","Elite Suite"],[32,"Shared Premium","Premium"],[32,"Shared Elite","Elite"]];
  sql.prepare("UPDATE po_master_snapshots SET payload=?,row_count=? WHERE dataset='venue'").run(JSON.stringify(rows),rows.length-1);
  const original=sql.prepare("SELECT payload FROM po_master_snapshots WHERE dataset='venue'").get().payload;
  const before=sql.prepare("SELECT revision,payload FROM weekly_planning_state WHERE singleton=1").get();
  const response=await request("/api/planning/venue-profiles",ROOT);assert.equal(response.status,200);
  const profile=await response.json(),planning=await load(request);
  for(const venues of [profile.venues,planning.state.venues]){
   const get=name=>venues.find(v=>v.name===name);
   assert.equal(get("Legacy Premium").band,"Regular");assert.deepEqual(get("Legacy Premium").halls,[]);
   assert.equal(get("Legacy Elite").band,"Premium");assert.deepEqual(get("Legacy Elite").halls,[]);
   assert.deepEqual(get("Named Hall").halls,["Elite Suite"]);assert.equal(get("Named Hall").band,"");
   assert.deepEqual(get("Test venue").halls,["Main Hall"]);
   for(const name of ["Shared Premium","Shared Elite"]){assert.equal(get(name).venueIdentityConflict,true);assert.equal(get(name).band,"");assert.deepEqual(get(name).halls,[]);}
  }
  assert.deepEqual(sql.prepare("SELECT revision,payload FROM weekly_planning_state WHERE singleton=1").get(),before,"Reads must not write a planning profile");
  const edit=await request("/api/planning/venue-profiles",ROOT,{action:"edit",venueId:"2",revision:profile.revision,profile:{hire:"Only Linen",band:"Premium",halls:["Real Hall"],facilities:{}}});
  assert.equal(edit.status,200,JSON.stringify(await edit.clone().json()));
  const updated=(await edit.json()).venues.find(v=>v.id==="2");assert.equal(updated.band,"Premium");assert.deepEqual(updated.halls,["Real Hall"]);
  assert.equal(sql.prepare("SELECT payload FROM po_master_snapshots WHERE dataset='venue'").get().payload,original,"No raw venue master rewrite");
 }finally{sql.close();}
});
test("Products combine named availability and warehouse aliases without changing PO or stock mappings",async()=>{
 const {sql,request}=await fixture();
 try{
  const path="/api/admin/studio/master/ingredients",match="/api/planning/warehouse-catalog";
  const loadProducts=async()=>await (await request(path+"?locations=1",ROOT)).json();
  const init=await load(request);init.state.stock[init.state.plans[0].id]={"stock-54-case-12":4};
  assert.equal((await save(request,init)).status,200);
  let doc=await loadProducts();
  assert.deepEqual(doc.productAvailability.columns.slice(0,3).map(c=>c.name),["Warehouse","Warehouse-ALC","Test Drinks"]);
  assert.equal(doc.productAvailability.availability["54"].needsSupplier,true);
  assert.equal((await request(path+"?locations=1",PLANNER)).status,403);
  assert.equal((await request(path,ROOT,{index:1,changes:{available_locations:'["vendor:919"]'},expectedRevision:doc.revision},"PATCH")).status,422);
  const value='["warehouse-alc","vendor:1"]';
  const saved=await request(path,ROOT,{index:1,changes:{available_locations:value},expectedRevision:doc.revision},"PATCH");
  assert.equal(saved.status,200);
  doc=await loadProducts();
  assert.deepEqual(doc.productAvailability.availability["54"].selected,["vendor:1","warehouse-alc"]);
  assert.equal(doc.rows[0][doc.headers.indexOf("Source")],"Supplier");
  const input={reference:"thali",productId:"54",expectedRevision:doc.productAvailability.planningRevision};
  assert.equal((await request(match,PLANNER,input,"PATCH")).status,403);
  assert.equal((await request(match,ROOT,{...input,productId:"9999"},"PATCH")).status,422);
  assert.equal((await request(match,ROOT,input,"PATCH")).status,200);
  assert.equal((await request(match,ROOT,input,"PATCH")).status,409);
  doc=await loadProducts();
  assert.equal(doc.productAvailability.references["54"][0].item,"Thali");
  assert.deepEqual(doc.productAvailability.availability["54"].selected,["vendor:1","warehouse-alc"]);
  assert.deepEqual((await load(request)).state.stock,init.state.stock);
  assert.equal(doc.rows.length,2,"Matching never adds duplicate products");
 }finally{sql.close();}
});
test("Planning is private, permissions apply on the server, and Director cannot change stock or POs",async()=>{
 const {sql,request}=await fixture();
 try{
  assert.equal((await request("/planning.html")).status,200);
  assert.equal((await request("/api/planning")).status,401);
  assert.equal((await request("/api/planning",BART)).status,403);
  assert.equal((await request("/api/planning/access",ROOT,{userId:DIRECTOR,role:"GM"},"POST",false)).status,403);
  for(const response of await planners(request))assert.equal(response.status,200);
  assert.equal((await (await request("/api/auth/me",DIRECTOR)).json()).planningOnly,true);
  assert.equal((await request("/api/po/orders",DIRECTOR)).status,403);
  const a=await load(request);a.state.events.push(event(a.state));a.state.stock[a.state.plans[0].id]={"unit-ramekins":10};
  const first=await save(request,a);assert.equal(first.status,200);assert.equal((await save(request,a)).status,409);
  const p=await load(request,PLANNER);assert.equal(p.role,"Planner");assert.equal((await save(request,p,PLANNER)).status,403);
  assert.equal((await request("/api/planning/event/event-example",PLANNER)).status,403);
  const d=await load(request,DIRECTOR);assert.equal(d.role,"GM");assert.deepEqual(d.state.stock,{});
  assert.equal(d.state.events[0].extras.length,0);
  d.state.events[0].sessions[0].pax=150;d.state.events[0].title="Updated by Director";
  d.state.events[0].drinkPackages["Breakfast + Lunch"].alcohol=false;d.state.events[0].dispatch="Printed";
  d.state.stock[a.state.plans[0].id]={"unit-ramekins":0};
  assert.equal((await save(request,d,DIRECTOR)).status,200);
  const revised=await load(request);assert.equal(revised.state.events[0].sessions[0].pax,150);
  assert.equal(revised.state.events[0].drinkPackages["Breakfast + Lunch"].alcohol,true);
  assert.equal(revised.state.events[0].extras[0].qty,16);
  assert.equal(revised.state.events[0].dispatch,"To prepare");assert.equal(revised.state.stock[a.state.plans[0].id]["unit-ramekins"],10);
 }finally{sql.close();}
});
test("Build PO directly creates and links a Planning event using the existing venue master",async()=>{
 const {sql,request}=await fixture();
 try{
  const input={eventName:"Direct Build PO event",eventNumber:"EV-441",eventDate:"2026-11-21",venue:"Test venue",
   contactOnDayId:"2",contactOnDayName:"Test planner",contactOnDayPhone:"07123456789",deliveryAddress:"Venue address",
   guests:{Breakfast:120,Lunch:0,Dinner:0},tables:{Breakfast:10},halls:{Default:"Main Hall",Breakfast:"Main Hall"},
   mealPackages:{Breakfast:"Full",Lunch:"None",Dinner:"None"},guestsPerTable:12,drinks:[],alcohol:[],alcoholPackage:false,
   softPackage:"Regular",mixerPackage:"Regular",smallWater:false,sourceOverrides:{"54":"Unit"}};
  const response=await request("/api/po/orders",ROOT,input);
  assert.equal(response.status,201,JSON.stringify(await response.clone().json()));
  const saved=await response.json();assert.equal(saved.planningSync.status,"created");
  assert.equal(saved.planningSync.matchMethod,"new-event");
  const doc=await (await request("/api/po/orders/"+saved.order.id,ROOT)).json();
  assert.equal(doc.plan.planningEventId,saved.planningSync.eventId);
  const planning=await load(request);
  const event=planning.state.events.find(e=>e.id===saved.planningSync.eventId);
  assert.ok(event);assert.equal(event.no,"EV-441");assert.equal(event.title,"Direct Build PO event");
  assert.deepEqual(event.sessions.map(s=>[s.name,s.pax,s.hall]),[["Breakfast",120,"Main Hall"]]);
  const linked=await (await request("/api/planning/event/"+event.id,ROOT)).json();
  assert.equal(linked.order.id,saved.order.id);assert.equal(linked.order.stale,false);
 }finally{sql.close();}
});
test("Build PO auto-links a unique venue/date/session match and updates Planning pax",async()=>{
 const {sql,request}=await fixture();
 try{
  const doc=await load(request);const existing=event(doc.state);existing.date="2026-11-21";existing.sessions[0].hall="Main Hall";doc.state.events.push(existing);
  assert.equal((await save(request,doc)).status,200);
  const input={eventName:"Direct PO update",eventDate:"2026-11-21",venue:"Test venue",contactOnDayId:"2",deliveryAddress:"Venue address",
   guests:{Breakfast:120,Lunch:0,Dinner:0},tables:{Breakfast:10},halls:{Default:"Main Hall",Breakfast:"Main Hall"},
   mealPackages:{Breakfast:"Full",Lunch:"None",Dinner:"None"},guestsPerTable:12,drinks:[],alcohol:[],alcoholPackage:false,
   softPackage:"Regular",mixerPackage:"Regular",smallWater:false,sourceOverrides:{"54":"Unit"}};
  const response=await request("/api/po/orders",ROOT,input);assert.equal(response.status,201);
  const saved=await response.json();assert.equal(saved.planningSync.status,"linked");assert.equal(saved.planningSync.matchMethod,"session-pax-hall");
  const state=await load(request);assert.equal(state.state.events.length,1);
  assert.equal(state.state.events[0].sessions[0].pax,120);assert.equal(state.state.events[0].po.id,saved.order.id);
 }finally{sql.close();}
});
test("Revised directly-created PO updates its linked Planning session immediately",async()=>{
 const {sql,request}=await fixture();
 try{
  const input={eventName:"Direct Build PO event",eventNumber:"EV-442",eventDate:"2026-11-21",venue:"Test venue",
   contactOnDayId:"2",contactOnDayName:"Test planner",contactOnDayPhone:"07123456789",deliveryAddress:"Venue address",
   guests:{Breakfast:120,Lunch:0,Dinner:0},tables:{Breakfast:10},halls:{Default:"Main Hall",Breakfast:"Main Hall"},
   mealPackages:{Breakfast:"Full",Lunch:"None",Dinner:"None"},guestsPerTable:12,drinks:[],alcohol:[],alcoholPackage:false,
   softPackage:"Regular",mixerPackage:"Regular",smallWater:false,sourceOverrides:{"54":"Unit"}};
  const created=await (await request("/api/po/orders",ROOT,input)).json();
  assert.equal(created.planningSync.status,"created");
  const revisionInput={...input,guests:{Breakfast:150,Lunch:0,Dinner:0},tables:{Breakfast:12},planningEventId:created.planningSync.eventId,planningInputStamp:created.planningSync.stamp,expectedRevision:1};
  const revised=await request("/api/po/orders/"+created.order.id,ROOT,revisionInput,"PATCH");
  assert.equal(revised.status,200,JSON.stringify(revised.status===200?{}:await revised.clone().json()));
  const result=await revised.json();assert.equal(result.order.revision,2);assert.equal(result.planningSync.status,"linked");
  const event=await (await request("/api/planning/event/"+created.planningSync.eventId,ROOT)).json();
  assert.equal(event.event.sessions[0].pax,150);assert.equal(event.order.revision,2);
 }finally{sql.close();}
});
test("Direct PO revision updates the linked Planning session and status",async()=>{
 const {sql,request}=await fixture();
 try{
  const input={eventName:"Direct Build PO event",eventNumber:"EV-442",eventDate:"2026-11-21",venue:"Test venue",
   contactOnDayId:"2",contactOnDayName:"Test planner",contactOnDayPhone:"07123456789",deliveryAddress:"Venue address",
   guests:{Breakfast:120,Lunch:0,Dinner:0},tables:{Breakfast:10},halls:{Default:"Main Hall",Breakfast:"Main Hall"},
   mealPackages:{Breakfast:"Full",Lunch:"None",Dinner:"None"},guestsPerTable:12,drinks:[],alcohol:[],alcoholPackage:false,
   softPackage:"Regular",mixerPackage:"Regular",smallWater:false,sourceOverrides:{"54":"Unit"}};
  const created=await (await request("/api/po/orders",ROOT,input)).json();
  const revisionInput={...input,guests:{Breakfast:150,Lunch:0,Dinner:0},tables:{Breakfast:12},planningEventId:created.planningSync.eventId,planningInputStamp:created.planningSync.stamp,expectedRevision:1};
  const revised=await request("/api/po/orders/"+created.order.id,ROOT,revisionInput,"PATCH");
  assert.equal(revised.status,200,JSON.stringify(revised.status===200?{}:await revised.clone().json()));
  const result=await revised.json();assert.equal(result.order.revision,2);assert.equal(result.planningSync.status,"linked");
  const event=await (await request("/api/planning/event/"+created.planningSync.eventId,ROOT)).json();
  assert.equal(event.event.sessions[0].pax,150);assert.equal(event.order.revision,2);
 }finally{sql.close();}
});
test("Ambiguous direct PO matches require event selection before Planning link",async()=>{
 const {sql,request}=await fixture();
 try{
  const doc=await load(request),period=doc.state.plans[0];
  const a={...event(doc.state),id:"event-a",date:"2026-11-21",sessions:[{name:"Breakfast",pax:100,hall:"Main Hall"}]};
  const b={...event(doc.state),id:"event-b",date:"2026-11-21",sessions:[{name:"Breakfast",pax:200,hall:"Main Hall"}]};
  doc.state.events.push(a,b);assert.equal((await save(request,doc)).status,200);
  const input={eventName:"Direct PO",eventDate:"2026-11-21",venue:"Test venue",contactOnDayId:"2",deliveryAddress:"Venue address",
   guests:{Breakfast:150,Lunch:0,Dinner:0},tables:{Breakfast:12},halls:{Default:"Main Hall",Breakfast:"Main Hall"},
   mealPackages:{Breakfast:"Full",Lunch:"None",Dinner:"None"},guestsPerTable:12,drinks:[],alcohol:[],alcoholPackage:false,
   softPackage:"Regular",mixerPackage:"Regular",smallWater:false,sourceOverrides:{"54":"Unit"}};
  const response=await request("/api/po/orders",ROOT,input);assert.equal(response.status,201);
  const saved=await response.json();assert.equal(saved.planningSync.status,"review");assert.equal(saved.planningSync.candidates.length,2);
  let state=await load(request);assert.equal(state.state.events.length,2);assert.ok(state.state.events.every(e=>!e.po));
  const linked=await request("/api/po/orders/"+saved.order.id+"/planning-link",ROOT,{eventId:"event-a",expectedRevision:1});
  assert.equal(linked.status,200,JSON.stringify(linked.status===200?{}:await linked.clone().json()));
  const result=await linked.json();assert.equal(result.order.revision,2);assert.equal(result.planningSync.event.id,"event-a");
  state=await load(request);assert.equal(state.state.events.find(e=>e.id==="event-a").sessions[0].pax,150);
  assert.equal(state.state.events.find(e=>e.id==="event-a").po.id,saved.order.id);
 }finally{sql.close();}
});
test("A linked plan creates one real PO, preserves case and hall quantities, and invalidates confirmed dispatch on revision",async()=>{
 const {sql,request}=await fixture();
 try{
  let doc=await load(request);doc.state.events.push(event(doc.state));
  assert.equal((await save(request,doc)).status,200);
  let link=await (await request("/api/planning/event/event-example",ROOT)).json();
  assert.equal(link.venue.hire,"Dry Hire");assert.equal(link.venue.facilities.Ice.status,"Not provided");
  assert.equal(link.event.drinkPackages["Breakfast + Lunch"].alcohol,true);
  const input={eventName:"Test Event",eventDate:link.event.date,venue:link.venue.name,contactOnDayId:"2",planningEventId:link.event.id,planningInputStamp:link.stamp,
   mealPackages:{Breakfast:"Full",Lunch:"None",Dinner:"None"},guests:{Breakfast:120,Lunch:0,Dinner:0},tables:{Breakfast:10},halls:{Breakfast:"Main Hall"},
   sourceOverrides:{54:"Unit",705:"Unit"},alcoholPackage:true,alcohol:[{id:705,service:"Manual",override:8}]};
  const result=await request("/api/po/orders",ROOT,input);
  assert.equal(result.status,201,JSON.stringify(result.status===201?{}:await result.clone().json()));
  const saved=await result.json();assert.equal(saved.snapshot.order.find(x=>x.id==="54")?.quantity,2);
  assert.equal(saved.snapshot.order.find(x=>x.id==="705")?.quantity,8);
  assert.equal((await request("/api/po/orders",ROOT,input)).status,409);
  doc=await load(request);
  assert.equal(doc.state.events[0].po.id,saved.order.id);
  const lines=doc.state.events[0].po.lines;
  assert.deepEqual(lines.find(x=>x.item.id==="stock-54-case-12")?.halls,[{hall:"Main Hall",qty:2}]);
  const E=globalThis.WeeklyPlanning;
  // Saved warehouse-sourced Drinks drafts are visible in Blue Zone for review before dispatch approval.
  assert.equal(doc.state.events[0].po.status,"Draft");
  assert.equal(E.weeklyAllocation(doc.state,doc.state.plans[0],{readyOnly:true}).length,3);
  doc.state.events[0].readyRevision=saved.order.revision;doc.state.events[0].readyStamp=link.stamp;
  assert.equal((await save(request,doc)).status,200);
  doc=await load(request);
  assert.equal(doc.state.events[0].po.status,"Ready");
  assert.equal(E.weeklyAllocation(doc.state,doc.state.plans[0],{readyOnly:true}).length,3);
  doc.state.events[0].dispatch="Prepared";doc.state.events[0].printFingerprint=doc.state.events[0].dispatchFingerprint;
  assert.equal((await save(request,doc)).status,200);
  assert.equal((await load(request)).state.events[0].dispatch,"Prepared");
  assert.equal((await request("/api/po/orders/"+saved.order.id,ROOT,{...input,expectedRevision:1,quantityOverrides:{54:4}},"PATCH")).status,200);
  doc=await load(request);
  assert.equal(doc.state.events[0].po.status,"Draft");assert.equal(doc.state.events[0].dispatch,"Needs review");
  assert.equal(doc.state.events[0].po.lines.find(x=>x.item.id==="stock-54-case-12")?.qty,4);
  doc.state.events[0].sessions[0].pax=140;assert.equal((await save(request,doc)).status,200);
  assert.equal((await load(request)).state.events[0].po.status,"Needs review");
  link=await (await request("/api/planning/event/event-example",ROOT)).json();
  assert.equal(link.order.stale,true);
  assert.equal((await request("/api/po/orders/"+saved.order.id,ROOT,{...input,expectedRevision:2},"PATCH")).status,409);
  assert.equal((await request("/api/po/orders/"+saved.order.id,ROOT,{...input,planningInputStamp:link.stamp,expectedRevision:2,guests:{Breakfast:140}},"PATCH")).status,200);
  assert.equal((await load(request)).state.events[0].po.status,"Draft");
 }finally{sql.close();}
});
test("Venue profiles use existing D1 IDs and legacy warehouse references never create hard-coded products",async()=>{
 const {sql,request}=await fixture();
 try{
  let doc=await load(request);doc.state.venueProfiles["1"]={hire:"Only Linen",band:"Premium",halls:["Auditorium"],facilities:{Ice:{status:"Provided",amount:20}}};
  assert.equal((await save(request,doc)).status,200);
  const poOptions=await (await request("/api/po/options",ROOT)).json();
  assert.equal(poOptions.venues[0].hire,"Only Linen");
  assert.equal(poOptions.venues[0].facilities.Ice.amount,20);
  const preview=await (await request("/api/planning/warehouse-catalog",ROOT)).json();
  assert.deepEqual(preview.items,[],"Legacy warehouse references must not generate Products automatically");
  assert.ok(preview.catalog.some(x=>x.id==="54"&&x.name==="Hildon 1 L"));
  assert.equal((await request("/api/planning/warehouse-catalog",ROOT,{expectedRevision:100})).status,409);
  const applied=await (await request("/api/planning/warehouse-catalog",ROOT,{expectedRevision:preview.revision})).json();
  assert.equal(applied.added,0);
  const repeat=await (await request("/api/planning/warehouse-catalog",ROOT)).json();
  assert.deepEqual(repeat.items,[]);
  const current=JSON.parse(sql.prepare("SELECT payload FROM po_master_snapshots WHERE dataset='ingredients'").get().payload);
  assert.deepEqual(current,templates.ingredients,"The full Products master remains unchanged");
  assert.equal(sql.prepare("SELECT count(*) AS n FROM po_master_audit").get().n,0);
 }finally{sql.close();}
});

test("automatic cycles extend through an event Monday and start the next cycle on Tuesday",()=>{
 const E=globalThis.WeeklyPlanning;
 let i=0;const id=prefix=>prefix+(++i);
 const state={plans:[{id:"current",mode:"Auto",start:"2024-01-01",end:"2024-01-07"}],events:[]};
 assert.deepEqual(E.autoRange("2024-01-01"),{start:"2024-01-01",end:"2024-01-07"});
 assert.equal(E.datePlan(state,"2024-01-08",["2024-01-08"],id).id,"current");
 assert.equal(state.plans[0].end,"2024-01-08");
 assert.deepEqual(state.plans[1],{id:"plan-1",mode:"Auto",start:"2024-01-09",end:"2024-01-14"});
 const next=E.nextPeriod([],{id:"custom",start:"2024-01-01",end:"2024-01-09"},["2024-01-15"]);
 assert.equal(next.start,"2024-01-10");assert.equal(next.end,"2024-01-15");
 const fixed={plans:[{id:"current",mode:"Mon–Sun",fixed:true,start:"2024-01-01",end:"2024-01-07"}],events:[]};
 assert.notEqual(E.datePlan(fixed,"2024-01-08",["2024-01-08"],id).id,"current");
});
test("booking review can fill missing Excel session counts and groups only approved rows by date",()=>{
 const E=globalThis.WeeklyPlanning,M=globalThis.WeeklyMethod;
 let i=0;const uid=prefix=>prefix+ ++i;
 const state={plans:[{id:"current",mode:"Auto",start:"2024-01-01",end:"2024-01-07"}],events:[],venues:[{id:"v1",name:"Test venue"}],people:[]};
 const rows=M.importRows(state,{rows:[["Event Date","Venue","Client Name"],["08/01/2024","Test venue","A"],["15/01/2024","Test venue","B"],["TBC","Test venue","Skip"]]});
 assert.match(rows[0].notices.join(" "),/No session guest counts/);
 assert.equal(M.applyImport(state,[{...rows[0],action:"add"}],"auto",uid).created,1);
 const r=M.applyImport(state,[{...rows[0],action:"add",counts:{Dinner:50}},{...rows[1],action:"add",counts:{Lunch:75}},{...rows[2],action:"skip"}],"auto",uid);
 assert.equal(r.created,2);
 assert.equal(r.state.events[0].planId,"current");
 assert.equal(E.planForDate(r.state.plans,"2024-01-15").start,"2024-01-09");
 assert.equal(state.events.length,0,"preview does not mutate saved data");
});
test("stock breaks out event quantities without using warehouse stock for direct delivery",()=>{
 const E=globalThis.WeeklyPlanning;
 const wine={id:"wine-bottle",name:"Wine",category:"Alcohol",unit:"bottle",pack:1};
 const p={id:"period",mode:"Auto",start:"2024-01-01",end:"2024-01-07"};
 const a={...E.blankEvent("a",p.id,"2024-01-02"),po:{status:"Draft",lines:[{item:wine,qty:5,toUnit:false}]}};
 const b={...E.blankEvent("b",p.id,"2024-01-03"),po:{status:"Ready",lines:[{item:wine,qty:8,toUnit:true}]}};
 const [r]=E.weeklyAllocation({events:[a,b],stock:{period:{"wine-bottle":3}},customItems:[]},p);
 assert.deepEqual([r.required,r.stock,r.picked,r.topup,r.direct],[13,3,3,5,5]);
 assert.deepEqual(r.eventNeeds,{a:{qty:5,unit:0,direct:5},b:{qty:8,unit:8,direct:0}});
 assert.equal(r.by.a,undefined,"direct stock must not appear in Unit packing");
});
test("agency roles, legacy staffing counts, calculator inputs and dry hire defaults round-trip",async()=>{
 const {sql,request}=await fixture();
 try{
  const a=await load(request);
  a.state.teams.push({id:"agency-a",name:"Test staff agency",roles:["Floor waiter","Bartender","Flairtender","Event Manager"],managers:[]});
  a.state.events.push({...event(a.state),staffing:{teamId:"agency-a",status:"Planned",counts:{"Floor staff":4,"Floor manager":1,"Bartender":2}},
   calc:{tableService:false},waiterShifts:[{label:"Late shift",count:4,start:"20:00",end:"02:00",breakStart:"23:45",breakEnd:"00:15"}]});
  assert.equal((await save(request,a,ROOT,true)).status,200);
  const state=(await load(request)).state,e=state.events[0],E=globalThis.WeeklyPlanning;
  assert.equal(state.teams[0].name,"Test staff agency");
  assert.deepEqual(state.teams[0].roles,["Floor waiter","Bar staff","Flairtender","Event Manager"]);
  assert.equal(e.staffing.counts["Bar staff"],2);assert.equal(e.staffing.counts.Bartender,undefined);
  assert.equal(e.staffing.counts["Floor waiter"],4);assert.equal(e.staffing.counts["Event Manager"],1);
  assert.deepEqual(e.waiterShifts,[{label:"Late shift",count:4,start:"20:00",end:"02:00",breakMinutes:30}]);
  const calc=globalThis.WeeklyMethod.staffCalc(state,e);
  assert.equal(calc.actual,1320);assert.ok(calc.rows.every(x=>!/bar/i.test(x.name)));
  const profile=E.facilityProfile(state.venues[0],state.fields);
  const {isCCLGCoveredFacility}=await import("../public/cclg-engine.mjs");
  assert.ok(profile.facilities.filter(f=>isCCLGCoveredFacility(f.name)).every(f=>f.status==="Not provided"),"Dry Hire excludes CCLG, service equipment and furniture; Ice remains independent.");
 }finally{sql.close();}
});
test("garnishes cannot be assigned to an external supplier",async()=>{
 const {sourceOf,finalOrders}=await import("../po-engine.mjs");
 const item={item:"Mint garnish",category:"Garnishes",Source:"Supplier",unit:"Each","Case Size":12};
 assert.equal(sourceOf(item,"Majestics"),"Unit");
 assert.equal(finalOrders([],{"50":6},{},{"50":item},{},{"50":"Supplier"})[0].source,"Unit");
});

test("planning routing saves a new PO revision and preserves packs, hall totals, previews and Builder editing",async()=>{
 const {sql,request}=await fixture();
 try{
  const a=await load(request);a.state.events.push(event(a.state));
  assert.equal((await save(request,a)).status,200);
  const planning=await (await request("/api/planning/event/event-example",ROOT)).json();
  const input={eventName:"Test Event",eventDate:planning.event.date,venue:planning.venue.name,contactOnDayId:"2",planningEventId:planning.event.id,planningInputStamp:planning.stamp,
   mealPackages:{Breakfast:"Full",Lunch:"None",Dinner:"None"},guests:{Breakfast:120},tables:{Breakfast:10},halls:{Breakfast:"Main Hall"},sourceOverrides:{54:"Supplier"}};
  const created=await request("/api/po/orders",ROOT,input);assert.equal(created.status,201);
  const {order}=await created.json(),path="/api/po/orders/"+order.id,route=path+"/routing";
  const data={eventId:planning.event.id,expectedRevision:1,changes:{"54":{warehouseQty:1,directSource:"Supplier"}}};
  assert.equal((await request(route,PLANNER,data)).status,403);
  assert.equal((await request(route,ROOT,{...data,changes:{"54":{warehouseQty:99,directSource:"Supplier"}}})).status,422);
  assert.equal((await request(route,ROOT,{...data,eventId:"not-linked"})).status,409);
  const moved=await request(route,ROOT,data);
  assert.equal(moved.status,200,JSON.stringify(moved.status===200?{}:await moved.clone().json()));
  const saved=await moved.json();assert.equal(saved.order.revision,2);
  assert.deepEqual(saved.snapshot.order.map(x=>[x.id,x.source,x.quantity,x.packFactor,x.orderHallQuantities]),[
   ["54","Supplier",1,12,[{hall:"Main Hall",quantity:1}]],["54","Unit",1,12,[{hall:"Main Hall",quantity:1}]]
  ]);
  assert.equal((await request(route,ROOT,data)).status,409);
  const state=(await load(request)).state,po=state.events[0].po;
  assert.equal(po.lines.length,2);
  assert.deepEqual(po.lines.map(x=>x.warehouseItem.id),["stock-54-case-12","stock-54-case-12"]);
  for(const target of ["Supplier","Unit"]){
   const preview=await (await request(path+"/preview?source="+target,ROOT)).json();
   assert.equal(preview.items[0].quantity,1);
  }
  const builder=await (await request(path,ROOT)).json();
  assert.equal(builder.plan.sourceAllocation["54"].warehouseQty,1);
  assert.equal((await request(path,ROOT,{...builder.plan,expectedRevision:2,deliveryTime:"12:30"},"PATCH")).status,200);
  assert.equal((await (await request(path,ROOT)).json()).snapshot.order.length,2);
  const revs=await (await request(path+"/revisions",ROOT)).json();
  assert.deepEqual(revs.revisions.map(x=>x.revision),[3,2,1]);
 }finally{sql.close();}
});

test("warehouse matching reserves other events' stock, offers category alternatives and skips garnish shortages",()=>{
 const E=globalThis.WeeklyPlanning,p={id:"week",mode:"Auto",start:"2026-11-16",end:"2026-11-22"};
 const item=(id,name,category)=>({id,name,category,unit:"case",pack:12});
 const water=item("water","Water","Water"),syrup=item("syrup","Syrup","Syrups and purées"),mint=item("mint","Mint","Garnishes");
 const line=(item,id,qty,toUnit)=>({item,warehouseItem:item,productId:id,qty,toUnit,source:toUnit?"Unit":"Supplier",factor:12});
 const event=(id,lines)=>({...E.blankEvent(id,p.id,"2026-11-18"),po:{status:"Draft",lines}});
 const a=event("reserved",[line(water,"12",5,true),line(mint,"14",3,true)]);
 const b=event("candidate",[line(water,"12",3,false),line(syrup,"13",2,false)]);
 const state={events:[a,b],customItems:[],stock:{week:{water:6,syrup:2,mint:0}}};
 const matches=E.stockMatch(state,p),waterMatch=matches.find(x=>x.event.id==="candidate"&&x.scope==="Drinks · water");
 assert.deepEqual(waterMatch.changes,{"12":1});
 assert.equal(matches[0].scope,"Purées & syrups");assert.equal(matches[0].score,1);
 assert.equal(E.shortageRows(E.weeklyAllocation(state,p)).length,0);
 const mixed={totalBase:30,packs:{Unit:{factor:6},Supplier:{factor:12}},halls:new Map()};
 assert.equal(E.canRoute(mixed,1,"Supplier"),true);
 assert.equal(E.canRoute(mixed,2,"Supplier"),false);
});

test("Grid defaults, calculation matrix, agency managers and warehouse references persist without creating a duplicate SKU",async()=>{
 const {sql,request}=await fixture();
 try{
  const a=await load(request);
  a.state.gridDefaults={width:"Fit",spacing:"Compact"};
  a.state.staffMatrix={...a.state.staffMatrix,breakfastGuests:25};
  a.state.teams.push({id:"agency-1",name:"Agency",roles:["Floor waiter","Event Manager"],managers:["manager-1"]});
  a.state.staffRecords.push({id:"manager-1",name:"Example Lead",role:"Event Manager",agencyId:"agency-1",singleShiftRate:115,doubleShiftRate:200});
  a.state.warehouseMatches={coke1500ml:"54"};
  assert.equal((await save(request,a,ROOT,true)).status,200);
  const loaded=(await load(request)).state;
  assert.deepEqual(loaded.gridDefaults,{width:"Fit",spacing:"Compact"});
  assert.equal(loaded.staffMatrix.breakfastGuests,25);
  assert.deepEqual(loaded.managers[0],{id:"manager-1",name:"Example Lead",agency:"",agencyId:"agency-1",singleShiftRate:115,doubleShiftRate:200});
  const catalog=await (await request("/api/planning/warehouse-catalog",ROOT)).json();
  assert.equal(catalog.references.find(x=>x.key==="coke1500ml").matchedId,"54");
  assert.ok(!catalog.items.some(x=>x.name==="Coke 1.5 L"));
  const M=globalThis.WeeklyMethod;
  assert.throws(()=>M.actualShift({count:2,start:"19:00",end:"22:00",breakStart:"22:00",breakEnd:"22:15"}),/within the shift/);
 }finally{sql.close();}
});

test("Break duration is counted per floor waiter and accepts legacy and overnight shifts",()=>{
 const {actualShift}=globalThis.WeeklyMethod,shift={count:4,start:"20:00",end:"02:00"};
 assert.deepEqual(actualShift({...shift,breakMinutes:30}),{clockMinutes:360,breakMinutes:30,minutes:1320});
 assert.equal(actualShift({...shift,breakStart:"23:45",breakEnd:"00:15"}).minutes,1320);
 assert.equal(actualShift({...shift,breakMinutes:0}).minutes,1440);
 assert.equal(actualShift(shift).minutes,1440);
 assert.throws(()=>actualShift({...shift,breakMinutes:361}),/longer than the shift/);
 for(const invalid of [-10,2.5,"30"])assert.throws(()=>actualShift({...shift,breakMinutes:invalid}),/whole minutes/);
});

test("Booking review matches the optional details sheet without overriding mismatches",()=>{
 const {WeeklyPlanning:E,WeeklyMethod:M}=globalThis;
 const state={plans:[{id:"this-week",start:"2026-11-16",end:"2026-11-22",mode:"Mon–Sun"}],events:[],
  venues:[{id:"v1",name:"Test Venue"}],people:[{id:"p1",name:"Alice Planner",phone:"07700000000"},{id:"p2",name:"Betty Planner"}],
  suppliers:[{name:"Local Drinks",types:["DRINKS"]},{name:"Ice At Noon",type:"ICE"}]};
 const rows=M.importRows(state,{rows:[["Event Date","Venue","Booking Reference","Dinner Guests","Planner"],
  ["21/11/2026","Test Venue","REF-30",120,"Alice Planner"]]});
 const header=["Booking Reference","Planner","Arrival Time","Drinks Supplier","Drinks Package","Ice Supplier"];
 const details=M.supplementalRows({rows:[header,["REF-30","Betty Planner","7:15 PM","Local Drinks","Table Drink Package","Ice At Noon"]]});
 const verified=M.reconcileImport(state,rows,details)[0];
 assert.equal(verified.plannerId,"p1");
 assert.match(verified.notices.join(" "),/Co-Ordinator mismatch/);
 assert.equal(verified.arrivalTime,undefined);
 assert.equal(verified.drinkSupplier,"Local Drinks");
 let count=0;const id=prefix=>prefix+(++count);
 const applied=M.applyImport(state,[{...verified,action:"add",plannerId:"p2"}],"this-week",id).state.events[0];
 assert.equal(applied.plannerId,"p2");
 assert.equal(applied.drinkPackages.Dinner.base,"Table Drink Package");
 assert.equal(applied.bookings.Ice.supplier,"Ice At Noon");
 assert.deepEqual(E.deliveryBeforeArrival("2026-11-21","00:15"),{date:"2026-11-20",time:"23:45"});
 assert.equal(E.deliveryBeforeArrival(applied.date,applied.arrivalTime),null);
 assert.equal(E.deliveryBeforeArrival("2026-11-21","24:00"),null);
 const ambiguous=M.reconcileImport(state,rows,[details[0],details[0]])[0];
 assert.match(ambiguous.notices.join(" "),/More than one matching row/);
 assert.equal(ambiguous.drinkSupplier,undefined);
});

const sheetTables=(venue,date)=>[
 [["VENUE:\n"+venue+"\nADDRESS: local"],["DATE OF EVENT: "+date]],
 [["TIME","ACTIVITY","LOCATION"],["09:00 AM","GUEST ARRIVAL"],
  ["09:00 AM - 09:30 AM","Tea and coffee only\nNo breakfast x 100 heads"],
  ["12:45 PM - 1:45 PM\n2:00 PM - 2:30 PM","LUNCH BUFFET X 220 HEADS\nFAMILY LUNCH - 12 HEADS","Main Hall"],
  ["2:30 PM","CARRIAGES"],["6:00 PM","EVENING RECEPTION X 200 HEADS"],
  ["8:00 PM","SPEECHES","BAR CLOSE"],["8:30 PM - 9:30 PM","MAIN COURSE SERVED TO TABLE"],
  ["9:45 PM","DESSERT PRE-PLATED SERVED"],["11:15 PM","LAST ORDERS AT BAR"],
  ["11:45 PM","BAR CLOSED"],["00:00 AM","CARRIAGES"]],
 [["BAR","BAR STAFF BY X 2"]],
 [["STAFFING REQUEST"],["","START TIME","FINISH TIME","BREAK"],["TEAM A (NUMBER OF STAFF)"],["TEAM B: 4","18:00","01:00","30 minutes"]]
];
test("Word event sheet extraction keeps sessions, closes and shared Floor Staff shifts distinct",()=>{
 const W=globalThis.WeeklyImport,sheet=W.extractEventSheet(sheetTables("Test venue","FRIDAY 16TH OCTOBER 2026"));
 assert.equal(sheet.date,"2026-10-16");
 assert.equal(sheet.venue,"Test venue");
 assert.deepEqual(sheet.sessions,{Lunch:{pax:220,hall:"Main Hall"},Reception:{pax:200,hall:""}});
 assert.deepEqual(sheet.times,{arrivalTime:"09:00",lunchStart:"12:45",lunchEnd:"13:45",eventFinish:"00:00",
   receptionStart:"18:00",dinnerStart:"20:30",barLastOrders:"23:15",barClose:"23:45"});
 assert.deepEqual(sheet.service,{lunchBuffet:true,tableService:true});
 assert.equal(sheet.barCount,2);
 assert.deepEqual(sheet.shifts,[{label:"Floor Staff",count:4,start:"18:00",end:"01:00",breakMinutes:30}]);
});
test("Word venue-details layout matches a saved venue alias and preserves an unconfirmed dinner range",()=>{
  const W=globalThis.WeeklyImport;
  const sheet=W.extractEventSheet([
    [["VENUE DETAILS\nSOFITEL LONDON HEATHROW\nAIRPORT ADDRESS"],["Extra details"]],
    [["DATE OF EVENT: 5TH NOVEMBER 2026"],[""],[""]],
    [["HEADS:\nDINNER: 630-700"]],
    [["TIME","ACTIVITY","OWNERSHIP"],["06:00 PM","GUEST ARRIVAL","Ops"],
      ["08:00 PM","DINNER RECEPTION","Ragasaan"],["10:30 PM","MAIN COURSE FOLLOWED BY DESSERT"],
      ["01:00 AM","CARRIAGES"]],
    [["BAR","BAR SET-UP\nDRINKS RECEPTION TIME NUMBER OF HEADS\nDRINKS RECEPTION TIME 06:00 PM\n440 NUMBER OF HEADS"]],
    [["MIS-EN-PLACE LIST\nDINNER-700"],["750"]]
  ]);
  assert.equal(sheet.date,"2026-11-05");
  assert.equal(sheet.venue,"SOFITEL LONDON HEATHROW");
  assert.deepEqual(sheet.sessions,{Dinner:{range:[630,700],hall:""},Reception:{pax:440,hall:""}});
  assert.deepEqual(sheet.times,{receptionStart:"18:00",arrivalTime:"18:00",dinnerStart:"22:30",eventFinish:"01:00"});
  assert.equal(sheet.barCount,null);

  const e={id:"right",date:sheet.date,venueId:"venue",no:"EV-123",sessions:[{name:"Dinner",pax:650,hall:"Ballroom"}],
    calc:{},staffing:{counts:{}}};
  const state={venues:[{id:"venue",name:"Sofitel Terminal 5"},{id:"alias",name:"Sofitel London Heathrow"},
    {id:"near",name:"Other Heathrow Terminal 5 Hotel"}],
    events:[e,{...e,id:"other-date",date:"2026-11-06"},{...e,id:"nearby",venueId:"near"}]};
  assert.deepEqual(W.eventSheetMatches(state,sheet).map(x=>x.id),["right"]);
  state.events.push({...e,id:"also",venueId:"alias",no:"EV-456"});
  assert.deepEqual(W.eventSheetMatches(state,sheet).map(x=>x.id),["right","also"]);
  assert.deepEqual(W.eventSheetMatches(state,{...sheet,reference:"EV-123"}).map(x=>x.id),["right"]);

  const proposal=W.eventSheetFields(e,sheet).find(x=>x.id==="DinnerPax");
  assert.equal(proposal.value,"");
  assert.equal(proposal.current,650);
  assert.equal(proposal.review,true);
  assert.match(proposal.label,/630–700/);
  assert.equal(W.mergeEventSheet(e,sheet,{arrivalTime:"18:00"}).event.sessions[0].pax,650);
  assert.equal(W.mergeEventSheet(e,sheet,{DinnerPax:"675"}).event.sessions[0].pax,675);
});
test("Word event sheet accepts a minimal dated venue header and explains only the missing field",()=>{
  const W=globalThis.WeeklyImport;
  const sheet=W.extractEventSheet([[["Event Date: 05/11/2026"],["Venue: Test venue"]]]);
  assert.equal(sheet.date,"2026-11-05");
  assert.equal(sheet.venue,"Test venue");
  assert.throws(()=>W.extractEventSheet([[["Event Date: 05/11/2026"]]]),/needs a venue name/);
  assert.throws(()=>W.extractEventSheet([[["Venue: Test venue"]]]),/needs an event date/);
});
test("event sheet merges approved fields into one saved event and exposes the updated sessions to Build PO",async()=>{
 const {sql,request}=await fixture();
 const W=globalThis.WeeklyImport;
 try{
  const first=await load(request),source={...event(first.state),no:"EV-402",manualNo:true,
    sessions:[{name:"Lunch",pax:215,hall:"Main Hall",pack:"Full"},{name:"Breakfast",pax:120,hall:"Main Hall"}],
    staffing:{teamId:"",status:"Planned",counts:{"Bar staff":3}}};
  first.state.events.push(source,{...source,id:"different-date",date:"2025-11-15"});
  first.state.events[1].no="EV-403";
  assert.equal((await save(request,first)).status,200);
  const doc=await load(request),saved=doc.state.events.find(e=>e.id===source.id);
  const iso=source.date;
  const sheet=W.extractEventSheet(sheetTables("Test venue",iso));
  assert.deepEqual(W.eventSheetMatches(doc.state,sheet).map(e=>e.id),[source.id]);
  assert.deepEqual(W.eventSheetMatches(doc.state,{...sheet,reference:"EV-403"}),[]);
  const ambiguous={...doc.state,events:[...doc.state.events,{...saved,id:"also-same-venue",no:"EV-404"}]};
  assert.equal(W.eventSheetMatches(ambiguous,sheet).length,2);
  assert.deepEqual(W.eventSheetMatches(ambiguous,{...sheet,reference:"EV-402"}).map(e=>e.id),[source.id]);
  assert.equal(W.eventSheetFields(saved,sheet).find(p=>p.id==="DinnerPax").review,true);
  assert.equal(W.eventSheetFields(saved,sheet).find(p=>p.id==="dinnerFinish").value,"");
  const merge=W.mergeEventSheet(saved,sheet,{LunchPax:"220",ReceptionPax:"200",DinnerPax:"200",tableService:"Yes",arrivalTime:"09:00",
    barClose:"23:45",eventFinish:"00:00",dinnerFinish:"22:30",floorShifts:""});
  assert.equal(saved.sessions[0].pax,215,"Preview and merge do not mutate the source before save");
  assert.equal(merge.event.staffing.counts["Bar staff"],3);
  assert.equal(merge.event.sessions[0].pack,"Full");
  doc.state.events[doc.state.events.indexOf(saved)]=merge.event;
  assert.equal((await save(request,doc)).status,200);
  const after=(await load(request)).state,e=after.events.find(x=>x.id===source.id);
  assert.equal(after.events.length,2);assert.equal(e.planId,source.planId);assert.equal(e.no,"EV-402");
  assert.equal(e.calc.dinnerFinish,"22:30");assert.equal(e.calc.barClose,"23:45");assert.equal(e.calc.eventFinish,"00:00");
  assert.equal(e.waiterShifts[0].label,"Floor Staff");
  assert.equal(W.eventSheetFields(e,sheet).some(p=>p.id==="floorShifts"),false,"Reimport does not duplicate a floor shift");
  const po=await (await request("/api/planning/event/"+e.id,ROOT)).json();
  assert.deepEqual(po.event.sessions.map(s=>[s.name,s.pax]),[["Lunch",220],["Breakfast",120],["Reception",200],["Dinner",200]]);
 }finally{sql.close();}
});

test("bar recommendations use the largest evening session and require explicit review",()=>{
 const M=globalThis.WeeklyMethod;
 const e={sessions:[{name:"Lunch",pax:640},{name:"Reception",pax:200},{name:"Dinner",pax:250}],staffing:{counts:{}}};
 const get=()=>M.staffingSuggestions({venues:[]},e).bar;
 assert.equal(get().count,2);
 assert.equal(M.staffingReviewState(e.staffing,get(),"bar"),"pending");
 assert.deepEqual(e.staffing.counts,{});
 e.sessions[2].pax=251;assert.equal(get().count,3);
 e.sessions[2].pax=350;assert.equal(get().count,3);
 e.sessions[2].pax=351;assert.equal(get().count,4);
 assert.equal(M.staffingReviewState(e.staffing,get(),"bar"),"pending");
 assert.equal(M.staffingReviewState(e.staffing,M.staffingSuggestions({venues:[]},{...e,sessions:[]}).bar,"bar"),"missing");
 assert.equal(M.staffingSuggestions({venues:[],staffMatrix:{barFirstGuests:300,barFirstCount:4,barSecondGuests:400,barSecondCount:5}},e).bar.count,5);
 assert.throws(()=>M.cleanStaffMatrix({barFirstGuests:350,barSecondGuests:250}),/increasing bar guest thresholds/);
 e.staffing={counts:{"Bar staff":0},countReview:{bar:{source:"manual"}}};
 assert.equal(M.staffingReviewState(e.staffing,get(),"bar"),"set");
 e.sessions=[];
 assert.equal(get().count,null);
 assert.deepEqual(M.suggestedShift({sheetClocks:{arrivalTime:"00:05"},calc:{barClose:"23:45",eventFinish:"00:00"}},"bar",2),{count:2,start:"23:50",end:"00:00"});
});

test("confirmed bar and floor formulas, manual override and bar shifts round-trip on one event",async()=>{
 const {sql,request}=await fixture(),M=globalThis.WeeklyMethod;
 try{
  let doc=await load(request),e={...event(doc.state),drinkPackages:{"Breakfast + Lunch":{base:"Soft Drink Package",alcohol:true},Dinner:{base:"Soft Drink Package",alcohol:false}},sessions:[{name:"Lunch",pax:200},{name:"Dinner",pax:250}],staffing:{status:"To plan"}};
  doc.state.events.push(e);
  assert.equal((await save(request,doc)).status,200);
  doc=await load(request);
  e=doc.state.events[0];
  const suggestions=M.staffingSuggestions(doc.state,e);
  assert.equal(suggestions.floor.count,10);
  assert.equal(suggestions.bar.count,2);
  assert.equal(e.staffing.counts["Bar staff"],0);
  e.staffing.counts["Bar staff"]=2;
  e.staffing.countReview={bar:{source:"formula",basis:"incorrect"}};
  assert.equal((await save(request,doc)).status,422);
  e.staffing.countReview={bar:{source:"formula",basis:suggestions.bar.basis},floor:{source:"formula",basis:suggestions.floor.basis}};
  e.staffing.counts["Floor waiter"]=suggestions.floor.count;
  e.barShifts=[{label:"Bar staff shift",count:2,start:"14:00",end:"00:00",breakMinutes:30}];
  assert.equal((await save(request,doc)).status,200);
  doc=await load(request);e=doc.state.events[0];
  assert.equal(e.staffing.status,"To plan");
  assert.equal(e.waiterShifts.length,0);
  assert.equal(M.actualShift(e.barShifts[0]).minutes,19*60);
  assert.equal(M.staffingReviewState(e.staffing,M.staffingSuggestions(doc.state,e).bar,"bar"),"confirmed");
  e.sessions[1].pax=260;
  assert.equal((await save(request,doc)).status,200);
  doc=await load(request);e=doc.state.events[0];
  assert.equal(e.staffing.counts["Bar staff"],2,"changing pax does not overwrite staffing");
  assert.equal(M.staffingReviewState(e.staffing,M.staffingSuggestions(doc.state,e).bar,"bar"),"stale");
  e.staffing.counts["Bar staff"]=4;
  e.staffing.countReview.bar={source:"manual"};
  assert.equal((await save(request,doc)).status,200);
  doc=await load(request);e=doc.state.events[0];
  assert.equal(M.staffingReviewState(e.staffing,M.staffingSuggestions(doc.state,e).bar,"bar"),"set");
  assert.equal(e.staffing.counts["Bar staff"],4);
 }finally{sql.close();}
});

test("staffing mail review groups saved events by agency, always CCs staffing and refuses an outdated review",async()=>{
 const {sql,request}=await fixture();
 try{
  await planners(request);
  const doc=await load(request);
  doc.state.teams=[
   {id:"agency-1",name:"Agency One",mailGroup:"ops@agency-one.example; Staffing@ragasaan.com",managers:[],roles:[]},
   {id:"agency-2",name:"Agency Two",mailGroup:"bookings@agency-two.example",managers:[],roles:[]},
   {id:"agency-3",name:"Not Configured",managers:[],roles:[]}
  ];
  doc.state.events=doc.state.teams.map((team,i)=>({...event(doc.state),id:"event-"+i,no:"TEST-"+i,manualNo:true,title:"Example "+i,staffing:{teamId:team.id,status:"Planned",counts:{"Bar staff":i+1}}}));
  assert.equal((await save(request,doc,ROOT,true)).status,200);
  const input={action:"review",kind:"staffing",eventIds:doc.state.events.map(e=>e.id)};
  const response=await request("/api/planning/mail",ROOT,input);
  assert.equal(response.status,200,await response.clone().text());
  const opts=await response.json(),[one,two]=opts.drafts;
  assert.equal(opts.directMail,false);
  assert.equal(one.from,"");
  assert.equal(one.replyTo,"eventsteam4@ragasaan.com");
  assert.equal(one.to,"ops@agency-one.example");
  assert.equal(one.cc,"staffing@ragasaan.com");
  assert.match(one.body,/TEST-0/);assert.doesNotMatch(one.body,/TEST-1/);
  assert.match(two.body,/TEST-1/);assert.doesNotMatch(two.body,/TEST-0/);
  assert.equal(two.to,"bookings@agency-two.example");
  assert.match(one.body,/Planner: Test planner/);
  assert.equal(one.attachments[0].contentType,"application/pdf");
  assert.ok(one.htmlBody.includes("<table"));
  assert.doesNotMatch(one.htmlBody,/TEST-1/);
  assert.match(opts.warnings.join(" "),/Not Configured/);
  assert.equal((await request("/api/planning/mail",PLANNER,input)).status,403);
  assert.equal((await request("/api/planning/mail",ROOT,input,"POST",false)).status,403);
  assert.equal((await load(request,DIRECTOR)).state.teams[0].mailGroup,undefined);
  const changed=await load(request);
  changed.state.teams[0].mailGroup="new@agency-one.example";
  assert.equal((await save(request,changed,ROOT,true)).status,200);
  assert.equal((await request("/api/planning/mail",ROOT,{...input,action:"send",recipientId:one.id,reviewKey:one.reviewKey})).status,409);
 }finally{sql.close();}
});

test("CCLG email takes its To group and inline quantities from the saved purchase order",async()=>{
 const {sql,request}=await fixture();
 try{
  const vendor=[["id","vendor_name","category","mail_group"],[9,"Test CCLG","CCLG","orders@cclg.example"]];
  sql.prepare("UPDATE po_master_snapshots SET payload=? WHERE dataset='vendor_data'").run(JSON.stringify(vendor));
  const d=await load(request),e={...event(d.state),bookings:{CCG:{status:"Supplier assigned",supplier:"Test CCLG",userSet:true}}};
  e.cclg={lines:{C102:{source:"Test CCLG",autoRoute:true}},deliveries:[{id:"C102",name:"Test dinner plates",hall:"Main Hall",source:"Test CCLG",qty:26,order:26,pack:1}]};
  d.state.events.push(e);assert.equal((await save(request,d)).status,200);
  const input={action:"review",kind:"cclg",eventIds:[e.id]};
  const r=await request("/api/planning/mail",ROOT,input);
  assert.equal(r.status,200);
  const [draft]=(await r.json()).drafts;
  assert.equal(draft.to,"orders@cclg.example");
  assert.equal(draft.from,"");
  assert.equal(draft.replyTo,"kumar@ragasaan.com");
  assert.match(draft.body,/Test dinner plates · Main Hall · 26 units/);
  assert.equal(draft.cc,"");
  const send={...input,action:"send",recipientId:draft.id,reviewKey:draft.reviewKey};
  const noCredentials=await request("/api/planning/mail",ROOT,send);
  assert.equal((await noCredentials.json()).error,"MAILBOX_CONNECTION_REQUIRED");
 }finally{sql.close();}
});

test("Planner reads and writes only assigned events, including direct links and temporary venues",async()=>{
 const {sql,request}=await fixture();
 try{
  const init=await load(request);
  init.state.temporaryVenues=[{id:"temp-private",name:"Private one-time venue",halls:[],hire:""}];
  init.state.events=[
   {...event(init.state),id:"event-own",plannerId:"2",title:"Assigned to me"},
   {...event(init.state),id:"event-other",plannerId:"3",title:"Different planner",venueId:"temp-private"},
   {...event(init.state),id:"event-unassigned",plannerId:"",title:"Unassigned Operations event"}
  ];
  assert.equal((await save(request,init)).status,200);
  assert.deepEqual((await load(request,PLANNER)).state.events,[]);
  sql.prepare("INSERT INTO auth_staff_access(user_id,planner_contact_id) VALUES (?,?)").run(PLANNER,"2");
  let planner=await load(request,PLANNER),[first]=planner.state.events;
  assert.deepEqual(planner.state.events.map(x=>x.id),["event-own"]);
  assert.equal(first.canEdit,true);
  assert.equal(first.ownerAccountId,undefined);
  assert.ok(!JSON.stringify(planner.state).includes("Private one-time venue"));
  assert.equal((await request("/api/planning/event/event-own",PLANNER)).status,200);
  const otherView=await request("/api/planning/event/event-other",PLANNER);
  assert.equal(otherView.status,404);
  assert.equal((await otherView.json()).error,"PLANNING_EVENT_NOT_FOUND");
  assert.equal((await request("/api/planning/event/event-unassigned",PLANNER)).status,404);
  const patch=(e)=>request("/api/planning/event/"+e.id,PLANNER,{revision:planner.revision,event:e},"PATCH");
  assert.equal((await patch({...first,id:"event-other",title:"Not allowed",canEdit:true})).status,403);
  assert.equal((await patch({...first,plannerId:"3"})).status,403);
  assert.equal((await patch({...first,planId:"other-plan"})).status,403);
  assert.equal((await patch({...first,venueId:"temp-private"})).status,422);
  assert.equal((await save(request,planner,PLANNER)).status,403);
  const patched=await patch({...first,title:"My update"});
  assert.equal(patched.status,200);
  assert.deepEqual((await patched.json()).state.events.map(e=>e.id),["event-own"]);
  planner=await load(request,PLANNER);
  assert.deepEqual(planner.state.events.map(e=>e.title),["My update"]);
  const unrestricted=await load(request,ROOT);
  assert.equal(unrestricted.state.events.find(e=>e.id==="event-other").title,"Different planner");
  assert.equal((await request("/api/planning/access",ROOT,{userId:DIRECTOR,role:"GM"})).status,200);
  assert.equal((await load(request,DIRECTOR)).state.events.length,3);
  assert.equal((await request("/api/planning/access",ROOT,{userId:PLANNER,role:"Planner"})).status,200);
  assert.deepEqual((await load(request,PLANNER)).state.events.map(e=>e.id),["event-own"]);
  assert.equal((await request("/api/po/orders",PLANNER)).status,403,"Planning-only account still cannot open PO history");
 }finally{sql.close();}
});

test("PO ownership cannot expose an event or purchase order after a Planner assignment changes",async()=>{
 const {sql,request}=await fixture();
 try{
  const init=await load(request);
  init.state.events=[
   {...event(init.state),id:"assigned-event",title:"Assigned event"},
   {...event(init.state),id:"auto-owned-event",plannerId:"",title:"Own event from PO"},
   {...event(init.state),id:"reassigned-event",plannerId:"3",title:"Reassigned event"}
  ];
  assert.equal((await save(request,init)).status,200);
  const stored=JSON.parse(sql.prepare("SELECT payload FROM weekly_planning_state WHERE singleton=1").get().payload);
  for(const e of stored.events)if(e.id!=="assigned-event")e.ownerAccountId=PLANNER;
  sql.prepare("UPDATE weekly_planning_state SET payload=? WHERE singleton=1").run(JSON.stringify(stored));
  assert.deepEqual((await load(request,PLANNER)).state.events.map(e=>e.id),[],"Unallocated events excluded");
  sql.prepare("INSERT INTO auth_staff_access(user_id,planner_contact_id) VALUES (?,?)").run(PLANNER,"2");
  const ids=["11111111-1111-4111-8111-111111111111","22222222-2222-4222-8222-222222222222","33333333-3333-4333-8333-333333333333","44444444-4444-4444-8444-444444444444"];
  const insert=sql.prepare("INSERT INTO po_orders(id,po_number,created_by,event_name,event_date,venue,status,plan_json,snapshot_json,revision,created_at,updated_at) VALUES (?,?,?,?,?,?,'Draft','{}','{}',1,?,?)");
  const linked=sql.prepare("INSERT INTO weekly_planning_po_links(event_id,order_id,input_stamp) VALUES (?,?,?)");
  for (const [i,eventId,venue] of [[0,"assigned-event","Assigned Hall"],[1,"auto-owned-event","Auto-owned Hall"],[2,"reassigned-event","Private Hall"],[3,null,"Standalone Hall"]]){
   insert.run(ids[i],"RAG-2026-01"+String(i),PLANNER,"Example event","2026-11-21",venue,now(),now());
   if(eventId)linked.run(eventId,ids[i],"fixture-stamp");
  }
  const archive=await (await request("/api/po/orders?facets=1",PLANNER)).json();
  assert.deepEqual(new Set(archive.orders.map(o=>o.id)),new Set([ids[0],ids[1],ids[3]]));
  assert.deepEqual(archive.venues,["Assigned Hall","Auto-owned Hall","Standalone Hall"]);
  assert.equal((await (await request("/api/po/orders?venue=Private%20Hall",PLANNER)).json()).orders.length,0);
  assert.deepEqual((await load(request,PLANNER)).state.events.map(e=>e.id),["assigned-event"],"Shared allocation scope");
  for(const eventId of ["assigned-event","auto-owned-event"])
   assert.equal((await request("/api/planning/event/"+eventId,PLANNER)).status,200);
  assert.equal((await request("/api/planning/event/reassigned-event",PLANNER)).status,404);
  for(const suffix of ["","/export-options","/preview?source=Unit"])
   assert.equal((await request("/api/po/orders/"+ids[2]+suffix,PLANNER)).status,403);
  assert.equal((await request("/api/po/orders/"+ids[2]+"/docx",PLANNER,{})).status,403);
  assert.equal((await request("/api/po/orders/"+ids[0],PLANNER)).status,200);
  assert.equal((await request("/api/po/orders/"+ids[3],PLANNER)).status,200);
  assert.equal((await (await request("/api/po/orders?facets=1",ROOT)).json()).orders.length,4);
  sql.prepare("INSERT INTO auth_staff_access(user_id,finance) VALUES (?,1)").run(BART);
  assert.equal((await (await request("/api/po/orders?facets=1",BART)).json()).orders.length,4);
  const changed=await load(request,ROOT);
  changed.state.events.find(e=>e.id==="assigned-event").plannerId="3";
  assert.equal((await save(request,changed)).status,200);
  assert.equal((await request("/api/planning/event/assigned-event",PLANNER)).status,404);
  assert.deepEqual((await load(request,PLANNER)).state.events.map(e=>e.id),[],"Reallocation removes the event");
  assert.equal((await request("/api/po/orders/"+ids[0],PLANNER)).status,403);
  assert.deepEqual(new Set((await (await request("/api/po/orders",PLANNER)).json()).orders.map(o=>o.id)),new Set([ids[1],ids[3]]));
 }finally{sql.close();}
});

test("Finance reads staffing shifts, rates and all PO history without write access",async()=>{
 const {sql,request}=await fixture();
 try{
  const init=await load(request),e=event(init.state);
  e.waiterShifts=[{label:"Late shift",count:4,start:"20:00",end:"00:00",breakMinutes:15}];
  init.state.events.push(e);
  init.state.staffRecords=[{id:"finance-rate",name:"Example staff",role:"Floor waiter",rate:17.25}];
  assert.equal((await save(request,init,ROOT,true)).status,200);
  sql.prepare("INSERT INTO auth_staff_access(user_id,finance) VALUES (?,1)").run(BART);
  const id="88888888-8888-4888-8888-888888888888";
  sql.prepare("INSERT INTO po_orders(id,po_number,created_by,event_name,event_date,venue,status,plan_json,snapshot_json,revision,created_at,updated_at) VALUES (?,?,?,?,?,?,'Draft','{}','{}',1,?,?)")
   .run(id,"RAG-2026-09888",ROOT,"Finance test","2026-11-21","Test venue",now(),now());
  const finance=await load(request,BART);
  assert.equal(finance.role,"Finance");
  assert.equal(finance.state.staffRecords[0].rate,17.25);
  assert.equal(finance.state.events[0].waiterShifts[0].count,4);
  assert.equal(finance.state.events[0].canEdit,false);
  assert.equal(finance.state.users.length,0);
  const found=await (await request("/api/po/orders",BART)).json();
  assert.equal(found.orders[0].id,id);
  assert.equal((await request("/api/po/orders/"+id,BART)).status,200);
  assert.equal((await request("/api/po/orders/"+id,BART,{expectedRevision:1},"PATCH")).status,403);
  assert.equal((await request("/api/po/orders/"+id+"/send-mail",BART,{expectedRevision:1})).status,403);
  assert.equal((await save(request,finance,BART)).status,403);
  assert.equal((await request("/api/admin/users",BART)).status,403);
 }finally{sql.close();}
});


test("Standalone CCLG persists separately and enforces ownership and revision",async()=>{
 const {sql,request}=await fixture(),path="/api/planning/cclg";
 try{
  const body={title:"Standalone CCLG",venue:"New venue",date:"2026-11-28",sessions:[{name:"Dinner",pax:30,hall:"Main"}],cclg:{sessions:{Dinner:{style:"Buffet"}}}};
  assert.equal((await request(path,null)).status,401);
  assert.equal((await request(path,BART,body)).status,403);
  assert.equal((await request(path,PLANNER,body,"POST",false)).status,403);
  const created=await request(path,PLANNER,body);
  assert.equal(created.status,201,await created.clone().text());
  const {id,revision}=await created.json();
  assert.equal(revision,1);
  assert.equal((await request(path+"/"+id,DIRECTOR)).status,404);
  assert.equal((await (await request(path,DIRECTOR)).json()).orders.length,0);
  assert.equal((await (await request(path,ROOT)).json()).orders[0].id,id);
  assert.equal((await (await request(path+"/"+id,PLANNER)).json()).order.sessions[0].name,"Dinner");
  assert.equal((await request(path+"/"+id,PLANNER,{...body,expectedRevision:0},"PATCH")).status,409);
  assert.equal((await request(path+"/"+id,PLANNER,{...body,expectedRevision:1},"PATCH")).status,200);
  assert.equal((await load(request)).state.events.length,0);
 }finally{sql.close();}
});
test("saved Drinks rerouting only accepts available locations and offers correction to the previously emailed supplier",async()=>{
 const {sql,request}=await fixture();
 try{
  const products=templates.ingredients.map(r=>[...r]);
  products[0].push("available_locations");
  products[1].push(JSON.stringify(["warehouse-alc","vendor:1"]));
  products[2].push("");
  sql.prepare("UPDATE po_master_snapshots SET payload=? WHERE dataset='ingredients'").run(JSON.stringify(products));
  sql.prepare("UPDATE po_master_snapshots SET payload=? WHERE dataset='vendor_data'").run(JSON.stringify([
   ["id","vendor_name","category","mail_group"],[1,"Test Drinks","Drinks","orders@drink.example"],[2,"Test Ice","Ice","orders@ice.example"]
  ]));
  const options=await (await request("/api/po/options",ROOT)).json();
  assert.deepEqual(options.catalog.find(x=>x.id==="54").locations.map(x=>x.source),["warehouse-alc","vendor:1"]);
  const input={eventName:"Reroute test",eventDate:"2026-11-21",venue:"Test venue",deliveryTime:"12:30",contactOnDayId:"2",
   guests:{Breakfast:120},tables:{Breakfast:10},mealPackages:{Breakfast:"Full",Lunch:"None",Dinner:"None"},sourceOverrides:{54:"vendor:1"}};
  const created=await request("/api/po/orders",ROOT,input);
  assert.equal(created.status,201,await created.clone().text());
  const {order}=await created.json(),path="/api/po/orders/"+order.id;
  const denied=await request(path,ROOT,{...input,sourceOverrides:{54:"vendor:2"},expectedRevision:1},"PATCH");
  assert.equal(denied.status,422);
  assert.equal((await denied.json()).error,"PRODUCT_NOT_AVAILABLE_AT_LOCATION");
  assert.equal((await request(path+"/docx",ROOT,{expectedRevision:1,source:"vendor:1",vendorId:"2"})).status,422);
  const moved=await request(path,ROOT,{...input,sourceOverrides:{54:"warehouse-alc"},expectedRevision:1},"PATCH");
  assert.equal(moved.status,200,await moved.clone().text());
  const result=await moved.json();
  assert.match(result.routingAlert,/reprint/);
  assert.equal(result.snapshot.order[0].source,"warehouse-alc");
  assert.equal(result.snapshot.order[0].quantity,2);
  const exported=await (await request(path+"/export-options",ROOT)).json();
  assert.deepEqual(exported.sources,["warehouse-alc"]);
  assert.deepEqual(exported.routingUpdates.map(x=>[x.from,x.to]),[[["Test Drinks"],["Warehouse-ALC"]]]);
  assert.deepEqual(exported.corrections,[],"Never cancel a supplier order that was not submitted");
  assert.equal((await request(path+"/routing-email",ROOT,{expectedRevision:2,vendorId:"1",recipients:"other@example.test"})).status,409);
  const preview=await (await request(path+"/preview?source=warehouse-alc",ROOT)).json();
  assert.equal(preview.items[0].quantity,2);
 }finally{sql.close();}
});

test("saved CCLG rerouting flags Operations and prepares separate revised and removal supplier emails",async()=>{
 const {sql,request}=await fixture();
 try{
  const products=templates.ingredients.map(r=>[...r]);
  products[0].push("available_locations");
  products.push([55,"Trays","Unit List",1,"Each","Unit",1,1,0,"Single",'["warehouse-alc","vendor:1","vendor:2"]']);
  sql.prepare("UPDATE po_master_snapshots SET payload=? WHERE dataset='ingredients'").run(JSON.stringify(products));
  sql.prepare("UPDATE po_master_snapshots SET payload=? WHERE dataset='vendor_data'").run(JSON.stringify([
   ["id","vendor_name","category","mail_group"],[1,"Hire One","CCLG","orders@one.example"],[2,"Hire Two","CCLG","orders@two.example"]
  ]));
  const d=await load(request),e=event(d.state);
  const order=source=>({sessions:{Breakfast:{style:"Buffet",qty:{SG11:4}}},lines:{SG11:{source,autoRoute:false,reuse:true}},
   deliveries:[{id:"SG11",hall:"Main Hall",name:"Trays",variety:"",source,qty:4,pack:1,order:4}]});
  e.cclg=order("Hire One");d.state.events=[e];
  const first=await save(request,d);assert.equal(first.status,200,await first.clone().text());
  const next=await load(request);
  next.state.events[0].dispatch="Printed";
  next.state.events[0].cclg=order("Unavailable");
  assert.equal((await save(request,next)).status,422);
  next.state.events[0].cclg=order("Hire Two");
  const update=await save(request,next);assert.equal(update.status,200,await update.clone().text());
  const updated=(await update.json()).state.events[0];
  assert.equal(updated.dispatch,"Needs reprint");
  assert.deepEqual(updated.cclg.routingUpdates.map(x=>[x.from,x.to]),[[["Hire One"],["Hire Two"]]]);
  const r=await request("/api/planning/mail",ROOT,{action:"review",kind:"cclg",eventIds:[e.id]});
  const opts=await r.json();assert.equal(r.status,200,JSON.stringify(opts));
  assert.deepEqual(opts.drafts.map(x=>x.label),["New · Hire Two"]);
  assert.match(opts.drafts[0].body,/Trays/);
  assert.doesNotMatch(opts.drafts[0].body,/remove from the previous order/i);
  const warehouse=await load(request);
  warehouse.state.events[0].cclg=order("Warehouse-ALC");
  assert.equal((await save(request,warehouse)).status,200);
  const stock=(await load(request)).state;
  const line=globalThis.WeeklyPlanning.weeklyAllocation(stock,stock.plans[0],{readyOnly:true}).find(row=>row.item.name==="Trays · Warehouse-ALC");
  assert.equal(line.unit,4);
  assert.deepEqual(line.by[e.id].halls,[{hall:"Main Hall",qty:4}]);
 }finally{sql.close();}
});

test("Linen orders are separate, restricted to linen items, and carry a saved contact",async()=>{
 const {sql,request}=await fixture();
 try{
  const {items}=await import("../public/cclg-engine.mjs");
  const linen=Object.keys(items).find(id=>items[id][0]==="Linen");
  const input={kind:"Linen",title:"Linen draft",date:"2026-11-28",venue:"Test venue",contactId:"2",
   sessions:[{name:"Dinner",pax:60,hall:"Main Hall"}],cclg:{sessions:{Dinner:{style:"Buffet",qty:{[linen]:5}}}}};
  const route="/api/planning/cclg";
  assert.equal((await request(route,ROOT,{...input,cclg:{lines:{C103:{}}}})).status,422);
  const created=await request(route,ROOT,input);assert.equal(created.status,201,await created.clone().text());
  const {id}=await created.json();
  const loaded=(await (await request(route+"/"+id,ROOT)).json()).order;
  assert.equal(loaded.kind,"Linen");assert.equal(loaded.contactId,"2");assert.equal(loaded.dayName,"Test planner");
  assert.equal((await request(route+"/"+id,ROOT,{...input,kind:"CCLG",expectedRevision:1},"PATCH")).status,422);
  const list=(await (await request(route,ROOT)).json()).orders;
  assert.equal(list[0].kind,"Linen");
 }finally{sql.close();}
});

test("approved bride and groom names are carried through event-sheet review only when selected",()=>{
 const {extractEventSheet,mergeEventSheet}=globalThis.WeeklyImport;
 const sheet=extractEventSheet([[["Event date","21/11/2026"],["Venue","Test venue"],["Bride name","Example Bride"],["Groom name","Example Groom"]]]);
 const e={staffing:{counts:{}},sessions:[],waiterShifts:[],calc:{}};
 const result=mergeEventSheet(e,sheet,{brideName:"Example Bride"});
 assert.equal(result.event.brideName,"Example Bride");assert.equal(result.event.groomName,undefined);
});

test("Unit dispatch shortage alerts are silent until an equipment inventory count is recorded",()=>{
 const E=globalThis.WeeklyPlanning,p={id:"period",mode:"Auto",start:"2026-11-16",end:"2026-11-22"};
 const thali={id:"stock-310-each-1",name:"Steel Thali – Large",category:E.ACCESSORIES,unit:"each",pack:1};
 const a={...E.blankEvent("event-a",p.id,"2026-11-17"),extras:[{itemId:thali.id,qty:8,hall:"Main"}]};
 const b={...E.blankEvent("event-b",p.id,"2026-11-18"),extras:[{itemId:thali.id,qty:5,hall:"Pavilion"}]};
 const state={events:[a,b],customItems:[thali],stock:{},unitInventory:{}};
 assert.deepEqual(E.unitInventoryAlerts(state,p),[],"Do not warn when the product inventory field is blank.");
 state.unitInventory={"310":{qty:0,name:thali.name,pack:1}};
 const zero=E.unitInventoryAlerts(state,p);
 assert.deepEqual([zero.length,zero[0].required,zero[0].available,zero[0].shortage],[1,13,0,13]);
 state.unitInventory["310"].qty=10;
 assert.deepEqual([E.unitInventoryAlerts(state,p)[0].required,E.unitInventoryAlerts(state,p)[0].shortage],[13,3]);
 state.unitInventory["310"].qty=13;
 assert.deepEqual(E.unitInventoryAlerts(state,p),[]);
});
test("CCLG glass crate demand consumes pieces of inventory and does not require a weekly stock entry",()=>{
 const E=globalThis.WeeklyPlanning,p={id:"period",start:"2026-11-16",end:"2026-11-22"};
 const event={...E.blankEvent("ccg",p.id,"2026-11-20"),cclg:{
  deliveries:[{id:"SG-01",source:"Warehouse",order:3,pack:24,hall:"Main Hall",name:"Highball Glass"}],
  lines:{"SG-01":{sku:"500"}}}};
 const state={events:[event],stock:{},customItems:[],unitInventory:{"500":{qty:50,name:"Highball Glass",pack:24}}};
 const alerts=E.unitInventoryAlerts(state,p);
 assert.equal(alerts.length,1);
 assert.equal(alerts[0].required,72);
 assert.equal(alerts[0].shortage,22);
 assert.equal(alerts[0].byEvent.ccg,72);
 assert.equal(E.shortageRows(E.weeklyAllocation(state,p)).length,0,"No beverage stock shortages for service equipment.");
});

test("Furniture PO accepts registered new and existing suppliers without product availability mappings",async()=>{
 const {sql,request}=await fixture();
 try{
  const {items}=await import("../public/cclg-engine.mjs");
  const furniture=Object.keys(items).find(id=>items[id][0]==="Furniture");
  assert.ok(furniture,"Furniture item must exist in the PO catalog");
  const vendor=[["id","vendor_name","category"],[1,"Existing Furniture Hire","Furniture"],[2,"New Furniture Hire","Furniture"]];
  sql.prepare("UPDATE po_master_snapshots SET payload=? WHERE dataset='vendor_data'").run(JSON.stringify(vendor));
  let doc=await load(request);
  const e=event(doc.state);
  const build=source=>({
   lines:{[furniture]:{source,autoRoute:false}},
   sessions:{Breakfast:{style:"Buffet",qty:{[furniture]:12}}},
   deliveries:[]
  });
  e.furniture=build("Existing Furniture Hire");
  doc.state.events.push(e);
  let res=await save(request,doc);
  assert.equal(res.status,200,await res.clone().text());
  doc=await load(request);
  doc.state.events[0].furniture=build("New Furniture Hire");
  res=await save(request,doc);
  assert.equal(res.status,200,await res.clone().text());
  doc=await load(request);
  doc.state.events[0].furniture=build("Not a registered supplier");
  res=await save(request,doc);
  assert.equal(res.status,422,"Unknown suppliers must remain rejected");
 }finally{sql.close();}
});

test("Integrated Blue Zone uses saved warehouse PO quantities and revision-safe preparation",async()=>{
 const {sql,request}=await fixture();
 try{
  // This item is available in the warehouse but deliberately has no calculation rule.
  const ingredients=[...templates.ingredients,[999,"Unallocated warehouse water","Water",500,"ml","Unit",500,24,12,"Pack"]];
  sql.prepare("UPDATE po_master_snapshots SET payload=?,row_count=? WHERE dataset='ingredients'").run(JSON.stringify(ingredients),ingredients.length-1);
  let doc=await load(request);doc.state.events.push(event(doc.state));
  assert.equal((await save(request,doc)).status,200);
  const link=await (await request("/api/planning/event/event-example",ROOT)).json();
  const input={eventName:"Test Event",eventDate:link.event.date,venue:link.venue.name,contactOnDayId:"2",planningEventId:link.event.id,planningInputStamp:link.stamp,
   mealPackages:{Breakfast:"Full",Lunch:"None",Dinner:"None"},guests:{Breakfast:120,Lunch:0,Dinner:0},tables:{Breakfast:10},halls:{Breakfast:"Main Hall"},
   sourceOverrides:{54:"Unit",705:"Unit"},alcoholPackage:true,alcohol:[{id:705,service:"Manual",override:8}]};
  const created=await request("/api/po/orders",ROOT,input);assert.equal(created.status,201);
  const saved=await created.json();
  const path="/api/ops/blue-zone?week="+link.event.date;
  const read=async()=>{const r=await request(path,ROOT);assert.equal(r.status,200);return r.json();};
  const first=await read(),id=link.event.id;
  assert.equal(first.rows.find(r=>r.id==="stock-54-case-12")?.events[id]?.qty,2);
  assert.ok(first.rows.some(r=>/ramekin/i.test(r.name)));
  assert.ok(!first.yellowRows.some(r=>/ramekin/i.test(r.name)));
  const action=(kind,key=first.reviewKey)=>({action:kind,eventId:id,reviewKey:key});
  assert.equal((await request(path,ROOT,action("printed"))).status,409);
  assert.equal((await request(path,ROOT,action("prepare"),"POST",false)).status,403);
  assert.equal((await request(path,PLANNER,action("prepare"))).status,403);
  assert.equal((await request(path,ROOT,action("prepare","stale"))).status,409);
  assert.equal((await request(path,ROOT,action("prepare"))).status,200);
  const prepared=await read();
  assert.equal(prepared.events.find(e=>e.id===id).dispatch,"Prepared");
  assert.equal((await request(path,ROOT,action("printed",prepared.reviewKey))).status,200);
  assert.equal((await read()).events.find(e=>e.id===id).dispatch,"Printed");
  const changed=await request("/api/po/orders/"+saved.order.id,ROOT,{...input,expectedRevision:1,quantityOverrides:{54:4}},"PATCH");assert.equal(changed.status,200);
  assert.match((await changed.json()).dispatchAlert,/Warehouse PO allocations changed/);
  const revised=await read();
  assert.equal(revised.rows.find(r=>r.id==="stock-54-case-12")?.events[id]?.qty,4);
  assert.equal(revised.events.find(e=>e.id===id).dispatch,"Needs reprint");
  assert.equal((await request(path,ROOT,action("prepare",prepared.reviewKey))).status,409);
  const row=revised.rows.find(r=>r.id==="stock-54-case-12"),edit={action:"set-quantity",eventId:id,itemId:row.id,quantity:7,halls:[{hall:"Main Hall",qty:7}],reviewKey:revised.reviewKey};
  assert.equal((await request(path,PLANNER,edit)).status,403);
  assert.equal((await request(path,ROOT,{...edit,reviewKey:"old"})).status,409);
  assert.equal((await request(path,ROOT,{...edit,halls:[{hall:"Unknown",qty:7}]})).status,422);
  assert.equal((await request(path,ROOT,edit)).status,200);
  const adjusted=await read(),line=adjusted.rows.find(r=>r.id===row.id).events[id];
  assert.equal(line.qty,7);assert.equal(line.sourceQty,4);assert.equal(line.manual,true);
  const unchanged=await (await request("/api/po/orders/"+saved.order.id,ROOT)).json();
  assert.equal(unchanged.order.revision,2);
  assert.equal((await request(path,ROOT,action("prepare",adjusted.reviewKey))).status,200);
  const afterPreparation=await read();
  assert.equal((await request(path,ROOT,action("printed",afterPreparation.reviewKey))).status,200);
  // Reopen the saved PO and current planning context, as the UI does.
  const latestLink=await (await request("/api/planning/event/"+id,ROOT)).json();
  assert.equal(latestLink.order.revision,2);
  const nextPO=await request("/api/po/orders/"+saved.order.id,ROOT,{...unchanged.plan,planningEventId:id,planningInputStamp:latestLink.stamp,expectedRevision:2,quantityOverrides:{54:5}},"PATCH");
  assert.equal(nextPO.status,200,JSON.stringify(await nextPO.clone().json()));
  const outdated=await read(),stale=outdated.rows.find(r=>r.id===row.id).events[id];
  assert.equal(stale.qty,5);assert.equal(stale.staleOverride,true);
  assert.equal(outdated.events.find(e=>e.id===id).staleOverrides,1);
  assert.equal((await request(path,ROOT,action("prepare",outdated.reviewKey))).status,409);
  assert.equal((await request(path,ROOT,{...edit,quantity:null,halls:[],reviewKey:outdated.reviewKey})).status,200);
  const cleared=await read();assert.equal(cleared.rows.find(r=>r.id===row.id).events[id].qty,5);
  const blank=cleared.catalog.find(r=>!cleared.rows.some(x=>x.id===r.id&&x.events[id]));
  assert.ok(blank,"Fixture must contain an unallocated Blue catalogue product");
  assert.equal((await request(path,ROOT,{...edit,itemId:blank.id,quantity:3,halls:[{hall:"Main Hall",qty:3}],reviewKey:cleared.reviewKey})).status,200);
  const manual=await read(),added=manual.rows.find(r=>r.id===blank.id).events[id];
  assert.equal(added.qty,3);assert.equal(added.sourceQty,null);assert.equal(added.manual,true);
  assert.equal((await request(path,ROOT,{...edit,itemId:blank.id,quantity:0,halls:[],reviewKey:manual.reviewKey})).status,200);
  const zero=await read();assert.equal(zero.rows.find(r=>r.id===blank.id).events[id].qty,0);
 }finally{sql.close();}
});

test("Staffing master changes require an explicit admin directory edit; normal saves preserve agency IDs",async()=>{
 const {sql,request}=await fixture();
 try{
  let doc=await load(request);
  doc.state.teams=[{id:"protect-agency",name:"Protected agency",managers:[],roles:["Floor waiter"]}];
  doc.state.staffRecords=[{id:"protect-staff",name:"Protected staff",role:"Floor waiter",agencyId:"protect-agency"}];
  assert.equal((await save(request,doc,ROOT,true)).status,200);
  doc=await load(request);
  doc.state.teams=[];doc.state.staffRecords=[];
  assert.equal((await save(request,doc)).status,200);
  doc=await load(request);
  assert.equal(doc.state.teams[0].id,"protect-agency");
  assert.equal(doc.state.staffRecords[0].id,"protect-staff");
  doc.state.teams=[];
  assert.equal((await save(request,doc,ROOT,true)).status,422);
  doc=await load(request);
  assert.equal(doc.state.teams[0].id,"protect-agency");
 }finally{sql.close();}
});

test("Agency rates and historical Kitchen rows stay private and protected from Operations writes",async()=>{
 const {sql,request}=await fixture(),M=globalThis.WeeklyMethod;
 try{
  await planners(request);
  let doc=await load(request);
  doc.state.teams=[{id:"floor-agency",name:"Floor agency",mailGroup:"floor@example.test",roles:["Floor waiter"],hourlyRate:13.50,managers:[]},{id:"bar-agency",name:"Bar and kitchen agency",mailGroup:"bar@example.test",roles:["Bartender","Kitchen Porter","Chef"],hourlyRate:16.25,chefSingleShiftRate:180,chefDoubleShiftRate:320,managers:[]}];
  const e={...event(doc.state),staffing:{teamId:"floor-agency",status:"Planned",counts:{"Bar staff":2,Bartender:3,"Kitchen Porter":2,Chef:2},roleAgencies:{"Bar staff":"bar-agency","Kitchen Porter":"bar-agency"},chefAssignments:[{agencyId:"bar-agency",count:1,name:"",shift:"Single"},{agencyId:"bar-agency",count:1,name:"",shift:"Double"}]},barShifts:[{label:"Legacy bar",role:"Bartender",count:5,start:"17:00",end:"23:00",breakMinutes:30}],specialShifts:[{label:"Kitchen 1",role:"Kitchen Porter",count:1,agencyId:"bar-agency",start:"12:00",end:"18:00",breakMinutes:30},{label:"Kitchen 2",role:"Kitchen Porter",count:1,agencyId:"bar-agency",start:"18:00",end:"00:00",breakMinutes:30}]};
  doc.state.events.push(e);
  assert.equal((await save(request,doc,ROOT,true)).status,200);
  doc=await load(request);
  assert.equal(doc.state.events[0].staffing.chefAssignments.length,0,"Operations cannot create legacy Chef allocations");
  assert.equal(doc.state.events[0].specialShifts.length,0,"Operations cannot create legacy Porter shifts");
  // Simulate records already present before the department split, without weakening the write guard.
  const stored=JSON.parse(sql.prepare("SELECT payload FROM weekly_planning_state WHERE singleton=1").get().payload);
  const legacy=stored.events[0];
  legacy.staffing.chefAssignments=e.staffing.chefAssignments;
  legacy.staffing.counts.Chef=2;legacy.staffing.counts["Kitchen Porter"]=2;
  legacy.staffing.roleAgencies["Kitchen Porter"]="bar-agency";legacy.specialShifts=e.specialShifts;
  sql.prepare("UPDATE weekly_planning_state SET payload=? WHERE singleton=1").run(JSON.stringify(stored));
  doc=await load(request);
  doc.state.events[0].staffing.chefAssignments=[];
  doc.state.events[0].staffing.counts.Chef=99;
  doc.state.events[0].specialShifts=[];
  assert.equal((await save(request,doc)).status,200);
  doc=await load(request);
  const bar=doc.state.teams.find(t=>t.id==="bar-agency"),saved=doc.state.events[0];
  assert.deepEqual(bar.roles,["Bar staff","Kitchen Porter","Chef"]);
  assert.equal(bar.hourlyRate,16.25);
  assert.equal(bar.chefDoubleShiftRate,320);
  assert.equal(saved.staffing.counts["Bar staff"],5);
  assert.equal(saved.staffing.counts.Bartender,undefined);
  assert.equal(saved.staffing.roleAgencies["Bar staff"],"bar-agency");
  assert.equal(saved.barShifts[0].role,"Bar staff");
  assert.equal(saved.staffing.chefAssignments.length,2);
  assert.equal(saved.specialShifts.length,2);
  assert.equal(saved.specialShifts.reduce((n,x)=>n+M.actualShift(x).minutes,0),660);
  const planner=await load(request,PLANNER);
  assert.equal(planner.state.teams.find(t=>t.id==="bar-agency").hourlyRate,undefined);
  assert.equal(planner.state.teams.find(t=>t.id==="bar-agency").chefSingleShiftRate,undefined);
  sql.prepare("INSERT INTO auth_staff_access(user_id,finance) VALUES (?,1)").run(BART);
  const finance=await load(request,BART);
  assert.equal(finance.state.teams.find(t=>t.id==="bar-agency").hourlyRate,16.25);
  assert.equal(finance.state.teams.find(t=>t.id==="bar-agency").chefDoubleShiftRate,320);
  const response=await request("/api/planning/mail",ROOT,{action:"review",kind:"staffing",eventIds:[e.id]});
  assert.equal(response.status,200);
  const drafts=(await response.json()).drafts;
  const draft=drafts.find(d=>d.id==="bar-agency");
  assert.ok(draft);assert.match(draft.body,/Bar staff 5/);assert.doesNotMatch(draft.body,/Kitchen Porter|Chef 1.*Double shift/);assert.doesNotMatch(draft.body,/16\.25|320/);
 }finally{sql.close();}
});

test("saved Live Station counter quantities drive and confirm staffing, with stale values removed for other service styles",async()=>{
 const {sql,request}=await fixture(),M=globalThis.WeeklyMethod;
 try{
  let doc=await load(request);
  const e={...event(doc.state),sessions:[{name:"Dinner",pax:200,style:"Live Station",counters:4}],staffing:{status:"To plan"}};
  doc.state.events.push(e);
  assert.equal((await save(request,doc)).status,200);
  doc=await load(request);
  let current=doc.state.events[0];
  assert.equal(current.sessions[0].counters,4);
  assert.equal(current.floorBasis[0].counters,4);
  const suggestion=M.staffingSuggestions(doc.state,current).floor;
  assert.equal(suggestion.count,4);
  current.staffing.counts["Floor waiter"]=4;
  current.staffing.countReview={floor:{source:"formula",basis:suggestion.basis}};
  const confirmed=await save(request,doc);
  assert.equal(confirmed.status,200,await confirmed.clone().text());
  doc=await load(request);current=doc.state.events[0];
  current.sessions[0].counters=6;
  assert.equal((await save(request,doc)).status,200);
  doc=await load(request);current=doc.state.events[0];
  assert.equal(M.staffingSuggestions(doc.state,current).floor.count,6);
  assert.equal(current.staffing.counts["Floor waiter"],4,"saved allocations require review, not silent rewriting");
  current.sessions[0].style="Bowl Food";
  assert.equal((await save(request,doc)).status,200);
  doc=await load(request);
  assert.equal(doc.state.events[0].sessions[0].counters,undefined);
 }finally{sql.close();}
});

test("Unmapped registered Drinks destination saves demand with a non-blocking availability warning",async()=>{
 const {sql,request}=await fixture();
 try{
  const products=templates.ingredients.map(r=>[...r]);products[0].push("available_locations");products[1].push("[]");products[2].push("");
  sql.prepare("UPDATE po_master_snapshots SET payload=? WHERE dataset='ingredients'").run(JSON.stringify(products));
  const input={eventName:"Availability warning",eventDate:"2026-11-21",venue:"Test venue",deliveryTime:"12:30",contactOnDayId:"2",guests:{Breakfast:120},tables:{Breakfast:10},mealPackages:{Breakfast:"Full",Lunch:"None",Dinner:"None"},sourceOverrides:{54:"vendor:1"}};
  const options=await (await request("/api/po/options",ROOT)).json();
  assert.deepEqual(options.catalog.find(x=>x.id==="54").locations,[]);
  assert.ok(options.orderDestinations.some(x=>x.source==="vendor:1"));
  assert.ok(!options.orderDestinations.some(x=>x.source==="vendor:2"),"Wrong-category supplier must not be offered");
  const calc=await request("/api/po/calculate",ROOT,input);
  assert.equal(calc.status,200,await calc.clone().text());
  const result=await calc.json();assert.equal(result.order.find(x=>x.id==="54").source,"vendor:1");
  assert.ok(result.availabilityWarnings.some(w=>w.id==="54"&&w.source==="vendor:1"));
  const created=await request("/api/po/orders",ROOT,input);assert.equal(created.status,201,await created.clone().text());
  const saved=await created.json();assert.ok(saved.snapshot.availabilityWarnings.some(w=>w.id==="54"));
  const path="/api/po/orders/"+saved.order.id,qty=saved.snapshot.order.find(x=>x.id==="54").quantity;
  const rerouted=await request(path,ROOT,{...input,sourceOverrides:{54:"Unit"},expectedRevision:1},"PATCH");
  assert.equal(rerouted.status,200,await rerouted.clone().text());
  const moved=await rerouted.json();assert.equal(moved.snapshot.order.find(x=>x.id==="54").source,"Unit");
  assert.equal(moved.snapshot.order.find(x=>x.id==="54").quantity,qty);
  assert.ok(moved.snapshot.availabilityWarnings.some(w=>w.id==="54"&&w.source==="Unit"));
  for(const source of ["vendor:2","vendor:99999"]){
   const rejected=await request(path,ROOT,{...input,sourceOverrides:{54:source},expectedRevision:2},"PATCH");
   assert.equal(rejected.status,422);assert.equal((await rejected.json()).error,"PRODUCT_NOT_AVAILABLE_AT_LOCATION");
  }
 }finally{sql.close();}
});

test("CCLG availability and zero or insufficient inventory produce warnings without changing order quantities or routing",async()=>{
 const {cclgAvailabilityWarnings}=await import("../public/cclg-variant-selection.mjs");
 const lines=[{name:"Water glass",sku:"1",source:"Warehouse / Unit",qty:13,pack:12,order:2,locations:[]},{name:"Linen",sku:"2",source:"Registered Supplier",qty:20,pack:1,order:20,locations:[]},{name:"Venue plate",sku:"3",source:"Venue provided",qty:20,pack:1,order:20,locations:[]}];
 const original=structuredClone(lines);
 const warnings=cclgAvailabilityWarnings(lines,{"1":{qty:0,name:"Water glass"}});
 assert.equal(warnings.length,3);
 assert.ok(warnings.some(x=>x.includes("24 required / 0 in stock / 24 short")));
 assert.ok(warnings.some(x=>x.includes("Registered Supplier: availability not confirmed")));
 assert.deepEqual(lines,original);
 assert.ok(cclgAvailabilityWarnings(lines,{"1":{qty:10,name:"Water glass"}}).some(x=>x.includes("14 short")));
 assert.ok(!cclgAvailabilityWarnings(lines,{}).some(x=>x.includes("in stock")),"Unknown stock is not treated as zero");
});

test("All four preparation alerts compare actual saved receipts, keep event scope, and clear after re-preparing",async()=>{
 const {sql,request}=await fixture();
 try{
  await planners(request);
  sql.prepare("INSERT INTO auth_staff_access(user_id,planner_contact_id) VALUES (?,?)").run(PLANNER,"2");
  const doc=await load(request),e=event(doc.state);doc.state.events.push(e);
  assert.equal((await save(request,doc)).status,200);
  const id=e.id,date=e.date;
  const green=sql.prepare("SELECT item_id FROM ops_kitchen_items WHERE zone='GREEN' AND active=1 LIMIT 1").get().item_id,
   purple=sql.prepare("SELECT item_id FROM ops_kitchen_items WHERE zone='PURPLE' AND active=1 AND item_id NOT IN (SELECT source_kitchen_item_id FROM ops_blue_accessories WHERE source_kitchen_item_id IS NOT NULL) LIMIT 1").get().item_id;
  const yellow=(await (await request("/api/ops/yellow/event/"+id,ROOT)).json()).items[0].id;
  const quantity=(path,item,qty,revision)=>request(path,ROOT,{eventId:id,itemId:item,session:"Breakfast",quantity:qty,expectedRevision:revision});
  for(const item of [green,purple])assert.equal((await quantity("/api/ops/kitchen/quantity",item,4,0)).status,200);
  assert.equal((await quantity("/api/ops/yellow/quantity",yellow,4,0)).status,200);
  const review=async zone=>{
   const path="/api/ops/kitchen/zone-review/"+id+"?zone="+zone,r=await request(path,ROOT);
   assert.equal(r.status,200,await r.clone().text());const data=await r.json();
   for(const action of ["save","printed"]){const w=await request(path,ROOT,{action,fingerprint:data.fingerprint});assert.equal(w.status,200,await w.clone().text());}
  };
  await review("GREEN");await review("PURPLE");
  const yellowPath="/api/ops/yellow/week?week="+date;
  const yellowReview=async()=>{
   const r=await request(yellowPath,ROOT);assert.equal(r.status,200,await r.clone().text());const data=await r.json(),fingerprint=data.events.find(x=>x.id===id).yellowFingerprint;
   for(const action of ["prepare","printed"]){const w=await request(yellowPath,ROOT,{action,eventId:id,fingerprint,reviewed:true});assert.equal(w.status,200,await w.clone().text());}
  };
  await yellowReview();
  const bluePath="/api/ops/blue-zone?week="+date;
  const prepareBlue=async()=>{
   for(const action of ["prepare","printed"]){const current=await (await request(bluePath,ROOT)).json(),w=await request(bluePath,ROOT,{action,eventId:id,reviewKey:current.reviewKey});assert.equal(w.status,200,await w.clone().text());}
  };
  await prepareBlue();
  const alerts=async account=>{const r=await request("/api/ops/dispatch-alerts",account);assert.equal(r.status,200,await r.clone().text());return (await r.json()).alerts;};
  assert.deepEqual(await alerts(ROOT),[]);
  assert.deepEqual(await alerts(PLANNER),[]);
  for(const item of [green,purple])assert.equal((await quantity("/api/ops/kitchen/quantity",item,7,1)).status,200);
  assert.equal((await quantity("/api/ops/yellow/quantity",yellow,7,1)).status,200);
  // A changed saved Blue packing quantity also invalidates its preparation.
  const blue=await (await request(bluePath,ROOT)).json(),row=blue.rows.find(x=>x.events?.[id]);
  const changed=await request(bluePath,ROOT,{action:"set-quantity",eventId:id,itemId:row.id,quantity:20,halls:[{hall:"Main Hall",qty:20}],reviewKey:blue.reviewKey});
  assert.equal(changed.status,200,await changed.clone().text());
  for(const account of [ROOT,PLANNER]){
   const warnings=await alerts(account);assert.deepEqual(warnings.map(x=>x.zone).sort(),["BLUE","GREEN","PURPLE","YELLOW"]);
   assert.ok(warnings.every(x=>x.eventId===id&&x.status==="Needs reprint"&&Object.keys(x).length===5));
  }
  await review("GREEN");await review("PURPLE");await yellowReview();await prepareBlue();
  assert.deepEqual(await alerts(ROOT),[]);
 }finally{sql.close();}
});

test("Custom kitchen catalogue changes are inline-ready, restricted, and retain historical quantities",async()=>{
 const {sql,request}=await fixture();
 try{
  const department=sql.prepare("SELECT department FROM ops_kitchen_items WHERE zone='GREEN' AND active=1 LIMIT 1").get().department;
  const path="/api/ops/kitchen/catalog-item",data={action:"create",zone:"GREEN",department,name:"Synthetic custom item",unit:"Each"};
  assert.equal((await request(path,PLANNER,data)).status,403);
  let r=await request(path,ROOT,data);assert.equal(r.status,201,await r.clone().text());const id=(await r.json()).itemId;
  assert.equal((await request(path,ROOT,data)).status,409);
  assert.equal((await request(path,ROOT,{...data,action:"update",id,name:"Renamed custom"})).status,200);
  const doc=await load(request);doc.state.events.push(event(doc.state));assert.equal((await save(request,doc)).status,200);
  assert.equal((await request("/api/ops/kitchen/quantity",ROOT,{eventId:"event-example",itemId:id,session:"Breakfast",quantity:5,expectedRevision:0})).status,200);
  assert.equal((await request(path,ROOT,{...data,action:"update",id,name:"Renamed custom",unit:"Box"})).status,409);
  assert.equal((await request(path,ROOT,{action:"archive",zone:"GREEN",id})).status,409);
  assert.equal(sql.prepare("SELECT quantity FROM ops_kitchen_session_qty WHERE item_id=?").get(id).quantity,5);
  r=await request(path,ROOT,{...data,name:"Unused custom"});assert.equal(r.status,201);const unused=(await r.json()).itemId;
  assert.equal((await request(path,ROOT,{action:"archive",zone:"GREEN",id:unused})).status,200);
  assert.equal(sql.prepare("SELECT active FROM ops_kitchen_items WHERE item_id=?").get(unused).active,0);
  const yellowPath="/api/ops/yellow/item",category="Canapé & Service Accessories";
  r=await request(yellowPath,ROOT,{name:"Unused Yellow custom tray",unit:"Each",category});assert.equal(r.status,201);const y=(await r.json()).itemId;
  assert.equal((await request(yellowPath,ROOT,{action:"archive",id:y})).status,200);
  r=await request(yellowPath,ROOT,{name:"Used Yellow custom tray",unit:"Each",category});assert.equal(r.status,201);const used=(await r.json()).itemId;
  assert.equal((await request("/api/ops/yellow/quantity",ROOT,{eventId:"event-example",itemId:used,session:"Breakfast",quantity:3,expectedRevision:0})).status,200);
  assert.equal((await request(yellowPath,ROOT,{action:"archive",id:used})).status,409);
  assert.equal((await request(yellowPath,ROOT,{id:used,name:"Used Yellow custom tray",unit:"Box",category})).status,409);
 }finally{sql.close();}
});

test("Temporary packing items stay on one event and reject stale edits",async()=>{
 const {sql,request}=await fixture();
 try{
 const doc=await load(request),first=event(doc.state),second={...first,id:"event-second",no:"SECOND",title:"Second",date:doc.state.events[0]?.date||first.date};
 doc.state.events.push(first,second);assert.equal((await save(request,doc)).status,200);
 for(const zone of ["GREEN","PURPLE"]){
 const department=sql.prepare("SELECT department FROM ops_kitchen_items WHERE zone=? AND active=1 LIMIT 1").get(zone).department;
 const path="/api/ops/kitchen/event-item",data={action:"create",eventId:first.id,zone,department,name:"Event only "+zone,unit:"Each",quantity:4};
 const review=async eventId=>(await (await request("/api/ops/kitchen/zone-review/"+eventId+"?zone="+zone,ROOT)).json()).fingerprint;
 const before=await review(first.id),other=await review(second.id);
 assert.ok(before&&other);
 const r=await request(path,ROOT,data);assert.equal(r.status,200,await r.clone().text());const id=(await r.json()).itemId;
 assert.notEqual(await review(first.id),before);assert.equal(await review(second.id),other);
 assert.equal((await request(path,ROOT,data)).status,409);
 const read=async id=>(await request("/api/ops/kitchen/event/"+id,ROOT)).json();
 assert.ok((await read(first.id)).temporaryItems.some(i=>i.id===id));
 assert.equal((await read(second.id)).temporaryItems.length,0);
 assert.ok(!(await (await request("/api/ops/kitchen/catalog",ROOT)).json()).items.some(i=>i.id===id));
 const edit={...data,id,action:"quantity",quantity:7,previous:4};
 assert.equal((await request(path,ROOT,{...edit,eventId:second.id})).status,409);
 assert.equal((await request(path,ROOT,edit)).status,200);
 assert.equal((await request(path,ROOT,edit)).status,409);
 assert.equal((await read(first.id)).temporaryItems.find(i=>i.id===id).quantity,7);
 }
 }finally{sql.close();}
});
test("Permanent packing items stay in their own zone and temporary items stay off both catalogues",async()=>{
 const {request,sql}=await fixture();
 try{
 const doc=await load(request),e=event(doc.state);doc.state.events.push(e);assert.equal((await save(request,doc)).status,200);
 sql.prepare("INSERT INTO ops_event_sheet(event_id,updated_by) VALUES(?,?)").run(e.id,ROOT);
 const path="/api/ops/kitchen-requirements/"+e.id;
 const payload={name:"Blue test tote",unit:"Each",category:"Unit List",scope:"Permanent",recordType:"Blue Zone",destination:"blue-packing"};
 assert.equal((await request("/api/admin/extra-records",PLANNER,payload)).status,403);
 const blue=await request("/api/admin/extra-records",ROOT,payload);assert.equal(blue.status,201,await blue.clone().text());
 const yellow=await request("/api/ops/yellow/item",ROOT,{name:"Yellow test tray",category:"Canapé & Service Accessories",unit:"Each"});assert.equal(yellow.status,201);
 const data=await (await request(path,ROOT)).json();
 assert.deepEqual(data.catalogue.filter(i=>i.name===payload.name).map(i=>i.zone),["BLUE"]);
 assert.deepEqual(data.catalogue.filter(i=>i.name==="Yellow test tray").map(i=>i.zone),["YELLOW"]);
 const rows=["BLUE","YELLOW"].map(zone=>({zone,name:"Temporary "+zone,unit:"Each",qty:3,eventOnly:true}));
 const saved=await request(path,ROOT,{expectedRevision:data.revision,rows});assert.equal(saved.status,200,await saved.clone().text());
 const after=await (await request(path,ROOT)).json();assert.equal(after.rows.filter(i=>i.eventOnly).length,2);
 assert.ok(!after.catalogue.some(i=>i.name.startsWith("Temporary ")));
 const view=await (await request("/api/ops/blue-zone?week="+e.date,ROOT)).json();
 assert.ok(view.rows.some(i=>i.name.includes("Temporary BLUE")&&i.events[e.id]?.qty===3));
 assert.ok(view.yellowRows.some(i=>i.name.includes("Temporary YELLOW")&&i.events[e.id]?.qty===3));
 }finally{sql.close();}
});test("Proposal release maps names, contact, timed meal, counts and menu to the same authorised event and history",async()=>{
 const {sql,request,DB}=await fixture();
 try{
  const {createPlanningEventFromSheet}=await import("../weekly-planning.mjs");
  const {defaults}=await import("../public/permissions.mjs");
  const doc=await load(request);
  const data={date:doc.state.plans[0].start,title:"Sample",venueId:"1",hall:"Main Hall",eventType:"Wedding",
   brideName:"First",groomName:"Second",clientContactEmail:"test@example.test",clientContactName:"Test",clientContactPhone:"123",
   sessions:[{name:"Dinner",pax:75,children:5,drinksPax:65,sessionTime:"18:00",hall:"Main Hall"}],
   menus:[{session:"Dinner",course:"Main Course",dishes:["Sample dish"]}]};
  const created=await createPlanningEventFromSheet(DB,{id:ROOT,role:"Admin",permissions:defaults("Admin")},{role:"OPM"},data,true);
  assert.equal(created.ok,true,created.error);
  const read=await (await request("/api/ops/event-sheet/"+created.id,ROOT)).json();
  assert.equal(read.sheet.data.eventInfo.clientContactEmail,data.clientContactEmail);
  assert.equal(read.sheet.data.eventInfo.sessions[0].children,5);
  assert.equal(read.sheet.data.menus[0].dishes[0],"Sample dish");
  const next=await load(request),e=next.state.events.find(x=>x.id===created.id);
  assert.equal(e.sessions[0].drinksPax,65);assert.equal(e.sessions[0].sessionTime,"18:00");
  assert.equal(e.brideName,"First");assert.equal(e.groomName,"Second");
  const path="/api/ops/event-sheet/"+created.id+"?history=1";
  assert.equal((await (await request(path,ROOT)).json()).data.clientContactPhone,undefined);
  assert.equal((await (await request(path,ROOT)).json()).data.eventInfo.clientContactPhone,"123");
  assert.notEqual((await request(path,BART)).status,200);
 }finally{sql.close()}
});

test("Planning inline edits sync draft sheet fields and protect approved records",async()=>{
 const {request,sql}=await fixture();
 try{
  const doc=await load(request),e=event(doc.state);doc.state.events.push(e);
  assert.equal((await save(request,doc)).status,200);
  const info={date:e.date,title:e.title,eventNo:e.no||"1",venueId:e.venueId,venueName:"",hall:"",arrivalTime:"",dayName:"",dayPhone:"",sessions:[{name:"Breakfast",pax:120,hall:"Main Hall",pack:"No drinks"}]};
  sql.prepare("INSERT INTO ops_event_sheet(event_id,revision,status,payload,updated_by) VALUES(?,1,'Draft',?,?)").run(e.id,JSON.stringify({eventInfo:info,specialRequests:"Keep this"}),ROOT);
  let current=await load(request),path="/api/planning/event/"+e.id+"/inline";
  const edit=body=>request(path,ROOT,{revision:current.revision,...body});
  let result=await edit({field:"sessionPax",sessionName:"Breakfast",value:150});
  assert.equal(result.status,200,await result.clone().text());
  current=await load(request);assert.equal(current.state.events[0].sessions[0].pax,150);
  const readSheet=()=>JSON.parse(sql.prepare("SELECT payload FROM ops_event_sheet WHERE event_id=?").get(e.id).payload);
  assert.equal(readSheet().eventInfo.sessions[0].pax,150);assert.equal(readSheet().specialRequests,"Keep this");
  result=await edit({field:"sessionChildren",sessionName:"Breakfast",value:30});assert.equal(result.status,200);
  current=await load(request);
  assert.equal((await edit({field:"sessionPax",sessionName:"Breakfast",value:20})).status,422);
  assert.equal((await edit({field:"sessionChildren",sessionName:"Breakfast",value:null})).status,200);
  current=await load(request);assert.equal(readSheet().eventInfo.sessions[0].children,undefined);
  assert.equal((await edit({field:"title",value:"Updated title"})).status,200);
  current=await load(request);assert.equal(readSheet().eventInfo.title,"Updated title");
  assert.equal((await request(path,ROOT,{revision:current.revision-1,field:"title",value:"Stale"})).status,409);
  sql.prepare("UPDATE ops_event_sheet SET status='Final' WHERE event_id=?").run(e.id);
  result=await edit({field:"title",value:"Blocked"});assert.equal(result.status,409);
  assert.equal((await result.json()).error,"APPROVED_RECORD_REVIEW_REQUIRED");
  assert.equal(readSheet().eventInfo.title,"Updated title");
  assert.equal((await request(path,PLANNER,{revision:current.revision,field:"title",value:"Forbidden"})).status,403);
 }finally{sql.close();}
});
