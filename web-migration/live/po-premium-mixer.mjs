// Convert physical drink volume before purchase-unit rounding. This adapter
// accepts only a server-recomputed quotation; it does not approve a quote,
// mutate a product master, or update an existing supplier PO.
const evening=new Set(["Reception","Dinner"]);
const fail=code=>{throw Error(code);};
const volumeMl=p=>{
 const unit=String(p?.unit||"").trim().toLowerCase(),size=Number(p?.["Bottle Size"]);
 const factor=["ml","millilitre","milliliter"].includes(unit)?1:["l","litre","liter"].includes(unit)?1000:0;
 const ml=size*factor;
 if(!Number.isFinite(ml)||ml<=0)fail("MIXER_VOLUME_MAPPING_REVIEW_REQUIRED");
 return ml;
};
const productId=ref=>typeof ref==="string"&&ref.startsWith("product:")?ref.slice(8):"";
const supplied=v=>v!==null&&v!==undefined&&v!==""&&(typeof v!=="object"||Object.values(v).some(supplied));

export function preparePremiumMixerProcurement({quote,policy,masters,input,categoryLabel,packFactor,purchaseUnit}){
 if(!quote||!["Canned","Glass Btl"].includes(quote.format)||!quote.approvalRequired||!Array.isArray(quote.replacements)||!quote.replacements.length)fail("INVALID_PREMIUM_MIXER_QUOTE");
 const scope=policy?.scopes?.find(s=>s.type==="alcohol"&&s.packageId===quote.packageId);
 const sessions=quote.sessions?.map(s=>s.name)||[];
 if(!scope||!sessions.length||new Set(sessions).size!==sessions.length||sessions.some(s=>!evening.has(s))||JSON.stringify([...sessions].sort())!==JSON.stringify([...(scope.sessions||[])].sort()))fail("MIXER_SCOPE_REVIEW_REQUIRED");
 if(input.mixerPackage&&input.mixerPackage!=="Regular")fail("MIXER_FORMAT_ALREADY_SELECTED");
 const mapping=new Map(),targets=new Set();
 for(const item of quote.replacements){
  const from=productId(item.regularRef),to=productId(item.premiumRef),regular=masters[from],premium=masters[to];
  if(!from||!to||from===to||mapping.has(from)||targets.has(to)||!regular||!premium||categoryLabel(regular)!=="Mixers"||categoryLabel(premium)!=="Mixers")fail("INVALID_MIXER_FORMAT_PRODUCT_REFERENCE");
  if(!policy.items?.some(i=>i.kind==="product"&&i.packageId===scope.packageId&&i.groupId===item.groupId&&i.label===item.label&&i.ref===item.regularRef))fail("MIXER_SCOPE_REVIEW_REQUIRED");
  if(!(packFactor(regular)>0&&packFactor(premium)>0))fail("MIXER_PACK_MAPPING_REVIEW_REQUIRED");
  mapping.set(from,{to,ratio:volumeMl(regular)/volumeMl(premium)});targets.add(to);
 }
 if([...targets].some(id=>mapping.has(id)))fail("INVALID_MIXER_FORMAT_PRODUCT_REFERENCE");
 // Existing source/product overrides or manual demand cannot be silently
 // transferred to a different SKU, case size, price, or supplier.
 const affected=new Set([...mapping.keys(),...targets]);
 for(const key of ["mealOverrides","componentOverrides","quantityOverrides","sourceOverrides","sourceAllocation","supplierOffers","reviewedSupplierOffers"]){
  if(Object.entries(input[key]||{}).some(([id,value])=>affected.has(id)&&supplied(value)))fail("MIXER_EXISTING_OVERRIDE_REVIEW_REQUIRED");
 }
 if((input.manualItems||[]).some(x=>affected.has(String(x.catalogId))))fail("MIXER_EXISTING_OVERRIDE_REVIEW_REQUIRED");
 if((input.drinks||[]).some(x=>Number(x.servings)>0&&x.session&&!evening.has(x.session)))fail("MIXER_SCOPE_REVIEW_REQUIRED");
 const inScope=session=>sessions.includes(session);
 if(Object.entries(input.mealColumnOverrides||{}).some(([id,value])=>mapping.has(id)&&supplied(value)))fail("MIXER_EXISTING_OVERRIDE_REVIEW_REQUIRED");
 function convertMealDetails(details){
  if(details.some(x=>inScope(x.meal)&&targets.has(x.id)))fail("MIXER_TARGET_ALREADY_IN_DEMAND");
  return details.map(line=>{
   const change=inScope(line.meal)&&mapping.get(line.id);
   if(!change)return line;
   const master=masters[change.to],baseUnits=line.baseUnits*change.ratio;
   if(!Number.isFinite(baseUnits)||baseUnits<0)fail("MIXER_VOLUME_MAPPING_REVIEW_REQUIRED");
   const pack=packFactor(master);
   return {...line,key:line.key+":premium:"+change.to,id:change.to,ingredient:String(master.item),baseUnits,calculated:baseUnits/pack,packFactor:pack,unit:purchaseUnit(master),formula:line.formula+" · volume-equivalent "+quote.format};
  });
 }
 function convertRecipeDemand(parts,session){
  if(!inScope(session))return parts;
  const raw={...parts.raw},names={...parts.names};
  for(const [from,{to,ratio}] of mapping){
   if(!Object.hasOwn(raw,from))continue;
   if(Object.hasOwn(raw,to))fail("MIXER_TARGET_ALREADY_IN_DEMAND");
   const amount=raw[from]*ratio;
   if(!Number.isFinite(amount)||amount<0)fail("MIXER_VOLUME_MAPPING_REVIEW_REQUIRED");
   raw[to]=amount;delete raw[from];
   if(names[from]!==undefined){names[to]=names[from];delete names[from];}
  }
  return {...parts,raw,names};
 }
 // A missing regular quantity guide (notably Reception) is not evidence
 // of zero demand. Preserve the review requirement on the replacement SKU.
 function convertManualReview(review){
  const allowed=new Set(),resolved=new Set(),relabels=new Map();
  const manual=review.manual.map(row=>{
   const change=inScope(row.session)&&mapping.get(row.iid);
   if(!change)return row;
   const selected=policy.items.find(i=>productId(i.ref)===row.iid&&i.sessions.includes(row.session));
   const issue=(selected?.label||masters[row.iid].item)+" / "+row.session+": enter selected package quantity (purchase units).";
   const label=String(masters[change.to].item)+" / "+row.session+": enter selected package quantity (purchase units).";
   allowed.add(change.to+"|"+row.session);
   relabels.set(issue,label);
   const override=input.mealColumnOverrides?.[change.to]?.[row.session];
   if(supplied(override)){
    if(!Number.isFinite(Number(override))||Number(override)<0)fail("MIXER_MANUAL_QUANTITY_REVIEW_REQUIRED");
    resolved.add(issue);
   }
   return {...row,iid:change.to};
  });
  for(const [id,values] of Object.entries(input.mealColumnOverrides||{}))if(targets.has(id))for(const [session,value] of Object.entries(values||{}))if(supplied(value)&&!allowed.has(id+"|"+session))fail("MIXER_EXISTING_OVERRIDE_REVIEW_REQUIRED");
  return {...review,manual,issues:review.issues.filter(x=>!resolved.has(x)).map(x=>relabels.get(x)||x)};
 }
 return {convertMealDetails,convertRecipeDemand,convertManualReview};
}
