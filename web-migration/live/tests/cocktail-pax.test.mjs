import test from "node:test";
import assert from "node:assert/strict";
import {packageCocktails,packagePOPrefill} from "../public/drinks-package-master.mjs";
import {resolvePOPackagePolicy} from "../po-package-policy.mjs";
import {inputStamp} from "../weekly-planning.mjs";
import {calculateOrder} from "../po-engine.mjs";
import {supplierExportTable,exportSuppliers,createSupplierDocx} from "../supplier-docx.mjs";
const data={
 ingredients:[["id","item","category","Source","case size","unit","Bottle Size","unit_price"],["1","Example spirit","Rum","Supplier",1,"ml",1000,20],["2","Example soda","Mixers","Supplier",1,"ml",1000,2]],
 recipe:[["category","name","1","2"],["","","Rum","Soda"],["Rum","First",50,100],["Rum","Second",50,100],["Mocktails","Cooler",0,100]]
};
const recipes=["First","Second","Cooler"].map(name=>({name}));
function selection(packageId,sessions){
 const type=packageId.includes("soft")?"soft":"alcohol";
 return {scopes:[{type,packageId,sessions}],items:recipes.map(({name},i)=>({packageId,sessions,kind:"recipe",productName:name,ref:"recipe:"+name,label:name,groupId:i===2?"mocktails":"cocktails",formula:{method:"existing-po"}}))};
}
for(const id of ["gold-soft","gold","diamond","platinum","event-soft-1","event-alcohol-1"]){
 test(id+" counts cocktail and mocktail allowances independently in every eligible session",()=>{
  const names=id.includes("soft")?["Breakfast","Lunch","Reception","Dinner"]:["Reception","Dinner"];
  const policy=selection(id,names);
  for(const pax of [0,1,2,3,49,50,99,100,101,150,199,200,201,250,300,400,500,600,700,999,1000,1500,2500]){
   const sessions=names.map((name,i)=>({name,pax:pax?i+pax:0}));
   const {drinks}=packagePOPrefill(policy,sessions,{recipes});
   for(const s of sessions){
    const qty=name=>drinks.find(d=>d.session===s.name&&d.name===name)?.servings||0;
    assert.equal(qty("First"),Math.ceil(s.pax/2));
    assert.equal(qty("Second"),Math.floor(s.pax/2));
    assert.equal(qty("Cooler"),s.pax);
   }
  }
 });
}
test("no unselected drinks, approved service boundaries, custom choices, explicit rates and manual review",()=>{
 const sessions=[{name:"Reception",pax:201},{name:"Dinner",pax:100}];
 assert.deepEqual(packageCocktails({items:[],scopes:[]},sessions),[]);
 const plan=selection("gold",["Reception","Dinner"]);
 plan.items[0].formula={method:"manual-review"};
 plan.items[1].formula={method:"servings-per-guest",servingsPerGuest:0.5};
 assert.deepEqual(packagePOPrefill(plan,sessions,{recipes}).drinks.filter(x=>x.name!=="Cooler").map(x=>x.servings),[101,50]);
 const policy={alcoholService:{},serviceCocktails:{sessions:["Reception"],names:["First","Second","Custom"]}};
 assert.deepEqual(packageCocktails(policy,sessions).map(x=>x.servings),[67,67,67]);
});
const doc=snapshot=>new TextDecoder().decode(createSupplierDocx({snapshot,source:"Supplier",order:{po_number:"RAG-2026-00001",venue:"QA venue",event_name:"QA only"},vendor:{vendor_name:"QA"},delivery:{deliveryDate:"2026-12-30",deliveryTime:"12:00",deliveryAddress:"QA address",deliveryContact:"QA"}}));
async function preview(mixed,override=false){
 const sessions=[{name:"Lunch",pax:201},...(mixed?[{name:"Dinner",pax:100}]:[])];
 const approvedDrinksPackages=selection("gold-soft",["Lunch"]);
 if(mixed){const other=selection("gold",["Dinner"]);for(const k of ["scopes","items"])approvedDrinksPackages[k].push(...other[k]);}
 const venue={id:"venue-test",name:"Synthetic venue",facilities:{}};
 const event={id:"event-test",date:"2026-12-30",no:"TEST",title:"Synthetic event",venueId:venue.id,plannerId:"planner-test",sessions,approvedDrinksPackages};
 const db={prepare(sql){return {bind(){return this},async first(){assert.match(sql,/weekly_planning_state/);return {revision:1,payload:JSON.stringify({events:[event],temporaryVenues:[venue],staffRecords:[],venueProfiles:{},fields:[],archivedVenues:[]})}},async all(){return {results:[]}}}}};
 const plan={guests:{Breakfast:0,Lunch:201,Dinner:mixed?100:0},alcoholGuests:mixed?100:0,alcohol:[],drinks:override?[{name:"First",session:"Lunch",servings:80}]:[],juiceIds:{}};
 await resolvePOPackagePolicy(db,{planningEventId:event.id,planningInputStamp:await inputStamp(event,venue)},plan,{role:"Admin"});
 return calculateOrder(data,plan);
}
test("client alcohol is visible separately and excluded from PO, saved supplier preview and Word output",async()=>{
 const r=await preview(false);
 assert.deepEqual(r.issues,[]);
 assert.deepEqual(r.meta.cocktailPortions.map(x=>x.servings),[101,100]);
 assert.equal(r.externalAlcoholRequirements.find(x=>x.productId==="1").quantity,11);
 assert.deepEqual(r.order.map(x=>[x.id,x.quantity]),[["2",41]]);
 assert.deepEqual(exportSuppliers(r),["Supplier"]);
 assert.deepEqual(supplierExportTable(r,"Supplier").items.map(x=>x.id),["2"]);
 assert.match(doc(r),/Example soda/);
 assert.doesNotMatch(doc(r),/Example spirit/);
 const edited=await preview(false,true);
 assert.deepEqual(edited.meta.cocktailPortions.map(x=>x.servings),[80,100]);
});
test("mixed event excludes client Lunch but retains Ragasaan Dinner for the same spirit",async()=>{
 const r=await preview(true);
 assert.deepEqual(r.issues,[]);
 assert.equal(r.externalAlcoholRequirements.find(x=>x.productId==="1").quantity,11);
 assert.equal(r.order.find(x=>x.id==="1").quantity,5);
 assert.equal(supplierExportTable(r,"Supplier").items.find(x=>x.id==="1").quantity,5);
 assert.match(doc(r),/Example spirit/);
});
test("saved exclusions still apply to stale supplier and warehouse lines",async()=>{
 const r=await preview(false);
 for(const source of ["Supplier","Unit"])r.order.push({source,id:"1",quantity:99,ingredient:"Example spirit",unit:"Bottle"});
 assert.deepEqual(exportSuppliers(r),["Supplier"]);
 assert.deepEqual(supplierExportTable(r,"Unit").items,[]);
 assert.doesNotMatch(doc(r),/Example spirit/);
});
