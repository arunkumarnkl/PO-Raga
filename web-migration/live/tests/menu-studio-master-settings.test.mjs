import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {DatabaseSync} from "node:sqlite";
import {menuAdminRoute} from "../menu-admin.mjs";
import {defaults,normalizePermissions,can} from "../public/permissions.mjs";
const read=name=>fs.readFileSync(new URL("../migrations/"+name,import.meta.url),"utf8");
const ROOT="https://ragasaan.example";
function fixture({recipes=false}={}){
 const sql=new DatabaseSync(":memory:");
 sql.exec("PRAGMA foreign_keys=ON");
 for(const file of ["0001_auth.sql","0019_menu_studio_foundation.sql","0020_menu_master_settings.sql"])sql.exec(read(file));
 if(recipes)for(const file of ["20261127_recipe_book_master_uids.sql","20261127b_automatic_menu_recipe_ids.sql"])sql.exec(read(file));
 sql.prepare("INSERT INTO auth_users(id,username,password_hash,role,must_reset,created_at) VALUES(?,?,?,?,?,?)")
  .run("admin-test","admin-test","fixture","Admin",0,1);
 const DB={prepare(query){
  const stmt=sql.prepare(query);const make=args=>({
   bind(...values){return make(values);},
   first:async()=>stmt.get(...args)||null,
   all:async()=>({results:stmt.all(...args)}),
   run:async()=>({meta:{changes:Number(stmt.run(...args).changes)}})
  });
  return make([]);
 }};
 const admin={id:"admin-test",role:"Admin",policyRole:"Admin",permissions:defaults("Admin"),must_reset:0};
 const planner={id:"planner-test",role:"Standard user",policyRole:"Planner",permissions:defaults("Planner"),must_reset:0};
 const send=(path,user=admin,method="GET",data=null,csrf=true)=>menuAdminRoute(
  new Request(ROOT+path,{method,headers:{"Content-Type":"application/json",Origin:ROOT},...(data?{body:JSON.stringify(data)}:{})}),
  {DB},user,()=>csrf);
 return {sql,admin,planner,send};
}
test("Menu Studio roles are in unified matrix and Admin keeps all rights with older policies",()=>{
 const p=defaults("Admin");
 for(const feature of ["menuEvents","menuMaster","menuTemplates","menuClients","menuAdmin"])
  assert.deepEqual(p[feature],["view","add","edit","delete"]);
 const previous={planning:["view"],accounts:["view"]};
 const normal=normalizePermissions(previous,"Admin");
 assert.equal(can({role:"Admin",policyRole:"Admin",permissions:normal},"menuAdmin","edit"),true);
 assert.deepEqual(defaults("Planner").menuMaster,[],"Planner is not granted master edits by default");
 assert.throws(()=>normalizePermissions({menuAdmin:["view"]},"Planner"),/INVALID_PERMISSIONS/);
});
test("Protected Menu dish database supports create, search, edit and archive with revision checks",async()=>{
 const f=fixture({recipes:true});
 try{
  let r=await f.send("/api/menu/admin/dishes",f.planner);
  assert.equal(r.status,403);
  r=await f.send("/api/menu/admin/dishes",f.admin,"POST",{dish:{
   name:"Sample Dish",category:"Starter",subcategory:"Canapé",desc:"Sample description",
   allergens:["Milk","Gluten"],mayContain:["Soya"],dietaryType:"vegetarian"}},false);
  assert.equal(r.status,403,"Creation must require CSRF");
  r=await f.send("/api/menu/admin/dishes",f.admin,"POST",{dish:{
   name:"Sample Dish",category:"Starter",subcategory:"Canapé",desc:"Sample description",
   allergens:["Milk","Gluten"],mayContain:["Soya"],dietaryType:"vegetarian"}});
  assert.equal(r.status,201);
  const created=await r.json();
  assert.ok(created.id);
  r=await f.send("/api/menu/admin/dishes?q=Sample");
  let found=await r.json();
  assert.equal(found.dishes.length,1);assert.deepEqual(found.dishes[0].mayContain,["Soya"]);
  r=await f.send("/api/menu/admin/dishes/"+created.id,f.admin,"PATCH",{
   expectedRevision:1,dish:{name:"Sample Dish Revised",category:"Starter",allergens:["Milk"],mayContain:[],dietaryType:"not specified"}
  });
  assert.equal(r.status,200);
  r=await f.send("/api/menu/admin/dishes/"+created.id,f.admin,"PATCH",{
   expectedRevision:1,dish:{name:"Stale",category:"Starter"}});
  assert.equal(r.status,409,"Stale edits must not overwrite newer changes");
  r=await f.send("/api/menu/admin/dishes/"+created.id,f.admin,"DELETE",{expectedRevision:2});
  assert.equal(r.status,200);
  found=await (await f.send("/api/menu/admin/dishes?q=Sample")).json();
  assert.equal(found.dishes.length,0,"Archived dishes are hidden from active menu list");
  assert.equal(f.sql.prepare("SELECT count(*) n FROM ms_audit_log").get().n,3);
 }finally{f.sql.close();}
});
test("Menu Studio shared settings enforce feature permissions, CSRF and optimistic revisions",async()=>{
 const f=fixture();
 try{
  let r=await f.send("/api/menu/admin/settings?key=printing-rules",f.planner);
  assert.equal(r.status,403);
  r=await f.send("/api/menu/admin/settings?key=printing-rules",f.admin,"PATCH",{expectedRevision:0,value:{summary:"a4"}},false);
  assert.equal(r.status,403);
  r=await f.send("/api/menu/admin/settings?key=printing-rules",f.admin,"PATCH",{expectedRevision:0,value:{summary:"a4"}});
  assert.equal(r.status,200);
  r=await f.send("/api/menu/admin/settings?key=printing-rules");
  assert.deepEqual((await r.json()).value,{summary:"a4"});
  r=await f.send("/api/menu/admin/settings?key=printing-rules",f.admin,"PATCH",{expectedRevision:0,value:{summary:"a8"}});
  assert.equal(r.status,409);
  r=await f.send("/api/menu/admin/settings?key=printing-rules",f.admin,"PATCH",{expectedRevision:1,value:{summary:"a8"}});
  assert.equal(r.status,200);
  r=await f.send("/api/menu/admin/settings?key=unapproved",f.admin);
  assert.equal(r.status,422);
  const overview=await(await f.send("/api/menu/admin/overview")).json();
  assert.deepEqual(overview.counts,{dishes:0,settings:1,events:0,pendingMenus:0});
  assert.equal(overview.migrated,false,"No menu KPI is published until a verified import is committed");
 }finally{f.sql.close();}
});


test("Migrated event archive is read-only and invisible to unassigned planners",async()=>{
 const f=fixture();
 try{
  f.sql.prepare("INSERT INTO ms_events(id,name,event_date,venue,status,event_json) VALUES(?,?,?,?,?,?)")
    .run("historic-1","Old dinner menu","2026-11-20","Example venue","approved",JSON.stringify({sessions:[{name:"Dinner"}],eventRecords:[{name:"Starter"}]}));
  let r=await f.send("/api/menu/admin/events",f.planner);
  assert.equal(r.status,403,"Planner cannot browse unmatched historical menus");
  r=await f.send("/api/menu/admin/events",f.admin);
  assert.equal(r.status,200);
  const data=await r.json();
  assert.equal(data.events[0].id,"historic-1");
  assert.equal(data.readOnly,true);
  r=await f.send("/api/menu/admin/events/historic-1",f.admin);
  assert.equal(r.status,200);
  const saved=await r.json();
  assert.equal(saved.event.eventData.sessions[0].name,"Dinner");
  assert.equal(saved.mapped,false);
  r=await f.send("/api/menu/admin/events/historic-1",f.planner);
  assert.equal(r.status,403);
 }finally{f.sql.close();}
});
