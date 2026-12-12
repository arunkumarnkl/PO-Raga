import {buildCommercialPayload} from "./drinks-commercial-service.mjs";

// Shared alcohol is priced once at the maximum Reception/Dinner PAX.
// This is a proposed default; differing headcounts are explicitly flagged.
export function commercialQuoteScopes(selection,packages,sessions){
 const scopes=[];
 const add=(choice,type,covered)=>{
  const p=packages.find(x=>x.id===choice.packageId&&x.type===type&&x.enabled!==false);
  if(!p||!covered.length)throw Error("INVALID_DRINKS_COMMERCIAL_SCOPE");
  if(p.id==="no-drinks")return;
  if(covered.some(s=>!Number.isSafeInteger(s.pax)||s.pax<0))throw Error("INVALID_DRINKS_COMMERCIAL_PAX");
  const pax=Math.max(...covered.map(s=>s.pax));
  const dinner=covered.find(s=>s.name==="Dinner");
  scopes.push({type,slot:type==="alcohol"?"shared":covered[0].name,packageId:p.id,name:p.name,sessions:covered.map(s=>({name:s.name,pax:s.pax})),pax,paxReview:new Set(covered.map(s=>s.pax)).size>1,ratePence:p.price==null?null:Math.round(p.price*100),wineRatePence:type==="alcohol"&&choice.tableWine?Math.round((p.tableWineAddOn||0)*100):null,winePax:dinner?.pax??pax});
 };
 const isEvening=s=>s.name==="Reception"||s.name==="Dinner";
 if(selection.alcohol)add(selection.alcohol,"alcohol",sessions.filter(isEvening));
 for(const s of selection.soft||[])if(!selection.alcohol||!isEvening({name:s.session}))add(s,"soft",sessions.filter(m=>m.name===s.session));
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
 if(priorTerms&&previous.packageId!==scope.packageId)throw Error("DRINKS_UPGRADE_BASELINE_REVIEW_REQUIRED");
 if(scope.wineRatePence!=null&&!["contract","add-on","complimentary"].includes(input.wineClassification))throw Error("DRINKS_WINE_CLASSIFICATION_REQUIRED");
 const terms={classification:input.classification,pax,ratePence:rate??0,vatBasis:input.vatBasis,vatBasisPoints:input.vatBasisPoints,discount:priorTerms?.discount??null,upgradeBaselinePence:priorTerms?.upgradeBaselinePence??0,wine:scope.wineRatePence==null?null:{classification:input.wineClassification,ratePence:scope.wineRatePence,discount:priorTerms?.wine?.discount??null}};
 // Current calculator has a single PAX basis. Do not silently charge the wrong wine PAX.
 if(terms.wine?.classification==="add-on"&&scope.winePax!==pax)throw Error("DRINKS_WINE_PAX_REVIEW_REQUIRED");
 return terms;
}
export function previewCommercialQuote(scope,input,previous=null){
 return buildCommercialPayload(commercialQuoteTerms(scope,input,previous),{package:scope.name,wine:"Wine table service"},{},input.overrideReason||"").amounts;
}
