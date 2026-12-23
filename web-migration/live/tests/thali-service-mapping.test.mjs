import test from "node:test";
import assert from "node:assert/strict";
import {resolveThaliProduct,thaliProductType,typedCCLGMaterial,explicitTypedCCLGProduct,thaliLineMaterialError,cclgAvailabilityWarnings} from "../public/cclg-variant-selection.mjs";
import {cclgQuantity,cclgRuleKey,cclgSessionSettings} from "../public/cclg-engine.mjs";
const products=[{id:"1",name:"Thali"},{id:"2",name:"Steel Thali"},{id:"3",name:"Compartment Thali"},{id:"4",name:"Thali",variant:"Copper"},{id:"5",name:"EPNS Thali"}];
test("service choice selects a matching master SKU rather than the first generic record",()=>{
 for(const [type,id] of [["Steel","2"],["Compartment","3"],["Copper","4"],["EPNS","5"]])assert.equal(resolveThaliProduct(products,type,"1"),id);
 assert.equal(thaliProductType(products[0]),"");
 assert.equal(resolveThaliProduct(products.slice(0,1),"Copper"),"");
 assert.equal(resolveThaliProduct([...products,{id:"6",name:"Steel Thali - Large"}],"Steel"),"");
 assert.equal(resolveThaliProduct([...products,{id:"6",name:"Steel Thali - Large"}],"Steel","6"),"6");
});
test("compartment Katoris follow the actual plate count, including admin and manual quantities",()=>{
 const session={name:"Lunch",pax:200,style:"Thali"};
 const settings={...cclgSessionSettings({},session),thaliType:"Compartment",katori:2};
 assert.equal(settings.style,"Buffet");assert.equal(settings.thali,true);
 assert.equal(cclgQuantity("THALI",session,settings).quantity,210);
 assert.equal(cclgQuantity("KATORI",session,settings).quantity,420);
 const rules={[cclgRuleKey("Buffet","Lunch","","THALI")]:{base:"guests",factor:1.1,min:0}};
 assert.equal(cclgQuantity("THALI",session,settings,rules).quantity,220);
 assert.equal(cclgQuantity("KATORI",session,settings,rules).quantity,440);
 assert.equal(cclgQuantity("KATORI",session,{...settings,qty:{THALI:225}},rules).quantity,450);
 assert.equal(cclgQuantity("KATORI",session,{...settings,katori:0},rules).quantity,0);
});

import {mappedProductOptions,validateMappedDelivery,validateThaliMealProduct} from "../cclg-product-links.mjs";
const catalogue={
 "generic":{item:"Katori",category:"Unit List"},
 "steel-small":{item:"Steel Katori - Small",category:"Crockery"},
 "steel-large":{item:"Steel Katori - Large",category:"Unit List"},
 "copper":{item:"Katori",variant:"Copper",category:"Crockery"},
 "ceramic":{item:"Ceramic Katori",category:"Crockery"},
 "epns":{item:"EPNS Katori",category:"Unit List"},
 "steel-thali":{item:"Steel Thali",category:"Unit List"},
 "copper-thali":{item:"Copper Thali",category:"Unit List"},
 "combined":{item:"Steel Thali with Katori",category:"Unit List"},
 "drink":{item:"Copper Katori Cocktail",category:"Vodka"},
 "10001":{item:"Dinner Plate",category:"Crockery"}
};
test("Live typed master lookup works without the full legacy CCLG seed and never guesses a material or SKU",()=>{
 const links=mappedProductOptions(catalogue);
 assert.deepEqual(links.THALI.map(x=>x.id),["steel-thali","copper-thali"]);
 assert.deepEqual(links.KATORI.map(x=>x.id),["generic","steel-small","steel-large","copper","ceramic","epns"]);
 const choices=links.KATORI;
 assert.equal(typedCCLGMaterial("KATORI",choices[0]),"");
 assert.equal(explicitTypedCCLGProduct("KATORI",choices), "");
 assert.equal(explicitTypedCCLGProduct("KATORI",choices,{savedSku:"generic"}),"");
 assert.equal(explicitTypedCCLGProduct("KATORI",choices,{savedVariety:"Steel"}),"");
 assert.equal(explicitTypedCCLGProduct("KATORI",choices,{savedVariety:"Steel Katori - Small"}),"steel-small");
 for(const [material,id] of [["Copper","copper"],["Ceramic","ceramic"],["EPNS","epns"]])assert.equal(explicitTypedCCLGProduct("KATORI",choices,{savedVariety:material}),id);
 assert.equal(explicitTypedCCLGProduct("KATORI",choices,{savedSku:"steel-large"}),"steel-large");
 assert.equal(explicitTypedCCLGProduct("KATORI",choices.slice(1,2)),"","A sole Katori is not silently selected");
});
test("Finalisation validates typed SKU, canonical material and name; lack of stock or supplier mapping remains advisory",()=>{
 const links=mappedProductOptions(catalogue);
 const row={id:"KATORI",name:"Ceramic Katori",variety:"Ceramic",qty:100,pack:1,order:100,source:"Warehouse / Unit"};
 const line={sku:"ceramic",variety:"Ceramic"};
 assert.equal(validateMappedDelivery(row,line,links,{allowUnlistedRoute:true}),"");
 assert.equal(validateMappedDelivery({...row,source:"Registered supplier"},line,links,{allowUnlistedRoute:true}),"");
 assert.match(validateMappedDelivery(row,{sku:"generic",variety:"Regular"},links,{allowUnlistedRoute:true}),/classified, linked Katori/);
 assert.match(validateMappedDelivery(row,{sku:"copper",variety:"Copper"},links,{allowUnlistedRoute:true}),/linked product name and variety/);
 assert.match(validateMappedDelivery({...row,name:"Copper Katori"},line,links,{allowUnlistedRoute:true}),/linked product name and variety/);
 assert.match(validateMappedDelivery(row,line,{}, {allowUnlistedRoute:true}),/classified, linked Katori/);
 assert.equal(validateMappedDelivery({...row,source:"Venue provided"},{},{},{}),"");
 const warnings=cclgAvailabilityWarnings([{...row,sku:line.sku,locations:[]}],{ceramic:{qty:80,name:row.name}});
 assert.equal(warnings.length,2);
 assert.ok(warnings.some(s=>s.includes("20 short")));
 assert.ok(warnings.every(s=>s.includes("order retained")));
});
test("Different Thali meal types need matching explicitly linked rows; venue-provided meals do not force a material",()=>{
 const products=mappedProductOptions(catalogue),event={sessions:[{name:"Lunch",pax:100,hall:"L"},{name:"Dinner",pax:100,hall:"D"}]};
 const settings=type=>({style:"Buffet",thali:true,thaliType:type,qty:{}});
 const order={sessions:{Lunch:settings("Steel"),Dinner:settings("Copper")}};
 const plate={id:"THALI",name:"Steel Thali",variety:"Steel",qty:105,source:"Warehouse / Unit"};
 const line={sku:"steel-thali",variety:"Steel",source:plate.source};
 assert.match(validateThaliMealProduct(event,order,plate,line,products),/Multiple Thali types/);
 order.sessions.Dinner.qty.THALI=0;
 assert.equal(validateThaliMealProduct(event,order,plate,line,products),"");
 const splitLine={key:"v1",sku:"copper-thali",variety:"Copper",source:plate.source,qty:{Dinner:105}};
 assert.equal(validateThaliMealProduct(event,order,{...plate,lineKey:"v1"},splitLine,products),"");
 assert.match(validateThaliMealProduct(event,order,{...plate,lineKey:"v1"},{...splitLine,sku:"steel-thali"},products),/does not match Copper/);
 delete order.sessions.Dinner.qty.THALI;
 const routes={...line,hallRoutes:[{hall:"L",source:plate.source},{hall:"D",source:"Venue provided"}]};
 assert.equal(validateThaliMealProduct(event,order,plate,routes,products),"");
 assert.equal(thaliLineMaterialError(products.THALI[0],["Steel"]),"");
});

test("Contradictory material descriptions are not silently classified and availability is reported separately for identical product names",()=>{
 assert.equal(typedCCLGMaterial("KATORI",{name:"Steel Katori",variant:"Copper"}),"");
 assert.equal(typedCCLGMaterial("THALI",{name:"Steel Thali",variant:"Copper"}),"");
 assert.equal(typedCCLGMaterial("THALI",{name:"Steel compartment Thali"}),"Compartment");
 assert.equal(typedCCLGMaterial("KATORI",{name:"EPNS silver Katori"}),"EPNS");
 const warnings=cclgAvailabilityWarnings([{id:"KATORI",sku:"1",name:"Katori",variety:"Copper",qty:80,source:"Warehouse / Unit",locations:[]},{id:"KATORI",sku:"2",name:"Katori",variety:"Steel",qty:80,source:"Warehouse / Unit",locations:[]}]);
 assert.equal(warnings.length,2);assert.ok(warnings.some(s=>s.includes("Copper")));assert.ok(warnings.some(s=>s.includes("Steel")));
});

import {applyMasterPatch} from "../admin-studio.mjs";
test("legacy Unit List spanning multiple full blocks allocates fresh equipment identities without claiming availability",()=>{
 const cols=["id","item","category","Bottle Size","unit","Source","Yield","case size","unit_price","price_basis","sku","stock_location","available_locations","unit_inventory_qty"];
 const rows=[cols,...Array.from({length:132},(_,i)=>[10001+i,"Item "+i,i===0||i===78?"Unit List":"Crockery",1,"Each","Unit",1,1,0,"Single",String(360001+i),"","[]",""])];
 const before=JSON.stringify(rows);
 const result=applyMasterPatch("ingredients",rows,"add",{values:{item:"Steel Thali",category:"Unit List","Bottle Size":"1",unit:"Each",Yield:"1","case size":"1",Source:"Unit",available_locations:"[]",unit_price:"0",price_basis:"Single"}});
 assert.equal(result.after[0],10133);
 assert.equal(result.after[12],"[]");
 assert.equal(JSON.stringify(result.rows.slice(0,-1)),before);
});
