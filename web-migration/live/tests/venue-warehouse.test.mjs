import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {adminStudioRoute,applyMasterPatch} from "../admin-studio.mjs";
import {addMissingWarehouseItems} from "../warehouse-items.mjs";
import {venueMatrix,venueProfile,appendVenueFacility} from "../venue-profile.mjs";
import {venueOptions,masterSelection} from "../po-master-options.mjs";
import {packFactor,purchaseUnit,calculateOrder} from "../po-engine.mjs";
const venues=[["id","name","remarks","ice"],[1,"Example Hall","Dry Hire","Venue"],[2,"Other Hall","32","32"]];
const source=name=>JSON.parse(fs.readFileSync(new URL("../../../database/"+name+".json",import.meta.url),"utf8")).rows;
test("Venue facilities project through existing venue IDs and ignore legacy placeholders",()=>{
 const first=venueOptions(venues)[0];
 assert.equal(first.id,"1");assert.equal(first.profile.hireType,"Dry Hire");
 assert.equal(first.profile.cclgToOrder,true);
 assert.equal(first.profile.facilities.find(x=>x.id==="ice").status,"provided");
 assert.equal(venueOptions(venues)[1].profile.facilities.find(x=>x.id==="ice").status,"unknown");
 assert.equal(venueMatrix(venues)[1][venueMatrix(venues)[0].indexOf("hire_type")],"Dry Hire");
});
test("The four hire types are explicit, with Only Linen and Dry Hire not hiding CCLG requirements",()=>{
 const linen=venueProfile({hire_type:"Only Linen",linen:"",ice:"Unknown"});
 assert.equal(linen.cclgToOrder,true);assert.equal(linen.facilities.find(x=>x.id==="linen").status,"provided");
 assert.equal(venueProfile({hire_type:"Full Hire",remarks:"Dry Hire"}).cclgToOrder,false);
 assert.equal(venueProfile({hire_type:"Limited Availability"}).hireType,"Limited Availability");
 assert.equal(venueProfile({hire_type:"Full Hire"}).facilities.find(x=>x.id==="ice").status,"unknown");
 const changed=applyMasterPatch("venue",venues,"patch",{index:1,changes:{hire_type:"Full Hire",cloakroom:"Provided",chairs:"Limited"}});
 assert.equal(venueOptions(changed.rows)[0].profile.facilities.find(x=>x.id==="cloakroom").status,"provided");
 assert.throws(()=>applyMasterPatch("venue",venues,"patch",{index:1,changes:{hire_type:"other"}}),/INVALID_HIRE_TYPE/);
});
test("Admin-defined facilities are stored on existing venue rows and available to the PO",()=>{
 const created=appendVenueFacility(venues,"Water jugs");
 assert.throws(()=>appendVenueFacility(created.rows," water-jugs "),/DUPLICATE_VENUE_FACILITY/);
 assert.throws(()=>appendVenueFacility(venues,"Ice"),/DUPLICATE_VENUE_FACILITY/);
 const edited=applyMasterPatch("venue",created.rows,"patch",{index:1,changes:{"facility:Water jugs":"Provided"}});
 assert.deepEqual(venueOptions(edited.rows)[0].profile.facilities.at(-1),{id:"facility:Water jugs",label:"Water jugs",status:"provided"});
 assert.equal(venues[0].length,4);
});
test("Venue field and Warehouse import controls require administrator and revision",async()=>{
 const db={prepare(){return {bind(){return {first:async()=>({payload:JSON.stringify(venues),revision:4})}}}}};
 const req=expectedRevision=>new Request("https://site.example/api/admin/studio/master/venue",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({operation:"add-facility",label:"Water jugs",expectedRevision})});
 const bad=await adminStudioRoute(req(4),{DB:db},{role:"Standard user",id:"staff",permissions:{vendors:["view","edit"]}},()=>true);
 assert.equal(bad.status,403);
 assert.equal((await adminStudioRoute(req(3),{DB:db},{role:"Admin",id:"admin"},()=>true)).status,409);
});
test("Warehouse import is add-only and uses whole cases for the verified variants",()=>{
 const header=source("ingredients")[0],old=[header,[100,"Coke 1.75 litr","SoftDrinks Plastic Big",1750,"ml","Supplier",1750,6,5,"Pack"]];
 const first=addMissingWarehouseItems(old),second=addMissingWarehouseItems(first.rows);
 assert.equal(first.added.length,5);
 assert.equal(second.added.length,0);
 assert.equal(first.rows[1][5],"Supplier");
 const same=[header,[20100,"Coke 1500ml","SoftDrinks Plastic Big",1500,"ml","Supplier",1500,6,5,"Pack"]];
 const deduped=addMissingWarehouseItems(same);
 assert.equal(deduped.added.length,4);
 assert.equal(deduped.rows[1][5],"Supplier");
 const coke=first.added.find(x=>x.item==="Coke 1.5 L");
 assert.equal(coke.Source,"Unit");assert.equal(coke.unit_price,"");
 assert.equal(packFactor(coke),6);assert.equal(purchaseUnit(coke),"Case");
 assert.equal(packFactor({...coke,warehouse_pack:""}),1);
 assert.equal(purchaseUnit(first.added.find(x=>x.item==="Elderflower cordial")),"Bottle");
});
test("A manually added new warehouse variant is ordered as whole cases",()=>{
 const data=Object.fromEntries(["ingredients","recipe","po_rules","po_settings","po_alcohol_matrix","po_supplier_prices"].map(k=>[k,source(k)]));
 const extra=addMissingWarehouseItems(data.ingredients);
 const existing=extra.rows.find(r=>r[1]==="Coke 1.5 L");
 const id=String(existing[0]);data.ingredients=extra.rows;
 const result=calculateOrder(data,{guests:{},softPackage:"Regular",manualItems:[{catalogId:id,key:"coke-test",quantity:2}]});
 const line=result.order.find(x=>String(x.id)===id);
 assert.equal(line?.quantity,2);assert.equal(line?.unit,"Case");
});
test("Planners supply the day contact without inheriting a venue contact",()=>{
 assert.deepEqual(masterSelection([{id:"8",name:"Demo Planner",phone:"07123456789"}],"Demo Planner","","8"),{name:"Demo Planner",phone:"07123456789"});
 const page=fs.readFileSync(new URL("../public/index.html",import.meta.url),"utf8");
 assert.match(page,/Planners \/ day contacts/);
 assert.match(page,/id="po-venue-profile-preview"/);
});
