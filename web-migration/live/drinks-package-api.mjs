import {alcoholChargeNotes,eventBarSettings,BAR_LOGISTICS_SLOT,barLogisticsSessions} from "./public/alcohol-staff-logistics.mjs";
import {refreshUncommittedDrinksDraft} from "./drinks-private-refresh.mjs";
import {customSoftBases,createEventSoftOffer,customSoftDraft,eventPackageOptions,eventSoftDefinition,customSoftSelected,assertCustomSoftSelection,customSoftPriceReviewKey} from "./event-custom-soft.mjs";
import {createEventAlcoholOffer,customAlcoholDraft,customAlcoholSelected,assertCustomAlcoholRecipeLimits,customAlcoholPriceReviewKey,customAlcoholBases} from "./event-custom-alcohol.mjs";
import {normalizeEventRecipes} from "./public/event-beverages.mjs";
import {projectClientAlcoholService,resolveDraftAlcoholService,validateAlcoholServicePackage,validateAlcoholServiceCommercialPlan,assertAlcoholServiceCommercialTransition,validateSavedAlcoholService,alcoholServiceAcceptancePrefix,assertAlcoholServiceFirstRelease,prepareAlcoholServiceCancellation} from "./drinks-alcohol-service-policy.mjs";
import {inheritPackageChoices} from "./package-inheritance.mjs";
import {DEFAULT_PACKAGES,normalizePackageMaster,packageProjection,mergePackageSession,normalizePackageRequest,buildApprovedPackagePlan,withServicePackages,eventPackageRows,legacyPackageDraft,normalizeEventPackagePrices,applyEventPackagePrices,privateSelectionDraft} from "./public/drinks-package-master.mjs";
import {can} from "./public/permissions.mjs";
import {linkDrinksExtra} from "./drinks-extra-link.mjs";
import {commercialQuoteScopes,previewCommercialQuote,commercialScopeMatchesPlan,eventWideBarAllowed} from "./drinks-commercial-quote.mjs";
import {assertSharedSoftTransition,SHARED_SOFT_PACKAGE} from "./drinks-shared-soft-scope.mjs";
import {prepareCommercialDraft} from "./drinks-commercial-draft.mjs";
import {clientCommercialQuote,receiptCommercialQuote} from "./drinks-commercial-client.mjs";
import {previewMixerUpgrade,readMixerUpgradeDraft,writeMixerUpgradeDraft,approvedMixerSnapshot,clientMixerQuote} from "./drinks-mixer-commercial.mjs";
import {preparePremiumMixerProcurement} from "./po-premium-mixer.mjs";
import {applyServiceDecision,serviceApplications} from "./drinks-service-apply.mjs";
import {reviewServiceAmendment} from "./drinks-service-review.mjs";
import {createDrinksAmendmentRequest,readDrinksAmendmentRequests} from "./drinks-amendment-request.mjs";
import {mixerAmendmentQuote,saveMixerAmendmentQuote,acceptMixerAmendmentQuote,releaseFirstMixerAmendment,releaseReplacementMixerAmendment} from "./drinks-amendment-quote.mjs";

import {loadMasters} from "./po-api.mjs";
import {previewLinkedMixerAmendment,releaseLinkedMixerAmendment} from "./drinks-amendment-po-preview.mjs";
import {validateBeverages} from "./public/drinks-package-master.mjs";
import {records,indexIngredients,recipeMatrix,categoryLabel,isSoftPackageProduct,beverageCatalogue,softPackageInclusions,isAlcoholProduct,packFactor,purchaseUnit} from "./po-engine.mjs";
import {plannerOwnsEvent} from "./weekly-planning.mjs";
const json=(x,status=200)=>new Response(JSON.stringify(x),{status,headers:{"Content-Type":"application/json","Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"}});
const fail=(error,status=422)=>json({ok:false,error},status);
export async function packageMaster(db){
 const row=await db.prepare("SELECT payload,revision FROM ops_drinks_package_master WHERE singleton=1").first();
 return {packages:withServicePackages(row?normalizePackageMaster(JSON.parse(row.payload)):structuredClone(DEFAULT_PACKAGES)),revision:row?.revision||0};
}
export async function packageOptions(db){
 const data=await loadMasters(db),products=indexIngredients(records(data.ingredients));
 const productOptions=Object.entries(products).map(([id,x])=>({id:"product:"+id,label:String(x.item||""),category:String(x.category||""),size:[x["Bottle Size"],x.unit].filter(Boolean).join(" ")}));
 const recipeOptions=recipeMatrix(data.recipe,products).recipes.map(x=>({id:"recipe:"+x.name,label:x.name,category:x.category}));
 const alcoholMatrix=records(data.po_alcohol_matrix);
 const recipeProducts=Object.entries(products).map(([id,x])=>{
  const category=String(x.category||"").trim(),cat=category.toLowerCase();
  const role=cat==="glasses"?"glassware":cat==="garnish"?"garnish":"ingredient";
  const alcoholic=isAlcoholProduct(x,alcoholMatrix);
  return {id,label:String(x.item||""),unit:String(x.unit||"").trim(),category,role,alcoholic};
 }).filter(x=>x.unit&&x.label);
 return {products:productOptions,recipes:recipeOptions,recipeProducts,beverages:beverageCatalogue(data),softPackageInclusions:softPackageInclusions(data)};
}
export function addRecipeChoices(packages,options){
 for(const p of packages)for(const g of p.groups)if(g.kind==="recipe"&&!g.ownChoices&&!g.choices.length)g.choices=options.recipes.filter(r=>{
 const category=String(r.category||"").trim().toLowerCase();
 const cocktails=new Set([
  "cocktail","cocktails","vodka","gin","whisky","whiskey",
  "rum","tequila","martini","bubbly","pimms"
 ]);
 return g.id==="mocktails"
  ? ["mocktail","mocktails","indian drink","indian drinks"].includes(category)
  : cocktails.has(category);
}).map(r=>({label:r.label,ref:r.id}));
 return packages;
}
const requestItems=options=>options.products.filter(x=>isSoftPackageProduct(x)||["Beer","Wines","Spirits","Liqueur","Puree & Syrups"].includes(categoryLabel(x))||/^(spirits?|champagne|sparkling.*|cocktail juices)$/i.test(x.category)).concat(options.recipes);
export async function clientDrinksModel(db,eventId,sessions,verification=null){
 const draft=await db.prepare("SELECT payload,revision FROM ops_drinks_package_requests WHERE event_id=?").bind(eventId).first();
 if(!draft)return null;
 const saved=JSON.parse(draft.payload);if(!saved.shareWithClient)return null;
 const master=await packageMaster(db);if(saved.masterRevision!==master.revision)throw Error("DRINKS_MASTER_CHANGED");
 const options=await packageOptions(db),packages=eventPackageOptions(addRecipeChoices(structuredClone(master.packages),options),{eventCustomAlcohol:customAlcoholSelected(saved.selection,saved.eventCustomAlcohol)?saved.eventCustomAlcohol:null,eventCustomSoft:saved.selection?.soft?.some(x=>x.packageId===saved.eventCustomSoft?.definition.id)?saved.eventCustomSoft:null},eventId);
 const requests=requestItems(options).map(({id,label,category})=>({id,label,category}));
 const overrides=normalizeEventPackagePrices(saved.priceOverrides||[],saved.selection,packages);
 const currentQuote=await clientCommercialQuote(db,eventId,draft);
 const commercialQuote=verification?await receiptCommercialQuote(db,eventId,currentQuote,verification):currentQuote;
 const mixer=await readMixerUpgradeDraft(db,eventId);
 let serviceQuote=null;
 if(saved.alcoholService){
  const planning=await db.prepare("SELECT payload,revision FROM weekly_planning_state WHERE singleton=1").first();
  const event=JSON.parse(planning?.payload||"{}").events?.find(e=>e.id===eventId);
  if(!event||(event.approvedDrinksPackages&&(!verification||commercialQuote===currentQuote||!event.approvedDrinksPackages.alcoholService))||!commercialQuote||planning.revision!==commercialQuote.planningRevision||!commercialQuote.rows.length||commercialQuote.rows.some(r=>r.status!=="Provisional")||(mixer&&mixer.status!=="Cancelled"))throw Error("ALCOHOL_SERVICE_QUOTE_CHANGED");
  const customRecipes=normalizeEventRecipes(saved.customRecipes||[],options.recipeProducts,options.recipes);
  const policy=validateSavedAlcoholService(saved.alcoholService,{sessions:event.sessions,products:options.recipeProducts,recipes:options.recipes,customRecipes,alcoholPackage:!!saved.selection.alcohol});
  const plan=buildApprovedPackagePlan(saved.selection,applyEventPackagePrices(packages,overrides),event.sessions,{...options,requests:requestItems(options)});
  const eligible=validateAlcoholServiceCommercialPlan({selection:saved.selection,policy,plan,sessions:event.sessions,customRecipes});
  const view=projectClientAlcoholService(policy,options.recipes,customRecipes);
  const labels=g=>[...g.selected.map(id=>g.options.find(r=>r.id===id).label),...g.custom];
  serviceQuote={sessions:event.sessions.filter(s=>eligible.includes(s.name)).map(({name,pax})=>({name,pax})),cocktails:labels(view.cocktails),mocktails:labels(view.mocktails),proof:await alcoholServiceAcceptancePrefix({eventId,draft,sessions:event.sessions})};
 }
 let mixerQuote=null;
 if(mixer&&mixer.status!=="Cancelled"){
  if(!commercialQuote)throw Error("MIXER_UPGRADE_QUOTE_CHANGED");
  const planning=await db.prepare("SELECT payload,revision FROM weekly_planning_state WHERE singleton=1").first();
  const event=JSON.parse(planning?.payload||"{}").events?.find(e=>e.id===eventId);
  if(!event||planning.revision!==commercialQuote.planningRevision)throw Error("MIXER_UPGRADE_QUOTE_CHANGED");
  const quote=previewMixerUpgrade({selection:normalizePackageRequest(saved.selection,packages,event.sessions.map(s=>s.name),requestItems(options)),packages,sessions:event.sessions,products:options.products,format:mixer.quote.format,vatBasis:mixer.quote.vatBasis,vatBasisPoints:mixer.quote.vatBasisPoints});
  mixerQuote=clientMixerQuote(mixer,quote,draft.revision,master.revision);
 }
 return {packages:packageProjection(applyEventPackagePrices(packages,overrides),false),sessions,requests,revision:draft.revision,masterRevision:master.revision,initial:saved.selection,...(commercialQuote?{commercialQuote}:{}),...(serviceQuote?{serviceQuote}:{}),...(mixerQuote?{mixerQuote}:{})};
}
export async function drinksPackageRoute(request,env,session,csrfOkay,access){
 const db=env.DB,method=request.method,admin=session.role==="Admin",editor=admin||access.role==="Planner"&&can(session,"eventSheets","edit");
 const poReader=method==="GET"&&new URL(request.url).pathname==="/api/drinks-packages"&&can(session,"orders");
 if(!admin&&!can(session,"recipeBook")&&!editor&&!poReader)return fail("ROLE_FORBIDDEN",403);
 if(method!=="GET"&&!csrfOkay(request,session))return fail("CSRF_CHECK_FAILED",403);
 try{
  const path=new URL(request.url).pathname;
  const master=await packageMaster(db);
  if(path==="/api/drinks-packages"){
   if(method==="GET"){
    const options=await packageOptions(db);
    const expanded=addRecipeChoices(structuredClone(master.packages),options),packages=admin?expanded.map(p=>({...p,chargeNotes:alcoholChargeNotes({...p,eventBarSettings:eventBarSettings(expanded)})})):packageProjection(expanded,editor);
    return json({ok:true,packages,revision:master.revision,canEdit:admin,canSelect:editor,...(access.role==="Planner"&&editor?{customAlcoholBases:customAlcoholBases(expanded,options),customSoftBases:customSoftBases(expanded,options)}:{}),options:admin||editor?options:{products:[],recipes:poReader?options.recipes:[],recipeProducts:poReader?options.recipeProducts:[],softPackageInclusions:Object.fromEntries(packages.filter(p=>p.enabled!==false&&p.type==="soft").map(p=>[p.id,options.softPackageInclusions[p.id]]))},requests:editor?requestItems(options):[]});
   }
   if(method!=="POST"||!admin)return fail("ROLE_FORBIDDEN",403);
   const input=await request.json();if(input.expectedRevision!==master.revision)return fail("REVISION_CONFLICT",409);
   const options=await packageOptions(db),packages=normalizePackageMaster(inheritPackageChoices(withServicePackages(normalizePackageMaster(input.packages)),options));
   if(packages.some(p=>/^event-(soft|alcohol)-/i.test(p.id)))return fail("EVENT_CUSTOM_ID_RESERVED");
   // Preserve historical identities; retirement is an enabled=false update, never a deletion.
   if(master.packages.some(old=>!packages.some(p=>p.id===old.id&&p.type===old.type)))return fail("PACKAGE_IDENTITY_MUST_BE_RETAINED");
   if(packages.some(p=>p.type==="alcohol"&&!["gold","diamond","platinum"].includes(p.id)&&!/^alcohol-[a-f0-9]{8}-[a-f0-9]{3}$/.test(p.id)&&(!master.packages.some(old=>old.id===p.id&&old.type==="alcohol")||p.enabled)))return fail("ALCOHOL_TIER_NOT_SUPPORTED");
   if(packages.some(p=>p.type==="alcohol"&&["gold","diamond","platinum"].includes(p.id)&&p.name.toLowerCase()!==p.id))return fail("FIXED_ALCOHOL_TIER_NAME");

   for(const p of packages.filter(p=>p.enabled&&p.type==="alcohol"&&p.id.startsWith("alcohol-"))){
    if(!p.groups.some(g=>g.kind==="product"&&(g.mixerGroup??g.id==="mixers")&&g.choices.length))return fail("REGULAR_MIXERS_REQUIRED");
    if(!p.groups.some(g=>g.kind==="product"&&["spirits","beer","welcome","wine-red","wine-white","wine-rose","shots","shots-0","shots-1"].includes(g.id)&&g.choices.length))return fail("ALCOHOL_SELECTION_REQUIRED");
    if(p.groups.some(g=>g.choices.some(c=>!c.ref)))return fail("COMPLETE_PACKAGE_MAPPINGS_FIRST");
   }
   for(const p of packages)for(const g of p.groups)for(const c of g.choices)if(c.ref&&!(g.kind==="product"?options.products:options.recipes).some(x=>x.id===c.ref))return fail("UNKNOWN_PRODUCT_OR_RECIPE_REFERENCE");
   for(const p of packages)for(const u of p.mixerUpgrades||[])for(const m of u.mappings){
    const product=options.products.find(x=>x.id===m.ref);
    if(!product||categoryLabel(product)!=="Mixers")return fail("INVALID_MIXER_FORMAT_PRODUCT_REFERENCE");
   }
   const payload=JSON.stringify(packages);if(payload.length>250000)return fail("PACKAGE_MASTER_TOO_LARGE");
   const r=await db.prepare("INSERT INTO ops_drinks_package_master(singleton,payload,revision,updated_by) VALUES(1,?,1,?) ON CONFLICT(singleton) DO UPDATE SET payload=excluded.payload,revision=ops_drinks_package_master.revision+1,updated_by=excluded.updated_by WHERE ops_drinks_package_master.revision=?").bind(payload,session.id,master.revision).run();
   if(!r.meta?.changes)return fail("REVISION_CONFLICT",409);
   return json({ok:true,revision:master.revision+1});
  }
  const eventId=path.match(/^\/api\/drinks-packages\/event\/([a-z0-9-]{1,64})$/i)?.[1];
  if(!eventId||!editor)return fail("ROLE_FORBIDDEN",403);
  const row=await db.prepare("SELECT payload,revision FROM weekly_planning_state WHERE singleton=1").first(),event=JSON.parse(row?.payload||"{}").events?.find(e=>e.id===eventId);
  if(!event||!admin&&!plannerOwnsEvent(session,event))return fail("EVENT_NOT_FOUND",404);
  const current=await db.prepare("SELECT payload,revision FROM ops_drinks_package_requests WHERE event_id=?").bind(eventId).first();
  const savedDraft=current?JSON.parse(current.payload):null,customOffer=savedDraft?.eventCustomAlcohol,customSoftOffer=savedDraft?.eventCustomSoft;
  if(method==="GET"){
   const proposal=!current&&!event.approvedDrinksPackages?await proposalDrinks(db,event,master.revision):null;
   const sales=await db.prepare("SELECT id,category,description,quantity,units,unit_sale_pence,revision FROM ops_finance_extras WHERE event_id=? AND client_status='Accepted' AND category IN ('Drinks','Package Upgrade') AND units=1 AND NOT EXISTS(SELECT 1 FROM ops_drinks_commercial_finance_link l WHERE l.extra_id=ops_finance_extras.id) AND NOT EXISTS(SELECT 1 FROM ops_mixer_upgrade_draft m WHERE m.finance_extra_id=ops_finance_extras.id) ORDER BY created_at DESC").bind(eventId).all();
   const eligibleSales=(sales.results||[]).filter(x=>!(event.appliedDrinksExtras||[]).some(a=>a.extraId===x.id));
   let commercialQuote=null;let commercialQuoteError="";if(current&&JSON.parse(current.payload).commercialWrite){try{commercialQuote=await clientCommercialQuote(db,eventId,current);}catch(e){commercialQuoteError=e.message;}}
   const mixerUpgrade=access.role==="Planner"?await readMixerUpgradeDraft(db,eventId):null;
   const amendmentRequests=event.approvedDrinksPackages&&access.role==="Planner"?await serviceApplications(db,eventId,await readDrinksAmendmentRequests(db,eventId)):[];
   const canConfigureCustomAlcohol=access.role==="Planner"&&can(session,"eventSheets","edit")&&plannerOwnsEvent(session,event)&&!event.approvedDrinksPackages;

   return json({ok:true,eligibleSales,commercialQuote,commercialQuoteError,mixerUpgrade,amendmentRequests,canSyncAmendmentOrder:can(session,"orders","edit")&&access.role==="Planner"&&can(session,"eventSheets","edit")&&plannerOwnsEvent(session,event),canConfigureCustomAlcohol,canConfigureAlcoholService:access.role==="Planner"&&can(session,"eventSheets","edit")&&plannerOwnsEvent(session,event),event:{id:event.id,no:event.no,title:event.title,sessions:(event.sessions||[]).map(s=>s.name)},draft:current?JSON.parse(current.payload):null,approved:event.approvedDrinksPackages||null,legacySelection:!current&&!event.approvedDrinksPackages?proposal||legacyPackageDraft(event):null,packageRows:eventPackageRows(event),revision:current?.revision||0});
  }
  if(method!=="POST")return fail("METHOD_NOT_ALLOWED",405);
  const input=await request.json();if(input.expectedRevision!==(current?.revision||0)||input.masterRevision!==master.revision)return fail("REVISION_CONFLICT",409);
  if(["service-proposal","service-response","service-apply"].includes(input.action)){
   if(access.role!=="Planner"||!can(session,"eventSheets","edit")||!plannerOwnsEvent(session,event))return fail("ROLE_FORBIDDEN",403);
   try{
    const context={eventId,event,planning:row,current,masterRevision:master.revision,actor:{id:session.id,authorised:true,editOrders:can(session,"orders","edit")},input};
    return json(input.action==="service-apply"?await applyServiceDecision(db,context):await reviewServiceAmendment(db,context));
   }
   catch(e){if(e.message==="DRINKS_AMENDMENT_REVISION_CONFLICT")return fail(e.message,409);throw e;}
  }
  if(input.action==="amendment-request"){
   const result=await createDrinksAmendmentRequest(db,{eventId,event,planning:row,current,masterRevision:master.revision,actor:{id:session.id,authorised:access.role==="Planner"&&can(session,"eventSheets","edit")&&plannerOwnsEvent(session,event)},input});
   return json({ok:true,...result});
  }
  if(["amendment-mixer-quote","amendment-mixer-accept","amendment-mixer-release","amendment-mixer-po-preview","amendment-mixer-po-save","amendment-mixer-po-release"].includes(input.action)){
   const context={eventId,event,planning:row,current,masterRevision:master.revision,actor:{id:session.id,authorised:access.role==="Planner"&&can(session,"eventSheets","edit")&&plannerOwnsEvent(session,event)},input};
   if(!context.actor.authorised)return fail("ROLE_FORBIDDEN",403);
   if(input.action==="amendment-mixer-accept")return json({ok:true,...await acceptMixerAmendmentQuote(db,context)});
   const options=await packageOptions(db),packages=eventPackageOptions(addRecipeChoices(structuredClone(master.packages),options),savedDraft,eventId);
   let source=input;
   if(["amendment-mixer-release","amendment-mixer-po-preview","amendment-mixer-po-save","amendment-mixer-po-release"].includes(input.action)){
    const saved=await db.prepare("SELECT payload FROM ops_drinks_amendment_quote WHERE request_id=? AND event_id=?").bind(input.requestId,eventId).first();
    if(!saved||saved.payload!==input.quotePayload)return fail("DRINKS_AMENDMENT_REVISION_CONFLICT",409);
    source=JSON.parse(saved.payload).next;
   }
   const quote=mixerAmendmentQuote({approved:event.approvedDrinksPackages,sessions:event.sessions,packages,products:options.products,format:source.format,vatBasis:source.vatBasis,vatBasisPoints:source.vatBasisPoints});
   if(quote.next.approvalRequired){const masters=indexIngredients(records((await loadMasters(db)).ingredients));preparePremiumMixerProcurement({quote:quote.next,policy:event.approvedDrinksPackages,masters,input:{},categoryLabel,packFactor,purchaseUnit});}
   if(["amendment-mixer-po-preview","amendment-mixer-po-save","amendment-mixer-po-release"].includes(input.action)){
    if(!can(session,"orders"))return fail("ROLE_FORBIDDEN",403);
    const {calculateSnapshot}=await import("./po-history.mjs");
    if(input.action==="amendment-mixer-po-release"){if(!can(session,"orders","edit"))return fail("ROLE_FORBIDDEN",403);return json({ok:true,...await releaseLinkedMixerAmendment(env,context,quote,session,calculateSnapshot)});}
    return json({ok:true,preview:await previewLinkedMixerAmendment(env,context,quote,session,calculateSnapshot,{save:input.action==="amendment-mixer-po-save"})});
   }
   if(input.action==="amendment-mixer-release")return json({ok:true,...await (event.approvedDrinksPackages?.mixerActivation?releaseReplacementMixerAmendment(db,context,quote):releaseFirstMixerAmendment(db,context,quote))});
   return json({ok:true,...await saveMixerAmendmentQuote(db,context,quote)});
  }
  const sheet=await db.prepare("SELECT status,planner_approved_at,client_approved_at FROM ops_event_sheet WHERE event_id=?").bind(eventId).first();
  if(sheet&&(sheet.status!=="Draft"||sheet.planner_approved_at||sheet.client_approved_at))return fail("REOPEN_EVENT_SHEET_FIRST",409);
  if(event.approvedDrinksPackages?.mixerActivation&&!["commercial-preview","mixer-upgrade-preview"].includes(input.action))return fail("MIXER_ACTIVATION_AMENDMENT_REQUIRED",409);
  if(event.approvedDrinksPackages?.alcoholService&&input.action!=="commercial-preview")return fail("ALCOHOL_SERVICE_AMENDMENT_REQUIRED",409);
  const options=await packageOptions(db),globalPackages=addRecipeChoices(structuredClone(master.packages),options);
  if(input.action==="refresh-private-master"){
   if(access.role!=="Planner"||!can(session,"eventSheets","edit")||!plannerOwnsEvent(session,event)||input.confirm!==true)return fail("ROLE_FORBIDDEN",403);
   const activeCommercial=await db.prepare("SELECT 1 FROM ops_drinks_commercial WHERE event_id=? AND status<>'Cancelled' LIMIT 1").bind(eventId).first();
   const linkedOrder=await db.prepare("SELECT 1 FROM weekly_planning_po_links WHERE event_id=? LIMIT 1").bind(eventId).first();
   const mixer=await readMixerUpgradeDraft(db,eventId);
   if(!current||event.approvedDrinksPackages||activeCommercial||linkedOrder||mixer&&mixer.status!=="Cancelled")return fail("DRINKS_PRIVATE_REFRESH_REVIEW_REQUIRED",409);
   let next;
   try{next=refreshUncommittedDrinksDraft(savedDraft,{masterRevision:master.revision,packages:globalPackages,sessions:event.sessions.map(s=>s.name),requests:requestItems(options)});}
   catch(e){return fail(e.message,409);}
   const guards="EXISTS(SELECT 1 FROM weekly_planning_state WHERE singleton=1 AND revision=?) AND NOT EXISTS(SELECT 1 FROM ops_event_sheet WHERE event_id=? AND (status<>'Draft' OR planner_approved_at IS NOT NULL OR client_approved_at IS NOT NULL)) AND COALESCE((SELECT revision FROM ops_drinks_package_master WHERE singleton=1),0)=? AND NOT EXISTS(SELECT 1 FROM ops_drinks_commercial WHERE event_id=? AND status<>'Cancelled') AND NOT EXISTS(SELECT 1 FROM weekly_planning_po_links WHERE event_id=?) AND NOT EXISTS(SELECT 1 FROM ops_mixer_upgrade_draft WHERE event_id=? AND status<>'Cancelled')";
   const write=await db.prepare("UPDATE ops_drinks_package_requests SET payload=?,revision=revision+1,updated_by=? WHERE event_id=? AND revision=? AND "+guards).bind(JSON.stringify(next),session.id,eventId,current.revision,row.revision,eventId,master.revision,eventId,eventId,eventId).run();
   if(!write.meta?.changes)return fail("REVISION_CONFLICT",409);
   return json({ok:true,revision:current.revision+1,masterRevision:master.revision,status:"Private draft refreshed; review required"});
  }
  if(["configure-custom-alcohol","configure-custom-soft"].includes(input.action)){
   const alcohol=input.action==="configure-custom-alcohol";
   if(access.role!=="Planner"||!can(session,"eventSheets","edit")||!plannerOwnsEvent(session,event))return fail("ROLE_FORBIDDEN",403);
   if(alcohol&&!event.sessions.some(s=>["Reception","Dinner"].includes(s.name)&&Number(s.pax)>0)||!alcohol&&!event.sessions.some(s=>s.name===input.session&&Number(s.pax)>0))return fail("PACKAGE_SESSION_REQUIRED");
   if(event.approvedDrinksPackages||savedDraft?.commercialWrite||savedDraft?.shareWithClient||savedDraft?.alcoholService)return fail(alcohol?"CUSTOM_ALCOHOL_AMENDMENT_REQUIRED":"CUSTOM_SOFT_AMENDMENT_REQUIRED",409);
   if(savedDraft&&savedDraft.masterRevision!==master.revision)return fail("DRINKS_MASTER_CHANGED",409);
   const activeCommercial=await db.prepare("SELECT 1 FROM ops_drinks_commercial WHERE event_id=? AND status<>'Cancelled' LIMIT 1").bind(eventId).first();
   const linkedOrder=await db.prepare("SELECT 1 FROM weekly_planning_po_links WHERE event_id=? LIMIT 1").bind(eventId).first();
   const mixer=await readMixerUpgradeDraft(db,eventId);
   if(activeCommercial||linkedOrder||mixer&&mixer.status!=="Cancelled")return fail(alcohol?"CUSTOM_ALCOHOL_AMENDMENT_REQUIRED":"CUSTOM_SOFT_AMENDMENT_REQUIRED",409);
   const offer=alcohol?createEventAlcoholOffer({eventId,input:input.offer,packages:globalPackages,options,previous:customOffer}):createEventSoftOffer({eventId,input:input.offer,packages:globalPackages,options,previous:customSoftOffer});
   const other=alcohol?customSoftOffer:customOffer;
   if(other?.definition.name.trim().toLowerCase()===offer.definition.name.trim().toLowerCase())return fail("CUSTOM_PACKAGE_NAMES_MUST_BE_DISTINCT");
   const context={previous:savedDraft||{selection:legacyPackageDraft(event)},offer,packages:globalPackages,sessions:event.sessions.map(s=>s.name),requests:requestItems(options),masterRevision:master.revision};
   const soft=eventSoftDefinition(customSoftOffer,eventId);
   const draft=alcohol?customAlcoholDraft({...context,packages:soft?[...globalPackages,soft]:globalPackages}):customSoftDraft({...context,session:input.session});
   // Recheck the event, sheet and master revision in the atomic write; a custom
   // offer cannot overwrite concurrent approval, quote, or PO creation.
   const guards="EXISTS(SELECT 1 FROM weekly_planning_state WHERE singleton=1 AND revision=?) AND NOT EXISTS(SELECT 1 FROM ops_event_sheet WHERE event_id=? AND (status<>'Draft' OR planner_approved_at IS NOT NULL OR client_approved_at IS NOT NULL)) AND COALESCE((SELECT revision FROM ops_drinks_package_master WHERE singleton=1),0)=? AND NOT EXISTS(SELECT 1 FROM ops_drinks_commercial WHERE event_id=? AND status<>'Cancelled') AND NOT EXISTS(SELECT 1 FROM weekly_planning_po_links WHERE event_id=?) AND NOT EXISTS(SELECT 1 FROM ops_mixer_upgrade_draft WHERE event_id=? AND status<>'Cancelled')";
   const r=await db.prepare("INSERT INTO ops_drinks_package_requests(event_id,payload,revision,updated_by) SELECT ?,?,1,? WHERE "+guards+" ON CONFLICT(event_id) DO UPDATE SET payload=excluded.payload,revision=ops_drinks_package_requests.revision+1,updated_by=excluded.updated_by WHERE ops_drinks_package_requests.revision=?").bind(eventId,JSON.stringify(draft),session.id,row.revision,eventId,master.revision,eventId,eventId,eventId,current?.revision||0).run();
   if(!r.meta?.changes)return fail("REVISION_CONFLICT",409);
   return json({ok:true,revision:(current?.revision||0)+1,...(alcohol?{eventCustomAlcohol:offer}:{eventCustomSoft:offer}),status:"Private custom package draft"});
  }
  const packages=eventPackageOptions(globalPackages,savedDraft,eventId);
  if(input.action==="preview-custom-receipt"){
   if(!customOffer&&!customSoftOffer||!current||access.role!=="Planner"||!can(session,"eventSheets","edit")||!plannerOwnsEvent(session,event))return fail("ROLE_FORBIDDEN",403);
   const receipt=await db.prepare("SELECT design_json FROM ms_design_submissions WHERE id=? AND menu_event_id=?").bind(input.receiptId,"unified-draft:"+eventId).first();
   if(!receipt)return fail("CLIENT_RECEIPT_NOT_FOUND",404);
   const evidence=JSON.parse(receipt.design_json);
   if(!evidence.proposals?.drinks||evidence.proposals.drinksRevision!==current.revision||evidence.proposals.drinksMasterRevision!==master.revision)return fail("CLIENT_DRINKS_REQUEST_STALE",409);
   const selection=normalizePackageRequest(evidence.proposals.drinks,packages,event.sessions.map(s=>s.name),requestItems(options));
   assertCustomAlcoholRecipeLimits(selection,customOffer,savedDraft.customRecipes||[]);
   assertCustomSoftSelection(selection,customSoftOffer,savedDraft.customRecipes||[]);
   return json({ok:true,selection});
  }
  if(input.action==="mixer-upgrade-preview"){
   if(access.role!=="Planner")return fail("ROLE_FORBIDDEN",403);
   const selection=normalizePackageRequest(input.selection,packages,event.sessions.map(s=>s.name),requestItems(options));
   const quote=previewMixerUpgrade({selection,packages,sessions:event.sessions,products:options.products,format:input.format,vatBasis:input.vatBasis,vatBasisPoints:input.vatBasisPoints});
   return json({ok:true,quote,masterRevision:master.revision,draftRevision:current?.revision||0,planningRevision:row.revision});
  }
  if(["mixer-upgrade-save","mixer-upgrade-accept","mixer-upgrade-cancel"].includes(input.action)){
   if(access.role!=="Planner")return fail("ROLE_FORBIDDEN",403);
   if(!current)return fail("SAVE_PACKAGE_DRAFT_FIRST",409);
   const saved=JSON.parse(current.payload);
   if(saved.classificationPending&&input.action!=="mixer-upgrade-cancel")return fail("DRINKS_CLASSIFICATION_REQUIRED",409);
   const old=await readMixerUpgradeDraft(db,eventId);
   let quote=null;
   if(input.action!=="mixer-upgrade-cancel"){
    if(saved.alcoholService)return fail("ALCOHOL_SERVICE_INTEGRATION_PENDING",409);
    if(saved.masterRevision!==master.revision)return fail("DRINKS_MASTER_CHANGED",409);
    const source=input.action==="mixer-upgrade-save"?input:old?.quote;
    if(!source)return fail("MIXER_UPGRADE_DRAFT_REQUIRED",409);
    quote=previewMixerUpgrade({selection:normalizePackageRequest(saved.selection,packages,event.sessions.map(s=>s.name),requestItems(options)),packages,sessions:event.sessions,products:options.products,format:source.format,vatBasis:source.vatBasis,vatBasisPoints:source.vatBasisPoints});
   }
   const mixerUpgrade=await writeMixerUpgradeDraft({db,eventId,actor:session.id,action:input.action,input,quote,draft:current,masterRevision:master.revision,planningRevision:row.revision});
   return json({ok:true,mixerUpgrade});
  }
  if(input.action==="commercial-preview"){
   // Read-only; existing save/approval paths are unchanged until atomic writes are integrated.
   const selection=normalizePackageRequest(input.selection,packages,event.sessions.map(s=>s.name),requestItems(options));
   const overrides=normalizeEventPackagePrices(input.priceOverrides||[],selection,packages);
   const records=await db.prepare("SELECT * FROM ops_drinks_commercial WHERE event_id=?").bind(eventId).all();
   const customRecipes=normalizeEventRecipes(input.customRecipes??savedDraft?.customRecipes??event.approvedDrinksPackages?.customRecipes??[],options.recipeProducts,options.recipes);
   const alcoholService=resolveDraftAlcoholService({input:input.alcoholService,previous:savedDraft?.alcoholService??event.approvedDrinksPackages?.alcoholService,context:{sessions:event.sessions,products:options.recipeProducts,recipes:options.recipes,customRecipes,alcoholPackage:!!selection.alcohol},planner:access.role==="Planner"&&can(session,"eventSheets","edit")&&plannerOwnsEvent(session,event)});
   const existing=records.results||[],eventWide=eventWideBarAllowed(existing)&&(!event.approvedDrinksPackages||existing.some(r=>r.scope_slot===BAR_LOGISTICS_SLOT));
   const scopes=commercialQuoteScopes(selection,applyEventPackagePrices(packages,overrides),event.sessions,{alcoholService,customRecipes,eventWide,calc:event.calc||{},barCocktailMode:event.barCocktailMode});
   const rows=scopes.map(scope=>{
    assertSharedSoftTransition(scope,records.results||[]);
    const old=(records.results||[]).find(x=>x.scope_type===scope.type&&x.scope_slot===scope.slot);
    const prior=old?{...JSON.parse(old.payload),packageId:old.package_id,status:old.status}:null;
    const historic=event.approvedDrinksPackages?.scopes?.find(x=>commercialScopeMatchesPlan(scope,x));
    const terms=input.commercial?.find(x=>x.type===scope.type&&x.slot===scope.slot);
    const upgradeReview=!!(historic&&historic.packageId!==scope.packageId&&!prior);
    return {...scope,revision:old?.revision||0,classification:scope.eventBar?"add-on":old?.classification||null,wineClassification:prior?.terms?.wine?.classification||null,savedTerms:prior?.terms||null,savedPaxOverride:prior?.paxOverride??null,savedReason:prior?.reason||"",upgradeReview,...(terms?{quote:upgradeReview&&terms.classification==="add-on"?null:previewCommercialQuote(scope,terms,prior)}:{})};
   });
   return json({ok:true,rows,previewOnly:true});
  }
  if(input.action==="service-cancel-provisional"){
   if(access.role!=="Planner"||!current||!can(session,"eventSheets","edit")||!plannerOwnsEvent(session,event))return fail("ROLE_FORBIDDEN",403);
   if(input.confirm!==true)return fail("DRINKS_CANCELLATION_REASON_REQUIRED");
   const draft=JSON.parse(current.payload);
   if(draft.masterRevision!==master.revision)return fail("DRINKS_COMMERCIAL_STALE_CONTEXT",409);
   const records=(await db.prepare("SELECT * FROM ops_drinks_commercial WHERE event_id=?").bind(eventId).all()).results||[];
   const hasLinkedOrder=!!(await db.prepare("SELECT 1 FROM weekly_planning_po_links WHERE event_id=? LIMIT 1").bind(eventId).first());
   const next=prepareAlcoholServiceCancellation({draft:current,records,expectedRows:input.rows,reason:input.reason,approved:event.approvedDrinksPackages,hasLinkedOrder,plannerAuthorised:true,planningRevision:row.revision});
   const result=await db.prepare("UPDATE ops_drinks_package_requests SET payload=?,revision=revision+1,updated_by=? WHERE event_id=? AND revision=? AND payload=?").bind(JSON.stringify(next),session.id,eventId,current.revision,current.payload).run();
   if(result.meta?.changes!==1)return fail("DRINKS_COMMERCIAL_REVISION_CONFLICT",409);
   return json({ok:true,revision:current.revision+1,status:"Provisional service cancelled; unbilled charges reversed"});
  }
  if(input.action==="commercial-cancel-provisional"){
   if(access.role!=="Planner"||!current)return fail("ROLE_FORBIDDEN",403);
   const reason=typeof input.reason==="string"?input.reason.trim():"";
   if(!reason||reason.length>500||/[\x00-\x1f]/.test(reason)||input.confirm!==true)return fail("DRINKS_CANCELLATION_REASON_REQUIRED");
   const draft=JSON.parse(current.payload);
   if(draft.alcoholService)return fail("ALCOHOL_SERVICE_CANCELLATION_REVIEW_REQUIRED",409);
   if(draft.commercialWrite?.version!==1||draft.masterRevision!==master.revision)return fail("DRINKS_COMMERCIAL_STALE_CONTEXT",409);
   const records=(await db.prepare("SELECT * FROM ops_drinks_commercial WHERE event_id=?").bind(eventId).all()).results||[];
   const target=records.find(r=>r.id===input.commercialId);
   if(target?.scope_slot===BAR_LOGISTICS_SLOT)return fail("BAR_SERVICE_CANCELLATION_REVIEW_REQUIRED",409);
   if(!target||target.revision!==input.expectedCommercialRevision||target.status!=="Provisional")return fail("DRINKS_CONFIRMED_CANCELLATION_REQUIRES_FINANCE",409);
   if(event.approvedDrinksPackages?.scopes?.some(s=>s.type===target.scope_type&&(target.scope_type==="alcohol"||(target.scope_slot==="shared"?s.sessions.some(n=>["Reception","Dinner"].includes(n)):s.sessions.includes(target.scope_slot)))))return fail("DRINKS_CONFIRMED_CANCELLATION_REQUIRES_FINANCE",409);
   const savedRows=draft.commercialWrite.rows;
   if(!savedRows.some(w=>w.id===target.id)||savedRows.some(w=>{const r=records.find(r=>r.id===w.id);return !r||r.status==="Cancelled"||r.package_id!==w.packageId||JSON.stringify(JSON.parse(r.payload))!==JSON.stringify(w.payload);}))return fail("DRINKS_COMMERCIAL_STALE_CONTEXT",409);
   const proposed=structuredClone(draft.selection);
   if(target.scope_type==="alcohol")proposed.alcohol=null;
   else if(target.scope_slot==="shared")proposed.soft=proposed.soft.filter(s=>!(s.packageId===SHARED_SOFT_PACKAGE&&["Reception","Dinner"].includes(s.session)));
   else proposed.soft=proposed.soft.filter(s=>s.session!==target.scope_slot);
   const selection=normalizePackageRequest(proposed,packages,event.sessions.map(s=>s.name),requestItems(options));
   const selectedIds=new Set([selection.alcohol?.packageId,...selection.soft.map(s=>s.packageId)].filter(Boolean));
   const priceOverrides=normalizeEventPackagePrices((draft.priceOverrides||[]).filter(p=>selectedIds.has(p.packageId)),selection,packages);
   const scopes=commercialQuoteScopes(selection,applyEventPackagePrices(packages,priceOverrides),event.sessions);
   const remaining=savedRows.filter(w=>w.id!==target.id).map(w=>{const r=records.find(r=>r.id===w.id);return {...w,status:r.status,expectedRevision:r.revision};});
   if(scopes.length!==remaining.length||scopes.some(s=>!remaining.some(r=>r.type===s.type&&r.slot===s.slot&&r.packageId===s.packageId)))return fail("DRINKS_CANCELLATION_SELECTION_REVIEW_REQUIRED",409);
   const nextPayload=JSON.stringify({...draft,selection,priceOverrides,commercialWrite:{version:1,planningRevision:row.revision,draftRevision:current.revision+1,rows:remaining}});
   const cancelledPayload=JSON.stringify({...JSON.parse(target.payload),cancellation:{reason,previousRevision:target.revision}});
   // Both writes share a transaction. A paid, billed, approved or stale scope is never cancelled here.
   const cancel=db.prepare("UPDATE ops_drinks_commercial SET status='Cancelled',payload=?,revision=revision+1,updated_by=?,updated_at=unixepoch() WHERE id=? AND event_id=? AND revision=? AND status='Provisional' AND EXISTS(SELECT 1 FROM ops_drinks_package_requests WHERE event_id=? AND revision=? AND payload=?) AND EXISTS(SELECT 1 FROM weekly_planning_state WHERE singleton=1 AND revision=?) AND COALESCE((SELECT revision FROM ops_drinks_package_master WHERE singleton=1),0)=? AND NOT EXISTS(SELECT 1 FROM ops_event_sheet WHERE event_id=? AND (status<>'Draft' OR planner_approved_at IS NOT NULL OR client_approved_at IS NOT NULL)) AND NOT EXISTS(SELECT 1 FROM ops_drinks_commercial_history WHERE commercial_id=? AND status='Confirmed') AND NOT EXISTS(SELECT 1 FROM ops_drinks_payment_allocation WHERE commercial_id=?) AND NOT EXISTS(SELECT 1 FROM ops_drinks_commercial_finance_link l JOIN ops_finance_extras e ON e.id=l.extra_id WHERE l.commercial_id=? AND e.billing_status<>'Unbilled')").bind(cancelledPayload,session.id,target.id,eventId,target.revision,eventId,current.revision,current.payload,row.revision,master.revision,eventId,target.id,target.id,target.id);
   const save=db.prepare("UPDATE ops_drinks_package_requests SET payload=?,revision=revision+1,updated_by=? WHERE event_id=? AND revision=? AND payload=? AND changes()=1 AND EXISTS(SELECT 1 FROM ops_drinks_commercial WHERE id=? AND status='Cancelled' AND revision=?)").bind(nextPayload,session.id,eventId,current.revision,current.payload,target.id,target.revision+1);
   const [cancelResult,saveResult]=await db.batch([cancel,save]);
   if(cancelResult.meta?.changes!==1||saveResult.meta?.changes!==1)return fail("DRINKS_COMMERCIAL_REVISION_CONFLICT",409);
   return json({ok:true,revision:current.revision+1,status:"Provisional package cancelled"});
  }
  if(input.action==="commercial-offline-accept"){
   if(access.role!=="Planner"||!current)return fail("ROLE_FORBIDDEN",403);
   const serviceDraft=JSON.parse(current.payload).alcoholService;
   if(serviceDraft&&input.confirmService!==true)return fail("ALCOHOL_SERVICE_ACCEPTANCE_REQUIRED",409);
   const acceptancePrefix=serviceDraft?await alcoholServiceAcceptancePrefix({eventId,draft:current,sessions:event.sessions}):"Offline client agreement: ";
   const evidence=typeof input.evidence==="string"?input.evidence.trim():"";
   if(!evidence||evidence.length>(serviceDraft?400:450)||/[\x00-\x1f]/.test(evidence)||input.confirm!==true)return fail("DRINKS_CLIENT_EVIDENCE_REQUIRED");
   const quote=await clientCommercialQuote(db,eventId,current);
   if(!quote||quote.planningRevision!==row.revision)return fail("DRINKS_COMMERCIAL_STALE_CONTEXT",409);
   // Require the exact displayed commercial revision list, not a free-form amount.
   const expected=quote.rows.map(r=>({id:r.id,revision:r.revision}));
   if(JSON.stringify(input.rows)!==JSON.stringify(expected))return fail("DRINKS_COMMERCIAL_REVISION_CONFLICT",409);
   const scope=JSON.stringify(expected);
   const sql="INSERT INTO ops_drinks_commercial_acceptance(commercial_id,accepted_revision,evidence_ref,recorded_by) SELECT c.id,c.revision,?,? FROM ops_drinks_commercial c JOIN json_each(?) j ON c.id=json_extract(j.value,'$.id') AND c.revision=json_extract(j.value,'$.revision') WHERE c.event_id=? AND c.status='Provisional' AND EXISTS(SELECT 1 FROM ops_drinks_package_requests WHERE event_id=? AND revision=? AND payload=?) AND EXISTS(SELECT 1 FROM weekly_planning_state WHERE singleton=1 AND revision=?) AND COALESCE((SELECT revision FROM ops_drinks_package_master WHERE singleton=1),0)=? AND NOT EXISTS(SELECT 1 FROM ops_event_sheet WHERE event_id=? AND (status<>'Draft' OR planner_approved_at IS NOT NULL OR client_approved_at IS NOT NULL)) AND NOT EXISTS(SELECT 1 FROM json_each(?) q WHERE NOT EXISTS(SELECT 1 FROM ops_drinks_commercial s WHERE s.id=json_extract(q.value,'$.id') AND s.revision=json_extract(q.value,'$.revision') AND s.event_id=? AND s.status IN ('Confirmed','Provisional'))) ON CONFLICT(commercial_id,accepted_revision) DO NOTHING";
   const acceptance=db.prepare(sql).bind(acceptancePrefix+evidence,session.id,scope,eventId,eventId,current.revision,current.payload,row.revision,master.revision,eventId,scope,eventId);
   if(serviceDraft){
    if(!quote.rows.length||quote.rows.some(r=>r.status!=="Provisional"))return fail("ALCOHOL_SERVICE_ACCEPTANCE_REQUIRED",409);
    const receipt=db.prepare("INSERT INTO ops_alcohol_service_acceptance(event_id,draft_revision,proof,rows_json,evidence_ref,recorded_by) SELECT ?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM ops_drinks_package_requests WHERE event_id=? AND revision=? AND payload=?) AND EXISTS(SELECT 1 FROM weekly_planning_state WHERE singleton=1 AND revision=?) AND COALESCE((SELECT revision FROM ops_drinks_package_master WHERE singleton=1),0)=? AND NOT EXISTS(SELECT 1 FROM json_each(?) j WHERE NOT EXISTS(SELECT 1 FROM ops_drinks_commercial_acceptance a WHERE a.commercial_id=json_extract(j.value,'$.id') AND a.accepted_revision=json_extract(j.value,'$.revision'))) ON CONFLICT(event_id,draft_revision,proof) DO NOTHING").bind(eventId,current.revision,acceptancePrefix,scope,evidence,session.id,eventId,current.revision,current.payload,row.revision,master.revision,scope);
    const results=await db.batch([acceptance,receipt]);
    if(!results[1]?.meta?.changes)return fail("DRINKS_ACCEPTANCE_STALE_OR_ALREADY_RECORDED",409);
   }else{
    const result=await acceptance.run();
    if(!result.meta?.changes)return fail("DRINKS_ACCEPTANCE_STALE_OR_ALREADY_RECORDED",409);
   }
   return json({ok:true,status:"Client acceptance recorded · planner approval pending"});
  }
  if(input.action==="approve"){
   if(!current)return fail("SAVE_PACKAGE_DRAFT_FIRST",409);
   const draft=JSON.parse(current.payload);if(draft.masterRevision!==master.revision)return fail("DRINKS_MASTER_CHANGED",409);
   if(draft.classificationPending)return fail("DRINKS_CLASSIFICATION_REQUIRED",409);
   if(!draft.alcoholService&&draft.selection?.soft?.some(s=>s.packageId===SHARED_SOFT_PACKAGE))return fail("ALCOHOL_SERVICE_CONFIGURATION_REQUIRED",409);
   if(draft.alcoholService&&input.approveService!==true)return fail("ALCOHOL_SERVICE_EXPLICIT_APPROVAL_REQUIRED",409);
   const managed=draft.commercialWrite?await clientCommercialQuote(db,eventId,current):null;
   // Previously issued/accepted commercial snapshots must remain approvable
   // on their original terms. New commercial saves always add the event scope.
   if(!event.approvedDrinksPackages&&!managed&&barLogisticsSessions(draft.selection,event.sessions,draft.alcoholService).length)return fail("BAR_SERVICE_REVIEW_REQUIRED",409);
   if((customAlcoholSelected(draft.selection,customOffer)||customSoftSelected(draft.selection,customSoftOffer))&&(!managed||access.role!=="Planner"||input.confirmCustomPrice!==true))return fail(customAlcoholSelected(draft.selection,customOffer)?"CUSTOM_ALCOHOL_FINAL_PRICE_CONFIRMATION_REQUIRED":"CUSTOM_SOFT_FINAL_PRICE_CONFIRMATION_REQUIRED",409);
   if(managed&&(access.role!=="Planner"||input.extraLink))return fail("DRINKS_COMMERCIAL_APPROVAL_ROLE_OR_LINK",403);
   if(managed&&managed.planningRevision!==row.revision)return fail("DRINKS_COMMERCIAL_STALE_CONTEXT",409);
   const servicePrefix=draft.alcoholService?await alcoholServiceAcceptancePrefix({eventId,draft:current,sessions:event.sessions}):null;
   const serviceGuard=servicePrefix?" AND EXISTS(SELECT 1 FROM ops_alcohol_service_acceptance sa WHERE sa.event_id=c.event_id AND sa.draft_revision=? AND sa.proof=? AND sa.rows_json=?)":"";
   const managedGuard=managed?" AND NOT EXISTS(SELECT 1 FROM json_each(?,'$.rows') j WHERE NOT EXISTS(SELECT 1 FROM ops_drinks_commercial c WHERE c.id=json_extract(j.value,'$.id') AND c.revision=json_extract(j.value,'$.revision') AND c.event_id=? AND (c.status='Confirmed' OR (c.status='Provisional' AND EXISTS(SELECT 1 FROM ops_drinks_commercial_acceptance a WHERE a.commercial_id=c.id AND a.accepted_revision=c.revision"+serviceGuard+")))))":"";
   const managedArgs=managed?[JSON.stringify(managed),eventId,...(servicePrefix?[current.revision,servicePrefix,JSON.stringify(managed.rows.map(r=>({id:r.id,revision:r.revision})))]:[])]:[];
   const overrides=normalizeEventPackagePrices(draft.priceOverrides||[],draft.selection,packages);
   const customRecipes=normalizeEventRecipes(draft.customRecipes||[],options.recipeProducts,options.recipes);
   if(customRecipes.length&&!draft.alcoholService&&!event.sessions.some(s=>["Reception","Dinner"].includes(s.name)&&Number(s.pax)>0))return fail("EVENT_RECIPE_REQUIRES_BAR_SESSION");
   assertCustomAlcoholRecipeLimits(draft.selection,customOffer,customRecipes,{complete:true});
   assertCustomSoftSelection(draft.selection,customSoftOffer,customRecipes,{complete:true});
   if(customAlcoholSelected(draft.selection,customOffer)){
    const reviewKey=await customAlcoholPriceReviewKey(draft.selection,customOffer,overrides,customRecipes);
    const commercialRow=draft.commercialWrite?.rows.find(r=>r.type==="alcohol");
    if(commercialRow?.payload?.customAlcoholReviewKey!==reviewKey)return fail("CUSTOM_ALCOHOL_FINAL_PRICE_REVIEW_REQUIRED",409);
   }
   if(customSoftSelected(draft.selection,customSoftOffer)){
    const reviewKey=await customSoftPriceReviewKey(draft.selection,customSoftOffer,overrides,customRecipes);
    const rows=draft.commercialWrite?.rows.filter(r=>r.type==="soft"&&r.packageId===customSoftOffer.definition.id)||[];
    if(!rows.length||rows.some(r=>r.payload?.customSoftReviewKey!==reviewKey))return fail("CUSTOM_SOFT_FINAL_PRICE_REVIEW_REQUIRED",409);
   }
   const plan=buildApprovedPackagePlan(draft.selection,applyEventPackagePrices(packages,overrides),event.sessions,{...options,requests:requestItems(options),eventCustomAlcoholId:customOffer?.definition.id,eventCustomSoftId:customSoftOffer?.definition.id,eventCustomRecipes:customRecipes});
   if(customRecipes.length){plan.customRecipes=customRecipes;plan.warnings.push("Event-specific recipes require OPS servings review in Drinks PO.");}
   if(plan.missing.length)return json({ok:false,error:"PACKAGE_MAPPING_OR_SELECTION_INCOMPLETE",details:plan.missing},422);
   if(customAlcoholSelected(plan.selection,customOffer))plan.eventCustomAlcohol={eventId,basis:customOffer.basis,packageId:customOffer.definition.id,priceReviewKey:draft.commercialWrite.rows.find(r=>r.type==="alcohol").payload.customAlcoholReviewKey};
   if(customSoftSelected(plan.selection,customSoftOffer))plan.eventCustomSoft={eventId,basis:customSoftOffer.basis,packageId:customSoftOffer.definition.id,priceReviewKey:draft.commercialWrite.rows.find(r=>r.type==="soft"&&r.packageId===customSoftOffer.definition.id).payload.customSoftReviewKey};
   if(draft.alcoholService){
    const policy=validateSavedAlcoholService(draft.alcoholService,{sessions:event.sessions,products:options.recipeProducts,recipes:options.recipes,customRecipes,alcoholPackage:!!plan.selection.alcohol});
    const hasLinkedOrder=!!(await db.prepare("SELECT 1 FROM weekly_planning_po_links WHERE event_id=? LIMIT 1").bind(eventId).first());
    assertAlcoholServiceFirstRelease({policy,managed,approved:event.approvedDrinksPackages,hasLinkedOrder,plannerAuthorised:access.role==="Planner"&&can(session,"eventSheets","edit")&&plannerOwnsEvent(session,event)});
    validateAlcoholServiceCommercialPlan({selection:plan.selection,policy,plan,sessions:event.sessions,customRecipes});
    plan.alcoholService=policy;
    plan.alcoholServiceAcceptedPax=event.sessions.map(s=>({name:s.name,pax:s.pax}));
   }
   if(!event.approvedDrinksPackages&&eventPackageRows(event).some(x=>x.label.includes("Alcohol tier review required"))&&!plan.selection.alcohol&&input.confirmNoAlcohol!==true)return fail("CONFIRM_LEGACY_ALCOHOL_REMOVAL",409);
   if((plan.selection.special.length||customRecipes.length)&&input.reviewedSpecial!==true)return fail("REVIEW_SPECIAL_REQUESTS_FIRST");
   const link=input.extraLink??null;
   if(link&&(typeof link!=="object"||Array.isArray(link)||!/^[a-f0-9-]{36}$/i.test(link.extraId||"")))return fail("INVALID_DRINKS_EXTRA_SCOPE");
   const extra=link?await db.prepare("SELECT * FROM ops_finance_extras WHERE id=? AND event_id=?").bind(link.extraId,eventId).first():null;
   const linked=linkDrinksExtra(event,plan,extra,link);
   const mixer=await readMixerUpgradeDraft(db,eventId);
   let mixerActivation=null;
   if(mixer&&mixer.status!=="Cancelled"){
    if(draft.alcoholService)return fail("ALCOHOL_SERVICE_INTEGRATION_PENDING",409);
    if(event.approvedDrinksPackages?.mixerActivation)return fail("MIXER_ACTIVATION_AMENDMENT_REQUIRED",409);
    if(input.activateMixer!==true||!managed||link)return fail("MIXER_EXPLICIT_APPROVAL_REQUIRED",409);
    const quote=previewMixerUpgrade({selection:plan.selection,packages,sessions:event.sessions,products:options.products,format:mixer.quote.format,vatBasis:mixer.quote.vatBasis,vatBasisPoints:mixer.quote.vatBasisPoints});
    const linkedOrder=await db.prepare("SELECT 1 FROM weekly_planning_po_links WHERE event_id=? LIMIT 1").bind(eventId).first();
    mixerActivation=approvedMixerSnapshot({saved:mixer,quote,draftRevision:current.revision,masterRevision:master.revision,plannerAuthorised:access.role==="Planner"&&can(session,"eventSheets","edit")&&plannerOwnsEvent(session,event),hasLinkedOrder:!!linkedOrder});
    const masters=indexIngredients(records((await loadMasters(db)).ingredients));
    preparePremiumMixerProcurement({quote,policy:linked.plan,masters,input:{},categoryLabel,packFactor,purchaseUnit});
   }else if(event.approvedDrinksPackages?.mixerActivation)return fail("MIXER_ACTIVATION_AMENDMENT_REQUIRED",409);
   const logistics=managed?(draft.commercialWrite.rows.find(r=>r.slot===BAR_LOGISTICS_SLOT)||draft.commercialWrite.rows.find(r=>r.type==="alcohol"))?.payload?.terms?.services:null;
   const packageChargeNotes=Object.fromEntries(linked.plan.scopes.filter(s=>s.sessions.some(name=>name!=="Breakfast")&&s.packageId!=="no-drinks").map(s=>[s.packageId,alcoholChargeNotes({...packages.find(p=>p.id===s.packageId),eventBarSettings:eventBarSettings(packages)})]));
   const snapshot={...linked.plan,packageChargeNotes,...(logistics?{staffLogistics:logistics}:{}),missing:[],approvedBy:session.id,approvedAt:new Date().toISOString(),masterRevision:master.revision,draftRevision:current.revision,...(mixerActivation?{mixerActivation}:{})};
   const state=JSON.parse(row.payload),target=state.events.find(e=>e.id===eventId);
   target.approvedDrinksPackages=snapshot;
   if(linked.application)target.appliedDrinksExtras=linked.history;
   target.drinkPackages=Object.fromEntries(eventPackageRows(target).map(s=>[s.session,{base:s.mode==="Full"?"Soft Drink Package":s.mode==="TableOnly"?"Table Drink Package":"No drinks",alcohol:s.alcohol,...(s.packageIds.length?{packageId:s.packageIds[0],softTier:s.label}:{}),...(s.alcohol?{tier:s.label}:{})}]));
   target.readyRevision=0;target.readyStamp="";if(target.dispatch==="Printed")target.dispatch="Needs reprint";else if(target.dispatch==="Prepared")target.dispatch="Needs review";
   const statePayload=JSON.stringify(state);
   const write=db.prepare("UPDATE weekly_planning_state SET payload=?,revision=revision+1,updated_by=?,updated_at=unixepoch() WHERE singleton=1 AND revision=? AND EXISTS(SELECT 1 FROM ops_drinks_package_requests WHERE event_id=? AND revision=? AND payload=?) AND NOT EXISTS(SELECT 1 FROM ops_event_sheet WHERE event_id=? AND (status<>'Draft' OR planner_approved_at IS NOT NULL OR client_approved_at IS NOT NULL)) AND COALESCE((SELECT revision FROM ops_drinks_package_master WHERE singleton=1),0)=?"+(link?" AND EXISTS(SELECT 1 FROM ops_finance_extras WHERE id=? AND event_id=? AND revision=? AND client_status='Accepted' AND category IN ('Drinks','Package Upgrade') AND units=1)":"")+managedGuard+(servicePrefix?" AND NOT EXISTS(SELECT 1 FROM weekly_planning_po_links WHERE event_id=?)":"")).bind(statePayload,session.id,row.revision,eventId,current.revision,current.payload,eventId,master.revision,...(link?[extra.id,eventId,extra.revision]:[]),...managedArgs,...(servicePrefix?[eventId]:[]));
   let r;
   if(managed){
    // D1 batch is transactional. The commercial confirmation cannot run if the planning CAS failed.
    const confirm=db.prepare("UPDATE ops_drinks_commercial SET status='Confirmed',revision=revision+1,updated_by=?,updated_at=unixepoch() WHERE event_id=? AND status='Provisional' AND id IN (SELECT json_extract(value,'$.id') FROM json_each(?,'$.rows')) AND changes()=1 AND EXISTS(SELECT 1 FROM weekly_planning_state WHERE singleton=1 AND revision=? AND payload=?)").bind(session.id,eventId,JSON.stringify(managed),row.revision+1,statePayload);
    const statements=[write,confirm];
    if(mixerActivation){
     statements.push(db.prepare("INSERT INTO ops_mixer_upgrade_activation(event_id,mixer_revision,payload,approved_by) SELECT ?,?,?,? WHERE EXISTS(SELECT 1 FROM weekly_planning_state WHERE singleton=1 AND revision=? AND payload=?)").bind(eventId,mixerActivation.revision,JSON.stringify(mixerActivation),session.id,row.revision+1,statePayload));
    }
    const results=await db.batch(statements);r=results[0];
   }else r=await write.run();
   if(!r.meta?.changes)return fail(managed?"DRINKS_CLIENT_ACCEPTANCE_OR_REVISION_REQUIRED":"REVISION_CONFLICT",409);
   return json({ok:true,status:"Approved",warnings:plan.warnings,extraApplication:linked.application,mixerActivated:!!mixerActivation,alcoholServiceApproved:!!draft.alcoholService});
  }
  let raw=input.selection;
  if(input.sessionSave!==undefined){if(input.receiptId)return fail("INVALID_SESSION");const previous=current?JSON.parse(current.payload):null;if(previous&&previous.masterRevision!==master.revision)return fail("DRINKS_MASTER_CHANGED",409);raw=mergePackageSession(previous?.selection,raw,input.sessionSave,event.sessions.map(s=>s.name));}
  if(input.receiptId){const receipt=await db.prepare("SELECT design_json FROM ms_design_submissions WHERE id=? AND menu_event_id=?").bind(input.receiptId,"unified-draft:"+eventId).first();if(!receipt)return fail("CLIENT_RECEIPT_NOT_FOUND",404);const evidence=JSON.parse(receipt.design_json);if(!evidence.proposals?.drinks||evidence.proposals.drinksRevision!==(current?.revision||0)||evidence.proposals.drinksMasterRevision!==master.revision)return fail("CLIENT_DRINKS_REQUEST_STALE",409);raw=evidence.proposals.drinks;}
  const selection=normalizePackageRequest(raw,packages,event.sessions.map(s=>s.name),requestItems(options));
  for(const choice of selection.soft)validateBeverages(choice,options.beverages);
  if(typeof input.shareWithClient!=="boolean"||typeof input.showPrices!=="boolean")return fail("INVALID_CLIENT_OPTIONS");
  const previous=savedDraft;
  if((customAlcoholSelected(selection,customOffer)||customSoftSelected(selection,customSoftOffer))&&input.commercial===undefined&&(input.shareWithClient||!previous?.classificationPending||input.receiptId))return fail(customAlcoholSelected(selection,customOffer)?"CUSTOM_ALCOHOL_REVIEW_PRICING_FIRST":"CUSTOM_SOFT_REVIEW_PRICING_FIRST",409);
  let classificationPending=false;
  if(input.action==="save-selection-draft"||previous?.classificationPending&&input.commercial===undefined){
   const activeCommercial=!!(await db.prepare("SELECT 1 FROM ops_drinks_commercial WHERE event_id=? AND status<>'Cancelled' LIMIT 1").bind(eventId).first());
   const mixer=await readMixerUpgradeDraft(db,eventId);
   classificationPending=privateSelectionDraft(input,previous,{approved:event.approvedDrinksPackages,activeCommercial,activeMixer:!!mixer&&mixer.status!=="Cancelled"});
   if(input.action==="save-selection-draft"&&input.alcoholService!==undefined)return fail("DRINKS_PRIVATE_DRAFT_ONLY",409);
  }
  // Client receipts and session-only saves cannot introduce pricing decisions.
  if((input.receiptId||input.sessionSave!==undefined)&&input.priceOverrides!==undefined)return fail("SAVE_PRICES_WITH_FULL_PLANNER_DRAFT");
  const selectedIds=new Set([selection.alcohol?.packageId,...selection.soft.map(x=>x.packageId)].filter(Boolean));
  const retained=(previous?.priceOverrides||[]).filter(x=>selectedIds.has(x.packageId));
  const priceOverrides=normalizeEventPackagePrices(input.priceOverrides===undefined?retained:input.priceOverrides,selection,packages);
  if((input.receiptId||input.sessionSave!==undefined)&&input.customRecipes!==undefined)return fail("SAVE_EVENT_RECIPES_WITH_FULL_PLANNER_DRAFT");
  const customRecipes=normalizeEventRecipes(input.customRecipes??previous?.customRecipes??event.approvedDrinksPackages?.customRecipes??[],options.recipeProducts,options.recipes);
  assertCustomAlcoholRecipeLimits(selection,customOffer,customRecipes);
  assertCustomSoftSelection(selection,customSoftOffer,customRecipes);
  const alcoholService=resolveDraftAlcoholService({input:input.alcoholService,previous:previous?.alcoholService??event.approvedDrinksPackages?.alcoholService,context:{sessions:event.sessions,products:options.recipeProducts,recipes:options.recipes,customRecipes,alcoholPackage:!!selection.alcohol},planner:access.role==="Planner"&&can(session,"eventSheets","edit")&&plannerOwnsEvent(session,event),partialSave:!!input.receiptId||input.sessionSave!==undefined});
  validateAlcoholServicePackage(selection,alcoholService,event.sessions);
  if(selectedIds.has("standard-soft-mixers")&&!selection.alcohol&&selection.soft.every(x=>x.packageId==="standard-soft-mixers"||x.packageId==="no-drinks")&&(customRecipes.length||alcoholService?.cocktailMax||alcoholService?.mocktailMax))return fail("STANDARD_MIXERS_NO_RECIPE_ALLOWANCE");
  // Allow provisional commercial records on a first-release service draft.
  // Client publication and procurement approval remain independently gated.
  if(alcoholService){
   const records=(await db.prepare("SELECT * FROM ops_drinks_commercial WHERE event_id=?").bind(eventId).all()).results||[];
   const mixer=await readMixerUpgradeDraft(db,eventId);
   assertAlcoholServiceCommercialTransition({previous,approved:event.approvedDrinksPackages,records,mixer,shareWithClient:input.shareWithClient,partialSave:!!input.receiptId||input.sessionSave!==undefined,commercial:input.commercial!==undefined});
   if(input.commercial!==undefined){
    const plan=buildApprovedPackagePlan(selection,applyEventPackagePrices(packages,priceOverrides),event.sessions,{...options,requests:requestItems(options)});
    validateAlcoholServiceCommercialPlan({selection,policy:alcoholService,plan,sessions:event.sessions,customRecipes});
   }
  }
  let commercialWrite;
  if(input.commercial!==undefined){
   if(input.receiptId||input.sessionSave!==undefined||access.role!=="Planner")return fail("ROLE_FORBIDDEN",403);
   const records=(await db.prepare("SELECT * FROM ops_drinks_commercial WHERE event_id=?").bind(eventId).all()).results||[];
   const eventWide=eventWideBarAllowed(records)&&(!event.approvedDrinksPackages||records.some(r=>r.scope_slot===BAR_LOGISTICS_SLOT));
   const scopes=commercialQuoteScopes(selection,applyEventPackagePrices(packages,priceOverrides),event.sessions,{alcoholService,customRecipes,eventWide,calc:event.calc||{},barCocktailMode:event.barCocktailMode});
   const legacyExtras=(await db.prepare("SELECT id FROM ops_finance_extras e WHERE e.event_id=? AND e.category IN ('Drinks','Package Upgrade') AND e.client_status<>'Rejected' AND NOT EXISTS(SELECT 1 FROM ops_drinks_commercial_finance_link l WHERE l.extra_id=e.id) AND NOT EXISTS(SELECT 1 FROM ops_mixer_upgrade_draft m WHERE m.finance_extra_id=e.id)").bind(eventId).all()).results||[];
   commercialWrite=prepareCommercialDraft({event,scopes,inputs:input.commercial,records,legacyExtras,actor:{id:session.id,role:access.role,plannerDiscountAuthorised:access.role==="Planner"&&can(session,"eventSheets","edit")&&plannerOwnsEvent(session,event)},planningRevision:row.revision,draftRevision:(current?.revision||0)+1});
   if(customAlcoholSelected(selection,customOffer)){
    const scope=commercialWrite.rows.find(r=>r.type==="alcohol");
    if(!scope)return fail(customAlcoholSelected(selection,customOffer)?"CUSTOM_ALCOHOL_REVIEW_PRICING_FIRST":"CUSTOM_SOFT_REVIEW_PRICING_FIRST",409);
    scope.payload.customAlcoholReviewKey=await customAlcoholPriceReviewKey(selection,customOffer,priceOverrides,customRecipes);
   }
   if(customSoftSelected(selection,customSoftOffer)){
    const key=await customSoftPriceReviewKey(selection,customSoftOffer,priceOverrides,customRecipes);
    const scopes=commercialWrite.rows.filter(r=>r.type==="soft"&&r.packageId===customSoftOffer.definition.id);
    if(!scopes.length)return fail("CUSTOM_SOFT_REVIEW_PRICING_FIRST",409);
    for(const scope of scopes)scope.payload.customSoftReviewKey=key;
   }
  }
  const payload=JSON.stringify({selection,customRecipes,...(customOffer?{eventCustomAlcohol:customOffer}:{}),...(customSoftOffer?{eventCustomSoft:customSoftOffer}:{}),...(alcoholService?{alcoholService}:{}),masterRevision:master.revision,shareWithClient:input.shareWithClient,showPrices:false,status:"Draft",...(classificationPending?{classificationPending:true}:{}),...(commercialWrite?{commercialWrite}:{}),...(priceOverrides.length||input.priceOverrides!==undefined||previous?.priceOverrides!==undefined?{priceOverrides}: {})});
  const r=await db.prepare("INSERT INTO ops_drinks_package_requests(event_id,payload,revision,updated_by) VALUES(?,?,1,?) ON CONFLICT(event_id) DO UPDATE SET payload=excluded.payload,revision=ops_drinks_package_requests.revision+1,updated_by=excluded.updated_by WHERE ops_drinks_package_requests.revision=?").bind(eventId,payload,session.id,current?.revision||0).run();
  if(!r.meta?.changes)return fail("REVISION_CONFLICT",409);
  return json({ok:true,revision:(current?.revision||0)+1,status:"Draft",commercialSaved:!!commercialWrite,classificationPending});
 }catch(e){const guard=String(e.message||"").match(/(?:BAR_SERVICE_[A-Z_]+|SERVICE_[A-Z_]+|DRINKS_(?:COMMERCIAL_[A-Z_]+|BILLED_AMENDMENT_REQUIRES_FINANCE|MANAGED_EXTRA)|MIXER_[A-Z_]+|ALCOHOL_SERVICE_[A-Z_]+)/)?.[0];return fail(guard||(/^([A-Z][A-Z_]+)$/.test(e.message||"")?e.message:"PACKAGE_REQUEST_FAILED"),guard?.includes("CONFLICT")||guard?.includes("STALE")?409:422);}
}

// A signed selection pre-fills the editor only. Saved drafts and approvals take priority.
export async function proposalDrinks(db,event,revision,itemsOnly=false){
 const row=await db.prepare("SELECT json_extract(data,'$.menu.drinks') drinks,json_extract(data,'$.planningIds') ids,json_extract(data,'$.functions') functions FROM sales_cases WHERE stage='Confirmed' AND (event_id=? OR EXISTS (SELECT 1 FROM json_each(data,'$.planningIds') WHERE value=?)) LIMIT 1").bind(event.id,event.id).first();
 if(!row?.drinks)return null;
 const i=row.ids?JSON.parse(row.ids).indexOf(event.id):0;
 const f=i>0?JSON.parse(row.functions)[i-1]:null;
 const result={soft:[],special:[],alcohol:null};
 for(const x of JSON.parse(row.drinks)){
  if(x.revision!==revision){if(itemsOnly)return null;continue}
  if(f&&x.session!==String(i+1).padStart(2,'0')+' · '+f.name+' · '+f.meal)continue;
  const session=f?f.meal:x.session;
  if(!event.sessions.some(s=>s.name===session))continue;
  if(itemsOnly&&(!x.items?.length||x.type==='alcohol'&&result.alcohol||x.type==='soft'&&result.soft.some(r=>r.session===session)))return null;
  const pick={packageId:x.id,selected:Object.fromEntries(x.groups.map(g=>[g.id,g.labels]))};
  if(x.type==='alcohol')result.alcohol=pick;
  if(x.type==='soft')result.soft.push({...pick,session})
 }
 return result.alcohol||result.soft.length?result:null
}

export async function contractPOInputs(db,{event,order}){
 if(order||event.approvedDrinksPackages)return {};
 try{
  const sheet=await db.prepare('SELECT payload FROM ops_event_sheet WHERE event_id=?').bind(event.id).first();
  if(!sheet)return {};
  const {menus=[],packageNotes=''}=JSON.parse(sheet.payload);
  const summary=menus.filter(m=>Array.isArray(m.dishes)&&m.dishes.length).map(m=>[m.session,m.course,...m.dishes].join(' · '));
  if(packageNotes)summary.push(packageNotes);
  const context=summary.length?{mealSummary:summary}:{};
  if(!packageNotes||await db.prepare('SELECT revision FROM ops_drinks_package_requests WHERE event_id=?').bind(event.id).first())return context;
  try{
   const master=await packageMaster(db),selection=await proposalDrinks(db,event,master.revision,true);
   if(!selection)return context;
   const options=await packageOptions(db);
   const plan=buildApprovedPackagePlan(selection,addRecipeChoices(master.packages,options),event.sessions,{...options,requests:[]});
   if(plan.missing.length||!plan.items.length||plan.selection.special.length)return context;
   return {...context,contractPackage:{...plan,masterRevision:master.revision}};
  }catch{return context}
 }catch{return {}}
}
