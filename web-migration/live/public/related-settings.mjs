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

// Resolve the current workspace to a settings directory scope.
export function settingsContextFor(group="",workspace=""){
 const groups={purchase:"purchaseGroup",menu:"menuGroup",resource:"resource",staffing:"staffing"};
 const workspaces={
  "dashboard-home":"global","planning-workspace":"planning","menu-workspace":"menu",
  "ops-basic-menu-workspace":"menu","ops-event-workspace":"event",
  "ops-dispatch-workspace":"stock","ops-kitchen-workspace":"kitchen",
  "ops-finance-workspace":"finance","ops-routing-workspace":"routing"
 };
 return group?(groups[group]||""):(workspaces[workspace]||"");
}
