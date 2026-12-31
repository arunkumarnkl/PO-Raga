import {alcoholLogisticsSettings,alcoholLogisticsQuote,alcoholLogisticsInput,barLogisticsSessions,eventBarSettings,BAR_LOGISTICS_SLOT,dinnerCocktailTiming,BAR_SERVICE_MODES} from "./public/alcohol-staff-logistics.mjs";
import {buildCommercialPayload} from "./drinks-commercial-service.mjs";
import {sharedSoftCommercialScope,SHARED_SOFT_PACKAGE} from "./drinks-shared-soft-scope.mjs";

export function commercialScopeMatchesPlan(scope,planScope){
 if(scope.slot===BAR_LOGISTICS_SLOT)return false;
 return planScope.type===scope.type&&(scope.type==="alcohol"||scope.sessions.some(s=>planScope.sessions?.includes(s.name)));
}

// Owner-approved: shared evening alcohol and soft/mixer services each use
// one commercial identity, maximum PAX and a reasoned authorised override.
// Actual recipes, never a permitted maximum. A client/external alcohol
// service policy has its own chosen recipe IDs and shared service coverage.
export function selectedCocktailCounts(selection,packages,sessions,{alcoholService,customRecipes=[]}={}){
 const selected=(choice,pkg)=>{
  const names=new Set();
  for(const g of pkg?.groups||[]){
   const label=g.id+" "+g.name;
   if(g.kind!=="recipe"||!/cocktails?/i.test(label)||/mocktails?/i.test(label))continue;
   for(const n of g.fixed?(g.choices||[]).map(c=>c.label):choice?.selected?.[g.id]||[]){
    const recipe=(g.choices||[]).find(c=>c.label===n);names.add("master:"+(recipe?.ref||n));
   }
  }
  return names;
 };
 const shared=new Set(alcoholService?.cocktails?.map(id=>"master:"+id)||[]);
 if(!alcoholService&&selection.alcohol)for(const id of selected(selection.alcohol,packages.find(p=>p.id===selection.alcohol.packageId)))shared.add(id);
 const custom=customRecipes.filter(r=>r.type==="Cocktail");
 for(const r of custom)shared.add("custom:"+(r.id||r.name));
 return Object.fromEntries(sessions.map(({name})=>{
  if(alcoholService){
   const eligible=[...(alcoholService.sharedSessions||[]),...(alcoholService.earlyExceptions||[])].includes(name);
   return [name,eligible?shared.size:0];
  }
  if(selection.alcohol&&["Reception","Dinner"].includes(name))return [name,shared.size];
  const choice=selection.soft?.find(s=>s.session===name);
  return [name,selected(choice,packages.find(p=>p.id===choice?.packageId)).size+(["Reception","Dinner"].includes(name)?custom.length:0)];
 }));
}
// Legacy quotes keep their original scope. New event-wide services use one
// durable reserved commercial slot, not a package-dependent anchor.
export function eventWideBarAllowed(records=[]){
 return !records.some(r=>r.status!=="Cancelled"&&r.scope_slot!==BAR_LOGISTICS_SLOT&&JSON.parse(r.payload).terms?.services);
}
export function commercialQuoteScopes(selection,packages,sessions,context){
 const scopes=[];
 const add=(choice,type,covered,slot=type==="alcohol"?"shared":covered[0]?.name)=>{
  const p=packages.find(x=>x.id===choice.packageId&&x.type===type&&x.enabled!==false);
  if(!p||!covered.length)throw Error("INVALID_DRINKS_COMMERCIAL_SCOPE");
  if(p.id==="no-drinks")return;
  if(covered.some(s=>!Number.isSafeInteger(s.pax)||s.pax<0))throw Error("INVALID_DRINKS_COMMERCIAL_PAX");
  const pax=Math.max(...covered.map(s=>s.pax));
  const dinner=covered.find(s=>s.name==="Dinner");
  scopes.push({type,slot,packageId:p.id,name:p.name,...(type==="alcohol"?{serviceSettings:alcoholLogisticsSettings(p.serviceSettings||{}),...(context&&!context.eventWide?{cocktailCounts:selectedCocktailCounts(selection,packages,covered,context)}:context?.eventWide?{separateBarLogistics:true}:{})}:{}),sessions:covered.map(s=>({name:s.name,pax:s.pax})),pax,paxReview:new Set(covered.map(s=>s.pax)).size>1,ratePence:p.price==null?null:Math.round(p.price*100),wineRatePence:type==="alcohol"&&choice.tableWine?Math.round((p.tableWineAddOn||0)*100):null,winePax:dinner?.pax??pax});
 };
 const isEvening=s=>s.name==="Reception"||s.name==="Dinner";
 const shared=sharedSoftCommercialScope(selection,sessions);
 if(selection.alcohol)add(selection.alcohol,"alcohol",sessions.filter(isEvening));
 if(shared)add({packageId:SHARED_SOFT_PACKAGE},"soft",shared.sessions,"shared");
 for(const s of selection.soft||[])if((!selection.alcohol||!isEvening({name:s.session}))&&!(shared&&isEvening({name:s.session})&&s.packageId===SHARED_SOFT_PACKAGE))add(s,"soft",sessions.filter(m=>m.name===s.session));
 if(context?.eventWide){
  const covered=barLogisticsSessions(selection,sessions,context.alcoholService);
  if(covered.length)scopes.push({type:"soft",slot:BAR_LOGISTICS_SLOT,packageId:BAR_LOGISTICS_SLOT,name:"Bar staffing & logistics",eventBar:true,serviceSettings:eventBarSettings(packages),cocktailCounts:selectedCocktailCounts(selection,packages,covered,context),timing:dinnerCocktailTiming(context.calc),defaultCocktailMode:BAR_SERVICE_MODES.includes(context.barCocktailMode)?context.barCocktailMode:null,sessions:covered,pax:Math.max(...covered.map(s=>s.pax)),paxReview:false,ratePence:0,wineRatePence:null,winePax:0});
 }
 return scopes;
}
export function commercialQuoteTerms(scope,input,previous=null){
 if(!input||!["contract","add-on","complimentary"].includes(input.classification))throw Error("DRINKS_CLASSIFICATION_REQUIRED");
 const pax=input.paxOverride==null?scope.pax:input.paxOverride;
 if(input.paxOverride!=null&&!(typeof input.overrideReason==="string"&&input.overrideReason.trim()))throw Error("DRINKS_PAX_OVERRIDE_REASON_REQUIRED");
 const rate=scope.ratePence;
 if(input.classification==="add-on"&&rate==null)throw Error("DRINKS_PACKAGE_PRICE_REQUIRED");
 // No upgrade baseline is inferred from today's catalogue or unclassified historic records.
 // Upgrades must be resolved against the stored agreed baseline by the write adapter.
 const priorTerms=previous?.terms;
 let baseline=priorTerms?.upgradeBaselinePence??0;
 if(priorTerms&&previous.packageId!==scope.packageId){
  // A previously confirmed contracted package supplies the agreed baseline.
  // For an existing paid add-on keep the original contract baseline; receipts
  // remain attached to this scope, so only the incremental balance increases.
  if(previous.status!=="Confirmed"||input.classification!=="add-on"||!["contract","add-on"].includes(priorTerms.classification)||!Number.isSafeInteger(priorTerms.ratePence)||priorTerms.ratePence<=0||rate==null||rate<priorTerms.ratePence||input.vatBasis!==priorTerms.vatBasis||input.vatBasisPoints!==priorTerms.vatBasisPoints)throw Error("DRINKS_UPGRADE_BASELINE_REVIEW_REQUIRED");
  baseline=priorTerms.classification==="contract"?priorTerms.ratePence:baseline;
 }
 if(scope.wineRatePence!=null&&!["contract","add-on","complimentary"].includes(input.wineClassification))throw Error("DRINKS_WINE_CLASSIFICATION_REQUIRED");
 let serviceInput=Object.hasOwn(input,"services")?input.services:alcoholLogisticsInput(priorTerms?.services);
 if(scope.eventBar){
  if(input.classification!=="add-on"||input.paxOverride!=null||input.discount!=null||input.vatBasis!=="inclusive"||!serviceInput||!BAR_SERVICE_MODES.includes(serviceInput.cocktailMode)||!Array.isArray(serviceInput.sessions))throw Error("BAR_SERVICE_REVIEW_REQUIRED");
  const mode=serviceInput.cocktailMode;
  if(mode==="dinner"&&!scope.sessions.some(s=>s.name==="Dinner"))throw Error("BAR_SERVICE_DINNER_REQUIRED");
  if(mode==="reception"&&!scope.sessions.some(s=>s.name==="Reception"))throw Error("BAR_SERVICE_RECEPTION_REQUIRED");
  if(mode==="none"&&Object.values(scope.cocktailCounts).some(n=>n>0))throw Error("BAR_SERVICE_COCKTAIL_SELECTION_REVIEW_REQUIRED");
  serviceInput={...serviceInput,mode:"event-wide",transport:true,timing:mode==="dinner"?scope.timing:null,sessions:serviceInput.sessions.map(row=>({...row,cocktails:(mode==="dinner"&&row.name==="Dinner"||mode==="reception"&&row.name==="Reception")?scope.cocktailCounts[row.name]??0:0,minutes:mode==="dinner"&&row.name==="Dinner"?scope.timing.minutes??0:0,mixologists:null}))};
 }else{
  if(serviceInput&&(scope.type!=="alcohol"||scope.separateBarLogistics))throw Error("INVALID_ALCOHOL_STAFF_LOGISTICS");
  if(serviceInput&&scope.cocktailCounts&&Array.isArray(serviceInput.sessions))serviceInput={...serviceInput,sessions:serviceInput.sessions.map(row=>({...row,cocktails:Object.hasOwn(scope.cocktailCounts,row.name)?scope.cocktailCounts[row.name]:row.cocktails}))};
 }
 const services=serviceInput?alcoholLogisticsQuote(scope.serviceSettings,serviceInput,scope.sessions,input.vatBasisPoints):null;
 const terms={...(services?{services}:{}),classification:input.classification,pax,ratePence:rate??0,vatBasis:input.vatBasis,vatBasisPoints:input.vatBasisPoints,discount:Object.hasOwn(input,"discount")?input.discount:priorTerms?.discount??null,upgradeBaselinePence:baseline,wine:scope.wineRatePence==null?null:{classification:input.wineClassification,ratePence:scope.wineRatePence,pax:scope.winePax,discount:Object.hasOwn(input,"wineDiscount")?input.wineDiscount:priorTerms?.wine?.discount??null}};
 if(scope.wineRatePence==null&&input.wineDiscount!=null)throw Error("DRINKS_WINE_CLASSIFICATION_REQUIRED");

 return terms;
}
export function previewCommercialQuote(scope,input,previous=null){
 return buildCommercialPayload(commercialQuoteTerms(scope,input,previous),{package:scope.name,wine:"Wine table service"},{},input.overrideReason||"").amounts;
}
