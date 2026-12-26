// Read-only projection of the approved event's service policy. The server
// remains authoritative for procurement; no browser input supplies policy.
export const SERVICE_DRINK_SESSIONS=["Breakfast","Lunch","Reception","Dinner"];
export function serviceDrinkSessions(event){
 const service=event?.approvedDrinksPackages?.alcoholService;
 if(!service)return null;
 const allowed=new Set([...(service.sharedSessions||[]),...(service.earlyExceptions||[])]);
 return SERVICE_DRINK_SESSIONS.filter(name=>allowed.has(name)&&event.sessions?.some(s=>s.name===name&&Number(s.pax)>0));
}
// Named soft recipes and mixed scopes need explicit meal servings even in one hall.
export function packageDrinkSessions(event,standalone){
 const service=serviceDrinkSessions(event);if(service)return service;
 const approved=event?.approvedDrinksPackages,selection=standalone?.selection;
 const soft=approved?.scopes?.filter(s=>s.type==="soft"&&s.packageId!=="no-drinks")||[];
 const alcohol=approved?.scopes?.filter(s=>s.type==="alcohol")||[];
 const early=(approved?.items||[]).filter(i=>i.kind==="recipe").flatMap(i=>i.sessions.filter(s=>["Breakfast","Lunch"].includes(s)));
 const softRecipe=(approved?.items||[]).some(i=>i.kind==="recipe"&&soft.some(scope=>scope.packageId===i.packageId&&i.sessions.some(s=>scope.sessions.includes(s))));
 if(approved&&(early.length||soft.length&&alcohol.length||softRecipe))return SERVICE_DRINK_SESSIONS.filter(s=>early.includes(s)||[...soft,...alcohol].some(scope=>scope.sessions.includes(s)&&["Reception","Dinner"].includes(s)));
 // A named alcohol-only recipe retains its approved meal(s), not the legacy Reception default.
 const alcoholRecipeSessions=(approved?.items||[]).filter(i=>i.kind==="recipe"&&alcohol.some(scope=>scope.packageId===i.packageId&&i.sessions.some(s=>scope.sessions.includes(s)))).flatMap(i=>i.sessions);
 if(alcoholRecipeSessions.length)return SERVICE_DRINK_SESSIONS.filter(s=>alcoholRecipeSessions.includes(s));
 const selectedSoftRecipe=selection?.soft.some(x=>x.packageId!=="no-drinks"&&Object.entries(x.selected||{}).some(([key,choices])=>/cocktail|mocktail/.test(key)&&Array.isArray(choices)&&choices.length>0));
 if(selection?.alcohol&&selection.soft.some(x=>["Breakfast","Lunch"].includes(x.session)&&x.packageId!=="no-drinks")||selectedSoftRecipe)return SERVICE_DRINK_SESSIONS.filter(s=>standalone.sessions?.some(x=>x.name===s&&Number(x.pax)>0)&&(selection.alcohol||selection.soft.some(x=>x.session===s&&x.packageId!=="no-drinks")));
 return null;
}
export function serviceRecipeOptions(event,recipes=[]){
 const approved=event?.approvedDrinksPackages,service=approved?.alcoholService;
 if(!service)return recipes;
 const names=new Set([...(service.cocktails||[]),...(service.mocktails||[])].map(ref=>String(ref).replace(/^recipe:/,"")));
 for(const r of approved.customRecipes||[])names.add(r.name);
 return recipes.filter(r=>names.has(r.name));
}
export function groupServiceDrinks(drinks,serviceSessions=null){
 const groups=new Map();
 for(const {name,servings,session} of drinks){
  if(!groups.has(name))groups.set(name,{name,total:0,Breakfast:0,Lunch:0,Reception:0,Dinner:0,unallocated:0});
  const row=groups.get(name),qty=Number(servings)||0;
  row.total+=qty;
  if(SERVICE_DRINK_SESSIONS.includes(session))row[session]+=qty;
  else if(serviceSessions){
   if(serviceSessions.length===1)row[serviceSessions[0]]+=qty;
   else row.unallocated+=qty;
  }else{const reception=Math.ceil(qty/2);row.Reception+=reception;row.Dinner+=qty-reception;}
 }
 return groups;
}
export function isProcurementProduct(id,{service,excludedIds=[],alcoholic=false,alcoholEnabled=false}={}){
 if(excludedIds.some(value=>String(value)===String(id)))return false;
 if(!alcoholic)return true;
 if(!service)return alcoholEnabled;
 return (service.overrides||[]).find(r=>String(r.productId)===String(id))?.source=== "ragasaan"||(!(service.overrides||[]).some(r=>String(r.productId)===String(id))&&service.source==="ragasaan");
}

export function hasSessionDemand(row,meal){
 // Explicit zero is authoritative. RecDrinks can include other meals.
 const qty=row.sessionQuantities?.[meal];
 if(qty!=null)return Number(qty)>0;
 const parts=row.components||{};
 return Number(parts[meal])>0||Number(meal==="Reception"?parts.RecDrinks:meal==="Dinner"?parts.Alcohol:0)>0;
}
export function usesTableJuice(plan,meal){
 const scopes=plan?.scopes?.filter(s=>s.sessions?.includes(meal))||[];
 // The single-juice dropdown cannot represent a cleared or multi-juice approval.
 if(scopes.some(s=>s.beverages?.Juices))return false;
 if(!scopes.some(s=>!s.calculationMode&&!["no-drinks","table-only","standard-soft"].includes(s.packageId)))return true;
 return (plan.items||[]).some(i=>i.kind==="product"&&i.groupId==="table-juice"&&i.sessions?.includes(meal));
}
