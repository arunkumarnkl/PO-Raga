import {beerKegProducts,BEER_KEGS,beerMenuProjection} from "./beer-keg-catalog.mjs";
import {settings as salesSettings} from "./sales-studio.mjs";
import {policyList} from "./policy-library.mjs";
import {supplierActive,supplierPlanningTypes,supplierWithPlanningProfile} from './public/supplier-record-groups.mjs';
import {contactCommunication} from "./public/communication-preferences.mjs";
import {normalizeWhatsApp} from "./public/whatsapp-contact.mjs";
import {matchingProductValues} from "./matching-product-create.mjs";
import {numberProductRows} from "./warehouse-items.mjs";
import {normalizeEmailList} from "./email-routing.mjs";
import {PRODUCT_LOCATION_FIELD,UNIT_INVENTORY_FIELD,buildProductAvailability,checkProductLocations,readProductLocations,sameWarehouseSku,isUnitEquipmentProduct,readUnitInventoryQty} from "./warehouse-items.mjs";
import {can,DATASET_FEATURE} from "./public/permissions.mjs";
import {PHOTO_FIELDS,photoKey,fingerprint,validPhotoData} from "./recipe-photos.mjs";
// Admin-only D1 master-data workspace. Never expose raw masters through public assets.
// Edits use revision checks and write an audit record for automatic publishing.
import {spiritPackRow,records,indexIngredients,mealDemand,effectiveMealRules,DEFAULT_GUESTS_PER_TABLE,packFactor,purchaseUnit,displayCategory,displayCategoryRank,interpolateGuide,evaluateFormula} from "./po-engine.mjs";
import {normalizeHybridGuide,HYBRID_METHODS,HYBRID_GUEST_BANDS,mergeHybridMealDetails} from "./hybrid-engine.mjs";
export const SECTION_TITLES=["workspace","event","cocktails","drinks","halls","stored","recipes","admin","formulas","ingredients","recipeManagement","vendors","users"];
const ALLOWED=new Set(["po_ui_titles","ingredients","recipe","po_rules","po_settings","po_alcohol_matrix","po_supplier_prices","vendor_data","venue","contacts","po_recipe_notes","po_recipe_images"]);
const EDITABLE={
 ingredients:["stock_location",PRODUCT_LOCATION_FIELD,UNIT_INVENTORY_FIELD,"item","category","Bottle Size","unit","Source","Yield","case size","unit_price","price_basis"],
 po_rules:["meal","group","package","ingredient_id","formula","enabled","quantity_basis"],
 po_settings:["Value"],
 po_alcohol_matrix:["ingredient_id","category","service","bottles_per_guide_unit","guide_unit","100","200","300","400","500","600","700"],
 po_supplier_prices:["Source","ingredient_id","net_price","price_basis","updated_at"]
};
const extraMasterFields={vendor_data:["planning_types","mail_group","whatsapp","communication_mode","whatsapp_opt_in"],contacts:["team_role","team_status","whatsapp","communication_mode","whatsapp_opt_in"],ingredients:["stock_location",PRODUCT_LOCATION_FIELD,UNIT_INVENTORY_FIELD]};
const routingTypes=["CCLG","ICE","DRINKS","LINEN","FURNITURE","Warehouse","FOOD","PRODUCTION","TRANSPORT","DJ","DECOR","MUSICIAN","MAGICIAN","ENTERTAINMENT","PHOTOGRAPHER","VIDEOGRAPHER","FLORIST","LIGHTING / AV","CAKE","STAFFING","OTHER"];
const teamRoles=["General Manager","Planner","Sales","Ops","Kitchen","Warehouse","Staffing","Director","Other","Admin","Management","Finance","Bar staff"];
function masterHeaders(dataset,header){
 return [...header,...(extraMasterFields[dataset]||[]).filter(name=>!header.includes(name))];
}
const guestBands=[100,200,300,400,500,600,700];
const reply=(obj,status=200)=>new Response(JSON.stringify(obj),{status,headers:{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store, private","X-Content-Type-Options":"nosniff","X-Frame-Options":"DENY"}});
const fail=(error,status)=>reply({ok:false,error},status);
const asNumber=x=>{const n=Number(x);return Number.isFinite(n)?n:NaN;};
const pennyPrice=v=>v!==""&&Number.isFinite(Number(v))?Math.round((Number(v)+Number.EPSILON)*100)/100:v;
const positive=(v,allowZero=false)=>Number.isFinite(asNumber(v))&&(allowZero?asNumber(v)>=0:asNumber(v)>0);
const trimmed=x=>String(x??"").trim();
const priceSourceKey=x=>["Champers","Supplier","Majestics","Unit"].includes(x)||/^vendor:[0-9]+$/.test(x);
// The choices come from D1. Old price source keys are compatibility aliases, not supplier defaults.
export function priceSupplierOptions(vendors){
 const options=[{value:"Unit",label:"Warehouse",vendorId:null,aliases:["Warehouse","Unit","Internal"]}];
 for(const v of vendors){
  const label=trimmed(v.vendor_name),vendorId=id(v.id);
  if(!label||!/^\d+$/.test(vendorId)||!supplierActive(v))continue;
  const eligible=supplierPlanningTypes(v).includes("DRINKS");
  if(!eligible)continue;
  const legacy=/^champers$/i.test(label)?"Champers":/^majestics?$/i.test(label)?"Majestics":null;
  options.push({value:legacy||"vendor:"+vendorId,label,vendorId,aliases:[label,...(legacy==="Champers"?["Supplier"]:legacy==="Majestics"?["Majestic","Majestics"]:[])]});
 }
 return options;
}
function attachPriceVendor(matrix,row,options){
 const header=matrix[0],source=row[header.indexOf("Source")],match=options.find(o=>o.value===source||(source==="Supplier"&&o.value==="Champers"));
 if(!match)throw Error("INVALID_SUPPLIER_PRICE");
 if(!header.includes("vendor_id"))header.push("vendor_id");
 row[header.indexOf("vendor_id")]=match.vendorId||"";
}
const safeText=(x,max=200)=>typeof x==="string"&&x.length<=max&&!/[\u0000-\u0008\u000e-\u001f]/.test(x);
const id=x=>String(x??"").trim().replace(/\.0+$/,"");
const canonicalSettings=new Set(["Tables_Per_Guests","Default_VAT_Percent","Breakfast_Juice_ID","Lunch_Juice_ID","Dinner_Juice_ID","Alcohol_First_Variant_Share","Alcohol_Second_Variant_Share","Company_Name"]);
const functionVars={GST:700,TBL:60,PACK:6,BOTTLE:1000,YIELD:8,B_GST:350,L_GST:350};
function checkRow(dataset,row,header,all){
 const obj=Object.fromEntries(header.map((col,i)=>[String(col),row[i]??""]));
 if(dataset==="po_ui_titles"){
  if(!SECTION_TITLES.includes(obj.key)||!safeText(obj.title,60)||!trimmed(obj.title))throw Error("INVALID_SECTION_TITLE");
 }else if(dataset==="ingredients"){
  if(!/^\d+$/.test(id(obj.id))||!trimmed(obj.item)||!positive(obj["case size"])||!positive(obj["Bottle Size"])||!positive(obj.Yield))throw Error("INVALID_INGREDIENT_MEASURES");
  if(!positive(obj.unit_price,true)||!["Supplier","Majestics","Unit"].includes(trimmed(obj.Source))||!["Pack","Single"].includes(trimmed(obj.price_basis)))throw Error("INVALID_INGREDIENT_SOURCE_OR_PRICE");
  if(/glasses|glassware/i.test(obj.category)&&!Number.isSafeInteger(Number(obj["case size"])))throw Error("INVALID_INGREDIENT_MEASURES");
  readProductLocations(obj[PRODUCT_LOCATION_FIELD]);
  if(obj[UNIT_INVENTORY_FIELD]!==""&&obj[UNIT_INVENTORY_FIELD]!==null&&obj[UNIT_INVENTORY_FIELD]!==undefined){
   if(!isUnitEquipmentProduct(obj))throw Error("INVALID_UNIT_INVENTORY");
   readUnitInventoryQty(obj[UNIT_INVENTORY_FIELD]);
  }
 }else if(dataset==="po_rules"){
  if(!trimmed(obj.rule_id)||!["Breakfast","Lunch","Dinner"].includes(obj.meal)||!["Individual","Purchase"].includes(trimmed(obj.quantity_basis)))throw Error("INVALID_RULE");
  if(!["Any","Regular","Glass","Canned"].includes(trimmed(obj.package))||!["TRUE","FALSE"].includes(trimmed(obj.enabled).toUpperCase()))throw Error("INVALID_RULE_PACKAGE");
  if(obj.ingredient_id!=="TABLE_JUICE"&&!/^\d+$/.test(id(obj.ingredient_id)))throw Error("INVALID_RULE_INGREDIENT");
  for(const gst of [0,100,300,700]){
   const vars={...functionVars,GST:gst,TBL:Math.ceil(gst/12),B_GST:gst,L_GST:gst};
   try{const v=evaluateFormula(obj.formula,vars);if(!Number.isFinite(v)||v>10000000)throw Error("OUT_OF_RANGE");}
   catch{throw Error("INVALID_RULE_FORMULA");}
  }
 }else if(dataset==="po_alcohol_matrix"){
  if((trimmed(obj.ingredient_id)&&!/^\d{1,8}$/.test(trimmed(obj.ingredient_id)))||!trimmed(obj.code)||!trimmed(obj.category)||!trimmed(obj.service)||!positive(obj.bottles_per_guide_unit)||!trimmed(obj.guide_unit))throw Error("INVALID_ALCOHOL_GUIDE");
  for(const band of guestBands){const v=obj[String(band)];if(v!==""&&v!==null&&v!==undefined&&!positive(v,true))throw Error("INVALID_GUIDE_QUANTITY");}
 }else if(dataset==="po_settings"){
  if(!canonicalSettings.has(obj.Setting))throw Error("INVALID_SETTING");
  if(obj.Setting==="Tables_Per_Guests"&&!positive(obj.Value))throw Error("INVALID_SETTING_VALUE");
  if(obj.Setting==="Default_VAT_Percent"&&(!positive(obj.Value,true)||asNumber(obj.Value)>100))throw Error("INVALID_SETTING_VALUE");
  if(obj.Setting.endsWith("_Juice_ID")&&!/^\d+$/.test(id(obj.Value)))throw Error("INVALID_SETTING_VALUE");
  if(obj.Setting.includes("Variant_Share")&&(!positive(obj.Value,true)||asNumber(obj.Value)>1))throw Error("INVALID_SETTING_VALUE");
  if(obj.Setting==="Company_Name"&&!safeText(String(obj.Value),80))throw Error("INVALID_SETTING_VALUE");
 }else if(dataset==="vendor_data"||dataset==="contacts"){
  if(!/^\d+$/.test(id(obj.id))||!trimmed(dataset==="contacts"?obj.name:obj.vendor_name))throw Error("INVALID_DIRECTORY_RECORD");
  if(dataset==="vendor_data"&&obj.mail_group&&!normalizeEmailList(obj.mail_group))throw Error("INVALID_EMAIL_RECIPIENTS");
  if(["vendor_data","contacts"].includes(dataset)&&trimmed(obj.whatsapp)){const number=normalizeWhatsApp(obj.whatsapp);if(!number)throw Error("INVALID_WHATSAPP_NUMBER");row[header.indexOf("whatsapp")]=number;}
  contactCommunication(obj.communication_mode,obj.whatsapp_opt_in);
  if(dataset==="contacts"&&obj.team_role&&!teamRoles.includes(obj.team_role))throw Error("INVALID_TEAM_ROLE");
  if(dataset==="contacts"&&obj.team_status&&!["Active","Inactive"].includes(obj.team_status))throw Error("INVALID_TEAM_STATUS");
  if(dataset==="vendor_data"&&obj.planning_types&&obj.planning_types!=="-"){
   const types=String(obj.planning_types).split(/[|,]/);
   if(types.length!==new Set(types).size||types.some(type=>!routingTypes.includes(type)))throw Error("INVALID_SUPPLIER_ROUTING");
  }
 }else if(dataset==="po_supplier_prices"){
  if(!priceSourceKey(trimmed(obj.Source))||!/^\d+$/.test(id(obj.ingredient_id))||!positive(obj.net_price,true)||!["Pack","Single"].includes(trimmed(obj.price_basis)))throw Error("INVALID_SUPPLIER_PRICE");
 }
 if(all){for(const cell of row)if(typeof cell==="string"&&!safeText(cell,2000))throw Error("INVALID_CELL_TEXT");}
 return obj;
}
function extrapolate700(row,header){const map=Object.fromEntries(header.map((col,i)=>[String(col),row[i]]));return +(interpolateGuide(map,700).toFixed(4));}
export function applyMasterPatch(dataset,matrix,operation,input){
 if(!ALLOWED.has(dataset)||!Array.isArray(matrix)||!Array.isArray(matrix[0]))throw Error("INVALID_DATASET");
 const rows=matrix.map(r=>Array.isArray(r)?[...r]:[]),header=masterHeaders(dataset,rows[0].map(String));
 if(header.length!==rows[0].length)rows[0]=[...header];
 const index=Number(input.index),newRow=operation==="add",remove=operation==="delete";
 if(operation!=="add"&&(!Number.isSafeInteger(index)||index<(dataset==="recipe"?2:1)||index>=rows.length))throw Error("INVALID_ROW_INDEX");
 const editable=EDITABLE[dataset]||header.filter(k=>k&&k!=="id"&&k!=="rule_id"&&k!=="code"&&k!=="Setting");
 const before=newRow?null:[...rows[index]];
 let after;
 if(newRow){
  if(!["recipe","vendor_data","venue","contacts","ingredients","po_rules","po_alcohol_matrix","po_supplier_prices"].includes(dataset))throw Error("ADD_NOT_SUPPORTED");
  if(rows.length>=3000)throw Error("MASTER_CAPACITY");
  if(dataset==="recipe"){if(!safeText(input.category,80)||!safeText(input.name,140)||!trimmed(input.name))throw Error("INVALID_RECIPE");after=Array(header.length).fill("");after[0]=input.category;after[1]=input.name;}
  else{
   if(dataset==="po_alcohol_matrix"&&!header.includes("700")&&Object.hasOwn(input.values||{},"700")){
    header.push("700");rows[0].push("700");for(const row of rows.slice(1))row[header.length-1]=extrapolate700(row,header.slice(0,-1));
   }
   if(dataset==="po_alcohol_matrix"&&Object.hasOwn(input.values||{},"ingredient_id")&&!header.includes("ingredient_id")){
    header.push("ingredient_id");rows[0].push("ingredient_id");
   }
   after=header.map(k=>input.values?.[k]??"");
  }
  if(dataset==="ingredients"&&!trimmed(after[header.indexOf("id")])){
   const idIndex=header.indexOf("id"),categoryIndex=header.indexOf("category"),category=trimmed(after[categoryIndex]).toLowerCase();
   const same=rows.slice(1).filter(row=>trimmed(row[categoryIndex]).toLowerCase()===category).map(row=>Number(id(row[idIndex]))).filter(Number.isSafeInteger);
   const occupied=new Set(rows.slice(1).map(row=>Number(id(row[idIndex]))));
   const locations=readProductLocations(after[header.indexOf(PRODUCT_LOCATION_FIELD)]);
   const warehouse=locations?.some(x=>x==="warehouse"||x==="warehouse-alc");
   let next;
   if(warehouse&&category){next=10001;while(occupied.has(next))next++;}
   else if(category==="unit list"&&same.length&&same.every(n=>n>=10001)){
    // Legacy equipment spans several 50-ID bands. Never imply availability to obtain an ID.
    next=Math.max(...[...occupied].filter(Number.isSafeInteger))+1;
    if(!Number.isSafeInteger(next))throw Error("INGREDIENT_CATEGORY_IDS_FULL");
   }
   else if(!same.length){
    // New category: choose an unused 50-ID block without altering existing product identities.
    const blocks=new Set([...occupied].filter(v=>Number.isSafeInteger(v)&&v>0&&v<10000).map(v=>Math.floor(v/50)));
    next=50;while(next<10000&&blocks.has(next/50))next+=50;
    if(next>=10000)throw Error("INGREDIENT_CATEGORY_IDS_FULL");
   }else{
    const start=Math.min(...same),end=Math.floor(start/50)*50+49;
    next=Math.max(...same)+1;while(next<=end&&occupied.has(next))next++;
    if(next>end){next=start+1;while(next<=end&&occupied.has(next))next++;}
    if(next>end)throw Error("INGREDIENT_CATEGORY_IDS_FULL");
   }
   after[idIndex]=next;
  }
  if(["contacts","vendor_data","venue"].includes(dataset)){
   if(!trimmed(after[header.indexOf(dataset==="vendor_data"?"vendor_name":"name")]))throw Error("INVALID_DIRECTORY_RECORD");
   const col=header.indexOf("id"),used=new Set(rows.slice(1).map(r=>id(r[col])));
   if(!trimmed(after[col])){
    const next=Math.max(Date.now(),0,...[...used].map(Number).filter(Number.isSafeInteger))+1;
    after[col]=next;
   }
   if(used.has(id(after[col])))throw Error("DUPLICATE_DIRECTORY_ID");
  }
  if(dataset==="po_alcohol_matrix"&&rows.slice(1).some(row=>trimmed(row[header.indexOf("code")]).toLowerCase()===trimmed(after[header.indexOf("code")]).toLowerCase()))throw Error("DUPLICATE_ALCOHOL_GUIDE_CODE");
  if(dataset==="ingredients"&&rows.some((r,i)=>i>0&&id(r[0])===id(after[0])))throw Error("DUPLICATE_INGREDIENT_ID");
  if(dataset==="po_rules"&&rows.some((r,i)=>i>0&&r[0]===after[0]))throw Error("DUPLICATE_RULE_ID");
  if(dataset==="recipe"&&rows.some((r,i)=>i>1&&String(r[1]).toLowerCase()===String(after[1]).toLowerCase()))throw Error("DUPLICATE_RECIPE_NAME");
  if(["ingredients","po_supplier_prices"].includes(dataset)){const pi=header.indexOf(dataset==="ingredients"?"unit_price":"net_price");if(pi>=0)after[pi]=pennyPrice(after[pi]);}
  if(dataset!=="recipe"){
   if(dataset==="ingredients")spiritPackRow(header,after);
   const product=checkRow(dataset,after,header,true);
   if(dataset==="ingredients"&&readProductLocations(product[PRODUCT_LOCATION_FIELD])?.some(x=>x==="warehouse"||x==="warehouse-alc")&&
      records(rows).some(existing=>sameWarehouseSku(existing,product)))throw Error("DUPLICATE_WAREHOUSE_PRODUCT");
  }
  rows.push(after);
 }else if(remove){
  if(!["recipe","vendor_data","venue","contacts"].includes(dataset))throw Error("DELETE_NOT_SUPPORTED");
  rows.splice(index,1);
 }else{
  if(operation!=="patch"||!input.changes||typeof input.changes!=="object"||Array.isArray(input.changes))throw Error("INVALID_EDIT");
  after=[...rows[index]];
  let changed=0;
  for(const [col,value] of Object.entries(input.changes)){
   if(dataset==="recipe"){
    const ci=Number(col);
    if(!Number.isSafeInteger(ci)||ci<0||ci>=header.length)throw Error("INVALID_RECIPE_COLUMN");
    if(ci===0||ci===1){if(!safeText(value,140)||!trimmed(value))throw Error("INVALID_RECIPE_TEXT");}
    else if(!/^\d+$/.test(header[ci])||value!==""&&!positive(value,true))throw Error("INVALID_RECIPE_MEASURE");
    after[ci]=value;changed++;
   }else{
    if(!editable.includes(col))throw Error("FIELD_NOT_EDITABLE");
    let colIndex=header.indexOf(col);
    if(dataset==="po_alcohol_matrix"&&col==="700"&&colIndex===-1){
     header.push("700");rows[0].push("700");colIndex=header.length-1;
     for(const r of rows.slice(1))r[colIndex]=extrapolate700(r,header.slice(0,-1));
     after[colIndex]=rows[index][colIndex];
    }
    if(colIndex<0)throw Error("FIELD_NOT_FOUND");
    if(typeof value==="string"&&!safeText(value,2000))throw Error("INVALID_CELL_TEXT");
    after[colIndex]=["unit_price","net_price"].includes(col)?pennyPrice(value):value;changed++;
   }
  }
  if(changed===0||changed>20)throw Error("INVALID_EDIT_COUNT");
  if(dataset==="ingredients")spiritPackRow(header,after);
  if(dataset!=="recipe")checkRow(dataset,after,header,true);
  rows[index]=after;
 }
 if(dataset==="ingredients"&&after&&header.includes("sku")){
  // SKU is the permanent supplier-offer identity; category is descriptive.
  if(newRow)after[header.indexOf("sku")]="";
  numberProductRows(header,rows.slice(1));
 }
 if(dataset==="recipe"&&operation!=="delete"&&rows.length>2&&!trimmed(after?.[1]))throw Error("INVALID_RECIPE");
 if(rows.length<1||JSON.stringify(rows).length>1300000)throw Error("MASTER_TOO_LARGE");
 return {rows,before,after:after??null,recordKey:dataset==="recipe"?String(index):newRow?String(rows.length-1):String(index)};
}
export function buildGuestGrid(data,{meal="Dinner",soft="Regular",mixer="Regular",service="Bar",includeMissing=false}={}){
 if(!["Breakfast","Lunch","Dinner"].includes(meal))throw Error("INVALID_MEAL");
 if(!["Regular","Glass","Canned"].includes(soft)||!["Regular","Glass","Canned"].includes(mixer))throw Error("INVALID_PACK_OPTION");
 const masters=indexIngredients(records(data.ingredients)),rules=effectiveMealRules(records(data.po_rules)),matrix=records(data.po_alcohol_matrix),settings=Object.fromEntries(records(data.po_settings).map(r=>[r.Setting,r.Value]));
 const juiceId=String(settings[meal+"_Juice_ID"]||"");
 const hybrids=(data.hybridGuides||[]).filter(r=>r.meal===meal&&[true,1,"1"].includes(r.active));
 const activeRules=rules.filter(rule=>{
  if(rule.meal!==meal||["false","0","no","off"].includes(String(rule.enabled??"TRUE").toLowerCase()))return false;
  const pack=String(rule.package||"Any");
  if(pack!=="Any"&&pack!==""){
   const group=String(rule.group||"").toLowerCase();
   if(pack!==(group.includes("soft")?soft:mixer))return false;
  }
  return true;
 });
 const activeIngredientIds=new Set(activeRules.map(rule=>String(rule.ingredient_id)==="TABLE_JUICE"?juiceId:String(rule.ingredient_id)));
 for(const guide of hybrids)activeIngredientIds.add(String(guide.ingredient_id));
 const demandByGuest={},issues=[];
 for(const guest of guestBands){
  const guests={Breakfast:0,Lunch:0,Dinner:0},tables={Breakfast:0,Lunch:0,Dinner:0};
  guests[meal]=guest;tables[meal]=Math.ceil(guest/DEFAULT_GUESTS_PER_TABLE);
  const base=mealDemand({rules,guests,tables,juiceIds:{[meal]:juiceId},smallWater:false,softPackage:soft,mixerPackage:mixer},masters);
  const merged=mergeHybridMealDetails(base.details,hybrids,masters,{guests,tables,alcoholPackage:true},packFactor,purchaseUnit);
  issues.push(...base.issues,...merged.issues);
  const aggregate={};
  for(const d of merged.details)aggregate[d.id]=(aggregate[d.id]||0)+d.baseUnits;
  demandByGuest[guest]=aggregate;
 }
 const rows=[];
 for(const [iid,m] of Object.entries(masters)){
  const normalized=String(m.category||"").toLowerCase()==="prosecco"?"sparkling wine / champagne":String(m.category||"").trim().toLowerCase();
  const candidates=matrix.filter(r=>String(r.category||"").trim().toLowerCase()===normalized&&String(r.service||"").trim().toLowerCase()===String(service).toLowerCase());
  const guide=candidates.find(r=>id(r.ingredient_id)===iid)||candidates.find(r=>!id(r.ingredient_id));
  const hybrid=hybrids.find(x=>String(x.ingredient_id)===iid);
  const defined=activeIngredientIds.has(iid)||!!guide;
  const looksAlcohol=/wine|champagne|prosecco|beer|whisk|vodka|gin|rum|cognac|tequila|liqueur|appretif|brandy/i.test(String(m.category||""));
  const group=looksAlcohol?"alcohol":/soft|mixer/i.test(m.category)?"mixers":/water|juice/i.test(m.category)?"table":"other";
  if(!defined&&!(includeMissing&&group!=="other"))continue; // Never show recipe-only or unconfigured items in Formula Studio.
  const currentRules=activeRules.filter(rule=>String(rule.ingredient_id)==="TABLE_JUICE"?iid===juiceId:String(rule.ingredient_id)===iid);
  const mode=hybrid?"Hybrid":currentRules.length?"Meal rule":guide?"Alcohol guide":"No guide";
  const formula=hybrid?"Custom "+hybrid.method:currentRules.map(r=>String(r.formula||"")).join(" · ");
  const factor=packFactor(m),quantity={};
  for(const guest of guestBands){
   let raw=demandByGuest[guest][iid];
   if(raw===undefined&&!hybrid&&guide)raw=interpolateGuide(guide,guest)*Number(guide.bottles_per_guide_unit||0);
   quantity[guest]=raw===undefined||factor<=0?null:Math.ceil(raw/factor);
  }
  rows.push({id:iid,group,category:displayCategory(m,m.Source),name:String(m.item||""),mode,formula,quantity,unit:purchaseUnit(m),source:String(m.Source||""),caseSize:Number(m["case size"]||0),bottleSize:Number(m["Bottle Size"]||0),yield:Number(m.Yield||0),rawCategory:String(m.category||""),guideCode:guide?.code||null,ruleIds:currentRules.map(r=>r.rule_id),hybridMethod:hybrid?.method||null,hybridRevision:hybrid?.revision||0});
 }
 rows.sort((a,b)=>displayCategoryRank(a.category)-displayCategoryRank(b.category)||a.name.localeCompare(b.name));
 return {rows,issues:[...new Set(issues)],guestBands,meal,soft,mixer,service,tableRatio:DEFAULT_GUESTS_PER_TABLE,defaultJuiceId:juiceId,notes:"Only ingredients with active meal formulas, explicit hybrid rules or an alcohol guide for this service are displayed. All values are standalone order-pack estimates. Recipe-only ingredients are excluded because drink servings are unknown. The 700-pax alcohol value is extrapolated unless an explicit matrix anchor exists."};
}
export function applyPriceImport(matrix,uploaded,ingredients){
 const rows=matrix.map(row=>[...row]),header=rows[0];
 const cols=["Source","ingredient_id","net_price","price_basis","updated_at"].map(h=>header.indexOf(h));
 if(cols.some(i=>i<0))throw Error("INVALID_PRICE_IMPORT");
 const [si,ii,pi,bi,ti]=cols,existing=new Map(),repeated=new Set();
 for(let i=1;i<rows.length;i++){
  const key=trimmed(rows[i][si])+"|"+id(rows[i][ii]);
  if(existing.has(key))repeated.add(key);existing.set(key,i);
 }
 const seen=new Set(),changes=[];
 for(const row of uploaded){
  if(!row||typeof row.ingredientId!=="string"||!/^\d{1,8}$/.test(row.ingredientId)||!Object.hasOwn(ingredients,row.ingredientId)||
     !priceSourceKey(row.source)||!["Single","Pack"].includes(row.basis)||
     typeof row.price!=="number"||!Number.isFinite(row.price)||row.price<0||row.price>1000000||
     Math.abs(Math.round(row.price*100)-row.price*100)>0.00001)throw Error("INVALID_PRICE_IMPORT");
  const key=row.source+"|"+row.ingredientId;
  if(seen.has(key))throw Error("INVALID_PRICE_IMPORT");seen.add(key);
  if(repeated.has(key))throw Error("DUPLICATE_MASTER_PRICE");
  const index=existing.get(key),before=index===undefined?null:rows[index];
  if(before&&before[pi]!==""&&Number(before[pi])===row.price&&before[bi]===row.basis)continue;
  const after=before?[...before]:header.map(()=>"");
  after[si]=row.source;after[ii]=row.ingredientId;after[pi]=row.price;after[bi]=row.basis;after[ti]=new Date().toISOString();
  if(index===undefined)rows.push(after);else rows[index]=after;
  changes.push({before,after});
 }
 if(rows.length>5000)throw Error("MASTER_CAPACITY");
 return {rows,changes};
}
async function snapshot(db,dataset){const r=await db.prepare("SELECT dataset,payload,row_count,imported_at,revision FROM po_master_snapshots WHERE dataset=?").bind(dataset).first();if(!r)throw Error("MASTER_NOT_IMPORTED");return {name:dataset,rows:JSON.parse(r.payload),revision:Number(r.revision||0),importedAt:r.imported_at};}
async function vendorRowsForProducts(db){
 const row=await db.prepare("SELECT payload FROM po_master_snapshots WHERE dataset='vendor_data'").first();
 if(!row)return [];
 const rows=JSON.parse(row.payload);if(!Array.isArray(rows)||!Array.isArray(rows[0]))return [];
 let profiles=[];try{const plan=await db.prepare("SELECT payload FROM weekly_planning_state WHERE singleton=1").first();const saved=JSON.parse(plan?.payload||"{}");if(Array.isArray(saved.suppliers))profiles=saved.suppliers;}catch{}
 const headers=[...new Set([...rows[0],"planning_types"])];
 return [headers,...records(rows).map(v=>{const merged=supplierWithPlanningProfile(v,profiles);return headers.map(k=>merged[k]??"");})];
}
async function safeBody(request){if(!String(request.headers.get("Content-Type")||"").includes("application/json"))throw Error("JSON_REQUIRED");const t=await request.text();if(t.length>65536)throw Error("BODY_TOO_LARGE");return JSON.parse(t);}
export async function adminStudioRoute(request,env,session,csrfOkay){
 if(!session||session.must_reset)return fail("ADMIN_REQUIRED",403);
 if(request.method!=="GET"&&!csrfOkay(request,session))return fail("CSRF_CHECK_FAILED",403);
 const url=new URL(request.url),path=url.pathname.substring("/api/admin/studio/".length),method=request.method;
 if(path==="beer-menu"&&method==="GET"){
  if(!can(session,"menuMaster")&&!can(session,"recipeBook")&&!can(session,"eventSheets","edit"))return fail("ROLE_FORBIDDEN",403);
  try{const {config}=await salesSettings(env.DB);return reply({ok:true,...beerMenuProjection(policyList(config))});}
  catch{return fail("BEER_MENU_UNAVAILABLE",500);}
 }
 const masterDataset=path.startsWith("master/")?path.slice(7):"";
 const feature=masterDataset?DATASET_FEATURE[masterDataset]||"accounts":
  path==="recipe-image"?"recipes":path==="grid"||path==="hybrid"?"formulas":"accounts";
 if(!can(session,feature))return fail("ADMIN_REQUIRED",403);
 try{
  if(path==="recipe-image"&&method==="POST"){
   const body=await safeBody(request),key=photoKey(body.name);
   if(typeof body.name!=="string"||!key||body.name.length>140||!["upload","hide","reference"].includes(body.action))return fail("INVALID_RECIPE_IMAGE",422);
   if(!can(session,"recipes",body.action==="hide"?"delete":"edit"))return fail("ROLE_FORBIDDEN",403);
   if(body.action==="upload"&&!validPhotoData(body.data))return fail("INVALID_RECIPE_IMAGE",422);
   const {rows:recipes}=await snapshot(env.DB,"recipe");
   const recipe=recipes.slice(2).find(row=>photoKey(row[1])===key);
   if(!recipe)return fail("RECIPE_NOT_FOUND",404);
   const print=fingerprint(recipe.flatMap((qty,i)=>i>1&&recipes[0][i]&&Number(qty)>0?[{id:recipes[0][i],qty}]:[]));
   if(body.fingerprint!==print)return fail("REVISION_CONFLICT",409);
   await env.DB.prepare("INSERT OR IGNORE INTO po_master_snapshots(dataset,payload,row_count,revision,imported_at) VALUES ('po_recipe_images',?,0,0,CURRENT_TIMESTAMP)").bind(JSON.stringify([PHOTO_FIELDS])).run();
   const current=await snapshot(env.DB,"po_recipe_images"),data=records(current.rows);
   const before=data.find(row=>photoKey(row.recipe_name)===key)||null;
   const next={recipe_name:recipe[1],image_url:body.action==="upload"?body.data:"",source:body.action==="hide"?"hidden":"upload",attribution:"",updated_at:new Date().toISOString(),recipe_fingerprint:print};
   const rows=[PHOTO_FIELDS,...data.filter(row=>photoKey(row.recipe_name)!==key).map(row=>PHOTO_FIELDS.map(k=>row[k]||""))];
   if(body.action!=="reference")rows.push(PHOTO_FIELDS.map(k=>next[k]||""));
   const payload=JSON.stringify(rows);
   if(payload.length>925000)return fail("RECIPE_PHOTO_STORAGE_FULL",422);
   const changed=await env.DB.prepare("UPDATE po_master_snapshots SET payload=?,row_count=?,revision=revision+1,imported_at=CURRENT_TIMESTAMP WHERE dataset='po_recipe_images' AND revision=?").bind(payload,rows.length-1,current.revision).run();
   if(!changed.meta?.changes)return fail("REVISION_CONFLICT",409);
   await env.DB.prepare("INSERT INTO po_master_audit(audit_id,dataset,operation,record_key,actor_id,before_json,after_json,revision,changed_at) VALUES (?,?,?,?,?,?,?,?,?)")
    .bind(crypto.randomUUID(),"po_recipe_images","publish:"+body.action,key,session.id,before?JSON.stringify({source:before.source,fingerprint:before.recipe_fingerprint}):null,JSON.stringify({source:body.action,fingerprint:print}),current.revision+1,Math.floor(Date.now()/1000)).run();
   return reply({ok:true,revision:current.revision+1});
  }
  if(path==="overview"&&method==="GET"){
   const q=await env.DB.prepare("SELECT dataset,row_count,imported_at,revision FROM po_master_snapshots ORDER BY dataset").all();
   return reply({ok:true,masters:q.results||[],guestBands});
  }
  if(path==="audit"&&method==="GET"){
   const q=await env.DB.prepare("SELECT dataset,operation,record_key,actor_id,revision,changed_at FROM po_master_audit ORDER BY changed_at DESC LIMIT 70").all();
   return reply({ok:true,events:q.results||[]});
  }
  if(path==="grid"&&method==="GET"){
   const names=["ingredients","po_rules","po_alcohol_matrix","po_settings"],data={};
   for(const name of names)data[name]=(await snapshot(env.DB,name)).rows;
   const hybridResult=await env.DB.prepare("SELECT ingredient_id,meal,method,rate,fixed_units,bands_json,active,revision FROM po_hybrid_guides WHERE active=1").all();
   data.hybridGuides=(hybridResult.results||[]).map(g=>({...g,bands:JSON.parse(g.bands_json||"{}")}));
   const grid=buildGuestGrid(data,{meal:url.searchParams.get("meal")||"Dinner",soft:url.searchParams.get("soft")||"Regular",mixer:url.searchParams.get("mixer")||"Regular",service:url.searchParams.get("service")||"Bar",includeMissing:url.searchParams.get("includeMissing")==="1"});
   return reply({ok:true,...grid});
  }
  if(path==="hybrid"&&method==="GET"){
   const q=await env.DB.prepare("SELECT ingredient_id,meal,method,rate,fixed_units,bands_json,active,revision,updated_at FROM po_hybrid_guides ORDER BY meal,ingredient_id").all();
   return reply({ok:true,guides:(q.results||[]).map(g=>({...g,bands:JSON.parse(g.bands_json||"{}")})),methods:HYBRID_METHODS,guestBands:HYBRID_GUEST_BANDS});
  }
  if(path==="titles"&&method==="POST"){
   const body=await safeBody(request),key=body.key,title=trimmed(body.title);
   if(!SECTION_TITLES.includes(key)||!safeText(title,60)||!title)throw Error("INVALID_SECTION_TITLE");
   await env.DB.prepare("INSERT OR IGNORE INTO po_master_snapshots(dataset,payload,row_count,revision,imported_at) VALUES ('po_ui_titles',?,0,0,CURRENT_TIMESTAMP)").bind(JSON.stringify([["key","title"]])).run();
   const current=await snapshot(env.DB,"po_ui_titles"),rows=current.rows;
   const index=rows.findIndex(row=>row[0]===key);
   if(index<0)rows.push([key,title]);else rows[index]=[key,title];
   const changed=await env.DB.prepare("UPDATE po_master_snapshots SET payload=?,row_count=?,revision=revision+1,imported_at=CURRENT_TIMESTAMP WHERE dataset='po_ui_titles' AND revision=?")
    .bind(JSON.stringify(rows),rows.length-1,current.revision).run();
   if(!changed.meta?.changes)return fail("REVISION_CONFLICT",409);
   await env.DB.prepare("INSERT INTO po_master_audit(audit_id,dataset,operation,record_key,actor_id,after_json,revision,changed_at) VALUES (?,?,?,?,?,?,?,?)")
    .bind(crypto.randomUUID(),"po_ui_titles","publish:patch",key,session.id,JSON.stringify([key,title]),current.revision+1,Math.floor(Date.now()/1000)).run();
   return reply({ok:true,titles:Object.fromEntries(rows.slice(1)),revision:current.revision+1});
  }
  if(path==="hybrid"&&method==="POST"){
   const body=await safeBody(request);
   const master=await snapshot(env.DB,"ingredients"),ingredients=indexIngredients(records(master.rows));
   const rule=normalizeHybridGuide(body,ingredients),expected=Number(body.expectedRevision);
   if(!can(session,"formulas",expected===0?"add":"edit"))return fail("ROLE_FORBIDDEN",403);
   if(!Number.isSafeInteger(expected)||expected<0)return fail("INVALID_HYBRID_REVISION",422);
   const current=await env.DB.prepare("SELECT * FROM po_hybrid_guides WHERE ingredient_id=? AND meal=?").bind(rule.ingredient_id,rule.meal).first();
   if(expected!==Number(current?.revision||0))return fail("REVISION_CONFLICT",409);
   const now=Math.floor(Date.now()/1000),bands=JSON.stringify(rule.bands);
   let result;
   if(current){
    result=await env.DB.prepare("UPDATE po_hybrid_guides SET method=?,rate=?,fixed_units=?,bands_json=?,active=?,revision=revision+1,updated_by=?,updated_at=? WHERE ingredient_id=? AND meal=? AND revision=?").bind(rule.method,rule.rate,rule.fixed_units,bands,rule.active?1:0,session.id,now,rule.ingredient_id,rule.meal,expected).run();
   }else{
    result=await env.DB.prepare("INSERT INTO po_hybrid_guides (ingredient_id,meal,method,rate,fixed_units,bands_json,active,revision,updated_by,updated_at) VALUES (?,?,?,?,?,?,?,1,?,?)").bind(rule.ingredient_id,rule.meal,rule.method,rule.rate,rule.fixed_units,bands,rule.active?1:0,session.id,now).run();
   }
   if(!result.meta?.changes)return fail("REVISION_CONFLICT",409);
   await env.DB.prepare("INSERT INTO po_master_audit(audit_id,dataset,operation,record_key,actor_id,before_json,after_json,revision,changed_at) VALUES (?,?,?,?,?,?,?,?,?)").bind(crypto.randomUUID(),"po_hybrid_guides","publish:upsert",rule.ingredient_id+":"+rule.meal,session.id,JSON.stringify(current),JSON.stringify(rule),expected+1,now).run();
   return reply({ok:true,revision:expected+1,rule,message:"HYBRID_RULE_SAVED"});
  }
  if(!path.startsWith("master/"))return fail("NOT_FOUND",404);
  const dataset=path.slice(7);
  if(!ALLOWED.has(dataset))return fail("INVALID_DATASET",404);
  const current=await snapshot(env.DB,dataset);
  if(method==="GET"){
   if(dataset==="ingredients")for(const row of current.rows.slice(1))spiritPackRow(current.rows[0],row);
   let ingredientNames,ingredientSKUs,ingredientPriceDetails,productAvailability,priceSuppliers;
   if(dataset==="po_supplier_prices")priceSuppliers=priceSupplierOptions(records(await vendorRowsForProducts(env.DB)));
   if(dataset==="recipe"||dataset==="po_supplier_prices"){
    const ingredientMaster=await snapshot(env.DB,"ingredients");
    ingredientSKUs=Object.fromEntries(records(ingredientMaster.rows).filter(p=>p.sku).map(p=>[p.sku,id(p.id)]));
    ingredientNames=Object.fromEntries(Object.entries(indexIngredients(records(ingredientMaster.rows))).map(([id,item])=>[id,item.item]));
    if(dataset==="po_supplier_prices")ingredientPriceDetails=Object.fromEntries(Object.values(indexIngredients(records(ingredientMaster.rows))).map(p=>[id(p.id),{category:p.category||"",packSize:Number(p["case size"]),unit:p.unit||""}]));
   }
   if(dataset==="ingredients"&&url.searchParams.get("locations")==="1"){
    const [vendors,planning]=await Promise.all([vendorRowsForProducts(env.DB),
     env.DB.prepare("SELECT payload,revision FROM weekly_planning_state WHERE singleton=1").first()]);
    const matches=planning?JSON.parse(planning.payload).warehouseMatches||{}:{};
    productAvailability=buildProductAvailability(current.rows,vendors,matches,planning?.revision||0);
   }
   return reply({ok:true,dataset,headers:masterHeaders(dataset,current.rows[0]||[]),ingredientNames,ingredientSKUs,ingredientPriceDetails,productAvailability,priceSuppliers,beerKegs:dataset==="ingredients"?beerKegProducts(current.rows):undefined,ingredientLabels:dataset==="recipe"?current.rows[1]:undefined,rows:current.rows.slice(dataset==="recipe"?2:1),rowStart:dataset==="recipe"?2:1,revision:current.revision,importedAt:current.importedAt});}
  if(method!=="PATCH"&&method!=="POST")return fail("METHOD_NOT_ALLOWED",405);
  const body=await safeBody(request);
  if(!Number.isSafeInteger(body.expectedRevision)||body.expectedRevision!==current.revision)return fail("REVISION_CONFLICT",409);
  const action=method==="PATCH"?"patch":body.operation;
  if(action==="price-import"){
   if(dataset!=="po_supplier_prices")return fail("INVALID_DATASET",422);
   if(!Array.isArray(body.rows)||!body.rows.length||body.rows.length>200)return fail("INVALID_PRICE_IMPORT",422);
   const ingredients=indexIngredients(records((await snapshot(env.DB,"ingredients")).rows));
   const {rows,changes}=applyPriceImport(current.rows,body.rows,ingredients);
   const options=priceSupplierOptions(records(await vendorRowsForProducts(env.DB)));
   if(body.rows.some(row=>!options.some(o=>o.value===row.source)))throw Error("INVALID_SUPPLIER_PRICE");
   for(const change of changes)attachPriceVendor(rows,change.after,options);
   if(changes.some(change=>!can(session,"prices",change.before?"edit":"add")))return fail("ROLE_FORBIDDEN",403);
   if(!changes.length)return reply({ok:true,revision:current.revision,updated:0});
   const revision=current.revision+1,stamp=Math.floor(Date.now()/1000);
   const [updated]=await env.DB.batch([
    env.DB.prepare("UPDATE po_master_snapshots SET payload=?,row_count=?,revision=revision+1,imported_at=CURRENT_TIMESTAMP WHERE dataset='po_supplier_prices' AND revision=?")
     .bind(JSON.stringify(rows),rows.length-1,current.revision),
    env.DB.prepare("INSERT INTO po_master_audit(audit_id,dataset,operation,record_key,actor_id,before_json,after_json,revision,changed_at) SELECT ?,?,?,?,?,?,?,?,? WHERE changes()=1")
     .bind(crypto.randomUUID(),dataset,"publish:price-import","price-import",session.id,
      JSON.stringify(changes.map(c=>c.before)),JSON.stringify(changes.map(c=>c.after)),revision,stamp)
   ]);
   if(!updated.meta?.changes)return fail("REVISION_CONFLICT",409);
   return reply({ok:true,revision,updated:changes.length});
  }
  const allowed=op=>can(session,feature,({add:"add",patch:"edit",delete:"delete"})[op]||"edit");
  if(action!=="batch"&&!allowed(action))return fail("ROLE_FORBIDDEN",403);
  if(body.matchingCreate!==undefined){
   if(dataset!=="ingredients"||action!=="add")return fail("INVALID_MATCHING_PRODUCT",422);
   try{body.values=matchingProductValues(current.rows,body.matchingCreate);}catch(e){return fail(e.message,422);}
  }
  if(body.beerKeg!==undefined){
   if(dataset!=="ingredients"||action!=="add"||!BEER_KEGS.some(b=>b.name===body.beerKeg))return fail("INVALID_BEER_KEG",422);
   const match=beerKegProducts(current.rows).find(b=>b.name===body.beerKeg);
   if(match.status!=="Unlinked")return fail("BEER_KEG_ALREADY_EXISTS_OR_REQUIRES_REVIEW",409);
   if(body.values?.item!==body.beerKeg||body.values?.category!=="Beer Keg"||String(body.values?.unit).toLowerCase()!=="keg"||Number(body.values?.unit_price)<=0||body.values?.price_basis!=="Single")return fail("CHECK_BEER_KEG_COST_AND_UNIT",422);
  }
  const locations=action==="add"?body.values:body.changes;
  if(dataset==="ingredients"&&locations&&Object.hasOwn(locations,PRODUCT_LOCATION_FIELD))
   locations[PRODUCT_LOCATION_FIELD]=checkProductLocations(locations[PRODUCT_LOCATION_FIELD],await vendorRowsForProducts(env.DB));
  let changed;
  if(action==="batch"){
   if(!["po_rules","po_alcohol_matrix","ingredients","contacts"].includes(dataset)||!Array.isArray(body.operations)||!body.operations.length||body.operations.length>50)throw Error("INVALID_BATCH");
   if(!body.operations.every(op=>allowed(op?.operation)))return fail("ROLE_FORBIDDEN",403);
   if(dataset==="contacts"&&body.operations.some(op=>op.operation!=="patch"||!Number.isSafeInteger(op.index)||Object.keys(op.changes||{}).some(k=>!["name","phone","whatsapp","email","communication_mode","team_role","team_status"].includes(k))))throw Error("INVALID_BATCH");
   if(dataset==="ingredients"&&body.operations.some(op=>op.operation!=="patch"||!Number.isSafeInteger(op.index)||Object.keys(op.changes||{}).some(k=>!["item","category","unit","case size","Source",PRODUCT_LOCATION_FIELD,UNIT_INVENTORY_FIELD].includes(k))))throw Error("INVALID_BATCH");
   if(dataset==="ingredients"&&body.operations.some(op=>Object.hasOwn(op.changes||{},PRODUCT_LOCATION_FIELD))){
    const vendors=await vendorRowsForProducts(env.DB);
    for(const op of body.operations)if(Object.hasOwn(op.changes,PRODUCT_LOCATION_FIELD)){
     op.changes[PRODUCT_LOCATION_FIELD]=checkProductLocations(op.changes[PRODUCT_LOCATION_FIELD],vendors);
    }
   }
   let rows=current.rows;
   const ingredients=dataset==="po_alcohol_matrix"?indexIngredients(records((await snapshot(env.DB,"ingredients")).rows)):null;
   for(const op of body.operations){
    if(!["add","patch"].includes(op?.operation))throw Error("INVALID_BATCH");
    if(ingredients&&op.operation==="add"&&trimmed(op.values?.ingredient_id)){
     const product=ingredients[id(op.values.ingredient_id)];
     if(!product||((/prosecco|sparkling|champagne/i.test(product.category)?"sparkling wine / champagne":trimmed(product.category).toLowerCase())!==trimmed(op.values.category).toLowerCase()))throw Error("INVALID_ALCOHOL_GUIDE");
    }
    rows=applyMasterPatch(dataset,rows,op.operation,op).rows;
   }
   changed={rows,recordKey:"batch",before:null,after:{count:body.operations.length}};
  }else changed=applyMasterPatch(dataset,current.rows,action,body);
  if(dataset==="po_supplier_prices"&&changed.after&&action!=="batch"){
   const options=priceSupplierOptions(records(await vendorRowsForProducts(env.DB)));attachPriceVendor(changed.rows,changed.after,options);
  }
  const serialized=JSON.stringify(changed.rows);
  const updated=await env.DB.prepare("UPDATE po_master_snapshots SET payload=?,row_count=?,revision=revision+1,imported_at=CURRENT_TIMESTAMP WHERE dataset=? AND revision=?").bind(serialized,changed.rows.length-(dataset==="recipe"?2:1),dataset,current.revision).run();
  if(!updated.meta?.changes)return fail("REVISION_CONFLICT",409);
  await env.DB.prepare("INSERT INTO po_master_audit(audit_id,dataset,operation,record_key,actor_id,before_json,after_json,revision,changed_at) VALUES (?,?,?,?,?,?,?,?,?)").bind(crypto.randomUUID(),dataset,"publish:"+action,changed.recordKey,session.id,JSON.stringify(changed.before),JSON.stringify(changed.after),current.revision+1,Math.floor(Date.now()/1000)).run();
  return reply({ok:true,dataset,revision:current.revision+1,rowCount:changed.rows.length-(dataset==="recipe"?2:1),message:"LIVE_MASTER_UPDATED",...(dataset==="ingredients"&&action==="add"?{createdProduct:{id:id(changed.after[changed.rows[0].indexOf("id")]),sku:id(changed.after[changed.rows[0].indexOf("sku")])}}:{})});
 }catch(e){
  const code=e?.message||"ADMIN_REQUEST_FAILED";
  if(code==="MASTER_NOT_IMPORTED")return fail(code,503);
  if(["INVALID_PRODUCT_LOCATIONS","DUPLICATE_WAREHOUSE_PRODUCT","INVALID_UNIT_INVENTORY"].includes(code))return fail(code,422);
  if(["INVALID_PRICE_IMPORT","DUPLICATE_MASTER_PRICE"].includes(code))return fail(code,422);
  if(["INVALID_HYBRID_RULE","INVALID_HYBRID_INGREDIENT","INVALID_HYBRID_METHOD","INVALID_HYBRID_RATE","INVALID_HYBRID_BANDS","INCOMPLETE_HYBRID_BANDS","INVALID_HYBRID_REVISION"].includes(code))return fail(code,422);
  if(["INVALID_SECTION_TITLE","INVALID_BATCH","INVALID_INGREDIENT_CATEGORY","INGREDIENT_CATEGORY_IDS_FULL","DUPLICATE_ALCOHOL_GUIDE_CODE","INVALID_DATASET","INVALID_ROW_INDEX","INVALID_RULE","INVALID_RULE_FORMULA","INVALID_RULE_PACKAGE","INVALID_RULE_INGREDIENT","INVALID_INGREDIENT_MEASURES","INVALID_INGREDIENT_SOURCE_OR_PRICE","INVALID_ALCOHOL_GUIDE","INVALID_GUIDE_QUANTITY","INVALID_SETTING","INVALID_SETTING_VALUE","INVALID_SUPPLIER_PRICE","INVALID_RECIPE_COLUMN","INVALID_RECIPE_TEXT","INVALID_RECIPE_MEASURE","INVALID_EDIT","INVALID_EDIT_COUNT","INVALID_CELL_TEXT","FIELD_NOT_EDITABLE","FIELD_NOT_FOUND","INVALID_ROW_INDEX","MASTER_TOO_LARGE","ADD_NOT_SUPPORTED","DELETE_NOT_SUPPORTED","DUPLICATE_RULE_ID","DUPLICATE_RECIPE_NAME","DUPLICATE_INGREDIENT_ID","INVALID_DIRECTORY_RECORD","DUPLICATE_DIRECTORY_ID","INVALID_TEAM_ROLE","INVALID_TEAM_STATUS","INVALID_EMAIL_RECIPIENTS","INVALID_SUPPLIER_ROUTING","INVALID_RECIPE","MASTER_CAPACITY","INVALID_MEAL","INVALID_PACK_OPTION","BODY_TOO_LARGE","JSON_REQUIRED"].includes(code))return fail(code,422);
  console.error("admin_studio_error",String(e?.name||"Error"));
  return fail("ADMIN_REQUEST_FAILED",500);
 }
}

