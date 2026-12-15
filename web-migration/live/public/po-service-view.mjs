// Read-only projection of the approved event's service policy. The server
// remains authoritative for procurement; no browser input supplies policy.
export const SERVICE_DRINK_SESSIONS=["Breakfast","Lunch","Reception","Dinner"];
export function serviceDrinkSessions(event){
 const service=event?.approvedDrinksPackages?.alcoholService;
 if(!service)return null;
 const allowed=new Set([...(service.sharedSessions||[]),...(service.earlyExceptions||[])]);
 return SERVICE_DRINK_SESSIONS.filter(name=>allowed.has(name)&&event.sessions?.some(s=>s.name===name&&Number(s.pax)>0));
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
