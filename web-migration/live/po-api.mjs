import {supplierActive,supplierPlanningTypes,supplierWithPlanningProfile} from './public/supplier-record-groups.mjs';
import {cleanReviewedOffers,prepareReviewedOffers} from "./po-reviewed-offers.mjs";
import {resolvePOPackagePolicy} from "./po-package-policy.mjs";
import {validPOSource,poLocations,planningWarehouseMatches} from "./warehouse-items.mjs";
import {displayCode} from './venue-codes.mjs';
import {loadVenueOverlays} from "./venue-profile.mjs";
import {venueMatchesName} from "./venue-registration.mjs";
import {can} from "./public/permissions.mjs";
import {calculateOrder,records,indexIngredients,recipeMatrix,categoryLabel,isSoftPackageProduct,isSparkling,DISPLAY_CATEGORIES,DEFAULT_GUESTS_PER_TABLE} from "./po-engine.mjs";
import {venueOptions,contactOptions,venueDirectoryOverlay} from "./po-master-options.mjs";
const datasets=["ingredients","recipe","po_rules","po_settings","po_alcohol_matrix","po_supplier_prices"];
export const preparedNames=datasets;
const out=(value,status=200)=>new Response(JSON.stringify(value),{status,headers:{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store, private","X-Content-Type-Options":"nosniff","X-Frame-Options":"DENY"}});
export async function loadMasters(db){const result=await db.prepare("SELECT dataset,payload FROM po_master_snapshots WHERE dataset IN ("+datasets.map(()=>"?").join(",")+")").bind(...datasets).all();const values={};for(const row of result.results||[])values[row.dataset]=JSON.parse(row.payload);for(const name of datasets)if(!Array.isArray(values[name])||values[name].length<1)throw Object.assign(new Error("PO_MASTER_NOT_READY"),{status:503});const guides=await db.prepare("SELECT ingredient_id,meal,method,rate,fixed_units,bands_json,active,revision FROM po_hybrid_guides WHERE active=1").all();values.hybridGuides=(guides.results||[]).map(g=>({...g,bands:JSON.parse(g.bands_json||"{}")}));return values;}
export async function loadLookupMasters(db){
 const names=["venue","contacts","vendor_data"];
 const r=await db.prepare("SELECT dataset,payload,row_count,imported_at FROM po_master_snapshots WHERE dataset IN (?,?,?)").bind(...names).all();
 const tables={},dates={};
 for(const record of r.results||[]){
  try{tables[record.dataset]=JSON.parse(record.payload);dates[record.dataset]=record.imported_at||"";}
  catch{tables[record.dataset]=[];}
 }
 const missing=names.filter(name=>!Array.isArray(tables[name])||!Array.isArray(tables[name][0]));
 let venues=venueOptions(tables.venue||[]);const contacts=contactOptions(tables.contacts||[]);
 let profiles=[];try{const row=await db.prepare("SELECT payload FROM weekly_planning_state WHERE singleton=1").first();const saved=JSON.parse(row?.payload||"{}");if(Array.isArray(saved.suppliers))profiles=saved.suppliers;venues=venues.map(v=>({...venueDirectoryOverlay(v,saved.venueProfiles?.[v.id]),shortCode:displayCode(v,saved.venueProfiles?.[v.id])}));}catch{}
 const vendors=records(tables.vendor_data||[]).map(v=>supplierWithPlanningProfile(v,profiles));
 return {venues:venues.map(v=>({...v,shortCode:displayCode(v)})),contacts,vendors,missing,dates,counts:{venues:venues.length,contacts:contacts.length,vendors:vendors.length}};
}
export async function warehouseRecipeGlasses(db,venue,lookup){
 const key=String(venue||"").trim().toLowerCase();
 if(!key)return false;
 const listed=(lookup||await loadLookupMasters(db)).venues.find(v=>venueMatchesName(v,key));
 if(!listed)return false;
 const overlays=await loadVenueOverlays(db);
 return ["Full Hire","Limited Availability"].includes(overlays[listed.id]?.hire??listed.hireType);
}
const ingredientKey=key=>/^\d{1,8}$/.test(key)||/^manual-[a-z0-9-]{1,40}$/.test(key);
const sources=["Supplier","Majestics","Unit"];
const safeLine=(v,max)=>typeof v==="string"&&v.trim().length<=max&&!/[\u0000-\u001f]/.test(v);
function manualLines(raw){
 if(raw===undefined)return [];
 if(!Array.isArray(raw)||raw.length>100)throw Error("INVALID_MANUAL_ITEMS");
 const keys=new Set();
 return raw.map(line=>{
  if(!line||typeof line!=="object"||typeof line.key!=="string"||!/^[a-z0-9-]{1,40}$/.test(line.key)||keys.has(line.key)
   ||line.quantity===null||line.quantity===""||!Number.isFinite(Number(line.quantity))||Number(line.quantity)<=0||Number(line.quantity)>1000000
   ||!safeLine(line.remarks??"",240))throw Error("INVALID_MANUAL_ITEM");
  keys.add(line.key);
  const base={key:line.key,quantity:Number(line.quantity),remarks:(line.remarks??"").trim()};
  if(line.catalogId!==undefined){
   if(!/^\d{1,8}$/.test(String(line.catalogId)))throw Error("INVALID_MANUAL_ITEM");
   return {...base,catalogId:String(line.catalogId)};
  }
  if(!safeLine(line.name,160)||!line.name.trim()||!safeLine(line.unit,24)||!line.unit.trim()||!DISPLAY_CATEGORIES.includes(line.category)||!sources.includes(line.source))throw Error("INVALID_MANUAL_ITEM");
  const price=line.unitPrice===null||line.unitPrice===undefined||line.unitPrice===""?null:Number(line.unitPrice);
  if(price!==null&&(!Number.isFinite(price)||price<0||price>1000000))throw Error("INVALID_MANUAL_ITEM");
  return {...base,name:line.name.trim(),unit:line.unit.trim(),category:line.category,source:line.source,unitPrice:price};
 });
}
const int=(value,max)=>Number.isSafeInteger(Number(value))&&Number(value)>=0&&Number(value)<=max;
function cleanMap(value,maxValue){if(value===undefined||value===null)return {};if(typeof value!=="object"||Array.isArray(value)||Object.keys(value).length>500)throw Error("INVALID_OVERRIDES");const out={};for(const [key,amount] of Object.entries(value)){if(!ingredientKey(key))throw Error("INVALID_INGREDIENT_ID");if(typeof amount==="object"&&amount!==null){const row={};for(const [meal,n] of Object.entries(amount)){if(!["Breakfast","Lunch","Reception","Dinner"].includes(meal)||!Number.isFinite(Number(n))||Number(n)<0||Number(n)>1e6)throw Error("INVALID_MEAL_OVERRIDE");row[meal]=Number(n);}out[key]=row;}else{if(!Number.isFinite(Number(amount))||Number(amount)<0||Number(amount)>1e6)throw Error("INVALID_QUANTITY_OVERRIDE");out[key]=Number(amount);}}return out;}
export function cleanSourceAllocation(raw){
 if(raw===undefined)return {};
 if(!raw||Array.isArray(raw)||typeof raw!=="object"||Object.keys(raw).length>500)throw Error("INVALID_SOURCE_ALLOCATION");
 return Object.fromEntries(Object.entries(raw).map(([key,row])=>{
  if(!ingredientKey(key)||!row||!Number.isSafeInteger(row.warehouseQty)||row.warehouseQty<0||row.warehouseQty>1000000||!["Supplier","Majestics"].includes(row.directSource))throw Error("INVALID_SOURCE_ALLOCATION");
  return [key,{warehouseQty:row.warehouseQty,directSource:row.directSource}];
 }));
}
function cleanComponentOverrides(value){
 if(value===undefined||value===null)return {};
 if(typeof value!=="object"||Array.isArray(value)||Object.keys(value).length>500)throw Error("INVALID_COMPONENT_OVERRIDES");
 const result={};
 for(const [id,values] of Object.entries(value)){
  if(!/^\d{1,8}$/.test(id)||!values||typeof values!=="object"||Array.isArray(values))throw Error("INVALID_COMPONENT_OVERRIDES");
  const filtered={};
  for(const [key,raw] of Object.entries(values)){
   if(!["RecDrinks","Alcohol"].includes(key)||raw===null||raw===""||!Number.isFinite(Number(raw))||Number(raw)<0||Number(raw)>1000000)throw Error("INVALID_COMPONENT_OVERRIDES");
   filtered[key]=Number(raw);
  }
  result[id]=filtered;
 }
 return result;
}
export const HALL_SESSIONS=["Breakfast","Lunch","Reception","Dinner"];
export function validateHalls(raw){
 if(raw===undefined)return {};
 if(!raw||typeof raw!=="object"||Array.isArray(raw))throw Error("INVALID_HALLS");
 const halls={};
 for(const [key,value] of Object.entries(raw)){
  if(!["Default",...HALL_SESSIONS].includes(key)||!safeLine(value,100))throw Error("INVALID_HALLS");
  if(value.trim())halls[key]=value.trim();
 }
 return halls;
}
function validateReview(raw={}){
 const review={water:["yes","no"].includes(raw?.water)?raw.water:"",drinksNone:raw?.drinksNone===true,juices:{},tables:{}};
 for(const meal of ["Breakfast","Lunch","Dinner"]){
  const juice=raw?.juices?.[meal],stamp=raw?.tables?.[meal];
  if(typeof juice==="string"&&/^\d{1,8}$/.test(juice))review.juices[meal]=juice;
  if(typeof stamp==="string"&&/^\d{1,6}:\d{1,4}$/.test(stamp))review.tables[meal]=stamp;
 }
 if(Array.isArray(raw?.reviewedMeals))review.reviewedMeals=["Breakfast","Lunch","Reception","Dinner"].filter(name=>raw.reviewedMeals.includes(name));
 return review;
}
function validateMealPackages(value){
 if(value===undefined)return undefined;
 const meals=["Breakfast","Lunch","Dinner"];
 if(!value||typeof value!=="object"||Array.isArray(value)||Object.keys(value).some(meal=>!meals.includes(meal)))throw Error("INVALID_MEAL_PACKAGES");
 return Object.fromEntries(meals.map(meal=>{
  const mode=value[meal]??"Full";
  if(!["Full","TableOnly","None"].includes(mode))throw Error("INVALID_MEAL_PACKAGES");
  return [meal,mode];
 }));
}
export function validatePlan(body){if(!body||typeof body!=="object"||Array.isArray(body))throw Error("INVALID_PLAN");const guests={};for(const meal of ["Breakfast","Lunch","Dinner"]){if(!int(body.guests?.[meal]??0,100000))throw Error("INVALID_GUEST_COUNT");guests[meal]=Number(body.guests?.[meal]||0);}const tables={};for(const meal of ["Breakfast","Lunch","Dinner"]){const v=body.tables?.[meal];if(v!==undefined&&v!==null&&!int(v,10000))throw Error("INVALID_TABLE_COUNT");if(v!==undefined&&v!==null)tables[meal]=Number(v);}const drinks=[];if(!Array.isArray(body.drinks||[])||(body.drinks||[]).length>200)throw Error("INVALID_DRINKS");for(const row of body.drinks||[]){if(typeof row.name!=="string"||row.name.length>160||!int(row.servings,100000))throw Error("INVALID_DRINK");if(row.session!==undefined&&!["Reception","Dinner",...(typeof body.planningEventId==="string"&&body.planningEventId?["Breakfast","Lunch"]:[])].includes(row.session))throw Error("INVALID_DRINK_SESSION");drinks.push({name:row.name,servings:Number(row.servings),...(row.session?{session:row.session}:{})});}const alcohol=[];if(!Array.isArray(body.alcohol||[])||(body.alcohol||[]).length>200)throw Error("INVALID_ALCOHOL");for(const row of body.alcohol||[]){if(!/^\d{1,8}$/.test(String(row.id))||typeof row.service!=="string"||row.service.length>60||(row.override!==null&&row.override!==undefined&&row.override!==""&&(!Number.isFinite(Number(row.override))||Number(row.override)<0||Number(row.override)>100000)))throw Error("INVALID_ALCOHOL_ITEM");alcohol.push({id:String(row.id),service:row.service,override:row.override});}const sourceOverrides={};for(const [iid,source] of Object.entries(body.sourceOverrides||{})){if(!ingredientKey(iid)||!validPOSource(source))throw Error("INVALID_SOURCE_OVERRIDE");sourceOverrides[iid]=source;}const juiceIds={};for(const meal of ["Breakfast","Lunch","Dinner"]){const iid=body.juiceIds?.[meal];if(iid!==undefined&&iid!==null&&iid!==""&&!/^\d{1,8}$/.test(String(iid)))throw Error("INVALID_JUICE_ID");if(iid)juiceIds[meal]=String(iid);}const guestsPerTable=body.guestsPerTable??DEFAULT_GUESTS_PER_TABLE;if(!int(guestsPerTable,1000)||Number(guestsPerTable)<1)throw Error("INVALID_GUESTS_PER_TABLE");const vat=body.vat??undefined;if(vat!==undefined&&(!Number.isFinite(Number(vat))||Number(vat)<0||Number(vat)>100))throw Error("INVALID_VAT");const mealPackages=validateMealPackages(body.mealPackages);const alcoholGuests=body.alcoholGuests;if(alcoholGuests!==undefined&&!int(alcoholGuests,100000))throw Error("INVALID_ALCOHOL_GUEST_COUNT");return {supplierOffers:cleanReviewedOffers(body.supplierOffers),...(alcoholGuests===undefined?{}:{alcoholGuests:Number(alcoholGuests)}),...(mealPackages?{mealPackages}:{}),review:validateReview(body.review),halls:validateHalls(body.halls),mealColumnOverrides:cleanMap(body.mealColumnOverrides),guests,tables,guestsPerTable:Number(guestsPerTable),manualItems:manualLines(body.manualItems),drinks,alcohol,juiceIds,sourceOverrides,sourceAllocation:cleanSourceAllocation(body.sourceAllocation),mealOverrides:cleanMap(body.mealOverrides),componentOverrides:cleanComponentOverrides(body.componentOverrides),quantityOverrides:cleanMap(body.quantityOverrides),smallWater:body.smallWater===true,alcoholPackage:body.alcoholPackage===true,softPackage:["None","Regular","Glass","Canned"].includes(body.softPackage)?body.softPackage:"Regular",mixerPackage:["Regular","Glass","Canned"].includes(body.mixerPackage)?body.mixerPackage:"Regular",...(vat===undefined?{}:{vat:Number(vat)})};}
export async function orderLocations(db,ingredients,vendors){
 const [lookup,matches]=await Promise.all([vendors?Promise.resolve({vendors}):loadLookupMasters(db),planningWarehouseMatches(db)]);
 const routes=poLocations(ingredients,lookup.vendors,matches);
 const drinks=new Set(lookup.vendors.filter(v=>supplierActive(v)&&supplierPlanningTypes(v).includes("DRINKS")).map(v=>"vendor:"+String(v.id).replace(/\.0+$/,"")));
 return Object.fromEntries(Object.entries(routes).map(([id,choices])=>[id,choices.filter(x=>x.source==="Unit"||x.source==="warehouse-alc"||drinks.has(x.source))]));
}
// Registered Drinks destinations are valid even when a product has no availability mapping.
// Never turn an unknown, inactive or wrong-category supplier into a valid order destination.
export function orderDestinations(vendors){
 return [{source:"Unit",name:"Warehouse"},{source:"warehouse-alc",name:"Warehouse-ALC"},...vendors.filter(v=>supplierActive(v)&&supplierPlanningTypes(v).includes("DRINKS")).map(v=>({source:"vendor:"+String(v.id).replace(/\.0+$/,""),name:String(v.vendor_name||"").trim()})).filter(v=>validPOSource(v.source)&&v.name)];
}
const mappedDestination=(choices,source)=>choices.some(x=>x.source===source||source==="Supplier"&&/^champers$/i.test(x.name)||source==="Majestics"&&/^majestics?$/i.test(x.name));
export function validateOrderLocations(plan,ingredients,locations,destinations=[]){
 for(const [id,source] of Object.entries(plan.sourceOverrides||{})){
  if(["Unit","Supplier","Majestics","warehouse-alc"].includes(source)||mappedDestination(locations[id]||[],source)||destinations.some(v=>v.source===source))continue;
  throw Error("PRODUCT_NOT_AVAILABLE_AT_LOCATION");
 }
}
export function orderAvailabilityWarnings(order,locations,destinations=[]){
 const seen=new Set(),warnings=[];
 for(const row of order||[]){
  const id=String(row.id),source=row.source,key=id+"|"+source;
  if(!Object.hasOwn(locations,id)||!source||!(Number(row.quantity)>0)||seen.has(key)||mappedDestination(locations[id],source))continue;
  seen.add(key);
  const label=destinations.find(x=>x.source===source)?.name||source;
  warnings.push({id,source,message:row.ingredient+" · "+label+": availability not confirmed; quantity and route retained."});
 }
 return warnings;
}
export async function calculationRoute(request,env,session,csrfOkay){if(!can(session,"orders"))return out({ok:false,error:"ROLE_FORBIDDEN"},403);if(!csrfOkay(request,session))return out({ok:false,error:"CSRF_CHECK_FAILED"},403);if(!String(request.headers.get("Content-Type")||"").includes("application/json"))return out({ok:false,error:"JSON_REQUIRED"},415);const text=await request.text();if(text.length>65536)return out({ok:false,error:"PLAN_TOO_LARGE"},413);let input,body;try{body=JSON.parse(text);input=validatePlan(body);}catch(e){return out({ok:false,error:e.message==="INVALID_PLAN"?"INVALID_PLAN":"INVALID_INPUT",message:e.message},422);}const masters=await loadMasters(env.DB);let supplierOfferChoices,locations,destinations;try{await resolvePOPackagePolicy(env.DB,body,input,session);const {vendors}=await loadLookupMasters(env.DB);locations=await orderLocations(env.DB,masters.ingredients,vendors);destinations=orderDestinations(vendors);validateOrderLocations(input,masters.ingredients,locations,destinations);supplierOfferChoices=await prepareReviewedOffers(env.DB,masters,input,body.eventDate);}catch(e){return out({ok:false,error:e.message},e.status===409?409:422);}if(await warehouseRecipeGlasses(env.DB,body.venue))input.warehouseRecipeGlasses=true;let results;try{results=calculateOrder(masters,input);}catch(e){if(/^MIXER_|^INVALID_PREMIUM_MIXER_/.test(String(e.message)))return out({ok:false,error:e.message},422);throw e;}const vat=results.meta.vat;results.totals.vat=Math.round(results.totals.net*vat)/100;results.totals.gross=Math.round((results.totals.net+results.totals.vat)*100)/100;return out({ok:true,...results,supplierOfferChoices,availabilityWarnings:orderAvailabilityWarnings(results.order,locations,destinations)});}
export async function optionsRoute(env,session){if(!can(session,"orders"))return out({ok:false,error:"ROLE_FORBIDDEN"},403);const data=await loadMasters(env.DB),ingredients=indexIngredients(records(data.ingredients)),recipes=recipeMatrix(data.recipe,ingredients).recipes,matrix=records(data.po_alcohol_matrix),settings=Object.fromEntries(records(data.po_settings).map(r=>[r.Setting,r.Value]));const alcoholCats=new Set(matrix.map(row=>String(row.category).trim().toLowerCase()));
const eligible=Object.entries(ingredients).filter(([,x])=>{
 const cat=String(x.category||"").trim().toLowerCase();
 return alcoholCats.has(cat)||isSparkling(cat)||["Wines","Beer","Spirits","Liqueur"].includes(categoryLabel(x))||cat==="beers";
}).map(([iid,x])=>{
 const sparkling=isSparkling(x.category),cat=sparkling?"sparkling wine / champagne":String(x.category||"").trim().toLowerCase();
 return {id:iid,name:x.item,category:sparkling?"Sparkling Wine / Champagne":x.category,categoryKey:cat,services:sparkling?["Reception Only"]:[...new Set(matrix.filter(y=>String(y.category).trim().toLowerCase()===cat&&(!String(y.ingredient_id||"").trim()||String(y.ingredient_id)===iid)).map(y=>y.service))]};
});const juices=Object.entries(ingredients).filter(([,x])=>String(x.category||"").trim().toLowerCase()==="juices").map(([id,x])=>({id,name:x.item}));const [masterLookups,overlays]=await Promise.all([loadLookupMasters(env.DB),session.role==="Admin"?loadVenueOverlays(env.DB):Promise.resolve({})]);
 const routeChoices=await orderLocations(env.DB,data.ingredients,masterLookups.vendors);
 const venues=masterLookups.venues.map(v=>({...v,...overlays[v.id],shortCode:v.shortCode}));
 return out({ok:true,orderDestinations:orderDestinations(masterLookups.vendors),recipes:recipes.map(x=>({name:x.name,category:x.category})),alcohol:eligible,juices,catalog:Object.entries(ingredients).map(([id,x])=>({id,name:x.item,locations:routeChoices[id]||[],source:x.Source,category:x.category,softPackageProduct:isSoftPackageProduct(x)})).sort((a,b)=>a.name.localeCompare(b.name)),venues,contacts:masterLookups.contacts,masterSync:{...masterLookups.counts,ingredients:Object.keys(ingredients).length,recipes:recipes.length,mealRules:records(data.po_rules).length,alcoholGuides:matrix.length,missing:masterLookups.missing,checkedAt:new Date().toISOString()},defaults:{guestsPerTable:DEFAULT_GUESTS_PER_TABLE,vat:Number(settings.Default_VAT_Percent||20),juiceIds:{Breakfast:String(settings.Breakfast_Juice_ID||""),Lunch:String(settings.Lunch_Juice_ID||""),Dinner:String(settings.Dinner_Juice_ID||"")}}});}
