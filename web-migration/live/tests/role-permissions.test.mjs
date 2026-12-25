import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {DatabaseSync} from "node:sqlite";
import {defaults,can,normalizePermissions} from "../public/permissions.mjs";
import {hashPassword,randomToken,sha256Hex} from "../auth.mjs";
import worker from "../worker.mjs";

const root="11111111-1111-4111-8111-111111111111",admin="22222222-2222-4222-8222-222222222222",staff="33333333-3333-4333-8333-333333333333",bart="44444444-4444-4444-8444-444444444444",order="55555555-5555-4555-8555-555555555555";
const origin="https://po.test",time=()=>Math.floor(Date.now()/1000);
const temp="long secure passphrase number 4721";
function fixture(){
 const sql=new DatabaseSync(":memory:");
 sql.exec("PRAGMA foreign_keys=ON");
 for(const file of fs.readdirSync(new URL("../migrations/",import.meta.url)).filter(name=>name.endsWith(".sql")).sort())sql.exec(fs.readFileSync(new URL("../migrations/"+file,import.meta.url),"utf8"));
 const d1={
  prepare(query){
   const stmt=sql.prepare(query);
   const make=args=>({bind(...values){return make(values);},async first(){return stmt.get(...args)||null;},async all(){return {results:stmt.all(...args)};},async run(){return {meta:{changes:Number(stmt.run(...args).changes)}};}});
   return make([]);
  },
  async batch(stmts){
   sql.exec("BEGIN");
   try{const results=[];for(const stmt of stmts)results.push(await stmt.run());sql.exec("COMMIT");return results;}
   catch(e){sql.exec("ROLLBACK");throw e;}
  }
 };
 return {sql,env:{DB:d1,AUTH_RATE_SECRET:"synthetic-only-private-key-long-enough"}};
}
async function seed(sql){
 const password=await hashPassword(temp),users=new Map();
 for(const [id,name,role] of [[root,"owner","Admin"],[admin,"secondadmin","Admin"],[staff,"event.team","Standard user"],[bart,"bar.team","Bartenders"]]){
  sql.prepare("INSERT INTO auth_users VALUES (?,?,?,?,?,?)").run(id,name,password,role,0,time());
  const token=randomToken(),csrf=randomToken();sql.prepare("INSERT INTO auth_sessions VALUES (?,?,?,?,?)").run(await sha256Hex(token),id,csrf,time()+3600,time());
  users.set(id,{Cookie:"ragasaan_session="+token,"X-CSRF-Token":csrf});
 }
 sql.prepare("INSERT INTO auth_setup VALUES (1,?,?)").run(root,time());
 sql.prepare("INSERT INTO po_orders VALUES (?,?,?,?,?,?,'Draft','{}','{}',1,?,?)").run(order,"RAG-2026-00001",staff,"Event","2026-11-16","Example Hall",time(),time());
 sql.prepare("INSERT INTO po_order_revisions VALUES (?,1,?,'{}','{}',?)").run(order,staff,time());
 sql.prepare("INSERT INTO po_master_snapshots (dataset,payload,imported_at,row_count) VALUES ('recipe',?,CURRENT_TIMESTAMP,1)").run(JSON.stringify([["Category","Name","172"],["","","Lime Juice"],["Mocktails","Lime Soda",10]]));
 return users;
}
const req=(env,path,auth={},method="GET",body)=>worker.fetch(new Request(origin+path,{method,headers:{Origin:origin,...auth,...(body?{"Content-Type":"application/json"}:{})},...(body?{body:JSON.stringify(body)}:{})}),env);

test("Permission defaults preserve role scope, and invalid or elevated definitions are rejected",()=>{
 assert.equal(can({role:"Admin"},"accounts","delete"),true);
 assert.equal(can({role:"Standard user"},"orders","edit"),true);
 assert.equal(can({role:"Bartenders"},"recipeBook"),true);
 assert.equal(can({role:"Bartenders"},"orders"),false);
 assert.throws(()=>normalizePermissions({accounts:["view"]}),/INVALID_PERMISSIONS/);
 assert.throws(()=>normalizePermissions({orders:["delete"]}),/VIEW_PERMISSION_REQUIRED/);
 assert.throws(()=>normalizePermissions({word:["view"]}),/VIEW_PERMISSION_REQUIRED/);
 assert.throws(()=>normalizePermissions({ingredients:["view","delete"]}),/INVALID_PERMISSIONS/);
});
test("Account deletion is Admin-only, revokes sessions, frees the username and keeps PO ownership",async()=>{
 const {sql,env}=fixture();
 try{
  const h=await seed(sql),url="/api/admin/users/"+staff;
  assert.equal((await req(env,url,{},"DELETE")).status,401);
  assert.equal((await req(env,url,h.get(bart),"DELETE")).status,403);
  assert.equal((await req(env,url,{Cookie:h.get(admin).Cookie},"DELETE")).status,403);
  assert.equal((await req(env,url,{...h.get(admin),Origin:"https://other.test"},"DELETE")).status,403);
  assert.equal((await (await req(env,"/api/admin/users/"+root,h.get(admin),"DELETE")).json()).error,"PROTECTED_ADMIN_ACCOUNT");
  assert.equal((await (await req(env,"/api/admin/users/"+admin,h.get(admin),"DELETE")).json()).error,"CANNOT_DELETE_SELF");
  assert.equal((await req(env,url,h.get(admin),"DELETE")).status,200);
  assert.equal((await req(env,url,h.get(admin),"DELETE")).status,404);
  assert.equal((await req(env,"/api/auth/me",h.get(staff))).status,401);
  assert.equal((await req(env,"/api/auth/login",{},"POST",{username:"event.team",password:temp})).status,401);
  assert.equal(sql.prepare("SELECT count(*) AS c FROM auth_sessions WHERE user_id=?").get(staff).c,0);
  assert.equal(sql.prepare("SELECT password_hash FROM auth_users WHERE id=?").get(staff).password_hash,"!");
  assert.equal(sql.prepare("SELECT deleted_by FROM auth_user_deletions WHERE user_id=?").get(staff).deleted_by,admin);
  assert.equal(sql.prepare("SELECT count(*) AS c FROM auth_events WHERE action=?").get("user_deleted:"+staff).c,1);
  assert.equal(sql.prepare("SELECT created_by FROM po_orders WHERE id=?").get(order).created_by,staff);
  assert.equal(sql.prepare("SELECT changed_by FROM po_order_revisions WHERE order_id=?").get(order).changed_by,staff);
  assert.equal((await req(env,"/api/po/orders/"+order,h.get(admin))).status,200);
  const active=await (await req(env,"/api/admin/users",h.get(admin))).json();
  assert.equal(active.users.find(x=>x.id===root).protected,1);
  assert.ok(!active.users.some(x=>x.id===staff));
  assert.equal((await req(env,"/api/admin/users",h.get(admin),"POST",{username:"event.team",password:temp})).status,201);
 }finally{sql.close();}
});
test("Saved role permissions apply to current sessions, enforce individual actions, and cannot widen PO ownership",async()=>{
 const {sql,env}=fixture();
 try{
  const h=await seed(sql),path="/api/admin/roles",owner=h.get(admin),user=h.get(staff);
  const body={role:"Standard user",expectedRevision:0,permissions:{orders:["view"],recipes:["view"]}};
  const original=await (await req(env,path,owner)).json();
  assert.deepEqual(original.roles.find(x=>x.role==="Standard user").permissions,defaults("Standard user"));
  assert.equal((await req(env,path,user,"POST",body)).status,403);
  assert.equal((await req(env,path,{Cookie:owner.Cookie},"POST",body)).status,403);
  assert.equal((await req(env,path,owner,"POST",{...body,role:"Admin",permissions:defaults("Admin")})).status,200);
  assert.equal((await req(env,path,owner,"POST",body)).status,200);
  assert.equal((await req(env,path,owner,"POST",body)).status,409);
  assert.equal((await (await req(env,"/api/auth/me",user)).json()).permissions.orders.length,1);
  assert.equal((await req(env,"/api/po/orders/"+order,user)).status,200);
  for(const [suffix,method] of [["","POST"],["/"+order,"PATCH"],["/"+order+"/cancel","POST"],["/"+order+"/restore","POST"],["/"+order+"/docx","POST"],["/"+order+"/preview","GET"]])assert.equal((await req(env,"/api/po/orders"+suffix,user,method,method==="GET"?undefined:{})).status,403);
  assert.equal((await req(env,"/api/catalog/recipes",user)).status,403);
  assert.equal((await req(env,"/api/catalog/recipes?management=1",user)).status,200);
  assert.equal((await req(env,"/api/admin/studio/master/recipe",user)).status,503,"reading recipe master is granted, but test has no ingredient master");
  assert.equal((await req(env,"/api/admin/studio/master/recipe",user,"PATCH",{index:2,expectedRevision:0,changes:{"2":12}})).status,403);
  const bartender=h.get(bart);
  assert.equal((await req(env,path,owner,"POST",{role:"Bartenders",expectedRevision:0,permissions:{orders:["view","edit","delete"],recipes:["view","edit"]}})).status,200);
  assert.equal((await req(env,"/api/po/orders/"+order,bartender)).status,403);
  assert.equal((await req(env,"/api/admin/studio/master/recipe",bartender,"PATCH",{index:2,expectedRevision:0,changes:{"2":12}})).status,200);
  assert.equal((await req(env,"/api/admin/studio/master/recipe",bartender,"POST",{operation:"add",expectedRevision:1,category:"Mocktails",name:"Other"})).status,403);
  assert.equal((await req(env,"/api/admin/users",bartender)).status,403);
 }finally{sql.close();}
});

test("Only an authenticated administrator can upload branding, and signed-in roles share the saved logo",async()=>{
 const {sql,env}=fixture(),url="/api/po/company-logo";
 try{
  const h=await seed(sql),logo="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAwAAAAFCAIAAAD+GJp4AAAAxElEQVR4AQG5AEb/AF4thl4thl4thl4thl4thl4thl4thl4thl4thl4thl4thl4thgBeLYZeLYZeLYbEl0LEl0LEl0LEl0LEl0LEl0LEl0LEl0LEl0IAXi2GXi2GXi2GxJdCxJdCxJdCxJdCxJdCxJdCxJdCxJdCxJdCAF4thl4thl4thsSXQsSXQsSXQsSXQsSXQsSXQsSXQsSXQsSXQgBeLYZeLYZeLYbEl0LEl0LEl0LEl0LEl0LEl0LEl0LEl0LEl0KHu1OtCRCxGQAAAABJRU5ErkJggg==";
  assert.equal((await req(env,url)).status,401);
  assert.deepEqual(await (await req(env,url,h.get(staff))).json(),{ok:true,logo:null});
  assert.equal((await req(env,url,h.get(staff),"POST",{logo})).status,403);
  assert.equal((await req(env,url,{Cookie:h.get(admin).Cookie},"POST",{logo})).status,403);
  for(const bad of ["https://example.test/logo.png","data:image/svg+xml;base64,PHN2Zz4=",logo.replace("image/png","image/jpeg"),"data:image/png;base64,AAAA"]){
   assert.equal((await req(env,url,h.get(admin),"POST",{logo:bad})).status,422);
  }
  assert.equal((await req(env,url,h.get(admin),"POST",{logo:"a".repeat(525000)})).status,413);
  assert.equal((await req(env,url,h.get(admin),"POST",{logo})).status,200);
  assert.deepEqual(await (await req(env,url,h.get(staff))).json(),{ok:true,logo});
  assert.equal(sql.prepare("SELECT updated_by FROM po_company_logo").get().updated_by,admin);
  assert.equal(sql.prepare("SELECT count(*) AS n FROM auth_events WHERE action='po_company_logo_updated'").get().n,1);
 }finally{sql.close();}
});

test("The app defaults to Top Tabs and Plain White/Black; only admins may change shared appearance",async()=>{
 const {sql,env}=fixture(),url="/api/po/workspace-settings";
 try{
  const h=await seed(sql),wizardDefaults={advisory:true,reuseIds:["SG10","SG22","SG11","SG19","SG20"]},choice={navigation:"workbench",theme:"plum",wizardDefaults:{advisory:false,reuseIds:["SG10"]}};
  assert.equal((await req(env,url)).status,401);
  assert.deepEqual(await (await req(env,url,h.get(staff))).json(),{ok:true,navigation:"tabs",theme:"grey",wizardDefaults});
  assert.equal((await req(env,url,h.get(staff),"POST",choice)).status,403);
  assert.equal((await req(env,url,{Cookie:h.get(admin).Cookie},"POST",choice)).status,403);
  assert.equal((await req(env,url,h.get(admin),"POST",{navigation:"fake",theme:"sage"})).status,422);
  assert.equal((await req(env,url,h.get(admin),"POST",choice)).status,200);
  assert.deepEqual(await (await req(env,url,h.get(bart))).json(),{ok:true,...choice});
  assert.equal(sql.prepare("SELECT updated_by FROM po_workspace_settings").get().updated_by,admin);
 }finally{sql.close();}
});

test("A supplier price import is permissioned, revision-checked, audited and keyed by source and ingredient",async()=>{
 const {sql,env}=fixture(),url="/api/admin/studio/master/po_supplier_prices";
 try{
  const h=await seed(sql),seedMaster=sql.prepare("INSERT INTO po_master_snapshots(dataset,payload,imported_at,row_count) VALUES(?,?,CURRENT_TIMESTAMP,?)");
  seedMaster.run("ingredients",JSON.stringify([["id","item"],[54,"Still Water"]]),1);
  seedMaster.run("vendor_data",JSON.stringify([["id","vendor_name","planning_types"],[19,"Champers","DRINKS"]]),1);
  seedMaster.run("po_supplier_prices",JSON.stringify([["Source","ingredient_id","net_price","price_basis","updated_at"],["Champers",54,10,"Pack",""]]),1);
  const master=await (await req(env,url,h.get(admin))).json();
  assert.equal(master.ingredientNames["54"],"Still Water");
  const purchase={ingredientId:"54",source:"Champers",basis:"Pack",price:12.5},add={...purchase,source:"Unit",basis:"Single",price:1.25};
  const post={operation:"price-import",expectedRevision:master.revision,rows:[purchase,add]};
  assert.equal((await req(env,url,h.get(staff),"POST",post)).status,403);
  assert.equal((await req(env,url,h.get(admin),"POST",{...post,rows:[purchase,purchase]})).status,422);
  assert.equal((await req(env,url,h.get(admin),"POST",{...post,rows:[{...purchase,ingredientId:"99"}]})).status,422);
  const result=await req(env,url,h.get(admin),"POST",post);
  assert.equal(result.status,200);
  assert.equal((await result.json()).updated,2);
  assert.equal((await req(env,url,h.get(admin),"POST",post)).status,409);
  const updated=await (await req(env,url,h.get(admin))).json();
  assert.deepEqual(updated.rows.map(row=>row.slice(0,4)),[["Champers","54",12.5,"Pack"],["Unit","54",1.25,"Single"]]);
  assert.equal(sql.prepare("SELECT operation FROM po_master_audit WHERE dataset='po_supplier_prices'").get().operation,"publish:price-import");
  assert.equal(sql.prepare("SELECT snapshot_json FROM po_orders WHERE id=?").get(order).snapshot_json,"{}");
 }finally{sql.close();}
});

test("login account list and edit use one server route for the stored login and Planning access",async()=>{
 const {sql,env}=fixture();
 try{
  const h=await seed(sql),url="/api/admin/users/"+staff,headers=h.get(admin);
  const changed=await req(env,url,headers,"PATCH",{username:"event.updated",role:"Standard user",planningRole:"GM"});
  assert.equal(changed.status,200);
  const account=(await (await req(env,"/api/admin/users",headers)).json()).users.find(x=>x.id===staff);
  assert.equal(account.username,"event.updated");
  assert.equal(account.role,"Standard user");
  assert.equal(account.planning_role,"GM");
  assert.equal(sql.prepare("SELECT created_by FROM po_orders WHERE id=?").get(order).created_by,staff);
  assert.equal(sql.prepare("SELECT count(*) AS n FROM auth_sessions WHERE user_id=?").get(staff).n,0);
  assert.equal((await req(env,url,headers,"PATCH",{role:"Bartenders",planningRole:"GM"})).status,422);
  assert.equal((await req(env,url,headers,"PATCH",{role:"Standard user",planningRole:"",username:"owner"})).status,409);
  assert.equal((await req(env,"/api/admin/users/"+root,headers,"PATCH",{role:"Admin",username:"new-owner"})).status,403);
  assert.equal((await req(env,url,headers,"PATCH",{role:"Standard user",planningRole:""})).status,200);
  assert.equal(sql.prepare("SELECT role FROM weekly_planning_members WHERE user_id=?").get(staff),undefined);
 }finally{sql.close();}
});

test("bad stored policy does not prevent loading the other permission cards or grant access",async()=>{
 const {sql,env}=fixture();
 try{
  const h=await seed(sql);
  sql.prepare("INSERT INTO auth_role_permissions(role,permissions_json,revision,updated_by,updated_at) VALUES (?,?,?,?,?)")
   .run("Standard user",JSON.stringify({accounts:["view"]}),1,admin,time());
  const response=await req(env,"/api/admin/roles",h.get(admin));
  assert.equal(response.status,200);
  const {roles}=await response.json(),affected=roles.find(x=>x.role==="Standard user");
  assert.equal(affected.needsRepair,true);
  assert.deepEqual(affected.permissions,defaults(""));
  assert.equal(roles.find(x=>x.role==="Bartenders").permissions.recipeBook[0],"view");
 }finally{sql.close();}
});

test("Director and Finance policies are editable without relaxing protected account controls",async()=>{
 const {sql,env}=fixture();
 try{
  const h=await seed(sql),owner=h.get(admin),planner=h.get(staff),finance=h.get(bart);
  sql.prepare("INSERT INTO weekly_planning_members (user_id,role) VALUES (?,?)").run(staff,"GM");
  sql.prepare("INSERT INTO auth_staff_access(user_id,finance) VALUES (?,1)").run(bart);
  const hBefore=await (await req(env,"/api/auth/me",planner)).json();assert.equal(hBefore.policyRole,"GM");assert.equal(hBefore.planningOnly,true);
  const save=(role,permissions,expectedRevision=0)=>req(env,"/api/admin/roles",owner,"POST",{role,permissions,expectedRevision});
  assert.equal((await save("GM",{planning:["view"],staffTiming:["view"]})).status,200);
  assert.equal((await req(env,"/api/planning",planner,"POST",{})).status,403);
  assert.equal((await save("Finance",{planning:["view"],staffTiming:["view"],orders:["view","edit"],word:["view"]})).status,200);
  const p=await (await req(env,"/api/auth/me",finance)).json();
  assert.ok(p.permissions.orders.includes("edit"));
  assert.equal((await req(env,"/api/admin/roles",finance)).status,403);
  assert.equal((await save("Admin",{planning:["view"]})).status,200);
  assert.equal((await req(env,"/api/admin/roles",owner)).status,200);
 }finally{sql.close();}
});

test("Section appearance can override and inherit the app-wide theme",async()=>{
 const {sql,env}=fixture();
 try{
  const h=await seed(sql),owner=h.get(admin),url="/api/po/workspace-settings";
  const set=(scope,theme)=>req(env,url,owner,"POST",{scope,theme,navigation:"tabs"});
  assert.equal((await set("workspace","grey")).status,200);
  assert.deepEqual((await (await set("linen","dark")).json()).sectionThemes,{linen:"dark"});
  assert.equal((await (await req(env,url,h.get(staff))).json()).theme,"grey");
  assert.equal((await (await set("linen","inherit")).json()).sectionThemes,undefined);
 }finally{sql.close();}
});

test("Planner full and planning-only profiles enforce their PO boundary",()=>{
 const full=defaults("Standard user"),restricted=defaults("Planner");
 assert.deepEqual(full.orders,["view","add","edit","delete"]);
 assert.deepEqual(restricted.orders,[]);
 assert.ok(restricted.planning.includes("edit"));
 assert.ok(restricted.eventSheets.includes("add"));
 const escalated={policyRole:"Planner",role:"Standard user",permissions:{...restricted,orders:["view","add"],word:["view"]}};
 assert.equal(can(escalated,"orders","view"),false);
 assert.equal(can(escalated,"word","view"),false);
 assert.throws(()=>normalizePermissions({...restricted,orders:["view","add"]},"Planner"),/PLANNING_ONLY_ACCESS_RESTRICTED/);
 assert.equal(can({policyRole:"Standard user",role:"Standard user",permissions:full},"orders","edit"),true);
});

test("Merged Planner role card retains two selectable profiles and per-user PO switch",()=>{
 const adminUI=fs.readFileSync(new URL("../public/admin-ui.mjs",import.meta.url),"utf8");
 const appUI=fs.readFileSync(new URL("../public/app.mjs",import.meta.url),"utf8");
 assert.match(adminUI,/if\(row\.role==="Planner"\)continue/);
 assert.match(adminUI,/roleProfileSelect\.append/);
 assert.match(adminUI,/new Option\("Planning \+ Purchase Orders"/);
 assert.match(adminUI,/new Option\("Planning only · no PO"/);
 assert.match(appUI,/plannerPO\.type="checkbox"/);
 assert.match(appUI,/newPlannerPO\.type="checkbox"/);
 assert.match(appUI,/effectiveLevel\(\)/);
 assert.match(appUI,/values\.role==="Planner"&&!newPlannerPO\.checked/);
});

test("Reports have an independent view permission without widening Planning access",()=>{for(const role of ["Standard user","Planner","GM","Finance"]){const profile={role,policyRole:role,permissions:defaults(role)};assert.equal(can(profile,"reports"),true);assert.equal(can({...profile,permissions:{...profile.permissions,reports:[]}},"reports"),false);assert.equal(can({...profile,permissions:{...profile.permissions,planning:[]}},"reports"),false);}assert.equal(can({role:"Bartenders",permissions:defaults("Bartenders")},"reports"),false);const old=defaults("Planner");delete old.reports;assert.deepEqual(normalizePermissions(old,"Planner").reports,["view"]);assert.throws(()=>normalizePermissions({...defaults("Planner"),planning:[],staffTiming:[]},"Planner"),/VIEW_PERMISSION_REQUIRED/);});
