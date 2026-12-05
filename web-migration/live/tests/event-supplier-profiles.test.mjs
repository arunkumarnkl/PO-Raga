import test from "node:test";
import assert from "node:assert/strict";
import {eventSupplierDirectory} from "../ops-core.mjs";
const lookup={vendors:[
 {id:1,vendor_name:"Equipment Co",planning_types:"CCLG|LINEN"},
 {id:2,vendor_name:"Staff Co",planning_types:"STAFFING"},
 {id:3,vendor_name:"Decor Co",planning_types:"DECOR"}
]};
const planning={teams:[{id:"t1",name:"Staff Co",mailGroup:"example@example.com"}]};
test("Event Sheet supplier categories preserve historical vendor IDs and use the staffing agency directory",()=>{
 const rows=eventSupplierDirectory(lookup,planning);
 assert.deepEqual(rows.find(x=>x.id==="vendor-1").categories,["CCLG","Linen"]);
 assert.deepEqual(rows.find(x=>x.id==="vendor-2").categories,[]);
 assert.deepEqual(rows.find(x=>x.id==="vendor-3").categories,["Decor"]);
 assert.deepEqual(rows.filter(x=>x.categories.includes("Staffing")).map(x=>x.id),["agency-t1"]);
});
test("Staffing agency group email is only included when explicitly authorised",()=>{
 assert.equal(eventSupplierDirectory(lookup,planning).find(x=>x.id==="agency-t1").email,"");
 assert.equal(eventSupplierDirectory(lookup,planning,{includeAgencyEmail:true}).find(x=>x.id==="agency-t1").email,"example@example.com");
});
