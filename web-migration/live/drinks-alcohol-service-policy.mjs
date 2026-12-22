// Pure validation, draft persistence and procurement partition. Approval remains gated until full integration.
export function normalizeEventAlcoholService(input,{sessions=[],products=[],recipes=[],customRecipes=[],alcoholPackage=false}={}){
 const bad=code=>{throw Error(code);};
 const object=x=>!!x&&typeof x==="object"&&!Array.isArray(x);
 const sources=["ragasaan","client","external","none"];
 if(!object(input)||Object.keys(input).some(k=>!["source","overrides","cocktailMax","mocktailMax","cocktails","mocktails","earlyExceptions"].includes(k))||!sources.includes(input.source))bad("INVALID_ALCOHOL_SERVICE_POLICY");
 if(alcoholPackage&&input.source!=="ragasaan")bad("ALCOHOL_PACKAGE_REQUIRES_RAGASAAN_DEFAULT");
 const names=[...new Set(sessions.map(s=>typeof s==="string"?s:s.name))];
 const shared=names.filter(n=>["Reception","Dinner"].includes(n));
 const exceptions=input.earlyExceptions??[];
 if(!Array.isArray(exceptions)||new Set(exceptions).size!==exceptions.length||exceptions.some(n=>!["Breakfast","Lunch"].includes(n)||!names.includes(n)))bad("INVALID_EARLY_DRINKS_EXCEPTION");
 const eligible=[...shared,...exceptions];
 const byProduct=new Map(products.map(p=>[String(p.id),p]));
 const seen=new Set(),rawOverrides=input.overrides??[];
 if(!Array.isArray(rawOverrides)||rawOverrides.length>200)bad("INVALID_ALCOHOL_PRODUCT_OVERRIDES");
 const overrides=rawOverrides.map(r=>{
  if(!object(r)||Object.keys(r).some(k=>!["productId","source"].includes(k))||typeof r.productId!=="string"||!byProduct.get(r.productId)?.alcoholic||seen.has(r.productId)||!sources.includes(r.source)||r.source===input.source)bad("INVALID_ALCOHOL_PRODUCT_OVERRIDE");
  seen.add(r.productId);return {productId:r.productId,source:r.source};
 });
 const max=v=>{if(!Number.isSafeInteger(v)||v<0||v>30)bad("INVALID_DRINK_CHOICE_LIMIT");return v;};
 const cocktailMax=max(input.cocktailMax??0),mocktailMax=max(input.mocktailMax??0);
 const cocktailCategories=new Set(["cocktail","cocktails","vodka","gin","whisky","whiskey","rum","tequila","martini","bubbly","pimms"]);
 const types=new Map();
 for(const r of recipes){const category=String(r.category||"").trim().toLowerCase(),type=["mocktail","mocktails","indian drink","indian drinks"].includes(category)?"Mocktail":cocktailCategories.has(category)?"Cocktail":null;if(type&&typeof r.id==="string")types.set(r.id,type);}
 const choices=(raw,type,limit)=>{
  if(!Array.isArray(raw)||new Set(raw).size!==raw.length||raw.some(id=>typeof id!=="string"||types.get(id)!==type))bad("INVALID_DRINK_RECIPE_CHOICE");
  if(raw.length+customRecipes.filter(r=>r.type===type).length>limit)bad("DRINK_CHOICE_LIMIT_EXCEEDED");
  return [...raw];
 };
 const cocktails=choices(input.cocktails??[],"Cocktail",cocktailMax),mocktails=choices(input.mocktails??[],"Mocktail",mocktailMax);
 if(!eligible.length&&(cocktailMax||mocktailMax||cocktails.length||mocktails.length||customRecipes.length))bad("DRINK_SERVICE_SESSION_REQUIRED");
 if(input.source==="none"&&!overrides.some(r=>r.source!=="none")&&(cocktailMax||cocktails.length||customRecipes.some(r=>r.type==="Cocktail")))bad("COCKTAIL_ALCOHOL_SOURCE_REQUIRED");
 return {version:1,source:input.source,overrides,cocktailMax,mocktailMax,cocktails,mocktails,earlyExceptions:exceptions,sharedSessions:shared};
}
export function partitionAlcoholRequirements(requirements,products,policy){
 const byProduct=new Map(products.map(p=>[String(p.id),p]));
 const overrides=new Map(policy.overrides.map(r=>[r.productId,r.source]));
 const procurement=[],external=[],unassigned=[];
 for(const row of requirements){
  const product=byProduct.get(String(row.productId));
  if(!product||typeof product.alcoholic!=="boolean")throw Error("UNVERIFIED_DRINK_PRODUCT");
  if(!product.alcoholic){procurement.push(row);continue;}
  const source=overrides.get(String(row.productId))??policy.source;
  if(source==="ragasaan")procurement.push(row);
  else if(source==="client"||source==="external")external.push({...row,supplySource:source});
  else if(source==="none")unassigned.push({...row,supplySource:source});
  else throw Error("UNVERIFIED_ALCOHOL_SUPPLY_SOURCE");
 }
 return {procurement,external,unassigned};
}

// Persist only server-validated fields, in the existing revisioned package draft.
// Existing drafts without a policy are left untouched.
export function validateSavedAlcoholService(raw,context){
 if(raw===undefined||raw===null)return null;
 if(raw.version!==1||!Array.isArray(raw.sharedSessions))throw Error("INVALID_SAVED_ALCOHOL_SERVICE");
 const {version,sharedSessions,...input}=raw;
 const canonical=normalizeEventAlcoholService(input,context);
 if(JSON.stringify(canonical.sharedSessions)!==JSON.stringify(sharedSessions))throw Error("DRINK_SERVICE_SESSIONS_CHANGED");
 return canonical;
}
export function resolveDraftAlcoholService({input,previous,context,planner,partialSave=false}){
 if(input!==undefined&&(!planner||partialSave))throw Error("PLANNER_ALCOHOL_SERVICE_REQUIRED");
 if(input===null&&previous)throw Error("ALCOHOL_SERVICE_REMOVAL_REQUIRES_REVIEW");
 if(input!==undefined)return normalizeEventAlcoholService(input,context);
 return validateSavedAlcoholService(previous,context);
}
export function validateAlcoholServicePackage(selection,policy,sessions){
 const evening=sessions.map(s=>typeof s==="string"?s:s.name).filter(n=>["Reception","Dinner"].includes(n));
 const special=selection.soft.filter(s=>s.packageId==="soft-drinks-mixers");
 if(!special.length)return;
 if(selection.alcohol||!policy||!["client","external","none","ragasaan"].includes(policy.source))throw Error("ALCOHOL_SERVICE_CONFIGURATION_REQUIRED");
 if(special.some(s=>s.mixersRequired!==true||!evening.includes(s.session)&&!policy.earlyExceptions.includes(s.session)))throw Error("INVALID_MIXER_SERVICE_SESSION");
 if(evening.some(n=>special.some(s=>evening.includes(s.session))&&!special.some(s=>s.session===n)))throw Error("SHARED_RECEPTION_DINNER_SERVICE_REQUIRED");
}

// Client-safe catalogue. Supply overrides, ingredients, rates and internal notes
// are deliberately absent. Custom drinks are fixed Planner selections.
export function projectClientAlcoholService(policy,recipes,customRecipes=[]){
 const types={cocktails:new Set(["cocktail","cocktails","vodka","gin","whisky","whiskey","rum","tequila","martini","bubbly","pimms"]),mocktails:new Set(["mocktail","mocktails","indian drink","indian drinks"])};
 const group=(key,type,limit)=>{
  const custom=customRecipes.filter(r=>r.type===type).map(r=>String(r.name));
  const options=recipes.filter(r=>types[key].has(String(r.category||"").trim().toLowerCase())).map(r=>({id:r.id,label:String(r.label||r.name||"")}));
  const selected=[...policy[key]];
  if(!Number.isInteger(limit)||limit<0||limit>30||custom.length+selected.length>limit||selected.some(id=>!options.some(r=>r.id===id)))throw Error("ALCOHOL_SERVICE_CHOICES_STALE");
  return {maximum:limit,custom,options,selected};
 };
 return {sessions:[...policy.sharedSessions,...policy.earlyExceptions],cocktails:group("cocktails","Cocktail",policy.cocktailMax),mocktails:group("mocktails","Mocktail",policy.mocktailMax)};
}
export function normalizeClientAlcoholChoices(raw,model){
 if(raw===undefined)return null;
 if(!model||!raw||typeof raw!=="object"||Array.isArray(raw)||Object.keys(raw).length!==2||Object.keys(raw).some(k=>!["cocktails","mocktails"].includes(k)))throw Error("INVALID_CLIENT_ALCOHOL_CHOICES");
 const result={};
 for(const key of ["cocktails","mocktails"]){
  const group=model[key],ids=raw[key];
  if(!group||!Array.isArray(ids)||ids.some(id=>typeof id!=="string")||new Set(ids).size!==ids.length||ids.length+group.custom.length>group.maximum||ids.some(id=>!group.options.some(r=>r.id===id)))throw Error("INVALID_CLIENT_ALCOHOL_CHOICES");
  // Canonical catalogue order ensures comparison does not depend on click order.
  result[key]=group.options.filter(r=>ids.includes(r.id)).map(r=>r.id);
 }
 return result;
}
export function clientAlcoholChoicesChanged(choices,model){
 if(!choices)return false;
 return ["cocktails","mocktails"].some(key=>choices[key].length!==model[key].selected.length||choices[key].some(id=>!model[key].selected.includes(id)));
}

// Before posting a service quotation, require the same complete coverage that
// the approved PO resolver will require. Draft-only edits can precede this check.
export function validateAlcoholServiceCommercialPlan({selection,policy,plan,sessions,customRecipes=[]}){
 if(!policy)throw Error("ALCOHOL_SERVICE_CONFIGURATION_REQUIRED");
 validateAlcoholServicePackage(selection,policy,sessions);
 const eligible=[...policy.sharedSessions,...policy.earlyExceptions].filter(name=>sessions.some(s=>s.name===name&&Number(s.pax)>0));
 if(!eligible.length)throw Error("DRINK_SERVICE_SESSION_REQUIRED");
 if(plan.missing?.length)throw Error("PACKAGE_MAPPING_OR_SELECTION_INCOMPLETE");
 if(eligible.some(name=>!plan.scopes.some(s=>s.sessions.includes(name)&&s.mixersRequired===true&&((s.calculationMode||"Full")==="Full"))))throw Error("ALCOHOL_SERVICE_REQUIRES_FULL_SOFT_MIXER_COVERAGE");
 // Service recipe choices are the authority; package selections may not
 // introduce an unapproved cocktail or mocktail via another category.
 const allowed=new Set([...policy.cocktails,...policy.mocktails]);
 if(plan.items.some(i=>i.kind==="recipe"&&(!allowed.has(i.ref)||i.sessions.some(name=>!eligible.includes(name)))))throw Error("RECIPE_NOT_APPROVED_FOR_SERVICE_SESSION");
 if(customRecipes.length&&!eligible.length)throw Error("DRINK_SERVICE_SESSION_REQUIRED");
 if(selection.special?.length)throw Error("UNPRICED_SERVICE_REQUEST_REVIEW_REQUIRED");
 return eligible;
}

// Until amendments are implemented, a service quotation can be introduced
// only on an unapproved event with no unrelated active commercial records.
export function assertAlcoholServiceCommercialTransition({previous,approved,records=[],mixer,shareWithClient=false,partialSave=false,commercial=false}){
 if((shareWithClient&&!commercial)||partialSave||approved||mixer&&mixer.status!=="Cancelled")throw Error("ALCOHOL_SERVICE_INTEGRATION_PENDING");
 const active=records.filter(r=>r.status!=="Cancelled");
 if(active.some(r=>r.status==="Confirmed")||active.length&&(!previous?.alcoholService||!previous?.commercialWrite))throw Error("ALCOHOL_SERVICE_EXISTING_COMMERCIAL_REVIEW_REQUIRED");
 if(previous?.commercialWrite&&!commercial)throw Error("ALCOHOL_SERVICE_COMMERCIAL_SAVE_REQUIRED");
}

// Bind verified client acceptance to the full saved service draft and actual
// session PAX, not merely the commercial price or the chargeable PAX override.
// A revised draft requires a new acceptance even when its total is unchanged.
export async function alcoholServiceAcceptancePrefix({eventId,draft,sessions}){
 if(!draft||!Number.isSafeInteger(draft.revision)||typeof draft.payload!=="string"||!JSON.parse(draft.payload).alcoholService)throw Error("ALCOHOL_SERVICE_ACCEPTANCE_REQUIRED");
 const sessionPax=sessions.map(s=>({name:s.name,pax:s.pax}));
 const bytes=new TextEncoder().encode(JSON.stringify([eventId,draft.revision,draft.payload,sessionPax]));
 const digest=await crypto.subtle.digest("SHA-256",bytes);
 return "Service agreement "+Array.from(new Uint8Array(digest),x=>x.toString(16).padStart(2,"0")).join("")+": ";
}
export function assertAlcoholServiceFirstRelease({policy,managed,approved,hasLinkedOrder,plannerAuthorised}){
 if(!policy)return;
 if(!plannerAuthorised)throw Error("PLANNER_ALCOHOL_SERVICE_REQUIRED");
 if(approved||hasLinkedOrder)throw Error("ALCOHOL_SERVICE_AMENDMENT_REQUIRED");
 if(!managed?.rows?.length||managed.rows.some(r=>r.status!=="Provisional"))throw Error("ALCOHOL_SERVICE_COMMERCIAL_SAVE_REQUIRED");
}

// Cancel the complete unapproved service quotation, never an isolated evening
// scope. Independent meals require separate review rather than silent removal.
export function prepareAlcoholServiceCancellation({draft,records,expectedRows,reason,approved,hasLinkedOrder,plannerAuthorised,planningRevision}){
 if(!plannerAuthorised)throw Error("PLANNER_ALCOHOL_SERVICE_REQUIRED");
 if(approved||hasLinkedOrder)throw Error("ALCOHOL_SERVICE_AMENDMENT_REQUIRED");
 if(typeof reason!=="string"||!reason.trim()||reason.length>500||/[\x00-\x1f]/.test(reason))throw Error("DRINKS_CANCELLATION_REASON_REQUIRED");
 const saved=JSON.parse(draft.payload),policy=saved.alcoholService,rows=saved.commercialWrite?.rows;
 if(!policy||!Array.isArray(rows)||!rows.length)throw Error("ALCOHOL_SERVICE_COMMERCIAL_SAVE_REQUIRED");
 const eligible=new Set([...policy.sharedSessions,...policy.earlyExceptions]);
 if(saved.selection.alcohol||saved.selection.soft.some(s=>!eligible.has(s.session)))throw Error("ALCOHOL_SERVICE_INDEPENDENT_MEAL_REVIEW_REQUIRED");
 const active=records.filter(r=>r.status!=="Cancelled");
 if(active.length!==rows.length||active.some(r=>r.status!=="Provisional"))throw Error("ALCOHOL_SERVICE_CANCELLATION_REVIEW_REQUIRED");
 const exact=rows.map(w=>{
  const r=active.find(c=>c.id===w.id);
  if(!r||r.package_id!==w.packageId||JSON.stringify(JSON.parse(r.payload))!==JSON.stringify(w.payload))throw Error("DRINKS_COMMERCIAL_STALE_CONTEXT");
  return {id:r.id,revision:r.revision};
 });
 if(JSON.stringify(expectedRows)!==JSON.stringify(exact))throw Error("DRINKS_COMMERCIAL_REVISION_CONFLICT");
 return {selection:{alcohol:null,soft:[],special:[]},customRecipes:[],priceOverrides:[],masterRevision:saved.masterRevision,shareWithClient:false,showPrices:false,status:"Draft",serviceCancellation:{version:1,reason:reason.trim(),draftRevision:draft.revision,planningRevision,rows:exact,prior:saved}};
}

export function serviceReceiptEvidence(model,decision,commercial,sections){
 const service=model.drinks?.serviceQuote;
 if(!service||decision!=="accept")return null;
 if(!model.portal||!commercial||!sections?.includes("drinks")||!sections.includes("alcoholService"))throw Error("CLIENT_SECTION_REVIEW_REQUIRED");
 return {proof:service.proof};
}
