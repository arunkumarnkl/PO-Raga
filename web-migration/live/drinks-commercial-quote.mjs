import {alcoholLogisticsSettings,alcoholLogisticsQuote,alcoholLogisticsInput} from "./public/alcohol-staff-logistics.mjs";
import {buildCommercialPayload} from "./drinks-commercial-service.mjs";
import {sharedSoftCommercialScope,SHARED_SOFT_PACKAGE} from "./drinks-shared-soft-scope.mjs";

export function commercialScopeMatchesPlan(scope,planScope){
 return planScope.type===scope.type&&(scope.type==="alcohol"||scope.sessions.some(s=>planScope.sessions?.includes(s.name)));
}

// Owner-approved: shared evening alcohol and soft/mixer services each use
// one commercial identity, maximum PAX and a reasoned authorised override.
// A choice allowance is not a service quantity. Count only selected cocktail
// recipes (including event-specific cocktails), never mocktails or a maximum.
export function selectedCocktailCounts(choice,pkg,sessions,{alcoholService,customRecipes=[]}={}){
 const custom=customRecipes.filter(r=>r.type==="Cocktail");
 const actual=new Set();
 if(alcoholService){
  for(const id of alcoholService.cocktails||[])actual.add("master:"+id);
 }else{
  for(const g of pkg.groups||[]){
   const label=g.id+" "+g.name;
   if(g.kind!=="recipe"||!/cocktails?/i.test(label)||/mocktails?/i.test(label))continue;
   const labels=g.fixed?(g.choices||[]).map(c=>c.label):choice.selected?.[g.id]||[];
   for(const name of labels){
    const recipe=(g.choices||[]).find(c=>c.label===name);
    actual.add("master:"+(recipe?.ref||name));
   }
  }
 }
 for(const r of custom)actual.add("custom:"+(r.id||r.name));
 const allowed=alcoholService?new Set([...(alcoholService.sharedSessions||[]),...(alcoholService.earlyExceptions||[])]):null;
 return Object.fromEntries(sessions.map(({name})=>[name,
  (!allowed||allowed.has(name))&&(choice.recipeService!=="reception"||name==="Reception")?actual.size:0]));
}
export function commercialQuoteScopes(selection,packages,sessions,actualChoices){
 const scopes=[];
 const add=(choice,type,covered,slot=type==="alcohol"?"shared":covered[0]?.name)=>{
  const p=packages.find(x=>x.id===choice.packageId&&x.type===type&&x.enabled!==false);
  if(!p||!covered.length)throw Error("INVALID_DRINKS_COMMERCIAL_SCOPE");
  if(p.id==="no-drinks")return;
  if(covered.some(s=>!Number.isSafeInteger(s.pax)||s.pax<0))throw Error("INVALID_DRINKS_COMMERCIAL_PAX");
  const pax=Math.max(...covered.map(s=>s.pax));
  const dinner=covered.find(s=>s.name==="Dinner");
  scopes.push({type,slot,packageId:p.id,name:p.name,...(type==="alcohol"?{serviceSettings:alcoholLogisticsSettings(p.serviceSettings||{}),...(actualChoices?{cocktailCounts:selectedCocktailCounts(choice,p,covered,actualChoices)}:{})}:{}),sessions:covered.map(s=>({name:s.name,pax:s.pax})),pax,paxReview:new Set(covered.map(s=>s.pax)).size>1,ratePence:p.price==null?null:Math.round(p.price*100),wineRatePence:type==="alcohol"&&choice.tableWine?Math.round((p.tableWineAddOn||0)*100):null,winePax:dinner?.pax??pax});
 };
 const isEvening=s=>s.name==="Reception"||s.name==="Dinner";
 const shared=sharedSoftCommercialScope(selection,sessions);
 if(selection.alcohol)add(selection.alcohol,"alcohol",sessions.filter(isEvening));
 if(shared)add({packageId:SHARED_SOFT_PACKAGE},"soft",shared.sessions,"shared");
 for(const s of selection.soft||[])if((!selection.alcohol||!isEvening({name:s.session}))&&!(shared&&isEvening({name:s.session})&&s.packageId===SHARED_SOFT_PACKAGE))add(s,"soft",sessions.filter(m=>m.name===s.session));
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
 // Only the new/reviewed quote uses current selections; already signed and
 // stored terms are not recalculated outside the existing approval workflow.
 if(serviceInput&&scope.cocktailCounts&&Array.isArray(serviceInput.sessions))serviceInput={...serviceInput,sessions:serviceInput.sessions.map(row=>({...row,cocktails:Object.hasOwn(scope.cocktailCounts,row.name)?scope.cocktailCounts[row.name]:row.cocktails}))};
 if(serviceInput&&scope.type!=="alcohol")throw Error("INVALID_ALCOHOL_STAFF_LOGISTICS");
 const services=serviceInput?alcoholLogisticsQuote(scope.serviceSettings,serviceInput,scope.sessions,input.vatBasisPoints):null;
 const terms={...(services?{services}:{}),classification:input.classification,pax,ratePence:rate??0,vatBasis:input.vatBasis,vatBasisPoints:input.vatBasisPoints,discount:Object.hasOwn(input,"discount")?input.discount:priorTerms?.discount??null,upgradeBaselinePence:baseline,wine:scope.wineRatePence==null?null:{classification:input.wineClassification,ratePence:scope.wineRatePence,pax:scope.winePax,discount:Object.hasOwn(input,"wineDiscount")?input.wineDiscount:priorTerms?.wine?.discount??null}};
 if(scope.wineRatePence==null&&input.wineDiscount!=null)throw Error("DRINKS_WINE_CLASSIFICATION_REQUIRED");

 return terms;
}
export function previewCommercialQuote(scope,input,previous=null){
 return buildCommercialPayload(commercialQuoteTerms(scope,input,previous),{package:scope.name,wine:"Wine table service"},{},input.overrideReason||"").amounts;
}
