// Pure, non-destructive Food Menu import planning; never writes to D1.
export function canonicalDishKey(value){
 return String(value||"").normalize("NFKD").replace(/[\u0300-\u036f]/g,"").toLowerCase()
  .replace(/&/g," and ").replace(/[^a-z0-9]+/g," ").trim().replace(/\s+/g," ");
}
function signature(x){
 if(!Array.isArray(x?.allergens)||!Array.isArray(x?.mayContain))return null;
 return JSON.stringify({
  allergens:[...new Set(x.allergens.map(canonicalDishKey))].sort(),
  mayContain:[...new Set(x.mayContain.map(canonicalDishKey))].sort(),
  dietaryType:x.dietaryType||"not_specified"
 });
}
export function planFoodMenuImport(menus,existingDishes=[]){
 if(!Array.isArray(menus)||!Array.isArray(existingDishes))throw Error("INVALID_IMPORT");
 const byName=new Map();
 for(const d of existingDishes){
  const key=canonicalDishKey(d.name);if(!key)continue;
  if(!byName.has(key))byName.set(key,[]);
  byName.get(key).push(d);
 }
 const newDishMap=new Map(),placements=[],conflicts=[];
 for(const [mi,menu] of menus.entries()){
  if(!menu||!Array.isArray(menu.items)||!String(menu.title||"").trim())throw Error("INVALID_MENU_COLLECTION");
  const seen=new Set();
  for(const [di,item] of menu.items.entries()){
   const name=String(item?.name||"").trim(),key=canonicalDishKey(name);
   if(!key)throw Error("INVALID_DISH_NAME");
   if(seen.has(key)){conflicts.push({menuIndex:mi,itemIndex:di,name,reason:"REPEATED_IN_SAME_MENU"});continue;}
   seen.add(key);
   const matches=byName.get(key)||[],sig=signature(item);
   if(matches.length>1){conflicts.push({menuIndex:mi,itemIndex:di,name,reason:"MULTIPLE_EXISTING_DISH_RECORDS",matches:matches.map(x=>x.id)});continue;}
   if(matches.length===1){
    const matched=matches[0],previous=signature(matched);
    if(sig&&previous&&sig!==previous){conflicts.push({menuIndex:mi,itemIndex:di,name,reason:"ALLERGEN_OR_DIETARY_CONFLICT",matches:[matched.id]});continue;}
    placements.push({menuIndex:mi,itemIndex:di,menuTitle:menu.title,dishId:matched.id,action:"link_existing",course:item.course||""});continue;
   }
   let candidate=newDishMap.get(key);
   if(!candidate){candidate={name,category:item.category||"",allergens:item.allergens||null,mayContain:item.mayContain||null,dietaryType:item.dietaryType||null,sources:[]};newDishMap.set(key,candidate);}
   const prior=signature(candidate);
   if(sig&&prior&&sig!==prior){conflicts.push({menuIndex:mi,itemIndex:di,name,reason:"CONFLICT_ACROSS_UPLOADED_MENUS"});continue;}
   if(sig&&!prior){candidate.allergens=item.allergens;candidate.mayContain=item.mayContain;candidate.dietaryType=item.dietaryType;}
   candidate.sources.push({menuIndex:mi,itemIndex:di});
   placements.push({menuIndex:mi,itemIndex:di,menuTitle:menu.title,canonicalKey:key,action:"create_or_link_once",course:item.course||""});
  }
 }
 return {uniqueProposedDishes:[...newDishMap.values()],placements,conflicts,requiresReview:conflicts.length>0};
}
