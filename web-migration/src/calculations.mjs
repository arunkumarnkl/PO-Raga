// Parity-focused port of selected pure purchasing functions from po_v3_logic.py.
// Does not replace the Python engine until the complete regression suite passes.
const num = v => { const n=Number(v); return Number.isFinite(n)?n:0; };
const id = value => String(value ?? "").trim();
export const caseSize = m => num(m["case size"] ?? m["Case Size"]);
export function packFactor(master, source=master.Source || "Supplier") {
  const size=caseSize(master);
  if(String(source).toLowerCase()==="unit") return String(master.category||"").toLowerCase()==="glasses" ? size : 1;
  return size;
}
export function purchaseUnit(m, source=m.Source||"Supplier"){
  const size=caseSize(m), category=String(m.category||"").toLowerCase(), unit=String(m.unit||"").toLowerCase();
  if(category==="glasses") return size>1 ? (String(source).toLowerCase()==="unit" ? String(m.unit||"Pack") : "Case") : "Unit";
  if(String(source).toLowerCase()!=="unit" && size>1) return "Case";
  return ["ml","millilitre","milliliter","l","litre","liter"].includes(unit)?"Bottle":"Unit";
}
export function recipeDemand(selected, recipes, ingredients) {
  const demand={}, issues=[], recipeNames={};
  for(const [name, servingsValue] of selected){
    const servings=num(servingsValue);if(servings<=0)continue;
    const recipe=recipes[name];if(!recipe){issues.push("Missing drink "+name);continue;}
    for(const entry of recipe.ingredients){
      const ingredientId=id(entry.ingredient_id), m=ingredients[ingredientId];
      if(!m){issues.push(name+": missing ingredient "+ingredientId);continue;}
      const cat=String(m.category||"").trim().toLowerCase(),unit=String(m.unit||"").trim().toLowerCase();
      const measured=["ml","millilitre","milliliter","g","gram","grams","kg","l","litre","liter"];
      const divisor=cat==="glasses"?1:cat==="garnish"&&!measured.includes(unit)?num(m.Yield):num(m["Bottle Size"]);
      if(divisor<=0){issues.push(name+" / "+(m.item||ingredientId)+": invalid bottle size or yield");continue;}
      demand[ingredientId]=(demand[ingredientId]||0)+num(entry.qty)*servings/divisor;
      (recipeNames[ingredientId]??=new Set()).add(name);
    }
  }
  return {demand,recipeNames:Object.fromEntries(Object.entries(recipeNames).map(([k,v])=>[k,[...v].sort().join(", ")])),issues};
}
export function orderFromDemand(mealDetails,recipeRaw,alcoholRaw,ingredients, options={}){
  const base={}, add=(k,v)=>{k=id(k);base[k]=(base[k]||0)+num(v);};
  for(const row of mealDetails)add(row["Ingredient ID"],row.base_units);
  for(const source of [recipeRaw,alcoholRaw])for(const [k,v] of Object.entries(source))add(k,v);
  const result=[], issues=[];
  for(const [ingredientId,raw] of Object.entries(base)){
    const m=ingredients[ingredientId];if(!m||raw<=0)continue;
    const source=options.sourceOverrides?.[ingredientId]||m.Source||"Supplier",factor=packFactor(m,source);
    if(factor<=0){issues.push(ingredientId+": invalid case size");continue;}
    const computed=Math.ceil(raw/factor-1e-10), override=options.quantityOverrides?.[ingredientId];
    const quantity=override===undefined?computed:Math.max(0,Math.ceil(num(override)-1e-10));
    if(!quantity)continue;
    const originalFactor=packFactor(m);if(originalFactor<=0){issues.push(ingredientId+": invalid original case size");continue;}
    const singlePrice=String(m.price_basis||"Pack").toLowerCase()==="single"?num(m.unit_price):num(m.unit_price)/originalFactor;
    const priceOverride=options.supplierPrices?.[source.toLowerCase()+":"+ingredientId];
    const price=priceOverride
      ? (String(priceOverride.price_basis||"Pack").toLowerCase()==="single"?num(priceOverride.net_price)*factor:num(priceOverride.net_price))
      : singlePrice*factor;
    result.push({ingredient_id:ingredientId,Source:source,Category:String(m.category||""),
      Ingredient:String(m.item||ingredientId),Quantity:quantity,Unit:purchaseUnit(m,source),
      Net:Math.round((quantity*price+Number.EPSILON)*100)/100,
      Remarks:options.recipeNames?.[ingredientId]||"", "Raw demand":Math.round(raw*1e5)/1e5,
      Computed:computed,"Case size":caseSize(m)});
  }
  result.sort((a,b)=>a.Source.localeCompare(b.Source)||a.Ingredient.localeCompare(b.Ingredient));
  return {rows:result,issues};
}
