import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {operationsRoute} from "../ops-core.mjs";

const head=(name,...values)=>[name,...values];
function mockDb(){
 const products=JSON.stringify([
  ["id","item","category","case size"],
  ["1001","Coke 1.5 L","Soft Drinks",6],
  ["1002","Copper Thali","Unit List",1]
 ]);
 const venue=JSON.stringify([
  ["id","name","address"],["v1","Addington Palace",""],["v2","Sofitel Terminal 5",""]
 ]);
 const written=[];
 return {
  written,
  prepare(sql){
   let bound=[];
   const execute=async(kind)=>{
    if(sql==="SELECT payload FROM po_master_snapshots WHERE dataset='ingredients'")return {payload:products};
    if(sql.startsWith("SELECT dataset,payload,row_count,imported_at FROM po_master_snapshots"))return {results:[
     {dataset:"venue",payload:venue,row_count:2},
     {dataset:"contacts",payload:JSON.stringify([["id","name"]]),row_count:0},
     {dataset:"vendor_data",payload:JSON.stringify([["id","vendor_name"]]),row_count:0}
    ]};
    if(sql.startsWith("SELECT team_role FROM ops_team_access"))return null;
    if(sql==="SELECT * FROM ops_routing_rules WHERE id=?")return bound[0]==="rule-1"?{id:"rule-1",product_sku:"1001",venue_id:"v1",hire_type:"Full Hire",source:"Warehouse",priority:100,enabled:1,updated_at:12}:null;
     if(sql.startsWith("SELECT * FROM ops_routing_rules"))return {results:[]};
     if(sql.startsWith("UPDATE ops_routing_rules")||sql.startsWith("DELETE FROM ops_routing_rules")){written.push({sql,bound});return {meta:{changes:1}};}
    if(sql.startsWith("INSERT INTO ops_routing_rules")||sql.startsWith("INSERT INTO ops_operations_audit")){
     written.push({sql,bound});return {meta:{changes:1},success:true};
    }
    throw new Error("Unexpected test SQL: "+sql);
   };
   return {bind(...args){bound=args;return this;},first(){return execute("first");},all(){return execute("all");},run(){return execute("run")}};
  }
 };
}
const base="https://po-local.example.invalid";
const get=p=>new Request(base+p);
const post=(p,payload)=>new Request(base+p,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)});
const actor={id:"admin-test",role:"Admin"},manager={role:"OPM"};
const route=(db,req,access=manager)=>operationsRoute(req,{DB:db},actor,()=>true,access);
const payload=(changes={})=>({productSku:"1001",venueId:"v1",hireType:"Full Hire",source:"Warehouse",priority:100,enabled:true,...changes});

test("Smart Route selector retrieves canonical Product/CGLG IDs and saved venue names, no personal details",async()=>{
 const res=await route(mockDb(),get("/api/ops/routing/options"));
 assert.equal(res.status,200);
 const out=await res.json();
 assert.equal(out.products.find(p=>p.id==="1001").name,"Coke 1.5 L");
 assert.equal(out.products.find(p=>p.id==="C103").kind,"CCLG");
 assert.deepEqual(out.venues.map(v=>[v.id,v.name]),[["v1","Addington Palace"],["v2","Sofitel Terminal 5"]]);
 assert.ok(!JSON.stringify(out).includes("address"));
});

test("Smart Route requires an exact existing Product / CCLG and optional saved Venue ID",async()=>{
 const db=mockDb();
 let result=await route(db,post("/api/ops/routing",payload()));
 assert.equal(result.status,201);
 result=await route(db,post("/api/ops/routing",payload({productSku:"C103",venueId:""})));
 assert.equal(result.status,201);
 result=await route(db,post("/api/ops/routing",payload({productSku:"unlisted-sku"})));
 assert.equal(result.status,422);
 assert.equal((await result.json()).error,"UNKNOWN_PRODUCT_SKU_OR_CCLG");
 result=await route(db,post("/api/ops/routing",payload({venueId:"invented-venue"})));
 assert.equal(result.status,422);
 assert.equal((await result.json()).error,"UNKNOWN_VENUE_ID");
 assert.equal(db.written.filter(x=>x.sql.startsWith("INSERT INTO ops_routing_rules")).length,2);
});

test("Smart Route choices remain manager-restricted",async()=>{
 const res=await route(mockDb(),get("/api/ops/routing/options"),{role:"Planner"});
 assert.equal(res.status,403);
 assert.equal((await res.json()).error,"ADMIN_REQUIRED");
});

test("Smart Route uses searchable dropdowns and saves exact master IDs, not typed names",()=>{
 const ui=readFileSync(new URL("../public/operations-workspaces.mjs",import.meta.url),"utf8");
 assert.match(ui,/call\("\/api\/ops\/routing\/options"\)/);
 assert.match(ui,/routingPicker\("product","Existing Product SKU \/ CCLG ID","productSku"\)/);
 assert.match(ui,/routingPicker\("venue","Venue \(optional\)","venueId",true\)/);
 assert.match(ui,/type="search" autocomplete="off" data-ops-route-filter=/);
 assert.match(ui,/option\.value=x\.id/);
 assert.match(ui,/matches\.slice\(0,65\)/);
});

test("Edit and delete require an unchanged saved routing rule and manager access",async()=>{
 const db=mockDb(),expected={product_sku:"1001",venue_id:"v1",hire_type:"Full Hire",source:"Warehouse",priority:100,enabled:1,updated_at:12};
 const edit=payload({action:"update",id:"rule-1",expected,priority:200});
 assert.equal((await route(db,post("/api/ops/routing",edit))).status,200);
 assert.equal((await route(db,post("/api/ops/routing",{...edit,expected:{...expected,priority:1}}))).status,409);
 assert.equal((await route(db,post("/api/ops/routing",{action:"delete",id:"rule-1",expected}),{role:"Planner"})).status,403);
 assert.equal((await route(db,post("/api/ops/routing",{action:"delete",id:"rule-1",expected}))).status,200);
 assert.equal(db.written.filter(x=>x.sql.startsWith("UPDATE ops_routing_rules")).length,1);
 assert.equal(db.written.filter(x=>x.sql.startsWith("DELETE FROM ops_routing_rules")).length,1);
});

import {proposeVenueMiseenplace} from "../ops-core.mjs";
test("Venue preparation excludes smart-routed warehouse items and respects explicit routes",()=>{
 const venue={id:"v1",hire:"Full Hire",name:"Example",facilities:{CCLG:{status:"Provided"},Jugs:{status:"Provided"}}};
 const event={venueId:"v1",sessions:[{name:"Lunch",pax:100,hall:"Main"}],cclg:{sessions:{Lunch:{style:"Buffet",tables:10,qty:{SG10:3}}},lines:{SG10:{autoRoute:true}}}};
 assert.ok(proposeVenueMiseenplace(event,venue).some(x=>x.itemId==="SG10"&&x.quantity===3));
 const rule={product_sku:"SG10",venue_id:"v1",hire_type:"Full Hire",source:"Warehouse",priority:100};
 const routed={...event,smartRoutingRules:[rule]};
 assert.ok(!proposeVenueMiseenplace(routed,venue).some(x=>x.itemId==="SG10"));
 assert.ok(proposeVenueMiseenplace({...routed,smartRoutingRules:[{...rule,enabled:0}]},venue).some(x=>x.itemId==="SG10"));
 const manual={...routed,cclg:{...event.cclg,lines:{SG10:{autoRoute:false,source:"Venue provided"}}}};
 assert.ok(proposeVenueMiseenplace(manual,venue).some(x=>x.itemId==="SG10"));
});

test("Full Hire venue prep calculates without a saved CCLG PO using shared formula overrides",()=>{
 const venue={id:"v1",hire:"Full Hire",name:"Example",facilities:{CCLG:{status:"Provided"},Crockery:{status:"Provided"}}};
 const event={venueId:"v1",sessions:[{name:"Lunch",pax:100,hall:"Main"}]};
 const rules={"Buffet|Lunch||C103":{base:"guests",factor:2,min:0}};
 const result=proposeVenueMiseenplace(event,venue,rules);
 assert.equal(result.find(x=>x.itemId==="C103").quantity,200);
 assert.equal(event.cclg,undefined);
 assert.deepEqual(proposeVenueMiseenplace(event,{...venue,hire:"Dry Hire"},rules),[]);
 const mixed={...venue,hallProfiles:[{name:"Main",hire:"Dry Hire",facilities:{}}]};
 assert.deepEqual(proposeVenueMiseenplace(event,mixed,rules),[]);
});
