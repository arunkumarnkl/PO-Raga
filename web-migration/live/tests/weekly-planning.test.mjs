import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {DatabaseSync} from "node:sqlite";
import {sha256Hex} from "../auth.mjs";
import worker from "../worker.mjs";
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
 return {sql,request};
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
const save=async(request,doc,id=ROOT)=>request("/api/planning",id,{revision:doc.revision,state:{...doc.state,suppliers:doc.state.supplierProfiles}});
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
  assert.equal(E.weeklyAllocation(doc.state,doc.state.plans[0],{readyOnly:true}).length,1);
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
test("Venue profiles use the existing D1 venue IDs and Blue Zone adds only missing catalog items",async()=>{
 const {sql,request}=await fixture();
 try{
  let doc=await load(request);doc.state.venueProfiles["1"]={hire:"Only Linen",band:"Premium",halls:["Auditorium"],facilities:{Ice:{status:"Provided",amount:20}}};
  assert.equal((await save(request,doc)).status,200);
  const poOptions=await (await request("/api/po/options",ROOT)).json();
  assert.equal(poOptions.venues[0].hire,"Only Linen");
  assert.equal(poOptions.venues[0].facilities.Ice.amount,20);
  const preview=await (await request("/api/planning/warehouse-catalog",ROOT)).json();
  assert.ok(preview.items.some(x=>x.name==="Ramekins"&&x.source==="Unit"));
  assert.ok(preview.items.some(x=>x.name==="Coke 1.5 L"&&x.qtyPerCase===6));
  assert.equal((await request("/api/planning/warehouse-catalog",ROOT,{expectedRevision:100})).status,409);
  const applied=await (await request("/api/planning/warehouse-catalog",ROOT,{expectedRevision:preview.revision})).json();
  assert.equal(applied.added,preview.items.length);
  const repeat=await (await request("/api/planning/warehouse-catalog",ROOT)).json();
  assert.deepEqual(repeat.items,[]);
  const current=JSON.parse(sql.prepare("SELECT payload FROM po_master_snapshots WHERE dataset='ingredients'").get().payload);
  assert.deepEqual(current.slice(0,templates.ingredients.length),templates.ingredients);
  assert.equal(sql.prepare("SELECT count(*) AS n FROM po_master_audit").get().n,1);
 }finally{sql.close();}
});
