import {test} from "node:test";
import assert from "node:assert/strict";
import {finalOrders,indexIngredients,records,routingPacks} from "../po-engine.mjs";
import {applyMasterPatch} from "../admin-studio.mjs";
import {eligibleDrinksOffers} from "../po-reviewed-offers.mjs";

const fields=["id","item","category","Bottle Size","unit","Source","Yield","case size","unit_price","price_basis","sku"];
const row=["901","Test liqueur","Liqueur/Appretif",700,"ml","Supplier",700,700,12,"Single","900001"];
const order=(m,source,offer)=>finalOrders([],{},{"901":8},{"901":m},{},{"901":source},{},[],{},null,offer?{"901":offer}:{})[0];

test("Spirit packs use one bottle on every route, independent of ml, yield and legacy case size",()=>{
 for(const category of ["Liqueur/Appretif","Whisky-Blended","Whisky-Singlemalt","Whisky-Bourbon/US","Whiskey","Vodka","Gin","Rum","Tequila","Cognac","Brandy","Spirits"]){
  const m={...records([fields,row])[0],category,"case size":category==="Vodka"?19:700};
  const p=indexIngredients([m])["901"];
  assert.deepEqual([p["Bottle Size"],p.Yield,p["case size"]],[700,700,1]);
  for(const pack of Object.values(routingPacks(m)))assert.deepEqual(pack,{factor:1,unit:"Bottle"});
  for(const source of ["Unit","Supplier","Majestics","vendor:3"]){
   const r=order(m,source);
   assert.deepEqual([r.quantity,r.unit,r.caseSize,r.packFactor,r.net],[8,"Bottle",1,1,96]);
  }
 }
});
test("Product edits and additions persist one bottle without rewriting other products",()=>{
 const other=[...row];other[0]="902";other[2]="Beers";other[7]=24;other[10]="910001";
 const matrix=[fields,row,other];
 const result=applyMasterPatch("ingredients",matrix,"patch",{index:1,changes:{"case size":700}});
 assert.deepEqual(result.rows[1].slice(3,8),[700,"ml","Supplier",700,1]);
 assert.deepEqual(result.rows[2],other);
 assert.equal(row[7],700);
 const added=applyMasterPatch("ingredients",[fields,other],"add",{values:{...records([fields,row])[0],category:"Vodka"}});
 assert.equal(added.after[7],1);
});
test("A multi-bottle supplier offer cannot change a spirit PO or be priced as a single",()=>{
 const vodka=[...row];vodka[2]="Vodka";
 const offers=[1,6].map(pack_size=>({supplier_id:"3",master_sku:"900001",available:1,price_basis:"purchase",effective_date:"2026-01-01",pack_size,minimum_quantity:0}));
 const choices=eligibleDrinksOffers([fields,vodka],offers,{sourceOverrides:{"901":"vendor:3"}},"2026-12-30");
 assert.deepEqual(choices["901"].map(o=>o.packSize),[1]);
 const m=records([fields,vodka])[0];
 assert.throws(()=>order(m,"vendor:3",{packSize:6}),/SPIRIT_OFFER/);
 const r=order(m,"vendor:3",{packSize:1,minimum:0,pricePence:1250});
 assert.deepEqual([r.quantity,r.unit,r.net],[8,"Bottle",100]);
});
test("Beer, soft drinks and mixers keep their case sizes",()=>{
 for(const category of ["Beers","SoftDrinks Plastic Big","Gin Mixer"]){
  const r=order({...records([fields,row])[0],category,"case size":6},"Supplier");
  assert.deepEqual([r.quantity,r.unit,r.packFactor],[2,"Case",6]);
 }
});
