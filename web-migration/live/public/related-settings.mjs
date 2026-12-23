// Settings are grouped by the workspace where operators use them.
export const SETTINGS_GROUPS = Object.freeze([
 {id:"planning",label:"Planning",items:[["arrangements","Event arrangement templates"],["workflow","Workflow statuses"],["portfolio","Portfolio allocation"]]},
 {id:"purchase",label:"Purchase orders",items:[["drinksPackages","Drinks packages"],["formulas","Drinks formulas"],["cclgformulas","CCLG calculations"],["ingredients","Products & availability"],["prices","Supplier prices"],["email","Email configuration"]]},
 {id:"menu",label:"Menu Studio",items:[["drinksPackages","Drinks packages"],["menustudio","Dish & allergen master"],["menuconfig","Menu formats & themes"],["recipes","Cocktail & mocktail recipes"]]},
 {id:"staffing",label:"Staffing",items:[["staffing","Staff profiles"],["staffmatrix","Staffing calculation matrix"]]},
 {id:"resource",label:"Resources",items:[["ingredients","Products & availability"],["vendors","Supplier directory"],["prices","Supplier prices"],["staffing","Staff profiles"]]},
 {id:"operations",label:"Operations",items:[["zones","Zone instructions"],["additional","Additional packing records"]]},
 {id:"system",label:"System",items:[["users","Users & permissions"],["company","Company profile"],["email","Email configuration"],["appearance","Appearance"]]}
]);
export function settingsGroups(scope="all",allowed=()=>true,query=""){
 const term=String(query).trim().toLocaleLowerCase();
 const seen=new Set();
 return SETTINGS_GROUPS.flatMap(group=>{
  if(scope!=="all"&&group.id!==scope)return [];
  const items=group.items.filter(([id,label])=>allowed(id)&&(!term||(group.label+" "+label+" "+id).toLocaleLowerCase().includes(term))).filter(([id])=>{if(seen.has(id))return false;seen.add(id);return true;});
  return items.length?[{id:group.id,label:group.label,items}]:[];
 });
}
export const WORKSPACE_SETTINGS=Object.freeze({
 "dashboard-home":"system","planning-workspace":"planning","po-workspace":"purchase","po-history":"purchase",
 "recipe-catalogue":"menu","recipe-book-workspace":"menu","menu-workspace":"menu","ops-basic-menu-workspace":"menu",
 "staff-profiles-workspace":"staffing","ops-dispatch-workspace":"operations","ops-kitchen-workspace":"operations",
 "ops-event-workspace":"planning","ops-finance-workspace":"system","ops-routing-workspace":"operations",
 "venue-profiles-workspace":"resource"
});

// Compatibility for existing workspace settings links.
// Page-specific settings links. Server-side permission checks remain authoritative.
const SETTINGS=Object.freeze({
 "dashboard-home":[{label:"Company profile & logo",pane:"company",admin:true}],
 "planning-workspace":[{label:"Venue profiles",pane:"vendors",dataset:"venue",feature:"vendors"},{label:"Agency & staffing setup",pane:"staffing",admin:true},{label:"Staffing calculation matrix",pane:"staffmatrix",admin:true}],
 "po-workspace":[{label:"Products & availability",pane:"ingredients",feature:"ingredients"},{label:"Calculation formulas",pane:"formulas",feature:"formulas"},{label:"Supplier prices",pane:"vendors",dataset:"po_supplier_prices",feature:"prices"},{label:"PO email settings",pane:"email",admin:true}],
 "po-history":[{label:"Products & availability",pane:"ingredients",feature:"ingredients"},{label:"Supplier prices",pane:"vendors",dataset:"po_supplier_prices",feature:"prices"}],
 "recipe-catalogue":[{label:"Recipe management",pane:"recipes",feature:"recipes"}],
 "menu-workspace":[{label:"Dish & allergen master",pane:"menustudio",feature:"menuMaster"},{label:"Print formats & themes",pane:"menustudio",feature:"menuTemplates"}],
 "ops-dispatch-workspace":[{label:"Products & availability",pane:"ingredients",feature:"ingredients"},{label:"Smart routing",pane:"ingredients",view:"routing",admin:true},{label:"Additional packing records",pane:"additional",admin:true}],
 "ops-kitchen-workspace":[{label:"Additional packing records",pane:"additional",admin:true}],
 "ops-event-workspace":[{label:"Venue profiles",pane:"vendors",dataset:"venue",feature:"vendors"},{label:"Menu Studio master",pane:"menustudio",feature:"menuMaster"}],
 "ops-finance-workspace":[{label:"Email configuration",pane:"email",admin:true}],
 "ops-portfolio-workspace":[{label:"Portfolio allocation",pane:"portfolio",admin:true}]
});
export function relatedSettingsFor(workspace,profile,can){
 if(!profile||profile.mustReset||profile.must_reset)return [];
 return (SETTINGS[workspace]||[]).filter(item=>
  item.admin?profile.role==="Admin":typeof can==="function"&&can(profile,item.feature,"view")
 ).map(item=>({...item,access:item.admin||can(profile,item.feature,"edit")?"Manage":"View"}));
}
