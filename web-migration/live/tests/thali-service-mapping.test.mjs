import test from "node:test";
import assert from "node:assert/strict";
import {resolveThaliProduct,thaliProductType} from "../public/cclg-variant-selection.mjs";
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
