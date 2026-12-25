import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {calculateOrder,displayCategory,DISPLAY_CATEGORIES,displayCategoryRank} from "../po-engine.mjs";
import {validatePlan} from "../po-api.mjs";
const data={
 ingredients:[["id","item","category","Bottle Size","unit","Source","Yield","case size","unit_price","price_basis"],
  [54,"Hildon Water","Water",1000,"ml","Supplier",1000,12,12,"Pack"],
  [705,"Grey Goose","Vodka",700,"ml","Majestics",700,1,25,"Pack"],
  [100,"Orange Juice","Juices",1000,"ml","Supplier",1000,6,9,"Pack"]],
 recipe:[["category","ID No:","705","54","100"],["category","Names","Grey Goose","Hildon Water","Orange Juice"],["Vodka","Drink A",50,200,20]],
 po_rules:[["rule_id","meal","group","package","ingredient_id","formula","enabled","quantity_basis"],["B-W","Breakfast","Water","Any","54","TBL*2","TRUE","Individual"]],
 po_settings:[["Setting","Value"],["Tables_Per_Guests",12],["Default_VAT_Percent",20],["Breakfast_Juice_ID",100],["Lunch_Juice_ID",100],["Dinner_Juice_ID",100]],
 po_alcohol_matrix:[["code","category","service","bottles_per_guide_unit","guide_unit","100","200"],["V1","Vodka","Bar",1,"Bottles",8,14]],
 po_supplier_prices:[["Source","ingredient_id","net_price","price_basis"]]
};
const base={guests:{Breakfast:12,Lunch:0,Dinner:100},tables:{Breakfast:1},drinks:[{name:"Drink A",servings:5}],alcoholPackage:true,alcohol:[{id:"705",service:"Bar"}]};
const find=(result,id)=>result.breakdownRows.find(row=>row.id===id);
test("Option A — displays round columns but consolidates exact underlying quantities once",()=>{
 const r=calculateOrder(data,base),water=find(r,"54");
 assert.ok(water);
 assert.equal(water.editable.Breakfast,true);
 assert.equal(water.editable.RecDrinks,true);
 assert.equal(water.editable.Lunch,false);
 assert.equal(water.components.Breakfast,2/12);
 assert.equal(water.components.RecDrinks,1/12);
 assert.equal(Math.ceil(water.components.Breakfast)+Math.ceil(water.components.RecDrinks),2);
 assert.equal(water.computed,1);
 assert.equal(r.order.find(x=>x.id==="54").quantity,1);
 assert.ok(Math.abs(water.rawDemand-3)<1e-10);
});
test("Rec Drinks and Alcohol are separate editable sources that affect only their own demand",()=>{
 const r=calculateOrder(data,{...base,componentOverrides:{"54":{RecDrinks:2},"705":{Alcohol:4}}});
 assert.equal(find(r,"54").components.RecDrinks,2);
 assert.equal(find(r,"54").components.Breakfast,2/12);
 assert.equal(find(r,"54").computed,3); // 2/12 + 2 master cases => ceil(2.1667)=3
 assert.equal(find(r,"705").components.Alcohol,4);
 assert.ok(find(r,"705").components.RecDrinks>0);
 assert.equal(find(r,"705").computed,5);
});
test("Package OFF blocks stale alcohol and alcoholic cocktail overrides",()=>{
 const off=calculateOrder(data,{...base,alcoholPackage:false,componentOverrides:{"705":{Alcohol:99,RecDrinks:99}}});
 assert.equal(find(off,"705"),undefined);
 assert.equal(off.order.some(x=>x.id==="705"),false);
 assert.ok(off.order.some(x=>x.id==="54"));
});
test("Zero quantity keeps row available for reset, final order omits it",()=>{
 const result=calculateOrder(data,{...base,quantityOverrides:{"54":0}});
 const water=find(result,"54");
 assert.equal(water.quantity,0);
 assert.equal(water.overrideApplied,true);
 assert.equal(result.order.some(x=>x.id==="54"),false);
});
test("Override inputs enforce ingredient IDs and allowed component names",()=>{
 assert.deepEqual(validatePlan({componentOverrides:{"54":{RecDrinks:0,Alcohol:3}}}).componentOverrides,{"54":{RecDrinks:0,Alcohol:3}});
 assert.throws(()=>validatePlan({componentOverrides:{"bad":{RecDrinks:1}}}));
 assert.throws(()=>validatePlan({componentOverrides:{"54":{Breakfast:7}}}));
 assert.throws(()=>validatePlan({componentOverrides:{"54":{Alcohol:-1}}}));
 assert.throws(()=>validatePlan({componentOverrides:{"54":{Alcohol:"NaN"}}}));
});
test("Meal wizard separates setup and calculation and keeps inline review",()=>{
 const html=fs.readFileSync("live/public/index.html","utf8");
 const ui=fs.readFileSync("live/public/po-ui.mjs","utf8");
 assert.equal((html.match(/id="po-supplier-table-template"/g)||[]).length,1);
 assert.doesNotMatch(html,/data-po-step=|data-po-panel=/);
 for(const id of ["po-ribbon","po-tab-event","po-tab-calc","po-recipe-inputs","po-live-main","po-toggle-export","po-live-status","po-review-banner"])assert.ok(html.includes('id="'+id+'"'),id);
 assert.ok(html.indexOf('id="po-recipe-inputs"')>html.indexOf('id="po-live-main"'));
 assert.doesNotMatch(html,/id="po-name"|id="po-alcohol-panel"/);
 assert.equal(html.includes('id="po-meal-body"'),false);
 assert.equal(html.includes('id="po-order-body"'),false);
 assert.equal(html.includes('id="po-supplier-preview"'),false);
 for(const name of ["Reception","Alcohol","po-filter-supplier","po-filter-category","po-filter-search","po-save-draft"])assert.ok(html.includes(name),name);
 assert.ok(ui.includes("componentOverrides"));
 assert.ok(ui.includes("Combined PO"));assert.ok(ui.includes("meal-track"));assert.doesNotMatch(html,/id="po-review-popout"/);
 assert.ok(ui.includes("Math.ceil"));
 assert.ok(ui.includes("renderTable"));
});


test("Table Juice selections independently route Breakfast Lunch Dinner into existing ingredient formulas",()=>{
 const extra={
  ...data,
  ingredients:[...data.ingredients,[101,"Apple Juice","Juices",1000,"ml","Supplier",1000,6,9,"Pack"],[102,"Mango Juice","Juices",1000,"ml","Supplier",1000,6,9,"Pack"]],
  po_rules:[data.po_rules[0],
   ["table-B","Breakfast","Juices","Any","TABLE_JUICE","GST/100/PACK","TRUE","Purchase"],
   ["table-L","Lunch","Juices","Any","TABLE_JUICE","GST/100/PACK","TRUE","Purchase"],
   ["table-D","Dinner","Juices","Any","TABLE_JUICE","GST/100/PACK","TRUE","Purchase"]]
 };
 const result=calculateOrder(extra,{
  guests:{Breakfast:100,Lunch:100,Dinner:100},
  juiceIds:{Breakfast:"100",Lunch:"101",Dinner:"102"},
  alcoholPackage:false,drinks:[],alcohol:[]
 });
 assert.equal(result.issues.length,0);
 for(const [id,meal] of [["100","Breakfast"],["101","Lunch"],["102","Dinner"]]){
  const row=result.breakdownRows.find(x=>x.id===id);
  assert.ok(row,id+" should appear in breakdown");
  assert.ok(row.components[meal]>0,id+" should be allocated to "+meal);
  for(const other of ["Breakfast","Lunch","Dinner"].filter(m=>m!==meal))assert.equal(row.components[other],0);
 }
});
test("Requested category sequence separates sparkling wine, garnishes, Unit list and glassware",()=>{
 assert.deepEqual(DISPLAY_CATEGORIES.slice(0,13),[
  "Water","Juices","Soft Drinks","Mixers","Sparkling Wine / Champagne",
  "Beer","Wines","Spirits","Tequila","Liqueur","Puree & Syrups",
  "Garnish","Glassware"
 ]);
 const checks=[
  [{category:"Water",Source:"Supplier"},"Water"],
  [{category:"Juices",Source:"Supplier"},"Juices"],
  [{category:"Softdrinks-canned",Source:"Supplier"},"Soft Drinks"],
  [{category:"Mixers-Canned",Source:"Supplier"},"Mixers"],
  [{category:"Prosecco",Source:"Supplier"},"Sparkling Wine / Champagne"],
  [{category:"Sparkling Wine / Champagne",Source:"Supplier"},"Sparkling Wine / Champagne"],
  [{category:"Red Wine",Source:"Supplier"},"Wines"],
  [{category:"Beers",Source:"Supplier"},"Beer"],
  [{category:"Vodka",Source:"Supplier"},"Spirits"],
  [{category:"Liqueur/Appretif",Source:"Supplier"},"Liqueur"],
  [{category:"Puree",Source:"Supplier"},"Puree & Syrups"],
  [{category:"Garnish",Source:"Unit"},"Garnish"],
  [{category:"Whisky-Blended",Source:"Unit"},"Spirits"],
  [{category:"Tequila",Source:"Unit"},"Tequila"],
  [{category:"Cocktail Juices",Source:"Unit"},"Juices"],
  [{category:"Catering supplies",Source:"Unit"},"Unit List"],
  [{category:"Glasses",Source:"Unit"},"Glassware"]
 ];
 for(const [ingredient,expected] of checks)assert.equal(displayCategory(ingredient),expected);
 for(let i=1;i<DISPLAY_CATEGORIES.length;i++)assert.ok(displayCategoryRank(DISPLAY_CATEGORIES[i])>displayCategoryRank(DISPLAY_CATEGORIES[i-1]));
});
test("Small water and table juices belong on Calculation, with one editable Order Qty",()=>{
 const html=fs.readFileSync("live/public/index.html","utf8");
 const js=fs.readFileSync("live/public/po-ui.mjs","utf8");
 const css=fs.readFileSync("live/public/style.css","utf8");
 const tab1=html.indexOf('id="po-live-main"'),tab2=html.indexOf('id="po-recipe-inputs"');
 const water=html.indexOf('id="po-small-water"');
 assert.ok(water>tab1&&water<tab2);
 for(const meal of ["Breakfast","Lunch","Dinner"]){
  const id='id="po-juice-'+meal+'"';
  assert.ok(html.indexOf(id)>tab1&&html.indexOf(id)<tab2,id);
 }
 for(const label of ["Breakfast","Lunch","Reception","Dinner"])assert.ok(html.includes('title="'+label+'"'));
 assert.ok(html.includes('<th scope="col" class="po-product-col">Supplier / product</th>'));
 assert.ok(js.includes("line.append(select,text)"));
 assert.equal(html.includes('<th>Calculated</th>'),false);
 assert.equal((html.match(/>Order Qty<\/th>/g)||[]).length,1);
 assert.ok(js.includes("juiceIds:Object.fromEntries"));
 assert.ok(js.includes("Auto "+'"+row.computed'));
 assert.ok(css.includes("max-width:1760px"));
 assert.ok(css.includes("#recipe-results{display:grid;grid-template-columns:repeat(4,minmax(0,1fr))"));
 assert.ok(html.includes('id="po-confirm-juices"'));
});
