import {normalizeEventRecipes,calculationRecipes} from "./public/event-beverages.mjs";
import {validateSavedAlcoholService,validateAlcoholServicePackage} from "./drinks-alcohol-service-policy.mjs";
import {validateActivatedMixerSnapshot} from "./drinks-mixer-commercial.mjs";
import {assertProtectedPlanningQuantities} from "./po-protected-order.mjs";
// Canonical policy is derived server-side for preview and persisted snapshots.
import {packageMaster,packageOptions,addRecipeChoices} from "./drinks-package-api.mjs";
import {packageCocktails,packageMocktails,packageServings,buildApprovedPackagePlan,packageCalculationMode,tableDrinkSessions} from "./public/drinks-package-master.mjs";
import {getPlanningEvent,plannerOwnsEvent} from "./weekly-planning.mjs";
export async function resolvePOPackagePolicy(db,body,plan,session){
 let approved=null,sessions=[];
 if(body.planningEventId){
  if(!session||session.role!=="Admin"&&session.planningRole!=="Planner")throw Error("ROLE_FORBIDDEN");
  const link=await getPlanningEvent(db,String(body.planningEventId));
  if(!link||session.planningRole==="Planner"&&!plannerOwnsEvent(session,link.event))throw Error("PLANNING_EVENT_NOT_FOUND");
  if(link.stamp!==body.planningInputStamp)throw Object.assign(Error("PLANNING_EVENT_CHANGED_OR_LINKED"),{status:409});
  approved=link.event.approvedDrinksPackages;sessions=link.event.sessions||[];
  assertProtectedPlanningQuantities(plan,link.event);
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
 // An early meal recipe must belong to the approved soft package (or an
 // explicitly agreed service exception), not the unrelated evening tier.
 const earlyRecipe=(name,session)=>["Breakfast","Lunch"].includes(session)&&approved?.items?.some(i=>i.kind==="recipe"&&i.productName===name&&i.sessions.includes(session)&&approved.scopes?.some(s=>s.type==="soft"&&s.packageId===i.packageId&&s.sessions.includes(session)));
 if(!approved?.alcoholService&&plan.drinks.some(d=>["Breakfast","Lunch"].includes(d.session)&&!earlyRecipe(d.name,d.session)))throw Error("RECIPE_NOT_APPROVED_FOR_SERVICE_SESSION");
 if(!approved)return;
 plan.packagePolicy={scopes:approved.scopes||[],items:approved.items||[]};
 const reception=sessions.find(s=>s.name==="Reception");
 if(reception)plan.packagePolicy.receptionPax=Number(reception.pax);
 if(approved.mixerActivation){
  if(!body.planningEventId)throw Error("MIXER_ACTIVATION_REVIEW_REQUIRED");
  const active=await db.prepare("SELECT mixer_revision,payload FROM ops_mixer_upgrade_activation WHERE event_id=?").bind(String(body.planningEventId)).first();
  if(!active||active.mixer_revision!==approved.mixerActivation.revision||JSON.stringify(JSON.parse(active.payload))!==JSON.stringify(approved.mixerActivation))throw Error("MIXER_ACTIVATION_REVIEW_REQUIRED");
  plan.packagePolicy.premiumMixerUpgrade=validateActivatedMixerSnapshot(approved.mixerActivation,sessions);
 }
 plan.mealPackages=Object.fromEntries(["Breakfast","Lunch","Dinner"].map(name=>{
  const scope=plan.packagePolicy.scopes.find(s=>s.sessions.includes(name));
  return [name,scope?(scope.calculationMode||packageCalculationMode(scope.packageId)||"Full"):"None"];
 }));
 const tier=plan.packagePolicy.scopes.some(x=>x.type==="alcohol");
 plan.alcoholPackage=tier;
 const tableWineScope=plan.packagePolicy.scopes.find(s=>s.type==="alcohol"&&s.tableWine===true);
 if(tableWineScope){const name=tableDrinkSessions(tableWineScope.sessions)[0];if(name){plan.packagePolicy.tableWineSession=name;plan.packagePolicy.tableWineGuests=Math.max(0,Number(sessions.find(s=>s.name===name)?.pax)||0);}}
 // Explicit recipe rates and manual review take priority over shared allowances.
 const requiredRecipes=[];
 for(const item of plan.packagePolicy.items.filter(x=>x.kind==="recipe")){
  const eligible=item.sessions.filter(s=>s==="Reception"||s==="Dinner"||earlyRecipe(item.productName,s));
  if(!eligible.length){requiredRecipes.push({name:item.productName,session:item.sessions.join(" / "),unsupported:true});continue;}
  for(const name of eligible){
   const pax=Number(sessions.find(s=>s.name===name)?.pax||0);
   if(item.formula?.method==="servings-per-guest"&&pax>0){const servings=packageServings(pax,item.formula.servingsPerGuest);if(servings>0&&!plan.drinks.some(d=>d.name===item.productName&&d.session===name))plan.drinks.push({name:item.productName,session:name,servings});}
  }
  if(item.formula?.method!=="servings-per-guest")requiredRecipes.push({name:item.productName,session:eligible.join(" / ")});
 }
 if(body.planningEventId&&approved.customRecipes?.length){
  const opts=await packageOptions(db),custom=normalizeEventRecipes(approved.customRecipes,opts.recipeProducts,opts.recipes);
  plan.eventCustomRecipes=calculationRecipes(custom);
  for(const r of custom)requiredRecipes.push({name:r.name,session:"Reception / Dinner",custom:true});
 }
 // New service policy is never accepted from browser PO inputs.
 // Only a revision-checked approved event snapshot can supply it.
 if(approved.alcoholService){
  if(!body.planningEventId)throw Error("APPROVED_EVENT_REQUIRED_FOR_ALCOHOL_SERVICE");
  if(JSON.stringify(approved.alcoholServiceAcceptedPax)!==JSON.stringify(sessions.map(s=>({name:s.name,pax:s.pax}))))throw Error("ALCOHOL_SERVICE_PAX_CHANGED_REQUIRES_AMENDMENT");
  const opts=await packageOptions(db),custom=normalizeEventRecipes(approved.customRecipes||[],opts.recipeProducts,opts.recipes);
  const service=validateSavedAlcoholService(approved.alcoholService,{sessions,products:opts.recipeProducts,recipes:opts.recipes,customRecipes:custom,alcoholPackage:tier});
  validateAlcoholServicePackage(approved.selection,service,sessions);
  const eligible=[...service.sharedSessions,...service.earlyExceptions].filter(name=>sessions.some(s=>s.name===name&&Number(s.pax)>0));
  const full=eligible.filter(name=>plan.packagePolicy.scopes.some(s=>s.sessions.includes(name)&&s.mixersRequired===true&&(s.calculationMode||packageCalculationMode(s.packageId)||"Full")==="Full"));
  if(eligible.some(name=>!full.includes(name)))throw Error("ALCOHOL_SERVICE_REQUIRES_FULL_SOFT_MIXER_COVERAGE");
  const allowed=[...service.cocktails,...service.mocktails].map(ref=>opts.recipes.find(r=>r.id===ref)?.label).concat(custom.map(r=>r.name));
  if(allowed.some(name=>!name)||new Set(allowed).size!==allowed.length)throw Error("ALCOHOL_SERVICE_RECIPE_MAPPING_INCOMPLETE");
  if(plan.drinks.some(d=>Number(d.servings)>0&&(!allowed.includes(d.name)||d.session&&!full.includes(d.session))))throw Error("RECIPE_NOT_APPROVED_FOR_SERVICE_SESSION");
  if(full.length!==1&&plan.drinks.some(d=>Number(d.servings)>0&&!d.session))throw Error("ALCOHOL_SERVICE_RECIPE_SESSION_REQUIRED");
  if(plan.manualItems?.some(r=>!r.catalogId))throw Error("USE_CATALOGUE_PRODUCTS_FOR_ALCOHOL_SERVICE");
  if(plan.alcohol.some(r=>!opts.recipeProducts.some(p=>p.id===r.id&&p.alcoholic)))throw Error("UNVERIFIED_ALCOHOL_PRODUCT");
  plan.packagePolicy.alcoholService=service;
  plan.packagePolicy.serviceCocktails={sessions:full,names:service.cocktails.map(ref=>opts.recipes.find(r=>r.id===ref).label).concat(custom.filter(r=>r.type==="Cocktail").map(r=>r.name))};
  plan.packagePolicy.serviceMocktails={sessions:full,names:service.mocktails.map(ref=>opts.recipes.find(r=>r.id===ref).label).concat(custom.filter(r=>r.type==="Mocktail").map(r=>r.name))};
  plan.packagePolicy.alcoholServiceProductFlags=Object.fromEntries(opts.recipeProducts.map(p=>[p.id,p.alcoholic]));
  plan.packagePolicy.requiredRecipes=allowed.map(name=>({name,session:full.join(" / "),sessions:full}));
  plan.eventCustomRecipes=calculationRecipes(custom);
  plan.alcoholGuests=Math.max(0,...sessions.filter(s=>service.sharedSessions.includes(s.name)).map(s=>Number(s.pax)||0));
 }else plan.packagePolicy.requiredRecipes=requiredRecipes;
 const allowances={...plan.packagePolicy,customRecipes:approved.customRecipes};
 for(const [key,allocate] of [["mocktailPortions",packageMocktails],["cocktailPortions",packageCocktails]]){
  const portions=allocate(allowances,sessions);
  if(!portions.length)continue;
  const entered=plan.drinks.slice();
  for(const d of portions)if(d.servings>0&&!entered.some(x=>x.name===d.name&&(!x.session||x.session===d.session)))plan.drinks.push(d);
  // When PAX is smaller than the number of recipes, some receive zero by design.
  plan.packagePolicy.requiredRecipes=plan.packagePolicy.requiredRecipes.filter(r=>!portions.some(d=>d.name===r.name&&d.servings===0)||portions.some(d=>d.name===r.name&&d.servings>0));
  plan.packagePolicy[key]=portions.map(d=>entered.find(x=>x.name===d.name&&(!x.session||x.session===d.session))||d);
 }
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
