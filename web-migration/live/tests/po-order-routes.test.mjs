import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {historyRoute} from "../po-history.mjs";

const UID="11111111-1111-4111-8111-111111111111";
const ingredients=[["id","item","category","Bottle Size","unit","Source","Yield","case size","unit_price","price_basis"],
 [54,"Hildon Water 1L","Water",1000,"ml","Supplier",1000,12,12,"Pack"],
 [100,"Orange Juice","Juices",1000,"ml","Supplier",1000,6,9,"Pack"]];
const masters={
 ingredients,recipe:[["category","ID No:","54"],["category","Names","Hildon Water 1L"]],
 po_rules:[["rule_id","meal","group","package","ingredient_id","formula","enabled","quantity_basis"],["B-W","Breakfast","Water","Any","54","TBL*2","TRUE","Individual"]],
 po_settings:[["Setting","Value"],["Tables_Per_Guests",12],["Default_VAT_Percent",20],["Breakfast_Juice_ID",100],["Lunch_Juice_ID",100],["Dinner_Juice_ID",100]],
 po_alcohol_matrix:[["code","category","service","bottles_per_guide_unit","guide_unit","100","200"]],
 po_supplier_prices:[["Source","ingredient_id","net_price","price_basis"]],
 vendor_data:[["id","vendor_name","contact1_name","Address","contact1_email","mail_group"],[1,"Supplier","Supply Contact","123 Vendor Street, London W1A 1AA","supplier@example.org","orders@supplier.example"]],
 venue:[["id","name","hall_name","address","contact_name","contact_phone"],[1,"Sample Hall","Main","14 Sample Road, London W1A 1AA","32","32"]],
 contacts:[["id","name","phone","email"],[2,"Events Manager",7714133025,"events@example.org"]]
};
const plan={eventName:"Sample Reception",eventDate:"2026-11-21",venue:"Sample Hall",
 contactOnDayName:"Events Manager",contactOnDayPhone:"07714133025",deliveryAddress:"14 Sample Road, London W1A 1AA",
 guests:{Breakfast:120,Lunch:0,Dinner:0},tables:{Breakfast:10},alcoholPackage:false,
 drinks:[],alcohol:[],smallWater:false,softPackage:"Regular",mixerPackage:"Regular"};
function mockD1(){
 let record=null,revisionCalls=0,counter=0,planningState=null;const planningLinks=[],archivedPoIds=new Set();
 const statement=(sql,args=[])=>({
  sql,args,bind(...values){return statement(sql,values);},
  async all(){
   if(sql.includes("FROM po_master_snapshots")&&sql.includes("row_count,imported_at"))return {results:["vendor_data","venue","contacts"].map(dataset=>({dataset,payload:JSON.stringify(masters[dataset]),row_count:masters[dataset].length-1}))};
   if(sql.includes("FROM po_master_snapshots"))return {results:["ingredients","recipe","po_rules","po_settings","po_alcohol_matrix","po_supplier_prices"].map(dataset=>({dataset,payload:JSON.stringify(masters[dataset])}))};
   if(sql.includes("FROM po_hybrid_guides")||sql.includes("FROM ops_supplier_mail_snapshots")||sql.includes("FROM po_mail_dispatch"))return {results:[]};
    if(sql.includes("FROM weekly_planning_po_links"))return {results:planningLinks.filter(x=>args.includes(x.event_id)).map(x=>({...x,id:record?.id,po_number:record?.po_number,status:record?.status,revision:record?.revision}))};
   if(sql.includes("FROM po_orders"))return {results:record&&args.includes(record.status)?[record]:[]};
   if(sql.includes("FROM po_order_revisions"))return {results:[{revision:record?.revision||1}]};
   throw Error("Unknown ALL: "+sql);
  },
  async first(){
   if(sql==="SELECT 1 FROM ops_event_removal_archive WHERE po_id=? AND restored_at IS NULL")return archivedPoIds.has(args[0])?{1:1}:null;
   if(/FROM (?:po_company_logo|po_email_sender_settings|po_email_templates)/.test(sql))return null;
    if(sql.includes("FROM weekly_planning_state"))return planningState;
   if(sql.includes("po_number_counters"))return {last_value:++counter};
   if(sql.includes("FROM po_orders WHERE id=?"))return record?.id===args[0]?record:null;
   throw Error("Unknown FIRST: "+sql);
  },
  async run(){
   if(sql.startsWith("UPDATE po_orders SET status=")){
    if(!record||record.id!==args[2]||record.revision!==args[3]||record.status!==args[4])return {meta:{changes:0}};
    record.status=args[0];return {meta:{changes:1}};
   }
   if(sql.startsWith("UPDATE po_orders SET")){
    if(!record||args[7]!==record.id||args[8]!==record.revision)return {meta:{changes:0}};
    Object.assign(record,{event_name:args[0],event_date:args[1],venue:args[2],plan_json:args[3],snapshot_json:args[4],revision:args[5],updated_at:args[6]});
    return {meta:{changes:1}};
   }
   if(sql.startsWith("UPDATE po_orders SET plan_json=?")){if(!record||record.id!==args[1]||record.revision!==1)return {meta:{changes:0}};record.plan_json=args[0];return {meta:{changes:1}};}
    if(sql.startsWith("INSERT INTO po_order_revisions")){revisionCalls++;return {meta:{changes:1}};}
   throw Error("Unknown RUN: "+sql);
  }
 });
 return {
  prepare(sql){return statement(sql);},
  async batch(items){
   if(items[0].sql.startsWith("DELETE FROM po_order_revisions")){
     assert.match(items[0].sql,/EXISTS .*status='Cancelled'/);assert.match(items[2].sql,/DELETE FROM po_orders.*status='Cancelled'/);
     const [id,revision]=items[2].args;
     if(record?.id!==id||record.revision!==revision||record.status!=="Cancelled")return [{meta:{changes:0}},{meta:{changes:0}},{meta:{changes:0}}];
     assert.deepEqual(items[0].args,[id,id,revision]);assert.deepEqual(items[1].args,[id,id,revision]);
     const linkCount=planningLinks.filter(x=>x.order_id===id).length;planningLinks.splice(0,planningLinks.length,...planningLinks.filter(x=>x.order_id!==id));
     record=null;revisionCalls=0;return [{meta:{changes:1}},{meta:{changes:linkCount}},{meta:{changes:1}}];
    }
    const results=[];
   for(const item of items){
    if(item.sql.startsWith("INSERT INTO po_orders(")){
     const a=item.args;
     record={id:a[0],po_number:a[1],created_by:a[2],event_name:a[3],event_date:a[4],venue:a[5],
      status:"Draft",plan_json:a[6],snapshot_json:a[7],revision:1,created_at:a[8],updated_at:a[9]};
     results.push({meta:{changes:1}});
    }else if(item.sql.startsWith("INSERT INTO po_order_revisions")){revisionCalls++;results.push({meta:{changes:1}});
    }else if(item.sql.startsWith("INSERT INTO weekly_planning_state")){
     const a=item.args,expected=a[4];
     if((!planningState&&expected===0)||(planningState&&planningState.revision===expected)){planningState={revision:a[0],payload:a[1]};results.push({meta:{changes:1}});}
     else results.push({meta:{changes:0}});
    }else if(item.sql.startsWith("INSERT INTO weekly_planning_po_links")){
     const a=item.args,exists=planningLinks.some(x=>x.event_id===a[0]||x.order_id===a[1]);
     if(planningState?.revision===a[3]&&!exists){planningLinks.push({event_id:a[0],order_id:a[1],input_stamp:a[2]});results.push({meta:{changes:1}});}
     else results.push({meta:{changes:0}});
    }else throw Error("Unknown BATCH: "+item.sql);
   }
   return results;
  },
  archivedPoIds,
  get record(){return record;},
  get revisionCalls(){return revisionCalls;}
 };
}
const session={id:"staff-123",role:"Standard user",must_reset:false};
const req=(path,method="GET",body=null)=>new Request("https://po.example"+path,{method,
 ...(body?{headers:{"Content-Type":"application/json"},body:JSON.stringify(body)}:{})});
const route=(db,path,method="GET",body=null,user=session)=>historyRoute(req(path,method,body),{DB:db},user,()=>true);

test("Actual /api/po/orders routes create, list, open, supplier-preview and export DOCX",async()=>{
 const db=mockD1();
 let response=await route(db,"/api/po/orders","POST",plan);
 assert.equal(response.status,201,"POST /orders must save, not return 404");
 const saved=(await response.json()).order;
 assert.match(saved.number,/^RAG-\d{4}-00001$/);
 assert.equal(saved.revision,1);
 assert.equal(db.revisionCalls,1);
 response=await route(db,"/api/po/orders");
 assert.equal(response.status,200);
 assert.equal((await response.json()).orders[0].number,saved.number);
 response=await route(db,"/api/po/orders/"+saved.id);
 assert.equal(response.status,200);
 const doc=await response.json();
 assert.equal(doc.plan.eventName,plan.eventName);
 assert.equal(doc.snapshot.order.find(x=>x.id==="54").quantity,2);
 response=await route(db,"/api/po/orders/"+saved.id+"/export-options");
 assert.equal(response.status,200);
 const options=await response.json();
 assert.deepEqual(options.sources,["Supplier"]);
 assert.equal(options.vendors[0].id,"1");
 assert.equal(options.deliveryContact,"Events Manager · 07714133025");
 assert.equal(options.deliveryAddress,plan.deliveryAddress);
 assert.equal(doc.plan.contactOnDayName,"Events Manager");
 assert.equal(doc.plan.contactOnDayPhone,"07714133025");
 response=await route(db,"/api/po/orders/"+saved.id+"/preview?source=Supplier");
 assert.equal(response.status,200);
 const preview=await response.json();
 assert.equal(preview.items.length,1);
 assert.equal(preview.items[0].item,"Hildon Water 1L");
 assert.equal(preview.items[0].quantity,2);
 assert.equal(preview.items[0].category,"Water");
 assert.equal(preview.revision,1);
 const delivery={expectedRevision:1,source:"Supplier",vendorId:"1",deliveryDate:"2026-11-21",deliveryTime:"18:00",
  deliveryAddress:"Sample Hall, 14 Sample Road, London W1A 1AA",deliveryContact:"Venue Host 07000 000000"};
 const emailPath="/api/po/orders/"+saved.id+"/send-mail";
 const review=await (await route(db,emailPath,"POST",{...delivery,action:"review"})).json();
 assert.equal(review.draft.to,"orders@supplier.example");
 assert.equal(review.directMail,false);
 assert.match(review.draft.body,/Hildon Water 1L · 2 /);
 assert.match(review.draft.body,/2026-11-21 18:00/);
 assert.doesNotMatch(review.draft.body,/attachment/i);
 assert.equal((await (await route(db,emailPath,"POST",{...delivery,action:"send",reviewKey:"stale"})).json()).error,"MAIL_RECIPIENTS_CHANGED_REFRESH");
 assert.equal((await (await route(db,emailPath,"POST",{...delivery,action:"send",reviewKey:review.reviewKey})).json()).error,"MAILBOX_CONNECTION_REQUIRED");
 response=await route(db,"/api/po/orders/"+saved.id+"/docx","POST",delivery);
 assert.equal(response.status,200);
 assert.match(response.headers.get("Content-Type"),/wordprocessingml\.document/);
 const file=new Uint8Array(await response.arrayBuffer());
 assert.equal(String.fromCharCode(...file.slice(0,2)),"PK");
 assert.ok(file.length>1300);
 assert.match(response.headers.get("Content-Disposition"),/\.docx/);
 response=await route(db,"/api/po/orders/"+saved.id,"PATCH",{...plan,expectedRevision:1});
 assert.equal(response.status,200);
 assert.equal((await response.json()).order.revision,2);
 response=await route(db,"/api/po/orders/"+saved.id+"/docx","POST",delivery);
 assert.equal(response.status,409,"stale draft revision must not export");
});
test("Supplier previews are protected by ownership, active draft and source allowlist",async()=>{
 const db=mockD1();
 const saved=(await (await route(db,"/api/po/orders","POST",plan)).json()).order;
 let response=await route(db,"/api/po/orders/"+saved.id+"/preview?source=Invalid");
 assert.equal(response.status,422);
 response=await route(db,"/api/po/orders/"+saved.id+"/preview?source=Supplier","GET",null,{id:"other",role:"Standard user",must_reset:false});
 assert.equal(response.status,403);
 response=await historyRoute(req("/api/po/orders/"+saved.id+"/preview?source=Supplier"),{DB:db},null,()=>false);
 assert.equal(response.status,403);
});
test("UI loads server-backed supplier previews and downloads after one save",()=>{
 const html=fs.readFileSync("live/public/index.html","utf8");
 const ui=fs.readFileSync("live/public/po-ui.mjs","utf8");
 assert.ok(html.includes('id="po-word-preview"'));
 assert.ok(ui.includes('renderSupplierPreview(preview,source,data,brand'));
 assert.ok(ui.includes('const previews=[]'));
 assert.ok(ui.includes('"/preview?source="'));
 assert.ok(ui.includes('"/docx"'));
 assert.ok(ui.includes('dirty=false'));
 assert.ok(ui.includes('await showSavedPreviews()'));
});

test("Warehouse orders retain event and contact details but route Word and mail to Blue Zone instead",async()=>{
 const db=mockD1();
 const response=await route(db,"/api/po/orders","POST",{...plan,contactOnDayPhone:"",eventNumber:"EVT-404",
  manualItems:[{key:"test-warehouse",name:"Extra labels",unit:"boxes",category:"Others",source:"Unit",quantity:1.4}]});
 assert.equal(response.status,201);
 const saved=(await response.json()).order;
 const doc=await (await route(db,"/api/po/orders/"+saved.id)).json();
 assert.equal(doc.plan.contactOnDayPhone,"07714133025");
 assert.equal(doc.plan.eventNumber,"EVT-404");
 const preview=await (await route(db,"/api/po/orders/"+saved.id+"/preview?source=Unit")).json();
 assert.equal(preview.eventNumber,"EVT-404");
 assert.equal(preview.items[0].quantity,2);
 const download=await route(db,"/api/po/orders/"+saved.id+"/docx","POST",{
  expectedRevision:1,source:"Unit",eventNumber:"EVT-404",deliveryDate:"2026-11-21",deliveryTime:"18:30"
 });
 assert.equal(download.status,409);
 assert.deepEqual(await download.json(),{ok:false,error:"WAREHOUSE_ROUTED_TO_BLUE_ZONE_NO_WORD_OR_EMAIL"});
});

test("Stored archive paginates and preserves owner scope",async()=>{
 const rows=Array.from({length:101},(_,i)=>({id:String(i),event_date:"2026-11-21",venue:"Sample Hall"}));
 const db={prepare(sql){
  assert.match(sql,/WHERE created_by=\? AND status=\? ORDER BY event_date DESC, venue COLLATE NOCASE, id LIMIT 101 OFFSET \?/);
  return {bind(owner,status,offset){assert.equal(owner,session.id);assert.equal(status,"Draft");return {all:async()=>({results:rows.slice(offset,offset+101)})};}};
 }};
 const first=await (await route(db,"/api/po/orders?offset=0")).json();
 assert.equal(first.orders.length,100);assert.equal(first.nextOffset,100);
 const second=await (await route(db,"/api/po/orders?offset=100")).json();
 assert.equal(second.orders.length,1);assert.equal(second.nextOffset,null);
 assert.equal((await route(db,"/api/po/orders?offset=-1")).status,422);
});

test("Venue filters and venue choices use the same owner and archive status constraints",async()=>{
 const seen=[];
 const db={prepare(sql){return {bind(...args){seen.push({sql,args});return {all:async()=>({results:sql.startsWith("SELECT DISTINCT")?
  [{venue:"Old Hall"},{venue:"Sample Hall"}]:[{id:"1",event_date:"2026-11-21",venue:"Sample Hall"}]})};}};}};
 const r=await (await route(db,"/api/po/orders?offset=100&deleted=1&venue=Sample%20Hall&facets=1")).json();
 assert.deepEqual(r.venues,["Old Hall","Sample Hall"]);
 assert.equal(r.orders[0].venue,"Sample Hall");
 assert.match(seen[0].sql,/created_by=\? AND status=\? AND venue COLLATE NOCASE = \?/);
 assert.deepEqual(seen[0].args,[session.id,"Cancelled","Sample Hall",100]);
 assert.deepEqual(seen[1].args,[session.id,"Cancelled"]);
 assert.equal((await route(db,"/api/po/orders?venue="+"a".repeat(181))).status,422);
});

test("Only an Admin can permanently delete a cancelled PO and its revisions",async()=>{
 const db=mockD1(),admin={id:"admin",role:"Admin",must_reset:false};
 const created=await (await route(db,"/api/po/orders","POST",plan)).json();
 const item="/api/po/orders/"+created.order.id,body={expectedRevision:1};
 assert.equal((await route(db,item+"/purge","POST",body,admin)).status,409);
 assert.equal((await route(db,item+"/cancel","POST",body)).status,200);
 assert.equal((await route(db,item+"/purge","POST",body)).status,403);
 assert.equal((await historyRoute(req(item+"/purge","POST",body),{DB:db},admin,()=>false)).status,403);
 assert.equal((await route(db,item+"/purge","POST",{expectedRevision:2},admin)).status,409);
 assert.equal(db.revisionCalls,1);
 assert.equal((await route(db,item+"/purge","POST",body,admin)).status,200);
 assert.equal(db.revisionCalls,0);
 assert.equal((await route(db,item,"GET",null,admin)).status,404);
 const replacement=await (await route(db,"/api/po/orders","POST",plan)).json();
 assert.notEqual(replacement.order.number,created.order.number);
});

test("Owner or admin can delete and restore a PO without losing its snapshot",async()=>{
 const db=mockD1();
 const created=await (await route(db,"/api/po/orders","POST",plan)).json();
 const item="/api/po/orders/"+created.order.id,body={expectedRevision:1};
 assert.equal((await route(db,item+"/cancel","POST",body,{id:"other",role:"Standard user"})).status,403);
 assert.equal((await historyRoute(req(item+"/cancel","POST",body),{DB:db},session,()=>false)).status,403);
 assert.equal((await route(db,item+"/cancel","POST",{expectedRevision:2})).status,409);
 const saved=db.record.snapshot_json;
 assert.equal((await route(db,item+"/cancel","POST",body)).status,200);
 assert.equal((await (await route(db,"/api/po/orders")).json()).orders.length,0);
 assert.equal((await (await route(db,"/api/po/orders?deleted=1")).json()).orders[0].status,"Cancelled");
 assert.equal((await route(db,item+"/preview?source=Supplier")).status,409);
 assert.equal((await route(db,item+"/restore","POST",body,{id:"admin",role:"Admin"})).status,200);
 assert.equal(db.record.snapshot_json,saved);
 assert.equal((await (await route(db,"/api/po/orders")).json()).orders[0].status,"Draft");
});

test("A new PO saves without Event name and keeps the review choices on reopen",async()=>{
 const db=mockD1(),{eventName,...details}=plan;
 const review={water:"no",juices:{Breakfast:"100"},tables:{Lunch:"120:10"},drinksNone:true};
 const result=await route(db,"/api/po/orders","POST",{...details,review});
 assert.equal(result.status,201);
 const saved=(await result.json()).order;
 const doc=await (await route(db,"/api/po/orders/"+saved.id)).json();
 assert.equal(doc.plan.eventName,plan.venue);
 assert.deepEqual(doc.plan.review,review);
 const titlePreserved=await route(db,"/api/po/orders/"+saved.id,"PATCH",{...details,eventName:"An older event name",expectedRevision:1});
 assert.equal(titlePreserved.status,200);
 assert.equal(db.record.event_name,"An older event name");
});

test("The Event & Sessions delivery time is saved, validated and used in the Word export",async()=>{
 const db=mockD1(),time="15:15",deliveryDate="2026-11-20";
 const invalid=await route(db,"/api/po/orders","POST",{...plan,deliveryTime:"15:60"});
 assert.equal(invalid.status,422);
 assert.equal((await invalid.json()).error,"INVALID_DELIVERY_TIME");
 const created=await route(db,"/api/po/orders","POST",{...plan,deliveryDate,deliveryTime:time});
 assert.equal(created.status,201);
 const {order}=await created.json(),path="/api/po/orders/"+order.id;
 const saved=(await (await route(db,path)).json()).plan;
 assert.equal(saved.deliveryTime,time);
 assert.equal(saved.deliveryDate,deliveryDate);
 assert.equal((await (await route(db,path+"/export-options")).json()).deliveryTime,time);
 assert.equal((await (await route(db,path+"/preview?source=Supplier")).json()).deliveryTime,time);
 const download=await route(db,path+"/docx","POST",{
  expectedRevision:1,source:"Supplier",vendorId:"1",deliveryDate:plan.eventDate,
  deliveryAddress:"Sample Hall, 14 Sample Road, London W1A 1AA",deliveryContact:"Venue Host 07000 000000"
 });
 assert.equal(download.status,200);
 assert.match(new TextDecoder().decode(await download.arrayBuffer()),/>15:15</);
});



test("A recoverably archived event PO cannot be edited or dispatched through direct order routes",async()=>{
 const db=mockD1(),created=await route(db,"/api/po/orders","POST",plan);
 const {order}=await created.json(),item="/api/po/orders/"+order.id,admin={id:"admin",role:"Admin"};
 db.archivedPoIds.add(order.id);
 assert.equal((await route(db,item,"GET",null,admin)).status,200);
 for(const [suffix,method] of [["","PATCH"],["/cancel","POST"],["/restore","POST"],["/purge","POST"],["/send-mail","POST"]]){
  const response=await route(db,item+suffix,method,{...plan,expectedRevision:1},admin);
  assert.equal(response.status,409);assert.equal((await response.json()).error,"EVENT_ARCHIVED_RESTORE_FIRST");
 }
 assert.equal(db.record.revision,1);assert.equal(db.record.status,"Draft");
 db.archivedPoIds.delete(order.id);
 assert.equal((await route(db,item+"/cancel","POST",{expectedRevision:1},admin)).status,200);
});

test("Custom drink row routing persists after saving and reopening the order",async()=>{
 const db=mockD1();
 const input={...plan,manualItems:[{key:"soda",name:"Special soda",category:"Others",unit:"bottles",source:"Supplier",quantity:3,unitPrice:1}],sourceOverrides:{"manual-soda":"Unit"}};
 const response=await route(db,"/api/po/orders","POST",input);
 assert.equal(response.status,201);
 const id=(await response.json()).order.id;
 const result=await (await route(db,"/api/po/orders/"+id)).json();
 assert.equal(result.plan.sourceOverrides["manual-soda"],"Unit");
 assert.equal(result.snapshot.order.find(x=>x.id==="manual-soda").source,"Unit");
});
