import test from "node:test";
import assert from "node:assert/strict";
import {kitchenCatalogue} from "../kitchen-catalog.mjs";
import {suggestion,thaliQuantity,defaultKatoriPerThali,cleanOrder,suggestedRoute,unitRoute,venueRoute,deliveryRows} from "../public/cclg-engine.mjs";

test("Green / Purple kitchen imports preserve original IDs and new Thali links",()=>{
 assert.equal(kitchenCatalogue.length,293);
 assert.equal(kitchenCatalogue.filter(x=>x.zone==="GREEN").length,195);
 assert.equal(kitchenCatalogue.filter(x=>x.zone==="PURPLE").length,98);
 assert.equal(new Set(kitchenCatalogue.map(x=>x.id)).size,kitchenCatalogue.length);
 for(const [id,pattern] of [["KPR-0087",/EPNS.*Thali/i],["KPR-0096",/Steel Thali/i],["KPR-0097",/Compartment Thali/i],["KPR-0098",/Copper Thali/i]])
  assert.match(kitchenCatalogue.find(x=>x.id===id)?.name||"",pattern);
 assert.ok(kitchenCatalogue.every(x=>typeof x.id==="string"&&x.name&&x.department&&x.zone));
 assert.ok(kitchenCatalogue.every(x=>!Object.hasOwn(x,"quantity")),"Manual quantity entry only");
});

test("Compartment Katori allowance defaults to two per ordered Thali; other styles preserve existing calculation",()=>{
 const dinner={name:"Dinner",pax:100};
 const comp={style:"Buffet",thali:true,thaliType:"Compartment"};
 assert.equal(thaliQuantity(100),105);
 assert.equal(defaultKatoriPerThali("Compartment"),2);
 assert.equal(suggestion("THALI",dinner,comp),105);
 assert.equal(suggestion("KATORI",dinner,comp),210);
 assert.equal(suggestion("KATORI",dinner,{...comp,katori:1}),105);
 assert.equal(suggestion("KATORI",dinner,{...comp,katori:0}),0);
 for(const variant of ["Steel","EPNS","Copper"]){
  assert.equal(suggestion("KATORI",dinner,{style:"Buffet",thali:true,thaliType:variant,katori:3}),300);
  assert.equal(cleanOrder({sessions:{Dinner:{style:"Buffet",thali:true,thaliType:variant,qty:{}}}}).sessions.Dinner.thaliType,variant);
 }
 assert.equal(cleanOrder({sessions:{Dinner:{style:"Buffet",thali:true,qty:{}}}}).sessions.Dinner.thaliType,"Steel");
 assert.throws(()=>cleanOrder({sessions:{Dinner:{style:"Buffet",thaliType:"unknown",qty:{}}}}),/valid Thali type/);
});

test("Full Hire / Sofitel routing honors warehouse exceptions and stored venue+hire rule precedence",()=>{
 const full={id:"v1",name:"Example Full Hire",hire:"Full Hire",facilities:{CCLG:{status:"Provided"}}};
 assert.equal(suggestedRoute("G110",{},full),unitRoute);
 assert.equal(suggestedRoute("G111",{},full),unitRoute);
 assert.equal(suggestedRoute("SG10",{}, {id:"v2",name:"Sofitel Terminal 5 Hotel",hire:"Dry Hire"}),unitRoute);
 assert.equal(suggestedRoute("SG11",{}, {id:"v2",name:"Sofitel Terminal 5 Hotel",hire:"Full Hire"}),unitRoute);
 assert.equal(suggestedRoute("C100b",{}, {id:"v2",name:"Sofitel Terminal 5 Hotel",hire:"Full Hire"}),unitRoute);
 assert.equal(suggestedRoute("SG10",{venueId:"v1",smartRoutingRules:[{
  product_sku:"SG10",venue_id:"v1",hire_type:"Full Hire",source:"Venue provided",priority:100
 }]},full),venueRoute);
 assert.deepEqual(deliveryRows([],1,true),[],"Unneeded glassware should not be created by routing rules");
});