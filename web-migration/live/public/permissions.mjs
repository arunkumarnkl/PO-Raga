// Shared capability definitions. Server-side checks remain authoritative.
export const ACTIONS=["view","add","edit","delete"];
export const ROLE_DESCRIPTIONS={
 Admin:"Full access to purchase orders, master records, users and role permissions.",
 "Standard user":"Co-Ordinator — assigned Planning events, Event Sheets, own purchase orders and Recipe Book. Permissions are configurable.",
 Bartenders:"Default: browse the read-only Recipe Book.",
 Kitchen:"See approved event calendars, session guest counts, confirmed menus and allergens; prepare Green/Purple kitchen packing quantities. No Co-Ordinator, Finance or administrative access."
};
export const POLICY_ROLES=["Admin","Standard user","Bartenders","GM","Planner","Finance","Kitchen"];
// Co-Ordinator has two access profiles under one visible role. The planning-only
// profile is capped server-side, even if a stale policy tries to grant PO access.
export const PLANNING_ONLY_FEATURES=["takeaway","planning","eventSheets","staffTiming","reports","batchAssign","batchAssignOverwrite","venueProfiles"];
export const FEATURES={
 planning:{label:"Event Planning",description:"View, add, edit or delete planning events.",scope:"Co-Ordinator access stays assignment-scoped",actions:ACTIONS},
 batchAssign:{label:"Weekly Planning · Batch Assign",description:"Preview and apply multiple allocations to selected events; existing event and departmental permissions still apply.",scope:"Assigned-event scope; approved events and locked allocations protected",actions:["view","edit"]},
 batchAssignOverwrite:{label:"Weekly Planning · Batch Assign overwrite",description:"Allow explicit replacement of existing unlocked allocations after preview.",scope:"Requires Batch Assign edit; never overrides approval locks",actions:["view","edit"]},
 reports:{label:"Reports",description:"View and print event-related reports. Co-Ordinators see allotted events only; staffing reports require Staffing Planner view.",scope:"Co-Ordinator: strictly assigned events only · no all-event override",actions:["view"]},
 takeaway:{label:"Takeaway orders",description:"Add creates an order. Edit revises your own returned orders, reviews orders for Directors or manages invoices for Finance.",scope:"Operations Manager (Admin), Co-Ordinators and linked Sales users can create. Kitchen sees approved dishes only.",actions:["view","add","edit"]},
 eventSheets:{label:"Event Sheets",description:"Create, reuse and edit Event Sheets, with assigned-event scope and safe Planning handoff.",scope:"Co-Ordinator only sees their assigned events; Admin manages approvals",actions:["view","add","edit"]},
 kitchenDashboard:{label:"Kitchen · Approved event dashboard",description:"Read confirmed event calendar, assigned Co-Ordinator, meals, pax, menus and allergen summary.",scope:"Only final-approved Event Sheets; no client finance data",actions:["view"]},
 kitchenPacking:{label:"Kitchen · Green/Purple packing",description:"View session-wise quantities, enter manual quantities and review required departments. Porter checks stay on paper.",scope:"Approved events; no Blue Zone purchasing controls",actions:["view","edit"]},
 kitchenStaffing:{label:"Kitchen staffing",description:"View and save independent Chef and Kitchen Porter staffing plans.",scope:"Kitchen team · approved events only",actions:["view","edit"]},
 pettyCash:{label:"Weekly petty cash",description:"View cashbook, enter transactions and reconcile or close weekly accounts.",scope:"Finance and authorised Admin only",actions:["view","edit"]},
 financeStaffing:{label:"Consolidated staffing",description:"View, record actual attendance and finalise labour costs.",scope:"Finance and authorised Admin only",actions:["view","edit"]},
 staffTiming:{label:"Staffing Planner",description:"View or edit staffing headcounts and shifts.",scope:"Existing event scope applies",actions:["view","edit"]},
 orders:{label:"Purchase orders",description:"Create, open, edit, delete or restore drafts.",scope:"Own POs for Co-Ordinators, all for Finance and Operations",actions:ACTIONS},
 word:{label:"Supplier Word orders",description:"Preview and download Word files for saved POs.",scope:"Requires PO view access",actions:["view"]},
 recipeBook:{label:"Recipe Book",description:"Browse ingredients, serving details and images.",scope:"Read only",actions:["view"]},
 recipes:{label:"Recipe Management",description:"Manage the recipe master and recipe images.",scope:"Shared master records",actions:ACTIONS},
 supplierCatalogue:{label:"Supplier CCLG catalogue",description:"Manage supplier offers against existing common product SKUs.",scope:"Admin and authorised Finance; price access separately controlled",actions:["view","edit"]},
 supplierCataloguePrices:{label:"Supplier catalogue commercial rates",description:"View or edit supplier pack prices and price history.",scope:"Requires supplier catalogue access",actions:["view","edit"]},
 ingredients:{label:"Ingredients",description:"Manage ingredients, pack sizes and prices.",scope:"Shared master records",actions:["view","add","edit"]},
 venueProfiles:{label:"Venue Profiles",description:"View, add and edit shared operational venue profiles.",scope:"Admin and Co-Ordinators; no supplier master or deletion access",actions:["view","add","edit"]},
 vendors:{label:"Vendors, venues and contacts",description:"Manage supplier and event contact records.",scope:"Shared master records",actions:ACTIONS},
 prices:{label:"Supplier prices",description:"Manage supplier price records.",scope:"Shared master records",actions:["view","add","edit"]},
 formulas:{label:"Editable calculations",description:"Manage meal rules, alcohol guides and calculation settings.",scope:"Shared rules",actions:["view","add","edit"]},
 menuEvents:{label:"Menu Studio · Event menus",description:"Create, edit, view and archive event-specific menus.",scope:"Assigned planning events only",actions:ACTIONS},
 menuMaster:{label:"Menu Studio · Dish & allergen database",description:"Edit the menu dish master, allergens, dietary labels and may-contain data.",scope:"Shared menu master · audited",actions:ACTIONS},
 menuTemplates:{label:"Menu Studio · Themes & print layouts",description:"Manage menu themes, print formats, meal defaults and design templates.",scope:"Shared Menu Studio settings",actions:ACTIONS},
 menuClients:{label:"Menu Studio · Client designs & approvals",description:"Review designs, manage event-scoped invitations and approvals.",scope:"Assigned menu events · invitation controls",actions:ACTIONS},
 menuAdmin:{label:"Menu Studio · Master settings",description:"Configure global Menu Studio settings and publishing.",scope:"Administrators only",actions:ACTIONS,adminOnly:true},
 accounts:{label:"User accounts & role permissions",description:"Manage accounts, access rules, titles and diagnostics.",scope:"Admin only",actions:ACTIONS,adminOnly:true}
};
export const DATASET_FEATURE={
 recipe:"recipes",po_recipe_notes:"recipes",po_recipe_images:"recipes",ingredients:"ingredients",
 vendor_data:"vendors",venue:"vendors",contacts:"vendors",po_supplier_prices:"prices",
 po_rules:"formulas",po_alcohol_matrix:"formulas",po_settings:"formulas"
};
export function defaults(role){
 if(role==="General Manager"){
   const full=defaults("Admin");
   return Object.fromEntries(Object.keys(full).map(k=>[k,["planning","batchAssign","batchAssignOverwrite","staffTiming","eventSheets","kitchenDashboard","kitchenPacking","kitchenStaffing","menuEvents","menuClients","menuMaster","recipes","recipeBook","reports","venueProfiles"].includes(k)?full[k].filter(a=>a!=="delete"):["orders","ingredients","pettyCash","financeStaffing"].includes(k)?["view"]:[]]));
 }
 return Object.fromEntries(Object.entries(FEATURES).map(([key,feature])=>[key,role==="Admin"?[...feature.actions]:
  key==="takeaway"&&POLICY_ROLES.includes(role)?role==="Kitchen"?["view"]:["view","add","edit"]:
  role==="Kitchen"&&["kitchenDashboard","kitchenPacking","kitchenStaffing"].includes(key)?[...feature.actions]:
  role==="Finance"&&["financeStaffing","pettyCash","supplierCatalogue","supplierCataloguePrices"].includes(key)?["view","edit"]:
  key==="venueProfiles"&&["Planner","Standard user"].includes(role)?["view","add","edit"]:
  key==="reports"&&["GM","Planner","Standard user","Finance"].includes(role)?["view"]:
  key==="eventSheets"&&["Planner","Standard user","GM"].includes(role)?role==="GM"?["view"]:["view","add","edit"]:
  ["GM","Planner","Standard user","Finance"].includes(role)&&["planning","staffTiming"].includes(key)?role==="Finance"?["view"]:key==="planning"&&role==="GM"?["view","add","edit"]:["view","edit"]:
  role==="Finance"&&["orders","word"].includes(key)?["view"]:
  key==="recipeBook"&&["Standard user","Bartenders"].includes(role)?["view"]:
  role==="Standard user"&&key==="orders"?[...ACTIONS]:role==="Standard user"&&key==="word"?["view"]:[]]));
}
export function normalizePermissions(input,role=""){
 if(!input||typeof input!=="object"||Array.isArray(input))throw Error("INVALID_PERMISSIONS");
 const out=defaults("");
 if(!Object.hasOwn(input,"takeaway"))out.takeaway=defaults(role).takeaway;
 if(!Object.hasOwn(input,"venueProfiles"))out.venueProfiles=defaults(role).venueProfiles;
 if(!Object.hasOwn(input,"planning"))out.planning=defaults(role).planning;
 if(!Object.hasOwn(input,"eventSheets"))out.eventSheets=defaults(role).eventSheets;
 if(!Object.hasOwn(input,"staffTiming"))out.staffTiming=defaults(role).staffTiming;
  for(const [key,actions] of Object.entries(input)){
  const feature=Object.hasOwn(FEATURES,key)?FEATURES[key]:null;
  if(!feature||!Array.isArray(actions)||new Set(actions).size!==actions.length||actions.some(x=>!feature.actions.includes(x))||feature.adminOnly&&actions.length&&role!=="Admin")throw Error("INVALID_PERMISSIONS");
  if(actions.length&&!actions.includes("view"))throw Error("VIEW_PERMISSION_REQUIRED");
  out[key]=ACTIONS.filter(x=>actions.includes(x));
 }
 if(!Object.hasOwn(input,"reports"))out.reports=out.planning.includes("view")?defaults(role).reports:[];
 if(!Object.hasOwn(input,"batchAssign"))out.batchAssign=out.planning.includes("edit")?defaults(role).batchAssign:[];
 if(!Object.hasOwn(input,"batchAssignOverwrite"))out.batchAssignOverwrite=out.batchAssign.includes("edit")?defaults(role).batchAssignOverwrite:[];
 if(role==="General Manager"){
  const limit=defaults(role);
  for(const [k,actions] of Object.entries(out))if(actions.some(a=>!limit[k].includes(a)))throw Error("INVALID_PERMISSIONS");
 }
 if(role==="Admin"){
  out.accounts=[...ACTIONS];
  // Preserve full Admin control when loading an older saved policy.
  for(const name of ["menuEvents","menuMaster","menuTemplates","menuClients","menuAdmin"])out[name]=[...FEATURES[name].actions];
 }
 if(out.batchAssign.length&&(!out.planning.includes("view")||out.batchAssign.includes("edit")&&!out.planning.includes("edit")))throw Error("VIEW_PERMISSION_REQUIRED");
 if(out.batchAssignOverwrite.length&&!out.batchAssign.includes("edit"))throw Error("VIEW_PERMISSION_REQUIRED");
 if(out.reports.length&&!out.planning.includes("view"))throw Error("VIEW_PERMISSION_REQUIRED");
 if(out.staffTiming.length&&!out.planning.includes("view"))throw Error("VIEW_PERMISSION_REQUIRED");
 if(role==="Kitchen"&&Object.entries(out).some(([feature,actions])=>actions.length&&(feature==="takeaway"?actions.some(a=>a!=="view"):!["kitchenDashboard","kitchenPacking","kitchenStaffing"].includes(feature))))throw Error("INVALID_PERMISSIONS");
 if((out.kitchenPacking?.length||out.kitchenStaffing?.length)&&!out.kitchenDashboard?.includes("view"))throw Error("VIEW_PERMISSION_REQUIRED");
 if(role==="Planner"&&Object.entries(out).some(([feature,actions])=>actions.length&&!PLANNING_ONLY_FEATURES.includes(feature)))throw Error("PLANNING_ONLY_ACCESS_RESTRICTED");
 if(out.word.length&&!out.orders.includes("view"))throw Error("VIEW_PERMISSION_REQUIRED");
 return out;
}
export function can(profile,feature,action="view"){
 if(!profile||profile.mustReset||profile.must_reset||!Object.hasOwn(FEATURES,feature)||!FEATURES[feature].actions.includes(action))return false;
 if(FEATURES[feature].adminOnly)return profile.role==="Admin";
 const role=profile.policyRole||(profile.finance?"Finance":profile.role);
 if(!POLICY_ROLES.includes(role))return false;
 if(role==="Planner"&&!PLANNING_ONLY_FEATURES.includes(feature))return false;
 if(profile.generalManager&&["financeStaffing","pettyCash","kitchenStaffing"].includes(feature))return !!profile.permissions?.[feature]?.includes(action);
 if(["financeStaffing","pettyCash","supplierCatalogue","supplierCataloguePrices"].includes(feature)&&!["Admin","Finance"].includes(role))return false;
 if(feature==="venueProfiles"&&!["Admin","Planner","Standard user"].includes(role))return false;
 if(feature==="kitchenStaffing"&&!["Admin","Kitchen"].includes(role))return false;
 const matrix=profile.permissions??defaults(role);
 const allowed=Object.hasOwn(matrix,feature)?matrix[feature]:["takeaway","eventSheets","reports","batchAssign","batchAssignOverwrite","venueProfiles"].includes(feature)?defaults(role)[feature]:[];
 return allowed.includes("view")&&allowed.includes(action)&&(feature!=="supplierCataloguePrices"||can(profile,"supplierCatalogue",action))&&(feature!=="word"||matrix.orders?.includes("view"))&&(feature!=="kitchenStaffing"||can(profile,"kitchenDashboard"))&&(feature!=="reports"||can(profile,"planning"))&&(feature!=="batchAssign"||can(profile,"planning",action))&&(feature!=="batchAssignOverwrite"||can(profile,"batchAssign","edit"));
}
export const canManage=profile=>["supplierCatalogue","recipes","ingredients","vendors","prices","formulas","menuMaster","menuTemplates","menuClients","menuAdmin","accounts"].some(feature=>can(profile,feature));
