import {orderFromDemand,recipeDemand} from "./calculations.mjs";
export const DEMO_CATALOG={
 ingredients:{
 "W":{item:"Demo Hildon Water",Source:"Supplier",category:"Water",unit:"ml","case size":12,"Bottle Size":1000,unit_price:9},
 "S":{item:"Demo Tonic Water",Source:"Supplier",category:"Mixers",unit:"ml","case size":24,"Bottle Size":200,unit_price:18},
 "V":{item:"Demo Vodka",Source:"Majestics",category:"Vodka",unit:"ml","case size":1,"Bottle Size":700,unit_price:18},
 "J":{item:"Demo Lime Juice",Source:"Supplier",category:"Juices",unit:"ml","case size":6,"Bottle Size":1000,unit_price:12},
 "L":{item:"Demo Lime Garnish",Source:"Unit",category:"Garnish",unit:"portion","case size":1,Yield:8,unit_price:1},
 "G":{item:"Demo Gin",Source:"Majestics",category:"Gin",unit:"ml","case size":1,"Bottle Size":700,unit_price:19}
 }, recipes:{
 "Demo Vodka Tonic":{ingredients:[{ingredient_id:"V",qty:50},{ingredient_id:"S",qty:150},{ingredient_id:"L",qty:1}]},
 "Demo Virgin Cooler":{ingredients:[{ingredient_id:"J",qty:50},{ingredient_id:"S",qty:100},{ingredient_id:"L",qty:1}]}
 }, alcohol:{"Demo Gin":"G","Demo Vodka":"V"},
 suppliers:{Supplier:"Demo General Supplier",Majestics:"Demo Wine & Spirits",Unit:"Demo Unit Purchases"}
};
const allowedMeals=["Breakfast","Lunch","Dinner"];
export function defaultState(){
 return {eventName:"",eventDate:"",venue:"",contact:"",address:"",deliveryTime:"09:00",
  meals:{Breakfast:100,Lunch:0,Dinner:200},alcoholPackage:true,softPackage:"Regular",mixerPackage:"Regular",
  drinks:[],alcohol:[],quantities:{},sourceOverrides:{},supplierNames:{...DEMO_CATALOG.suppliers}};
}
// Strict allowlist: do not persist arbitrary object keys or personally sensitive data.
// Preview preferences are local per-browser; production requires user-scoped server defaults.
export function loadPreferences(storage){
 const base=defaultState();try{
  const obj=JSON.parse(storage.getItem("ragasaan-demo-preferences-v1")||"null");
  if(!obj||typeof obj!=="object")return base;
  base.venue=String(obj.venue||"").slice(0,120);
  if(typeof obj.alcoholPackage==="boolean")base.alcoholPackage=obj.alcoholPackage;
  base.softPackage=["Regular","Glass","Canned"].includes(obj.softPackage)?obj.softPackage:base.softPackage;
  base.mixerPackage=["Regular","Glass","Canned"].includes(obj.mixerPackage)?obj.mixerPackage:base.mixerPackage;
  for(const [ingredient,source] of Object.entries(obj.sourceOverrides||{})){if(DEMO_CATALOG.ingredients[ingredient]&&Object.hasOwn(DEMO_CATALOG.suppliers,source))base.sourceOverrides[ingredient]=source;}
  for(const key of Object.keys(DEMO_CATALOG.suppliers)){
   const v=obj.supplierNames?.[key];if(typeof v==="string")base.supplierNames[key]=v.slice(0,80);
  }
 }catch{}return base;
}
export function savePreferences(storage,state){
 const supplierNames=Object.fromEntries(Object.keys(DEMO_CATALOG.suppliers).map(k=>[k,String(state.supplierNames?.[k]||DEMO_CATALOG.suppliers[k]).slice(0,80)]));
 storage.setItem("ragasaan-demo-preferences-v1",JSON.stringify({
  venue:String(state.venue||"").slice(0,120),alcoholPackage:state.alcoholPackage!==false,softPackage:state.softPackage,
  mixerPackage:state.mixerPackage,sourceOverrides:Object.fromEntries(Object.entries(state.sourceOverrides||{}).filter(([i,s])=>DEMO_CATALOG.ingredients[i]&&Object.hasOwn(DEMO_CATALOG.suppliers,s))),supplierNames}));
}
export function validateEvent(state){
 const issues=[];
 if(!String(state.eventName||"").trim())issues.push("Enter an event name");
 if(!/^\d{4}-\d{2}-\d{2}$/.test(state.eventDate||"")||!Number.isFinite(Date.parse(state.eventDate+"T12:00:00")))issues.push("Choose a valid event date");
 if(!String(state.venue||"").trim())issues.push("Choose a venue");
 const total=allowedMeals.reduce((n,k)=>n+Number(state.meals[k]||0),0);
 if(!total)issues.push("Select at least one meal session with guests");
 for(const meal of allowedMeals)if(!Number.isSafeInteger(Number(state.meals[meal]))||Number(state.meals[meal])<0||Number(state.meals[meal])>100000)issues.push("Invalid "+meal+" guest count");
 return issues;
}
export function calculateDemoOrder(state){
 const i=DEMO_CATALOG.ingredients;
 // DEMONSTRATION only, not real purchasing rules or business estimates.
 const water=Object.values(state.meals).reduce((a,b)=>a+Number(b||0),0)/10;
 const meal=[{"Ingredient ID":"W",base_units:water}];
 const {demand:drinkDemand,recipeNames,issues:recipeIssues}=recipeDemand(state.drinks,DEMO_CATALOG.recipes,i);
 // Preserve selections, but exclude alcohol while the package switch is OFF.
 const alcohol={};if(state.alcoholPackage!==false)for(const entry of state.alcohol)alcohol[entry.id]=(alcohol[entry.id]||0)+entry.quantity;
 if(state.alcoholPackage===false)for(const [iid] of Object.entries(drinkDemand)){
  const category=String(i[iid]?.category||"").trim().toLowerCase();
  if(["alcohol","vodka","gin","rum","whisky","whiskey","tequila","cognac","brandy","liqueur","wine","sparkling wine","sparkling wine / champagne","prosecco","beer"].includes(category))delete drinkDemand[iid];
 }
 const {rows,issues}=orderFromDemand(meal,drinkDemand,alcohol,i,{quantityOverrides:state.quantities,sourceOverrides:state.sourceOverrides,recipeNames});
 return {rows:rows.map(row=>({...row,Supplier:state.supplierNames[row.Source]||row.Source})),issues:[...recipeIssues,...issues]};
}
export function groupBySupplier(rows){
 const result={};for(const r of rows)(result[r.Supplier]??=[]).push(r);
 return result;
}
