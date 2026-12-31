import {warehouseSource} from "./warehouse-items.mjs";
import {mergeHybridMealDetails} from "./hybrid-engine.mjs";
import {tableDrinkSessions} from "./public/drinks-package-master.mjs";
import {preparePremiumMixerProcurement} from "./po-premium-mixer.mjs";
import {partitionAlcoholRequirements} from "./drinks-alcohol-service-policy.mjs";
// Ragasaan purchasing engine — port of po_logic.py, po_v2_logic.py,
// po_v3_logic.py and po_v34_features.py. No hardcoded ingredient quantities.
// Input datasets retain the GitHub matrix headings.
export const MEALS=["Breakfast","Lunch","Dinner"];
const SERVICE_SESSIONS=["Breakfast","Lunch","Reception","Dinner"];
export const alcoholSession=service=>/^reception(?: only)?$/i.test(String(service||"").trim())?"Reception":"Dinner";
const isBeer=category=>/^beers?$/i.test(String(category||"").trim());
export const isSparkling=category=>/prosecco|sparkling|champagne/i.test(String(category||""));
export const resolveHalls=(halls={})=>Object.fromEntries(SERVICE_SESSIONS.map(session=>[session,halls[session]||halls.Default||""]));
const hallKey=hall=>String(hall||"").trim().replace(/\s+/g," ").toLowerCase();
export function roundedHallOrders(parts,halls,extra,defaultHall,factor){
 const grouped=new Map();
 const add=(hall,amount)=>{
  if(!(amount>0))return;
  const key=hallKey(hall),previous=grouped.get(key)||{hall:hall||"Main hall",raw:0};
  previous.raw+=amount;grouped.set(key,previous);
 };
 for(const [session,amount] of Object.entries(parts||{}))add(halls[session],amount);
 add(defaultHall,extra);
 return [...grouped.values()].map(({hall,raw})=>({hall,quantity:ceil(raw/factor)}));
}
export function allocateFinalHallQuantity(allocations,quantity){
 const total=allocations.reduce((sum,row)=>sum+row.quantity,0);
 if(!total||!quantity)return [];
 if(total===quantity)return allocations;
 // Preserve the saved order total after an override. Give remaining whole packs
 // to the largest fractional shares, using session order for equal shares.
 const ordered=allocations.map((row,index)=>{
  const target=quantity*row.quantity/total;
  return {hall:row.hall,quantity:Math.floor(target),remainder:target%1,index};
 });
 const outstanding=quantity-ordered.reduce((sum,row)=>sum+row.quantity,0);
 for(const row of [...ordered].sort((a,b)=>b.remainder-a.remainder||a.index-b.index).slice(0,outstanding))row.quantity++;
 return ordered.filter(row=>row.quantity>0).map(({hall,quantity})=>({hall,quantity}));
}
const sumParts=(left,right)=>Object.fromEntries([...new Set([...Object.keys(left),...Object.keys(right)])].map(iid=>[iid,(left[iid]||0)+(right[iid]||0)]));
const n=(v,d=0)=>{const t=Number(String(v??"").replaceAll(",",""));return Number.isFinite(t)?t:d;};
const id=v=>{const s=String(v??"").trim();return /^\d+(?:\.0+)?$/.test(s)?String(parseInt(s,10)):s;};
const round=(v,d=5)=>Number(Number(v).toFixed(d));
// Remove floating-point noise only at the scale of the value. Positive demand never becomes zero.
const ceil=v=>{const whole=Math.round(v);return whole>0&&Math.abs(v-whole)<=Number.EPSILON*Math.max(1,Math.abs(v))*2?whole:Math.ceil(v);};
export const DEFAULT_GUESTS_PER_TABLE=10;
export const guestsPerTable=raw=>Number.isSafeInteger(Number(raw))&&Number(raw)>0&&Number(raw)<=1000?Number(raw):DEFAULT_GUESTS_PER_TABLE;
export function effectiveMealRules(rules){
 // Older D1 imports divide by the case factor for breakfast and dinner as if the
 // original guest ratios were bottles. Restore their case basis without changing custom rules.
 const legacy={Breakfast:"GST/100/PACK",Dinner:"GST/120/PACK"};
 return rules.map(r=>r.group==="Mixers"&&String(r.quantity_basis).toLowerCase()==="purchase"&&
  (r.package==="Regular"&&/^[1-4]$/.test(String(r.ingredient_id))||r.package==="Glass"&&/^2[1-4]$/.test(String(r.ingredient_id)))
  ?{...r,formula:r.package==="Regular"?"GST/15/PACK":"GST/5/PACK"}:r.ingredient_id==="TABLE_JUICE"&&String(r.quantity_basis).toLowerCase()==="purchase"&&legacy[r.meal]&&String(r.formula).replace(/\s/g,"").toUpperCase().replace(/UNS/g,"PACK")===legacy[r.meal]
  ?{...r,formula:legacy[r.meal].replace("/PACK","")}:r);
}
const PACK_GARNISH=[["160",2],["152",4]]; // Strawberry boxes and fresh lemon pieces per 100 guests.
function packageGarnish(input,masters){
 const active=input.mealPackages?MEALS.filter(meal=>input.mealPackages[meal]==="Full"||meal==="Dinner"&&input.alcoholPackage===true):
  input.alcoholPackage===true||(input.softPackage&&input.softPackage!=="None")?MEALS:[];
 if(!active.length)return [];
 const meal=active.reduce((big,current)=>input.guests[current]>=input.guests[big]?current:big);
 const count=input.guests[meal];
 return count?PACK_GARNISH.filter(([iid])=>masters[iid]).map(([iid,rate])=>({
  id:iid,meal,ingredient:masters[iid].item,group:"Package garnish",baseUnits:count*rate/100
 })):[];
}
export function records(matrix){if(!Array.isArray(matrix)||matrix.length===0)return [];const headers=matrix[0].map(x=>String(x??"").trim());return matrix.slice(1).filter(row=>Array.isArray(row)&&row.some(x=>x!==null&&x!==undefined&&String(x).trim()!=="")).map(row=>Object.fromEntries(headers.map((k,i)=>[k,row[i]??""])));}
// Spirits are bought by the bottle. Volume and recipe yield are independent of pack size.
export function singleBottleSpirit(m){
 if(!m||m.customUnit)return false;
 const category=String(m.category||"").trim().toLowerCase();
 return !/non[ -]?alcohol|alcohol[ -]?free|zero alcohol|mixer|syrup|glassware/.test(category)&&
  /^(?:whisk(?:ey|y|ies)|bourbon|vodka|gin|rum|cognac|brandy|tequila|mezcal|spirit|liqueur|aperitif|appretif|schnapps|sambuca|armagnac|calvados)s?\b/.test(category);
}
export function spiritPackRow(header,row){
 const pack=header.indexOf("case size");
 if(pack>=0&&singleBottleSpirit({category:row[header.indexOf("category")]}))row[pack]=1;
 return row;
}
// Keep the quoted case separate from the order unit. A legacy spirit may
// have a six-bottle tariff even though it must always be ordered by bottle.
const quotedPack=Symbol("quoted pack");
function pricePerOrderUnit(master,override,factor){
 const rate=override||master;
 const amount=n(override?rate.net_price:rate.unit_price);
 if(String(rate.price_basis||"Pack").trim().toLowerCase()==="single")return amount*factor;
 if(singleBottleSpirit(master)){
  const count=n(master[quotedPack]??master["case size"]??master["Case Size"]);
  // Old imports sometimes put ml in the pack field. Do not value a case
  // as one bottle, or divide a tariff by the volume. Flag it as unpriced.
  if(!Number.isSafeInteger(count)||count<1||count>=100||
    (count>1&&count===n(master["Bottle Size"])))return 0;
  return amount*factor/count;
 }
 if(!override)return amount/packFactor(master)*factor;
 return amount*(override.Source==="Champers"?factor/packFactor(master,"Supplier"):1);
}
export function indexIngredients(rows){return Object.fromEntries(rows.filter(r=>id(r.id)&&r.item).map(r=>[id(r.id),singleBottleSpirit(r)?{...r,[quotedPack]:r[quotedPack]??r["case size"]??r["Case Size"]??0,"case size":1}:r]));}
export function recipeMatrix(rows,ingredients){if(!rows||rows.length<3)return {recipes:[],issues:[]};const ids=rows[0].map(id),names=rows[1],issues=[];let category="Uncategorised";const recipes=[];const v3=String(rows[0][0]??"").toLowerCase()==="category",offset=v3?2:1;for(const [ri,row] of rows.slice(2).entries()){if(!Array.isArray(row))continue;const name=String(row[v3?1:0]??"").trim();if(!name)continue;if(v3)category=String(row[0]||"Uncategorised");const ingredientsInRecipe=[];for(let j=offset;j<row.length;j++){const q=n(row[j]);if(!q)continue;const iid=ids[j];const master=ingredients[iid];if(!master){issues.push(name+": unmatched ingredient "+iid);continue;}ingredientsInRecipe.push({id:iid,name:String(master.item||names[j]),qty:q,category:String(master.category||""),unit:String(master.unit||"")});}if(!ingredientsInRecipe.length){if(!v3)category=name;continue;}recipes.push({name,category,ingredients:ingredientsInRecipe,row:ri+3});}return {recipes,issues};}
export function categoryLabel(master){const c=String(master.category||"").toLowerCase();if(c==="water")return "Water";if(c.includes("juice"))return "Juices";if(c.includes("soft"))return "Soft Beverages";if(c.includes("mixer"))return "Mixers";if(c.includes("mixer"))return "Mixers";if(c.includes("wine")||c.includes("champagne")||c.includes("prosecco"))return "Wines";if(c.includes("beer"))return "Beer";if(["whisky","vodka","rum","gin","cognac","tequila","brandy"].some(x=>c.includes(x)))return "Spirits";if(c.includes("liqueur")||c.includes("appretif"))return "Liqueur";if(c.includes("puree")||c.includes("syrup"))return "Puree & Syrups";return "Others";}
// UI ordering is independent of the legacy purchase-order calculation/category rules.
// Match the master category, even if a row is rerouted to Warehouse.
export const isSoftPackageProduct=master=>String(master?.category||"").trim().toLowerCase()!=="cocktail juices"&&["Water","Juices","Soft Beverages","Mixers"].includes(categoryLabel({category:String(master?.category||"").trim()}));
// Consistent with the ingredient master and alcohol guide. A water/soft-drink
// category must never be treated as alcohol merely because it says sparkling.
export function isAlcoholProduct(master,matrix=[]){
 const category=String(master?.category||"").trim().toLowerCase();
 const normalized=categoryLabel({category});
 if(!category||/^(?:zero|non[- ]?alcoholic|alcohol[- ]?free|0(?:\.0)?%)/.test(category)||isSoftPackageProduct(master)||["Water","Juices","Soft Beverages","Mixers","Puree & Syrups"].includes(normalized)||/\b(water|juice|puree|syrup|garnish|glassware)\b/.test(category))return false;
 return matrix.some(row=>String(row.category||"").trim().toLowerCase()===category)||["Wines","Beer","Spirits","Liqueur"].includes(normalized)||/prosecco|champagne|sparkling.*wine|^spirits?$|^shots?$|^tequila$|^liqueurs?$|^aperitifs?$|^alcohol(?:ic beverages?)?$|^whiskey$|^bourbon$|^ciders?$|^bitters$/.test(category);
}
const softPackageGroup=group=>/^(?:water|small bottled water|juices|juice mixers|soft drinks|mixers)$/i.test(String(group||"").trim());
function packageAllows(input,meal,group,master){
 // Breakfast never auto-orders cola or lemonade. This excludes package
 // rules and meal overrides from Formula Studio, not manual/recipe items.
 if(meal==="Breakfast"&&/coke|coca[\s-]*cola|\blemonade\b/i.test(String(master?.item||"")))return false;
 const label=String(group||"").trim().toLowerCase();
 const category=categoryLabel(master||{});
 const mixer=label.includes("mixer")||category==="Mixers";
 const configured=input.packagePolicy?.scopes?.find(x=>x.sessions?.includes(meal))?.mixersRequired;
 if(mixer&&configured===false)return false;
 if(!input.mealPackages)return input.softPackage!=="None"||!(softPackageGroup(group)||isSoftPackageProduct(master));
 if(!softPackageGroup(label)&&!isSoftPackageProduct(master))return true;
 const mode=input.mealPackages[meal]||"Full";
 if(mode==="None")return false;
 if(mixer)return mode==="Full"&&(configured===true||meal==="Dinner");
 if(mode==="Full")return true;
 return /^water$|^small bottled water$|^juices$/.test(label)||["Water","Juices"].includes(category);
}
function withBreakfastSoftRules(rules){
 // The existing master has regular soft drinks for Lunch and Dinner only.
 // Reuse the existing Lunch rates until Breakfast-specific rules are configured.
 if(rules.some(rule=>rule.meal==="Breakfast"&&/^soft drinks$/i.test(rule.group)))return rules;
 return [...rules,...rules.filter(rule=>rule.meal==="Lunch"&&/^soft drinks$/i.test(rule.group))
  .map(rule=>({...rule,meal:"Breakfast",rule_id:"breakfast-rate-"+rule.rule_id}))];
}
// Keep rule expressions server-side. The picker stores product and rule IDs only.
const beverageCategory=m=>categoryLabel(m)==="Soft Beverages"?"Soft Drinks":categoryLabel(m);
const ruleCategory=(rule,m)=>/^juice mixers$/i.test(rule.group)?"Juice Mixers":beverageCategory(m);
export function beverageCatalogue(data){
 const masters=indexIngredients(records(data.ingredients));
 const settings=Object.fromEntries(records(data.po_settings).map(r=>[r.Setting,r.Value]));
 const products=Object.entries(masters).filter(([,m])=>isSoftPackageProduct(m))
  .map(([iid,m])=>({ref:"product:"+iid,label:String(m.item),category:beverageCategory(m)}));
 const rules=withBreakfastSoftRules(effectiveMealRules(records(data.po_rules)));
 const guides={};
 for(const session of SERVICE_SESSIONS){
  guides[session]=[];
  for(const rule of rules){
   if(rule.rule_id==="small-water"||/^(false|0|no|off)$/i.test(rule.enabled))continue;
   const iid=id(rule.ingredient_id==="TABLE_JUICE"?settings[rule.meal+"_Juice_ID"]:rule.ingredient_id);
   const m=masters[iid];if(!m||!isSoftPackageProduct(m))continue;
   const category=ruleCategory(rule,m);
   const meal=MEALS.includes(session)?session:"Dinner";
   const fallback=["Mixers","Juice Mixers"].includes(category)&&!rules.some(r=>r.meal===meal&&r.group===rule.group&&!/^(false|0|no|off)$/i.test(r.enabled));
   if(rule.meal!==(fallback?"Dinner":meal))continue;
   const defaultOn=session!=="Reception"&&!fallback&&["","Any","Regular"].includes(String(rule.package||"Any"))&&
    packageAllows({softPackage:"Regular"},session,rule.group,m);
   guides[session].push({key:String(rule.rule_id),category,ref:"product:"+iid,label:String(m.item),defaultOn});
  }
  // Bar juice is an additional, explicitly requested service. The existing
  // fruit-juice guide uses one case per 200 guests, independently of table juice.
  for(const product of products.filter(p=>p.category==="Juices")){
   const iid=product.ref.slice(8);
   guides[session].push({key:"bar-juice:"+iid,category:"Bar Juices",ref:product.ref,label:product.label,defaultOn:false});
  }
 }
 return {products,guides};
}
// Read-only package inclusion projection using the same enabled master rules and filters as PO.
export function softPackageInclusions(data){
 const masters=indexIngredients(records(data.ingredients)),settings=Object.fromEntries(records(data.po_settings).map(r=>[r.Setting,r.Value]));
 const rules=withBreakfastSoftRules(effectiveMealRules(records(data.po_rules))),result={};
 for(const [packageId,mode] of [["silver-soft","Full"],["standard-soft","Full"],["table-only","TableOnly"],["standard-soft-mixers","Full"],["soft-drinks-mixers","Full"]]){
  result[packageId]={};
  for(const meal of MEALS){
   result[packageId][meal]={};
   for(const mixersRequired of [false,true]){
    const groups=new Map(),input={mealPackages:{[meal]:mode},packagePolicy:{scopes:[{sessions:[meal],mixersRequired}]}};
    for(const rule of rules){
     if(rule.meal!==meal||rule.rule_id==="small-water"||["false","0","no","off"].includes(String(rule.enabled??"TRUE").toLowerCase()))continue;
     const iid=rule.ingredient_id==="TABLE_JUICE"?settings[meal+"_Juice_ID"]:rule.ingredient_id,m=masters[id(iid)];
     if(!m||!isSoftPackageProduct(m)||!packageAllows(input,meal,rule.group,m))continue;
     const group=String(rule.group||categoryLabel(m));
     if(!groups.has(group))groups.set(group,new Set());groups.get(group).add(String(m.item)+(rule.ingredient_id==="TABLE_JUICE"?" (default; confirm in PO)":""));
    }
    result[packageId][meal][String(mixersRequired)]=[...groups].map(([name,items])=>({name,value:[...items].join(", ")}));
   }
  }
 }
 return result;
}
export const DISPLAY_CATEGORIES=Object.freeze([
 "Water","Juices","Soft Drinks","Mixers","Sparkling Wine / Champagne",
 "Beer","Wines","Spirits","Tequila","Liqueur","Puree & Syrups","Garnish",
 "Glassware","Unit List","Others"
]);
export function displayCategory(master,source){
 const c=String(master.category||"").trim().toLowerCase();
 if(c==="glasses"||c.includes("glassware"))return "Glassware";
 if(c.includes("garnish"))return "Garnish";
 if(/^(cocktail seasonings|coffee|tea|cream|unit list)$/.test(c))return "Unit List";
 if(c==="water")return "Water";
 if(c.includes("mixer"))return "Mixers";
 if(c.includes("juice"))return "Juices";
 if(c.includes("soft"))return "Soft Drinks";
 if(c==="prosecco"||c.includes("sparkling")||c.includes("champagne"))return "Sparkling Wine / Champagne";
 if(c.includes("wine"))return "Wines";
 if(c.includes("beer"))return "Beer";
 if(c.includes("tequila"))return "Tequila";
 if(/liqueur|appretif|aperitif/.test(c))return "Liqueur";
 if(/whisky|whiskey|vodka|rum|gin|cognac|brandy|bourbon|spirits/.test(c))return "Spirits";
 if(/pur[eé]e|syrup/.test(c))return "Puree & Syrups";
 if(c==="others")return "Others";
 return String(source||master.Source||"").trim().toLowerCase()==="unit"?"Unit List":"Others";
}
export function displayCategoryRank(category){
 const index=DISPLAY_CATEGORIES.indexOf(category);
 return index<0?DISPLAY_CATEGORIES.length:index;
}
export function sourceOf(master,override){return displayCategory(master)==="Garnish"?"Unit":String(override||master.Source||"Supplier").trim();}
// Warehouse drinks use stock case sizes just like suppliers. Wine and spirits
// stay in bottles, and non-drink stock keeps its existing picking units.
const WAREHOUSE_CASE_CATEGORIES=new Set(["Water","Juices","Soft Drinks","Mixers","Beer"]);
const warehouseCase=master=>WAREHOUSE_CASE_CATEGORIES.has(displayCategory(master,"Unit"));
export function packFactor(master,source){
 if(singleBottleSpirit(master))return 1;
 const pack=n(master["case size"]??master["Case Size"]);
 if(warehouseSource(sourceOf(master,source))&&!warehouseCase(master)&&String(master.category||"").trim().toLowerCase()!=="glasses")return 1;
 return pack>0?pack:0;
}
export function purchaseUnit(master,source){
 if(master.customUnit)return master.customUnit;
 if(singleBottleSpirit(master))return "Bottle";
 const isUnit=warehouseSource(sourceOf(master,source));
 const pack=packFactor(master,source);
 if(String(master.category||"").trim().toLowerCase()==="glasses"){
  if(pack>1)return isUnit?String(master.unit||"Pack").trim().replace(/^./,x=>x.toUpperCase()):"Case";
  return "Unit";
 }
 if(pack>1)return "Case";
 const unit=String(master.unit||"").toLowerCase();
 return ["ml","millilitre","milliliter","l","litre","liter"].includes(unit)?"Bottle":"Unit";
}
// Route a saved demand into warehouse and supplier packs without altering its quantity.
export function routingPacks(master){
 return Object.fromEntries(["Unit","Supplier","Majestics"].map(source=>[source,{factor:packFactor(master,source),unit:purchaseUnit(master,source)}]));
}
function routeOrder(order,masters,prices,routes,issues){
 const partsById=new Map();
 const priceByKey=new Map(prices.map(p=>[String(p.Source).toLowerCase()+"|"+id(p.ingredient_id),p]));
 const routed=order.flatMap(row=>{
  const route=routes?.[row.id];if(!route)return [row];
  const master=masters[row.id];
  if(displayCategory(master)==="Garnish"){
   issues.push(row.ingredient+" is warehouse-only.");return [row];
  }
  const packs=routingPacks(master),unit=packs.Unit,direct=packs[route.directSource];
  const total=row.quantity*row.packFactor,unitBase=route.warehouseQty*unit.factor,remaining=total-unitBase;
  const halls=row.orderHallQuantities||[];
  if(!direct||![total,unit.factor,direct.factor].every(Number.isSafeInteger)||unit.factor<1||direct.factor<1||
   !Number.isSafeInteger(unitBase)||unitBase>total||remaining%direct.factor){
   issues.push(row.ingredient+" does not divide into whole packs for the selected destinations. Adjust the warehouse quantity.");return [row];
  }
  const parts=[];
  // Stock loading can be divided across halls without changing the saved hall totals.
  // When pack sizes differ by destination, keep multi-hall dispatch within compatible whole packs.
  let used=0;
  const hallParts={Unit:[],[route.directSource]:[]};
  for(const h of halls){
   const hallBase=h.quantity*row.packFactor;
   let assigned;
   if(!remaining)assigned=hallBase;
   else if(!unitBase)assigned=0;
   else if(halls.length===1)assigned=unitBase;
   else if(unit.factor===direct.factor)assigned=Math.min(unitBase-used,hallBase);
   else{
    issues.push(row.ingredient+" has different pack sizes across destinations and multiple halls. Allocate in Build PO or use one destination.");return [row];
   }
   if(assigned%unit.factor||(hallBase-assigned)%direct.factor){
    issues.push(row.ingredient+" cannot be packed into whole destination packs for "+(h.hall||"the hall")+".");return [row];
   }
   if(assigned)hallParts.Unit.push({hall:h.hall,quantity:assigned/unit.factor});
   if(hallBase-assigned)hallParts[route.directSource].push({hall:h.hall,quantity:(hallBase-assigned)/direct.factor});
   used+=assigned;
  }
  for(const [source,amount] of [["Unit",unitBase],[route.directSource,remaining]]){
   if(!amount)continue;
   const {factor,unit}=packs[source],quantity=amount/factor;
   const override=priceByKey.get(source.toLowerCase()+"|"+row.id)||priceByKey.get("champers|"+row.id);
   const price=pricePerOrderUnit(master,override,factor);
   const {hallQuantities,hallRounding,orderHallQuantities,...saved}=row;
   parts.push({...saved,source,unit,quantity,packFactor:factor,computed:quantity,rawDemand:amount,net:round(quantity*price,2),priceMissing:!(price>0),
    ...(hallParts[source].length?{orderHallQuantities:hallParts[source]}:{})});
  }
  partsById.set(row.id,parts);
  return parts;
 }).sort((a,b)=>a.source.localeCompare(b.source)||a.ingredient.localeCompare(b.ingredient));
 return {routed,partsById};
}
function tokens(expr){const matches=String(expr).replace(/\bUNS\b/gi,"PACK").match(/\s*(?:\d*\.\d+|\d+\.?\d*|[A-Za-z_][\w]*|[()+*\/,-])\s*/g);if(!matches||matches.join("").replace(/\s/g,"")!==String(expr).replace(/\bUNS\b/gi,"PACK").replace(/\s/g,""))throw Error("Invalid formula characters");return matches.map(x=>x.trim());}
export function evaluateFormula(formula,vars){const t=tokens(formula),ops={"+":1,"-":1,"*":2,"/":2};let p=0;const value=()=>{const x=t[p++];if(x==="+"||x==="-")return (x==="-"?-1:1)*value();if(x==="("){const v=expr(0);if(t[p++]!==")")throw Error("Unbalanced formula");return v;}if(x===undefined)throw Error("Incomplete formula");if(/^\d/.test(x))return Number(x);if(Object.hasOwn(vars,x))return n(vars[x]);if(["max","min","ceil","round"].includes(x)){if(t[p++]!=="(")throw Error("Function missing parenthesis");const args=[];if(t[p]!==")"){do{args.push(expr(0));if(t[p]!==",")break;p++;}while(true);}if(t[p++]!==")")throw Error("Function not closed");if(x==="max")return Math.max(...args);if(x==="min")return Math.min(...args);if(x==="ceil"){if(args.length!==1)throw Error("ceil needs one argument");return Math.ceil(args[0]);}if(x==="round"){if(args.length<1||args.length>2)throw Error("round arguments");const d=args.length===2?args[1]:0;const f=10**d;return Math.round(args[0]*f)/f;}}throw Error("Unknown formula variable "+x);};const expr=min=>{let left=value();while(p<t.length&&ops[t[p]]>=min&&ops[t[p]]!==undefined){const op=t[p++],right=expr(ops[op]+1);left=op==="+"?left+right:op==="-"?left-right:op==="*"?left*right:left/right;}return left;};const result=expr(0);if(p!==t.length||!Number.isFinite(result))throw Error("Invalid/nonfinite formula result");return Math.max(0,result);}
export function mealDemand(input,masters){const rules=input.rules||[],guests=input.guests||{},tables=input.tables||{},details=[],issues=[];const small=!!input.smallWater;for(const rule of rules){let meal=String(rule.meal||"");if(!MEALS.includes(meal))continue;const rid=String(rule.rule_id||"");if(["false","0","no","off"].includes(String(rule.enabled??"TRUE").toLowerCase()))continue;if(rid!=="small-water"&&n(guests[meal])<=0)continue;const packChoice=String(rule.package||"Any");if(packChoice!=="Any"&&packChoice!==""){const group=String(rule.group||"").toLowerCase();if(packChoice!==(group.includes("soft")?input.softPackage:input.mixerPackage))continue;}let bGuests=n(guests.Breakfast),lGuests=n(guests.Lunch);if(rid==="small-water"){
 if(!small)continue;
 if(input.mealPackages){if(input.mealPackages.Breakfast==="None")bGuests=0;if(input.mealPackages.Lunch==="None")lGuests=0;}
 meal=bGuests>=lGuests?"Breakfast":"Lunch";if(Math.max(bGuests,lGuests)<=0)continue;
 }let iid=id(rule.ingredient_id);if(iid==="TABLE_JUICE")iid=id(input.juiceIds?.[meal]);const m=masters[iid];if(!input.explicitBeverage&&!packageAllows(input,meal,rule.group,m))continue;if(!m){issues.push(rid+": ingredient missing "+iid);continue;}const pack=packFactor(m);if(pack<=0){issues.push(String(m.item)+": case size must be positive");continue;}const vars={GST:n(guests[meal]),TBL:n(tables[meal]),PACK:pack,BOTTLE:n(m["Bottle Size"]),YIELD:n(m.Yield),B_GST:bGuests,L_GST:lGuests};let q;try{q=evaluateFormula(rule.formula,vars);}catch(e){issues.push(rid+": "+e.message);continue;}const basis=String(rule.quantity_basis||"").trim().toLowerCase();if(!["individual","purchase"].includes(basis)){issues.push(rid+": invalid quantity basis");continue;}const base=basis==="individual"?q:q*pack;details.push({key:rid+":"+meal+":"+iid,...(rule.ingredient_id==="TABLE_JUICE"?{tableJuice:true}:{}),id:iid,meal,group:String(rule.group||""),ingredient:String(m.item),formula:String(rule.formula),calculated:round(q/pack*(basis==="individual"?1:pack),5),unit:purchaseUnit(m),packFactor:pack,baseUnits:base});}return {details,issues};}
export function mealPivot(details,masters){const grouped={};for(const d of details){const row=grouped[d.id]??={id:d.id,ingredient:masters[d.id]?.item||d.ingredient,unit:purchaseUnit(masters[d.id]||{}),Breakfast:0,Lunch:0,Dinner:0};row[d.meal]+=d.baseUnits/packFactor(masters[d.id]);}return Object.values(grouped).map(x=>({...x,Breakfast:round(x.Breakfast,4),Lunch:round(x.Lunch,4),Dinner:round(x.Dinner,4),Total:round(x.Breakfast+x.Lunch+x.Dinner,4)})).sort((a,b)=>a.ingredient.localeCompare(b.ingredient));}
const measured=new Set(["ml","millilitre","milliliter","g","gram","grams","kg","l","litre","liter"]);
// Split only client-supplied recipe contributions; retain independent alcohol-package demand.
export function cocktailDemand(selected,recipes,masters,alcoholMatrix,enabled,softEnabled=true,clientSupplied=()=>false,spriteId=""){
 const raw={},clientRaw={},names={},clientNames={},issues=[],excluded=[];
 const byName=Object.fromEntries(recipes.map(r=>[r.name,r]));
 for(const entry of selected||[]){
  const name=String(entry.name||""),count=n(entry.servings);if(count<=0)continue;
  const rec=byName[name];if(!rec){issues.push("Missing drink "+name);continue;}
  for(const component of rec.ingredients){
   // Substitute before dividing by bottle size. The purchasing route converts bottles to cases later.
   const original=id(component.id);
   const iid=spriteId&&/^lemonade\b/i.test(masters[original]?.item||"")?spriteId:original,m=masters[iid];
   if(!m){issues.push(name+": missing ingredient "+iid);continue;}
   if(!softEnabled&&isSoftPackageProduct(m))continue;
   const alcoholic=isAlcoholProduct(m,alcoholMatrix),client=alcoholic&&clientSupplied(entry,iid);
   if(alcoholic&&!enabled&&!client){excluded.push(String(m.item));continue;}
   const cat=String(m.category||"").toLowerCase(),unit=String(m.unit||"").toLowerCase();
   const divisor=cat==="glasses"?1:["garnish","tea"].includes(cat)&&!measured.has(unit)?n(m.Yield):n(m["Bottle Size"]);
   if(divisor<=0){issues.push(name+" / "+m.item+": invalid bottle size or yield");continue;}
   const target=client?clientRaw:raw,labels=client?clientNames:names;
   target[iid]=(target[iid]||0)+n(component.qty)*count/divisor;
   (labels[iid]??=new Set()).add(name);
   if(client)excluded.push(String(m.item));
  }
 }
 const labelMap=map=>Object.fromEntries(Object.entries(map).map(([k,v])=>[k,[...v].sort().join(", ")]));
 return {raw,clientRaw,names:labelMap(names),clientNames:labelMap(clientNames),issues,excluded:[...new Set(excluded)]};
}
export function interpolateGuide(rule,guests){const points=Object.entries(rule).filter(([key,value])=>/^\d+$/.test(key)&&Number(key)>0&&String(value??"").trim()!==""&&Number.isFinite(Number(value))).map(([k,v])=>[Number(k),n(v)]).sort((a,b)=>a[0]-b[0]);const g=Math.max(0,n(guests));if(!points.length||!g)return 0;if(g<points[0][0])return points[0][1]*g/points[0][0];const last=points.at(-1);if(g>=last[0])return last[1]*g/last[0];for(let j=0;j<points.length-1;j++){const [a,x]=points[j],[b,y]=points[j+1];if(g>=a&&g<=b)return x+(g-a)*(y-x)/(b-a);}return 0;}
export function alcoholDemand(selected,matrix,masters,guests,shares=[0.7,0.3],tableWine={}){
 const raw={},display=[],issues=[],missingGuides={},sessions={},groups=new Map(),seen=new Set();
 const manual=(entry,iid,service)=>{
  raw[iid]??=0;
  if(entry.override===undefined||entry.override===null||entry.override===""){
   missingGuides[iid]=true;
   return;
  }
  const bottles=Math.max(0,n(entry.override));raw[iid]+=bottles;
  display.push({id:iid,ingredient:masters[iid].item,category:masters[iid].category,service,code:"Manual",guideQuantity:null,finalQuantity:bottles,guideUnit:"Bottles",bottles});
 };
 for(const entry of selected||[]){
  const iid=id(entry.id);
  if(!masters[iid]){issues.push("Alcohol ID "+iid+" not found");continue;}
  if(seen.has(iid)){issues.push(masters[iid].item+" selected more than once; first used");continue;}
  seen.add(iid);
  const cat=String(masters[iid].category||"").trim();
  const sparkling=isSparkling(cat),normalized=sparkling?"Sparkling Wine / Champagne":cat;
  if(!sparkling&&/wine/i.test(cat)&&entry.service==="")continue;
  const service=isBeer(cat)?"Bar":sparkling?"Reception Only":String(entry.service||"Bar").trim();sessions[iid]=/^on table$/i.test(service)&&["Reception","Dinner"].includes(tableWine.session)?tableWine.session:alcoholSession(service);const key=normalized.toLowerCase()+"|"+service.toLowerCase();
  const items=groups.get(key)||[];items.push({entry,iid,normalized,service});groups.set(key,items);
 }
 for(const items of groups.values()){
  const {normalized,service}=items[0];
  const matches=matrix.filter(r=>String(r.category).trim().toLowerCase()===normalized.toLowerCase()&&String(r.service).trim().toLowerCase()===service.toLowerCase());
  const shared=matches.filter(rule=>!id(rule.ingredient_id));
  const itemRule=iid=>matches.find(rule=>id(rule.ingredient_id)===iid);
  const sharedItems=items.filter(item=>!itemRule(item.iid));
  if(shared.length&&sharedItems.length>2)issues.push(normalized+": more than two variants");
  for(const {entry,iid} of items){
   const sharedIndex=sharedItems.findIndex(item=>item.iid===iid);
   const rule=itemRule(iid)||shared[Math.min(sharedIndex,shared.length-1)],multiplier=n(rule?.bottles_per_guide_unit);
   const hasBands=rule&&Object.entries(rule).some(([key,value])=>/^\d+$/.test(key)&&Number(key)>0&&String(value??"").trim()!==""&&Number.isFinite(Number(value)));
   if(!hasBands||multiplier<=0){manual(entry,iid,service);continue;}
   const serviceGuests=/^on table$/i.test(service)&&Number.isFinite(tableWine.guests)?tableWine.guests:guests;
   const base=interpolateGuide(rule,serviceGuests),share=sharedIndex>=0&&sharedItems.length===2?n(shares[sharedIndex]):1,target=base*share;
   const amount=entry.override===undefined||entry.override===null||entry.override===""?target:Math.max(0,n(entry.override));
   raw[iid]=(raw[iid]||0)+amount*multiplier;
   display.push({id:iid,ingredient:masters[iid].item,category:normalized,service,code:rule.code,guideQuantity:round(target,3),finalQuantity:round(amount,3),guideUnit:rule.guide_unit,bottles:round(amount*multiplier,3)});
  }
 }
 return {raw,display,issues,missingGuides,sessions};
}
export function finalOrders(mealDetails,recipeRaw,alcoholRaw,masters,recipeNames={},sourceOverrides={},quantityOverrides={},priceRecords=[],extraDemand={},hallPlan=null,reviewedOffers={}){const demand={};for(const d of mealDetails||[])demand[id(d.id)]=(demand[id(d.id)]||0)+n(d.baseUnits);for(const raw of [recipeRaw||{},alcoholRaw||{},extraDemand])for(const [iid,q] of Object.entries(raw))demand[id(iid)]=(demand[id(iid)]||0)+n(q);const prices=Object.fromEntries(priceRecords.map(r=>[String(r.Source).toLowerCase()+"|"+id(r.ingredient_id),r]));const out=[];for(const [iid,raw] of Object.entries(demand)){if(raw<=0)continue;const m=masters[iid];if(!m)continue;const source=sourceOf(m,sourceOverrides[iid]),offer=reviewedOffers[iid];if(offer&&singleBottleSpirit(m)&&offer.packSize!==1)throw Error("SPIRIT_OFFER_REQUIRES_SINGLE_BOTTLE");const factor=offer?.packSize||packFactor(m,source);if(factor<=0)continue;const allocations=hallPlan?roundedHallOrders(hallPlan.sessions[iid]?.sessions,hallPlan.halls,hallPlan.extras[iid],hallPlan.defaultHall,factor):[];const computed=Math.max(offer?ceil(offer.minimum/factor):0,allocations.length?allocations.reduce((sum,x)=>sum+x.quantity,0):ceil(raw/factor)),override=quantityOverrides[iid],quantity=override===null||override===undefined||override===""?computed:Math.max(0,ceil(n(override)));if(!quantity)continue;const overridePrice=prices[source.toLowerCase()+"|"+iid]||prices["champers|"+iid];const price=offer?(offer.pricePence??0)/100:pricePerOrderUnit(m,overridePrice,factor);out.push({id:iid,source,category:m.customUnit?m.category:displayCategory(m,source),ingredient:m.item,quantity,computed,unit:offer?(factor>1?"Case":purchaseUnit({...m,"case size":1},source)):purchaseUnit(m,source),net:round(quantity*price,2),priceMissing:offer?offer.pricePence==null:!(price>0),...(offer?{supplierOffer:{...offer}}:{}),remarks:String(recipeNames[iid]||"").slice(0,400),rawDemand:round(raw),...(allocations.length?{orderHallQuantities:allocateFinalHallQuantity(allocations,quantity)}:{}),...(allocations.length>1?{hallQuantities:allocations,hallRounding:{allocations,total:computed,pooled:ceil(raw/factor),difference:computed-ceil(raw/factor)}}:{}),caseSize:singleBottleSpirit(m)?1:n(m["case size"]??m["Case Size"]),packFactor:factor});}return out.sort((a,b)=>a.source.localeCompare(b.source)||a.ingredient.localeCompare(b.ingredient));}
// Package selections are session-specific. Leave recipes, manual additions and other scopes intact.
function fizzy(item){
 return item.kind==="product"&&["fizzy","fizzy-extra"].includes(item.groupId)?item.label:"";
}
export function reconcilePackageMeals(policy,details,masters,input,matrix=[]){
 const selected=new Map(),named=new Set(),issues=[],manual=new Map(),receptionSoft={};
 const juices=new Map(),tables=new Set();
 const spriteSelected=(item,session)=>policy.items.some(x=>x.packageId===item.packageId&&fizzy(x)==="Sprite"&&x.sessions.includes(session));
 // Legacy and hybrid meal formulas must not silently order unchosen spirits
 // for a reviewed named alcohol package. Separate approved recipes, explicitly
 // selected alcohol, and manual PO quantities are handled independently.
 const alcoholSessions=new Set((policy?.scopes||[]).filter(s=>s.type==="alcohol").flatMap(s=>s.sessions||[]));
 const selectedAlcohol=new Set((policy?.items||[]).filter(i=>i.kind==="product"&&isAlcoholProduct(masters[String(i.ref||"").replace(/^product:/,"")],matrix)).flatMap(i=>(i.sessions||[]).map(s=>String(i.ref||"").replace(/^product:/,"")+"|"+s)));
 for(const scope of policy?.scopes||[])if(!scope.calculationMode&&!["no-drinks","table-only","standard-soft"].includes(scope.packageId))for(const session of scope.sessions||[])named.add(session);
 for(const item of policy?.items||[]){
  if(item.kind!=="product")continue;
  const iid=String(item.ref||"").replace(/^product:/,""),master=masters[iid];
  if(!master){issues.push(item.label+": selected package product no longer exists.");continue;}
  if(!isSoftPackageProduct(master))continue;
  for(const session of item.sessions||[]){
   // Table juice for a combined alcohol Reception/Dinner scope is served
   // at dinner. Reception bar/recipe juices remain separate requirements.
   if(item.groupId==="table-juice"&&!tableDrinkSessions(item.sessions).includes(session))continue;
   if(categoryLabel(master)==="Mixers"&&policy.scopes?.find(s=>s.sessions?.includes(session))?.mixersRequired===false)continue;
   if(!named.has(session)||session==="Breakfast"&&/coke|coca[\s-]*cola|\blemonade\b/i.test(master.item))continue;
   if(fizzy(item)==="Lemonade"&&spriteSelected(item,session)||fizzy(item)==="Sprite"&&session==="Breakfast")continue;
   const key=iid+"|"+session;
   if(item.groupId==="table-juice")tables.add(key);
   if(item.groupId==="juice"&&categoryLabel(master)==="Juices"&&item.formula?.method==="existing-po"){
    if(!juices.has(session))juices.set(session,new Set());
    juices.get(session).add(iid);
   }
   if(!selected.has(key)||item.groupId==="table-juice")selected.set(key,{iid,session,item});
  }
 }
 const filtered=details.filter(line=>{
  const key=line.id+"|"+line.meal;
  // An unchosen default table juice must not leak into a fruit-only selection.
  if(juices.get(line.meal)?.has(line.id)&&!tables.has(key)&&line.tableJuice)return false;
  if(alcoholSessions.has(line.meal)&&isAlcoholProduct(masters[line.id],matrix)&&!selectedAlcohol.has(key))return false;
  return !named.has(line.meal)||!isSoftPackageProduct(masters[line.id])||selected.has(key);
 });
 for(const [key,{iid,session,item}] of selected){
  if(juices.get(session)?.has(iid)&&item.formula?.method==="existing-po"){
   const pax=Number(session==="Reception"?policy.receptionPax??input.guests?.Reception:input.guests?.[session]);
   const master=masters[iid],pack=packFactor(master),size=Number(master["case size"]??master["Case Size"]),count=juices.get(session).size;
   if(Number.isSafeInteger(pax)&&pax>0&&pack>0&&size>0){
    const baseUnits=pax*size/(200*count);
    if(session==="Reception")receptionSoft[iid]=baseUnits;
    else filtered.push({key:"fruit:"+session+":"+iid,id:iid,meal:session,group:"Fruit juices",ingredient:master.item,formula:"GST/200/"+count+" cases",calculated:round(baseUnits/pack,5),unit:purchaseUnit(master),packFactor:pack,baseUnits});
    continue;
   }
   if(pax===0)continue;
   issues.push(item.label+" / "+session+": check guest count and juice case size.");
  }
  const drink=fizzy(item);
  if(item.formula?.method==="existing-po"&&(drink==="Fanta"||drink==="Sprite"&&["Lunch","Dinner"].includes(session))){
   const pax=Number(session==="Reception"?policy.receptionPax??input.guests?.Reception:input.guests?.[session]);
   const master=masters[iid],pack=packFactor(master);
   if(Number.isFinite(pax)&&pax>0&&pack>0){
    // Mirror the enabled Lemonade guide in individual bottles, then use Sprite's own pack.
    const guide=drink==="Sprite"&&details.find(x=>x.meal===session&&/^lemonade 1[.]75\b/i.test(masters[x.id]?.item));
    const rate=drink==="Fanta"?40:session==="Lunch"?30:12;
    const baseUnits=guide?guide.baseUnits:pax/rate;
    for(let j=filtered.length-1;j>=0;j--)if(filtered[j].id===iid&&filtered[j].meal===session)filtered.splice(j,1);
    if(session==="Reception")receptionSoft[iid]=baseUnits;
    else filtered.push({key:"package:"+session+":"+iid,id:iid,meal:session,group:"Soft Drinks",ingredient:master.item,formula:guide?"Lemonade: "+guide.formula:"GST/"+rate,calculated:round(baseUnits/pack,5),unit:purchaseUnit(master),packFactor:pack,baseUnits});
    continue;
   }
  }
  const matches=filtered.filter(x=>x.id===iid&&x.meal===session);
  const override=input.mealColumnOverrides?.[iid]?.[session];
  const reviewed=override!==undefined&&override!==null&&override!=="";
  if(matches.length&&item.formula?.method==="existing-po")continue;
  // No verified automatic purchase-unit formula: show a zero-base editable line,
  // and block snapshot save until an explicit session quantity is supplied.
  manual.set(key,{iid,session});
  if(!reviewed)issues.push(item.label+" / "+session+": enter selected package quantity (purchase units).");
  for(let j=filtered.length-1;j>=0;j--)if(filtered[j].id===iid&&filtered[j].meal===session)filtered.splice(j,1);
 }
 return {details:filtered,receptionSoft,manual:[...manual.values()],issues,named:[...named]};
}
// Only explicitly edited categories replace defaults. Keep extra bottled water,
// recipe demand and unedited session rules independent.
function applyBeverageEdits(review,data,input,masters,rules,guests,tables){
 const edited=(input.packagePolicy?.scopes||[]).filter(s=>s.beverages);
 if(!edited.length)return;
 const catalogue=beverageCatalogue(data);
 for(const scope of edited)for(const session of scope.sessions){
  const reception=session==="Reception",meal=reception?"Dinner":session;
  const pax=reception?n(input.packagePolicy.receptionPax??input.guests?.Reception):guests[meal];
  const count=reception?input.tables?.Reception??ceil(pax/guestsPerTable(input.guestsPerTable)):tables[meal];
  for(const [category,rows] of Object.entries(scope.beverages)){
   review.details=review.details.filter(line=>line.meal!==session||line.key?.startsWith("small-water:")||
    (category==="Bar Juices"?line.group!=="Bar Juices":category==="Juices"?!line.tableJuice:ruleCategory(line,masters[line.id])!==category));
   for(const {ref,guide} of rows){
    const iid=ref.slice(8),master=masters[iid];
    const source=catalogue.guides[session]?.find(g=>g.key===guide&&g.category===category);
    const rule=source&&rules.find(r=>String(r.rule_id)===guide);
    if(category==="Bar Juices"){
     const pack=master&&packFactor(master),size=master&&n(master["case size"]??master["Case Size"]);
     if(!source||!master||beverageCategory(master)!=="Juices"||!pack||!size){
      review.issues.push(session+" / Bar Juices: check product and case size "+ref);continue;
     }
     if(!pax)continue;
     const baseUnits=pax*size/200;
     if(reception){
      review.receptionSoft[iid]=(review.receptionSoft[iid]||0)+baseUnits;
      (review.receptionRules??={})[iid]="Reception bar juice · GST/200 cases";
     }else review.details.push({key:"bar-juice:"+session+":"+iid,id:iid,meal:session,group:"Bar Juices",ingredient:master.item,formula:"GST/200 cases",calculated:round(baseUnits/pack,5),unit:purchaseUnit(master),packFactor:pack,baseUnits});
     continue;
    }
    if(!rule||!master||!isSoftPackageProduct(master)||beverageCategory(master)!==(category==="Juice Mixers"?"Juices":category)){
     review.issues.push(session+" / "+category+": review missing product or formula "+ref);continue;
    }
    if(!pax)continue;
    const context={...input,guests:{...guests,[meal]:pax},tables:{...tables,[meal]:count}};
    // An explicit choice may use a different packaging format or breakfast
    // drink than the automatic defaults. Still evaluate the live rule and pack.
    const calc=mealDemand({...context,explicitBeverage:true,rules:[{...rule,meal,package:"Any",ingredient_id:iid}]},masters);
    const hybrid=(data.hybridGuides||[]).filter(g=>g.meal===meal&&id(g.ingredient_id)===iid);
    const result=mergeHybridMealDetails(calc.details,hybrid,masters,context,packFactor,purchaseUnit);
    review.issues.push(...calc.issues,...result.issues);
    for(const line of result.details){
     line.calculated=round(line.baseUnits/line.packFactor,5);
     line.group=category;
     if(reception){
      review.receptionSoft[iid]=(review.receptionSoft[iid]||0)+line.baseUnits;
      (review.receptionRules??={})[iid]="Reception "+category+" · "+line.formula;
     }else review.details.push(line);
    }
   }
  }
 }
}
export function calculateOrder(data,input){const servicePolicy=input.packagePolicy?.alcoholService||null;
const scopes=input.packagePolicy?.scopes||[],softScopes=scopes.filter(x=>x.type==="soft"&&x.packageId!=="no-drinks"),alcoholScopes=scopes.filter(x=>x.type==="alcohol");
const softOnly=!servicePolicy&&!alcoholScopes.length&&input.alcoholPackage!==true&&(softScopes.length>0||input.alcoholPackage===false&&(Object.values(input.mealPackages||{}).some(x=>x!=="None")||!!input.softPackage&&input.softPackage!=="None"));
const supplyPolicy=servicePolicy||(softOnly?{source:"client",overrides:[]}:null);
const softSession=session=>softScopes.some(x=>x.sessions?.includes(session));
const alcoholSessionApproved=session=>alcoholScopes.some(x=>x.sessions?.includes(session));
const masters=indexIngredients(records(data.ingredients)),softEnabled=!!input.mealPackages||input.softPackage!=="None";const importedRules=effectiveMealRules(records(data.po_rules)),rules=input.mealPackages?withBreakfastSoftRules(importedRules):importedRules,settings=Object.fromEntries(records(data.po_settings).map(r=>[r.Setting,r.Value]));const matrix=records(data.po_alcohol_matrix),prices=records(data.po_supplier_prices);const guests=Object.fromEntries(MEALS.map(x=>[x,Math.max(0,n(input.guests?.[x]))]));const tables=Object.fromEntries(MEALS.map(x=>[x,input.tables?.[x]===null||input.tables?.[x]===undefined?ceil(guests[x]/guestsPerTable(input.guestsPerTable)):Math.max(0,n(input.tables[x]))]));const juiceIds=Object.fromEntries(MEALS.map(x=>[x,id(input.juiceIds?.[x]||settings[x+"_Juice_ID"])]));const originalMeals=mealDemand({rules,guests,tables,juiceIds,mealPackages:input.mealPackages,packagePolicy:input.packagePolicy,smallWater:input.smallWater,softPackage:input.softPackage||"Regular",mixerPackage:input.mixerPackage||"Regular"},masters);const m=mergeHybridMealDetails(originalMeals.details,(data.hybridGuides||[]).filter(guide=>packageAllows(input,guide.meal,"Hybrid",masters[id(guide.ingredient_id)])),masters,{...input,guests,tables},packFactor,purchaseUnit);m.issues.unshift(...originalMeals.issues);m.details.push(...packageGarnish({...input,guests},masters));let packageReview=reconcilePackageMeals(input.packagePolicy,m.details,masters,input,matrix);
applyBeverageEdits(packageReview,data,input,masters,rules,guests,tables);
const premiumQuote=input.packagePolicy?.premiumMixerUpgrade;const premium=premiumQuote?preparePremiumMixerProcurement({quote:premiumQuote,policy:input.packagePolicy,masters,input,categoryLabel,packFactor,purchaseUnit}):null;m.details=premium?premium.convertMealDetails(packageReview.details):packageReview.details;if(premium)packageReview=premium.convertManualReview(packageReview);m.issues.push(...packageReview.issues);for(const item of input.packagePolicy?.requiredRecipes||[]){if(item.unsupported||!(input.drinks||[]).some(d=>d.name===item.name&&Number(d.servings)>0))m.issues.push(item.name+" / "+item.session+": confirm recipe servings in Cocktails & Mocktails.");}const parsed=recipeMatrix(data.recipe,masters),halls=resolveHalls(input.halls);
 // Event recipes are supplied only by the server's revision-checked package
 // policy. Keep permanent catalogue recipes unchanged and reject collisions.
 const eventRecipes=Array.isArray(input.eventCustomRecipes)?input.eventCustomRecipes:[],names=new Set(parsed.recipes.map(r=>r.name.trim().toLowerCase()));
 for(const r of eventRecipes){const key=r.name.trim().toLowerCase();if(names.has(key)){m.issues.push(r.name+": event recipe name collides with permanent catalogue");continue;}names.add(key);parsed.recipes.push(r);
  if(!supplyPolicy&&input.alcoholPackage!==true&&(input.drinks||[]).some(d=>d.name===r.name&&Number(d.servings)>0)){
   const cats=new Set(matrix.map(x=>String(x.category||"").trim().toLowerCase()));
   if(r.ingredients.some(c=>{const p=masters[id(c.id)]||{},cat=String(p.category||"").trim().toLowerCase();return cats.has(cat)||isSparkling(cat)||["Wines","Beer","Spirits","Liqueur"].includes(categoryLabel(p));}))m.issues.push(r.name+": alcoholic ingredients require an authorised alcohol package or OPS procurement review.");
  }
 }
const mixedHalls=!!(halls.Reception||halls.Dinner)&&hallKey(halls.Reception)!==hallKey(halls.Dinner);
const groupedDrinks={Breakfast:[],Lunch:[],Reception:[],Dinner:[]};
for(const drink of input.drinks||[]){
 if(premium){const covered=premiumQuote.sessions.map(s=>s.name);if(drink.session&&covered.includes(drink.session)){groupedDrinks[drink.session].push(drink);continue;}if(drink.session&&Number(drink.servings)>0)throw Error("MIXER_SCOPE_REVIEW_REQUIRED");if(covered.length===1){groupedDrinks[covered[0]].push(drink);continue;}}
 if(servicePolicy){
  const allowedSessions=[...(servicePolicy.sharedSessions||["Reception","Dinner"]),...(servicePolicy.earlyExceptions||[])];
  if(drink.session&&allowedSessions.includes(drink.session)){groupedDrinks[drink.session].push(drink);continue;}
  if(drink.session){m.issues.push(drink.name+": recipe session not approved.");continue;}
  const evening=allowedSessions.filter(s=>s==="Reception"||s==="Dinner");
  if(evening.length===1){groupedDrinks[evening[0]].push(drink);continue;}
  if(!evening.length){m.issues.push(drink.name+": enter an explicit approved meal session.");continue;}
 }
 // Named approved recipes retain their meal scope even for alcohol-only packages.
 if(!servicePolicy){
  const recipeSessions=[...new Set((input.packagePolicy?.items||[]).filter(x=>x.kind==="recipe"&&x.productName===drink.name).flatMap(x=>x.sessions||[]))].filter(s=>SERVICE_SESSIONS.includes(s));
  if(recipeSessions.length){
   if(drink.session&&recipeSessions.includes(drink.session)){groupedDrinks[drink.session].push(drink);continue;}
   if(!drink.session&&recipeSessions.length===1){groupedDrinks[recipeSessions[0]].push(drink);continue;}
   if(Number(drink.servings)>0)m.issues.push(drink.name+": allocate recipe servings to the approved meal/session.");
   continue;
  }
 }
 // Scoped drinks retain their session even when all meals use the same room.
 if(drink.session&&(softSession(drink.session)||alcoholSessionApproved(drink.session)||mixedHalls&&["Reception","Dinner"].includes(drink.session))){groupedDrinks[drink.session].push(drink);continue;}
 if(!servicePolicy&&softScopes.length&&alcoholScopes.length){
  // Unallocated servings must not silently inherit an unrelated alcohol package.
  if(drink.session){m.issues.push(drink.name+": recipe session not approved.");continue;}
  if(drink.servings>0){m.issues.push(drink.name+": allocate recipe servings to the approved meal/session.");continue;}
 }
 if(!mixedHalls){groupedDrinks.Reception.push(drink);continue;}
 // An unallocated total splits into whole servings; Reception gets the odd serving.
 const reception=Math.ceil(n(drink.servings)/2);
 groupedDrinks.Reception.push({...drink,servings:reception});
 groupedDrinks.Dinner.push({...drink,servings:n(drink.servings)-reception});
}
const spriteFor=session=>{
 const choice=input.packagePolicy?.items?.find(item=>fizzy(item)==="Sprite"&&item.sessions.includes(session));
 const iid=choice?.ref?.replace(/^product:/,"");
 return iid&&/^sprite\b/i.test(masters[iid]?.item||"")?iid:"";
};
const cocktails=Object.fromEntries(SERVICE_SESSIONS.map(session=>[session,cocktailDemand(groupedDrinks[session],parsed.recipes,masters,matrix,!!supplyPolicy||input.alcoholPackage===true,softEnabled,()=>!servicePolicy&&!softOnly&&softSession(session)&&!alcoholSessionApproved(session),spriteFor(session))]));
if(premium)for(const session of SERVICE_SESSIONS)cocktails[session]={...cocktails[session],...premium.convertRecipeDemand(cocktails[session],session)};
for(const [iid,amount] of Object.entries(packageReview.receptionSoft||{})){
 const part=cocktails.Reception;
 part.raw[iid]=(part.raw[iid]||0)+amount;
 part.names[iid]=[part.names[iid],packageReview.receptionRules?.[iid]|| (categoryLabel(masters[iid])==="Juices"?"Reception fruit juice (1 case per 200 guests, shared)":"Reception soft drinks (1 per 40 guests)")].filter(Boolean).join(" · ");
}
const c={raw:Object.values(cocktails).reduce((total,p)=>sumParts(total,p.raw),{}),names:{},issues:[...new Set(Object.values(cocktails).flatMap(p=>p.issues))],excluded:[...new Set(Object.values(cocktails).flatMap(p=>p.excluded))]};
for(const part of Object.values(cocktails))for(const [iid,names] of Object.entries(part.names))c.names[iid]=[...new Set([c.names[iid],names].filter(Boolean))].join(" · ");
const tableWineScope=input.packagePolicy?.scopes?.find(s=>s.type==="alcohol"&&s.tableWine===true);
const tableWineSession=input.packagePolicy?.tableWineSession||tableDrinkSessions(tableWineScope?.sessions)[0];
const tableWineGuests=input.packagePolicy?.tableWineGuests??(tableWineSession==="Dinner"?guests.Dinner:tableWineSession==="Reception"?input.alcoholGuests:undefined);
const a=(input.alcoholPackage===true||supplyPolicy&&supplyPolicy.source!=="none"||supplyPolicy?.overrides?.some(x=>x.source!=="none"))?alcoholDemand((input.alcohol||[]).filter(item=>softEnabled||!isSoftPackageProduct(masters[id(item.id)])),matrix,masters,input.alcoholGuests??guests.Dinner,[n(settings.Alcohol_First_Variant_Share,0.7),n(settings.Alcohol_Second_Variant_Share,0.3)],{session:tableWineSession,guests:tableWineGuests}):{raw:{},display:[],issues:[],missingGuides:{},sessions:{}};
const clientRecipeIds=new Set(Object.values(cocktails).flatMap(part=>Object.keys(part.clientRaw||{})));
const clientOnlyRecipeIds=new Set([...clientRecipeIds].filter(iid=>!Object.hasOwn(c.raw,iid)&&!Object.hasOwn(a.raw,iid)&&!m.details.some(row=>row.id===iid&&row.baseUnits>0)));
const packageManualKeys=new Set(packageReview.manual.map(x=>x.iid+"|"+x.session));
const overrideMeals=input.mealOverrides||{};const appliedOverrides=new Set();
const merged=m.details.map(x=>{
 const pack=packFactor(masters[x.id]),override=overrideMeals[x.id]?.[x.meal];
 if(override===null||override===undefined||override==="")return x;
 const key=x.id+"|"+x.meal;
 if(appliedOverrides.has(key))return {...x,baseUnits:0};
 appliedOverrides.add(key);
 return {...x,baseUnits:Math.max(0,n(override))*pack};
});const originalPivot=mealPivot(m.details,masters),pivot=mealPivot(merged,masters);
const extras={},manualRemarks={};
for(const line of input.manualItems||[]){
 const source=line.source||"Unit",iid=line.catalogId||("manual-"+line.key);
 if(line.catalogId&&!masters[iid]){m.issues.push("A manually added catalog item is no longer available: "+iid);continue;}
 if(!line.catalogId)masters[iid]={item:line.name,category:line.category,Source:source,unit:line.unit,"case size":1,unit_price:line.unitPrice??0,customUnit:line.unit};
 const master=masters[iid];if(!softEnabled&&isSoftPackageProduct(master))continue;
 const factor=packFactor(master);
 if(!(factor>0)){m.issues.push(master.item+": invalid pack size");continue;}
 extras[iid]=(extras[iid]||0)+line.quantity*factor;
 if(line.remarks)manualRemarks[iid]=[manualRemarks[iid],line.remarks].filter(Boolean).join(" · ");
}
const components={};
const componentRow=iid=>(components[iid]??={Breakfast:0,Lunch:0,Dinner:0,RecDrinks:0,Alcohol:0});
for(const detail of merged)componentRow(detail.id)[detail.meal]+=detail.baseUnits;
for(const [iid,amount] of Object.entries(c.raw))componentRow(iid).RecDrinks+=amount;
for(const [iid,amount] of Object.entries(a.raw))componentRow(iid).Alcohol+=amount;
// Column overrides are specified in the original ingredient master purchase units.
// Keep underlying individual-unit demand fractional; supplier pack rounding is applied once.
for(const [iid,patch] of Object.entries(input.componentOverrides||{})){
 if(!masters[iid]||!patch)continue;
 const factor=packFactor(masters[iid]);
 for(const key of ["RecDrinks","Alcohol"])if(patch[key]!==undefined&&patch[key]!==null&&(key==="RecDrinks"?Object.hasOwn(c.raw,iid):(input.alcoholPackage===true||!!servicePolicy)&&Object.hasOwn(a.raw,iid))){
  const amount=Math.max(0,n(patch[key]))*factor;
  componentRow(iid)[key]=amount;
  if(key==="RecDrinks")c.raw[iid]=amount;
  else {a.raw[iid]=amount;delete a.missingGuides[iid];}
 }
}
for(const iid of Object.keys(extras))componentRow(iid);
for(const line of packageReview.manual)componentRow(line.iid);
const remarks={...c.names};
for(const [iid,text] of Object.entries(manualRemarks))remarks[iid]=[remarks[iid],text].filter(Boolean).join(" · ");
const sessionsByIngredient={},manualDelta={},beerIds=new Set(),mealKeys=new Set(merged.map(line=>line.id+"|"+line.meal));
for(const [iid,parts] of Object.entries(components)){
 const meals={Breakfast:parts.Breakfast,Lunch:parts.Lunch,Reception:0,Dinner:parts.Dinner};
 const sessions=Object.fromEntries(SERVICE_SESSIONS.map(s=>[s,meals[s]+(cocktails[s].raw[iid]||0)]));
 const originalRecipe=Object.values(cocktails).reduce((sum,p)=>sum+(p.raw[iid]||0),0);
 if(parts.RecDrinks!==originalRecipe){
  if(originalRecipe>0){
   for(const session of SERVICE_SESSIONS)sessions[session]=meals[session]+(cocktails[session].raw[iid]||0)/originalRecipe*parts.RecDrinks;
  }else sessions.Reception=parts.RecDrinks;
 }
 const beer=Object.hasOwn(a.raw,iid)&&isBeer(masters[iid].category);
 if(beer){
  beerIds.add(iid);
  sessions.Reception+=parts.Alcohol/2;
  sessions.Dinner+=parts.Alcohol/2;
 }else sessions[a.sessions[iid]||"Dinner"]+=parts.Alcohol;
 const editable=Object.fromEntries(SERVICE_SESSIONS.map(session=>[session,mealKeys.has(iid+"|"+session)||Object.hasOwn(cocktails[session]?.raw||{},iid)||a.sessions[iid]===session||packageManualKeys.has(iid+"|"+session)||(beer&&session==="Reception")]));
 for(const session of SERVICE_SESSIONS){
  const override=input.mealColumnOverrides?.[iid]?.[session];
  if(editable[session]&&override!==undefined&&override!==null&&override!==""){
   const target=Math.max(0,n(override))*packFactor(masters[iid]);
   manualDelta[iid]=(manualDelta[iid]||0)+target-sessions[session];sessions[session]=target;
   if(a.sessions[iid]===session||(beer&&session==="Reception"))delete a.missingGuides[iid];
  }
 }
 sessionsByIngredient[iid]={sessions,editable};
}
const finalExtras=sumParts(extras,manualDelta);
// Do not let client-supplied alcohol enter the supplier/warehouse order,
// even via manual lines, existing PO overrides, source allocations or offers.
// The service policy is supplied by the server-owned approved package resolver.
let excludedSupplyIds=new Set(),externalAlcoholRequirements=[],unassignedAlcoholRequirements=[];
if(supplyPolicy){
 const flags=input.packagePolicy?.alcoholServiceProductFlags;
 const productRows=Object.entries(masters).map(([productId,master])=>({productId,id:productId,alcoholic:flags?.[productId]===true||isAlcoholProduct(master,matrix)}));
 const requirements=Object.entries(sessionsByIngredient).map(([iid,entry])=>{
  const rawDemand=Math.max(0,Object.values(entry.sessions).reduce((sum,value)=>sum+value,extras[iid]||0));
  const master=masters[iid];
  const bottle=/^(ml|millilitre|milliliter|l|litre|liter)$/i.test(String(master.unit||"").trim());
  return {productId:iid,ingredient:String(master.item||""),category:displayCategory(master),rawDemand:round(rawDemand),quantity:ceil(rawDemand),unit:bottle?"Bottle":"Unit",sessionQuantities:Object.fromEntries(Object.entries(entry.sessions).map(([key,value])=>[key,round(value)])),manualQuantity:round(extras[iid]||0),remarks:remarks[iid]||""};
 });
 const divided=partitionAlcoholRequirements(requirements,productRows,supplyPolicy);
 excludedSupplyIds=new Set([...divided.external,...divided.unassigned].map(r=>r.productId));
 externalAlcoholRequirements=divided.external.filter(r=>r.rawDemand>0||a.missingGuides[r.productId]).map(r=>({...r,requiresQuantityReview:!!a.missingGuides[r.productId]}));
 unassignedAlcoholRequirements=divided.unassigned.filter(r=>r.rawDemand>0);
 for(const item of unassignedAlcoholRequirements)m.issues.push(item.ingredient+": alcohol supply responsibility is unassigned; review before ordering.");
}
// Mixed events: show client recipe demand separately even when the same spirit
// also has a legitimate Ragasaan order line. Exclude only client-only IDs.
for(const iid of clientRecipeIds){
 const master=masters[iid],sessionQuantities=Object.fromEntries(SERVICE_SESSIONS.map(session=>[session,round(cocktails[session].clientRaw?.[iid]||0)]));
 const rawDemand=SERVICE_SESSIONS.reduce((sum,session)=>sum+(cocktails[session].clientRaw?.[iid]||0),0);
 if(rawDemand>0)externalAlcoholRequirements.push({
  productId:iid,ingredient:String(master.item),category:displayCategory(master),rawDemand:round(rawDemand),quantity:ceil(rawDemand),
  unit:/^(ml|millilitre|milliliter|l|litre|liter)$/i.test(String(master.unit||"").trim())?"Bottle":"Unit",sessionQuantities,manualQuantity:0,
  remarks:[...new Set(Object.values(cocktails).map(part=>part.clientNames?.[iid]).filter(Boolean))].join(" · "),supplySource:"client",requiresQuantityReview:false
 });
}
for(const iid of clientOnlyRecipeIds)excludedSupplyIds.add(iid);
const procurementOnly=rows=>Object.fromEntries(Object.entries(rows).filter(([iid])=>!excludedSupplyIds.has(iid)));
const autoRecipeGlass=new Set(input.warehouseRecipeGlasses?Object.keys(c.raw).filter(iid=>c.raw[iid]>0&&masters[iid]&&displayCategory(masters[iid])==="Glassware"):[]);
const sources={...Object.fromEntries([...autoRecipeGlass].map(iid=>[iid,"Unit"])),...input.sourceOverrides};
const baseOrder=finalOrders(merged.filter(row=>!excludedSupplyIds.has(row.id)),procurementOnly(c.raw),procurementOnly(a.raw),masters,remarks,sources,input.quantityOverrides||{},prices,procurementOnly(finalExtras),{sessions:sessionsByIngredient,halls,extras,defaultHall:input.halls?.Default||""},data.reviewedSupplierOffers||{});
const routeIssues=[];
for(const row of baseOrder)if(row.supplierOffer&&row.quantity*row.packFactor<row.supplierOffer.minimum)routeIssues.push(row.ingredient+": quantity below reviewed supplier minimum.");
const {routed:order,partsById}=input.sourceAllocation&&Object.keys(input.sourceAllocation).length?
 routeOrder(baseOrder,masters,prices,input.sourceAllocation,routeIssues):{routed:baseOrder,partsById:new Map()};
for(const row of order)if(autoRecipeGlass.has(row.id))row.recipeGlass=true;
const ordered=Object.fromEntries(baseOrder.map(r=>[r.id,r]));
const editableMeals={};
for(const detail of merged)(editableMeals[detail.id]??=new Set()).add(detail.meal);
const editableRecipes=new Set(Object.keys(c.raw));
const editableAlcohol=new Set(Object.keys(a.raw));
const breakdownRows=Object.entries(components).filter(([iid,columns])=>!excludedSupplyIds.has(iid)&&masters[iid]&&(Object.values(columns).some(x=>x>0)||extras[iid]>0||a.missingGuides[iid]||Object.hasOwn(a.raw,iid)||input.mealColumnOverrides?.[iid]||input.componentOverrides?.[iid]||input.quantityOverrides?.[iid]!==undefined||packageReview.manual.some(x=>x.iid===iid))).map(([iid,columns])=>{
 const master=masters[iid],factor=packFactor(master),source=sourceOf(master,sources[iid]);
 const offer=data.reviewedSupplierOffers?.[iid],orderFactor=offer?.packSize||packFactor(master,source);
 const rawDemand=Math.max(0,Object.values(sessionsByIngredient[iid].sessions).reduce((sum,value)=>sum+value,extras[iid]||0));
 const allocations=orderFactor>0?roundedHallOrders(sessionsByIngredient[iid].sessions,halls,extras[iid],input.halls?.Default||"",orderFactor):[];
 const computed=rawDemand>0?Math.max(offer?ceil(offer.minimum/orderFactor):0,allocations.length?allocations.reduce((sum,x)=>sum+x.quantity,0):0):0;
 const override=input.quantityOverrides?.[iid];
 const quantity=override===undefined||override===null||override===""?computed:Math.max(0,ceil(n(override)));
 const componentQuantities=Object.fromEntries(Object.entries(columns).map(([key,value])=>[key,factor>0?value/factor:0]));
 const item=ordered[iid];
 return {id:iid,ingredient:String(master.item),category:master.customUnit?master.category:displayCategory(master,source),source,autoSource:sourceOf(master,autoRecipeGlass.has(iid)?"Unit":undefined),unit:offer?(orderFactor>1?"Case":purchaseUnit({...master,"case size":1},source)):purchaseUnit(master,source),...(offer?{supplierOffer:{...offer}}:{}),components:componentQuantities,
  sessionQuantities:Object.fromEntries(Object.entries(sessionsByIngredient[iid].sessions).map(([key,amount])=>[key,factor>0?amount/factor:0])),
  sessionEditable:sessionsByIngredient[iid].editable,beerService:beerIds.has(iid)?{splitHalls:mixedHalls,receptionHall:halls.Reception,dinnerHall:halls.Dinner}:null,hallRounding:allocations.length>1?{allocations,total:computed,pooled:ceil(rawDemand/orderFactor),difference:computed-ceil(rawDemand/orderFactor)}:null,warningSession:a.missingGuides[iid]?a.sessions[iid]:undefined,editable:{
  Breakfast:editableMeals[iid]?.has("Breakfast")||false,
  Lunch:editableMeals[iid]?.has("Lunch")||false,
  Dinner:editableMeals[iid]?.has("Dinner")||false,
  RecDrinks:editableRecipes.has(iid),Alcohol:editableAlcohol.has(iid)
 },warning:a.missingGuides[iid]?("No quantity guide. Enter a manual "+(a.sessions[iid]||"Dinner")+" quantity."):packageReview.manual.some(x=>x.iid===iid&&input.mealColumnOverrides?.[iid]?.[x.session]==null)?"Selected package item: enter session quantity.":undefined,computed,quantity,rawDemand,manualQuantity:(extras[iid]||0)/factor,net:partsById.has(iid)?round(partsById.get(iid).reduce((sum,r)=>sum+r.net,0),2):item?.net??0,
  priceMissing:partsById.has(iid)?partsById.get(iid).some(r=>r.priceMissing):item?.priceMissing??false,
  ...(partsById.has(iid)?{routeParts:partsById.get(iid).map(({source,quantity,unit})=>({source,quantity,unit}))}:{}),remarks:item?.remarks??"",overrideApplied:override!==undefined&&override!==null&&override!==""};
}).sort((a,b)=>displayCategoryRank(a.category)-displayCategoryRank(b.category)||a.ingredient.localeCompare(b.ingredient)||a.id.localeCompare(b.id));
return {order,breakdownRows,mealRows:pivot.filter(r=>!excludedSupplyIds.has(r.id)),originalMealRows:originalPivot.filter(r=>!excludedSupplyIds.has(r.id)),alcoholGuide:a.display,excludedAlcohol:[...new Set([...c.excluded,...externalAlcoholRequirements.map(r=>r.ingredient)])],...((supplyPolicy||clientRecipeIds.size)?{externalAlcoholRequirements,unassignedAlcoholRequirements,excludedSupplyProductIds:[...excludedSupplyIds],...(!servicePolicy?{softPackageAlcoholFilter:true}:{})}:{}),unresolvedGuides:Object.keys(a.missingGuides),issues:[...m.issues,...parsed.issues,...c.issues,...a.issues,...routeIssues],meta:{...(input.packagePolicy?.cocktailPortions?{cocktailPortions:input.packagePolicy.cocktailPortions}:{}),...(input.packagePolicy?.mocktailPortions?{mocktailPortions:input.packagePolicy.mocktailPortions}:{}),halls,guestCount:guests,tableCount:tables,guestsPerTable:guestsPerTable(input.guestsPerTable),vat:n(input.vat??settings.Default_VAT_Percent),company:String(settings.Company_Name||"Ragasaan")},totals:{unpriced:order.filter(x=>x.priceMissing).length,net:round(order.reduce((s,x)=>s+x.net,0),2),vat:0,gross:0}};}
