/**
 * Deterministic, side-effect-free projection of the shared Planning / Event Sheet
 * drink selections into an editable Drinks PO draft. Only known Product IDs
 * map automatically; missing recipe serving rules never invent quantities.
 */
import {packageProductCategoryAllowed} from "./drinks-package-rules.mjs";
const norm=v=>String(v??"").trim().toLowerCase().replace(/\s+/g," ");
const equals=(a,b)=>norm(a)===norm(b);
const key=v=>String(v??"");
const labelFor=(group,name)=>group+" | "+name;
export function eventToDrinksPOSelections(event={},options={}){
 const packages=event.drinkPackages||{},alcoholOptions=options.alcohol||[],catalog=options.catalog||[],juices=options.juices||[];
 const warnings=[],matched=[],alcohol=[],recipeChoices=[],juiceIds={},unmapped=[],tableDrinkAdditions=[];
 const multipleJuiceMeals=new Set();
 const wineTableIds=new Set();
 for(const [session,pkg] of Object.entries(packages)){
  for(const row of pkg?.tableAdditions||[]){
   if(!row.productId){warnings.push(session+": "+row.name+" table drink is not mapped to a Product ID.");unmapped.push({session,name:row.name,reason:"unmapped-table-drink"});continue;}
   if(!["bottle","can"].includes(row.unit)){warnings.push(session+": "+row.name+" needs a unit conversion before PO calculation.");continue;}
   tableDrinkAdditions.push({...row,sourcePackage:session});
   if(row.category==="Wines")wineTableIds.add(key(row.productId));
  }
 }
 const selected=new Map();
 for(const [session,pkg] of Object.entries(packages)){
  const candidates=pkg?.selected||{},ids=pkg?.selectedProductIds||{};
  for(const [group,names] of Object.entries(candidates)){
   for(const name of Array.isArray(names)?names:[]){
    const supplied=key(ids[labelFor(group,name)]);
    const known=[...new Map(alcoholOptions.concat(catalog).filter(item=>{
     if(!packageProductCategoryAllowed(group,item.category))return false;
     return supplied?key(item.id)===supplied:equals(item.name,name);
    }).map(item=>[key(item.id),item])).values()];
    const found=known.length===1?known[0]:null;
    if(!found){
     const reason=known.length>1?"ambiguous":"not mapped";
     warnings.push(session+": "+name+" ("+group+") "+reason+" to a unique Product ID.");
     unmapped.push({session,group,name,reason});continue;
    }
    matched.push({session,group,name,id:key(found.id),category:found.category});
    if(group==="juices"){
     const meals=session==="Breakfast + Lunch"?["Breakfast","Lunch"]:[session];
     for(const meal of meals){
      if(!["Breakfast","Lunch","Dinner"].includes(meal))continue;
      const valid=juices.some(item=>key(item.id)===key(found.id));
      if(!valid){warnings.push(meal+": "+name+" is not available in the PO table-juice choices.");continue;}
      if(multipleJuiceMeals.has(meal))continue;
      if(juiceIds[meal]&&juiceIds[meal]!==key(found.id)){multipleJuiceMeals.add(meal);delete juiceIds[meal];warnings.push(meal+": multiple juice choices require table drink item lines, not one default table-juice ID.");continue;}
      juiceIds[meal]=key(found.id);
     }
    }
    if(!pkg?.alcohol||!alcoholOptions.some(item=>key(item.id)===key(found.id)))continue;
    const item=alcoholOptions.find(item=>key(item.id)===key(found.id));
    const service=group.startsWith("wine_")?(wineTableIds.has(key(item.id))?"On Table":"From Bar"):"Bar";
    if(selected.has(key(item.id))){
     if(service==="On Table")selected.get(key(item.id)).service="On Table";
     continue;
    }
    const row={id:key(item.id),service,override:null};selected.set(key(item.id),row);alcohol.push(row);
   }
  }
  for(const kind of ["cocktails","mocktails"])for(const name of pkg?.[kind]||[]){
   const recipes=(options.recipes||[]).filter(r=>equals(r.name,name));
   recipeChoices.push({session,kind,name,recipeMatched:recipes.length===1});
   if(recipes.length!==1)warnings.push(session+": "+name+" needs an exact Recipe Book match.");
   else warnings.push(session+": "+name+" recipe is matched, but servings per option are not configured; no quantity was invented.");
  }
 }
 for(const id of wineTableIds){
  if(alcohol.some(row=>row.id===id)){alcohol.find(row=>row.id===id).service="On Table";continue;}
  if(!Object.values(packages).some(x=>x?.alcohol)){warnings.push("Table wine #"+id+" requires an alcohol package.");continue;}
  warnings.push("Table wine #"+id+" is not a selected alcohol-package wine; confirm it before adding demand.");
 }
 return {alcohol,juiceIds,multipleJuiceMeals:[...multipleJuiceMeals],tableDrinkAdditions,matched,recipeChoices,unmapped,warnings};
}
export function linkedEventPOContext(event={},venue={},people=[]){
 const contact=people.find(x=>key(x.id)===key(event.dayContactId||event.plannerId));
 return {
  event:{...event,dayName:event.dayName||contact?.name||"",dayPhone:event.dayPhone||contact?.phone||"",
   deliveryAddress:event.deliveryAddress||venue.address||venue.location||""},
  venue,contactName:event.dayName||contact?.name||"",contactPhone:event.dayPhone||contact?.phone||""
 };
}
