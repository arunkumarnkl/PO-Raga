import {normalizeEventRecipes,calculationRecipes} from "./public/event-beverages.mjs";
// Canonical policy is derived server-side for preview and persisted snapshots.
import {packageMaster,packageOptions,addRecipeChoices} from "./drinks-package-api.mjs";
import {buildApprovedPackagePlan,SERVICE_PACKAGE_MODES,tableDrinkSessions} from "./public/drinks-package-master.mjs";
import {getPlanningEvent,plannerOwnsEvent} from "./weekly-planning.mjs";
export async function resolvePOPackagePolicy(db,body,plan,session){
 let approved=null,sessions=[];
 if(body.planningEventId){
  if(!session||session.role!=="Admin"&&session.planningRole!=="Planner")throw Error("ROLE_FORBIDDEN");
  const link=await getPlanningEvent(db,String(body.planningEventId));
  if(!link||session.planningRole==="Planner"&&!plannerOwnsEvent(session,link.event))throw Error("PLANNING_EVENT_NOT_FOUND");
  if(link.stamp!==body.planningInputStamp)throw Object.assign(Error("PLANNING_EVENT_CHANGED_OR_LINKED"),{status:409});
  approved=link.event.approvedDrinksPackages;sessions=link.event.sessions||[];
 }
 if(!approved&&body.standalonePackageSelection){
  const raw=body.standalonePackageSelection,master=await packageMaster(db),options=await packageOptions(db);
  if(raw.masterRevision!==master.revision)throw Error("DRINKS_MASTER_CHANGED");
  if(!body.planningEventId){sessions=["Breakfast","Lunch","Dinner"].map(name=>({name,pax:plan.guests[name]})).filter(s=>s.pax>0);
   if(plan.alcoholGuests>0)sessions.push({name:"Reception",pax:plan.alcoholGuests});}
  approved=buildApprovedPackagePlan(raw.selection,addRecipeChoices(master.packages,options),sessions,{...options,requests:[]});
  if(approved.missing.length)throw Error("PACKAGE_MAPPING_OR_SELECTION_INCOMPLETE: "+approved.missing.join(" · "));
  if(approved.selection.special.length)throw Error("ADD_SPECIAL_REQUESTS_AS_REVIEWED_MANUAL_PO_ITEMS");
  plan.standalonePackageSelection={selection:approved.selection,masterRevision:master.revision,sessions};
 }
 if(body.customPORecipes!==undefined){
  if(body.planningEventId)throw Error("USE_SHARED_EVENT_RECIPE_DRAFT");
  const opts=await packageOptions(db),custom=normalizeEventRecipes(body.customPORecipes,opts.recipeProducts,opts.recipes);
  plan.customPORecipes=custom;plan.eventCustomRecipes=calculationRecipes(custom);
 }
 if(!approved)return;
 plan.packagePolicy={scopes:approved.scopes||[],items:approved.items||[]};
 plan.mealPackages=Object.fromEntries(["Breakfast","Lunch","Dinner"].map(name=>{
  const scope=plan.packagePolicy.scopes.find(s=>s.sessions.includes(name));
  return [name,scope?(scope.calculationMode||SERVICE_PACKAGE_MODES[scope.packageId]||"Full"):"None"];
 }));
 const tier=plan.packagePolicy.scopes.some(x=>x.type==="alcohol");
 plan.alcoholPackage=tier;
 const tableWineScope=plan.packagePolicy.scopes.find(s=>s.type==="alcohol"&&s.tableWine===true);
 if(tableWineScope){const name=tableDrinkSessions(tableWineScope.sessions)[0];if(name){plan.packagePolicy.tableWineSession=name;plan.packagePolicy.tableWineGuests=Math.max(0,Number(sessions.find(s=>s.name===name)?.pax)||0);}}
 // Do not guess recipe servings: a configured rate is authoritative; otherwise require the existing recipe input.
 const requiredRecipes=[];
 for(const item of plan.packagePolicy.items.filter(x=>x.kind==="recipe")){
  const eligible=item.sessions.filter(s=>s==="Reception"||s==="Dinner");
  if(!eligible.length){requiredRecipes.push({name:item.productName,session:item.sessions.join(" / "),unsupported:true});continue;}
  for(const name of eligible){
   const pax=Number(sessions.find(s=>s.name===name)?.pax||0);
   if(item.formula?.method==="servings-per-guest"&&pax>0){const servings=Math.ceil(pax*item.formula.servingsPerGuest);if(servings>0&&!plan.drinks.some(d=>d.name===item.productName&&d.session===name))plan.drinks.push({name:item.productName,session:name,servings});}
  }
  if(item.formula?.method!=="servings-per-guest")requiredRecipes.push({name:item.productName,session:eligible.join(" / ")});
 }
 if(body.planningEventId&&approved.customRecipes?.length){
  const opts=await packageOptions(db),custom=normalizeEventRecipes(approved.customRecipes,opts.recipeProducts,opts.recipes);
  plan.eventCustomRecipes=calculationRecipes(custom);
  for(const r of custom)requiredRecipes.push({name:r.name,session:"Reception / Dinner",custom:true});
 }
 plan.packagePolicy.requiredRecipes=requiredRecipes;
 if(tier&&body.planningEventId)plan.alcoholGuests=Math.max(0,...sessions.filter(s=>s.name==="Reception"||s.name==="Dinner").map(s=>Number(s.pax)||0));
 // Preserve explicit guide overrides, and auto-select approved alcohol products.
 const selectedAlcohol=plan.packagePolicy.items.filter(x=>x.kind==="product"&&/^(welcome|beer|wine-(red|white|rose)|spirits|shots(?:-\d+)?)$/.test(x.groupId));
 for(const item of selectedAlcohol){
  const id=item.ref.replace(/^product:/,"");
  const service=item.groupId==="welcome"?"Reception Only":item.groupId.startsWith("wine-")?(item.tableWine?"On Table":"From Bar"):"Bar";
  const existing=plan.alcohol.find(a=>a.id===id);
  if(!existing)plan.alcohol.push({id,service,override:null});
  else if(item.groupId.startsWith("wine-")&&existing.service!==service){existing.service=service;existing.override=null;}
 }
 for(const item of plan.packagePolicy.items.filter(x=>x.groupId==="table-juice"))for(const name of tableDrinkSessions(item.sessions))if(["Breakfast","Lunch","Dinner"].includes(name))plan.juiceIds[name]=item.ref.replace(/^product:/,"");
 return approved;
}
