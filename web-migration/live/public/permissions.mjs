// Shared capability definitions. Server-side checks remain authoritative.
export const ACTIONS=["view","add","edit","delete"];
export const ROLE_DESCRIPTIONS={
 Admin:"Full access to purchase orders, master records, users and role permissions.",
 "Standard user":"Default: build orders, manage your own drafts and browse the Recipe Book.",
 Bartenders:"Default: browse the read-only Recipe Book."
};
export const FEATURES={
 orders:{label:"Purchase orders",description:"Create, open, edit, delete or restore drafts.",scope:"Own POs for Planners, all for Finance and Operations",actions:ACTIONS},
 word:{label:"Supplier Word orders",description:"Preview and download Word files for saved POs.",scope:"Requires PO view access",actions:["view"]},
 recipeBook:{label:"Recipe Book",description:"Browse ingredients, serving details and images.",scope:"Read only",actions:["view"]},
 recipes:{label:"Recipe Management",description:"Manage the recipe master and recipe images.",scope:"Shared master records",actions:ACTIONS},
 ingredients:{label:"Ingredients",description:"Manage ingredients, pack sizes and prices.",scope:"Shared master records",actions:["view","add","edit"]},
 vendors:{label:"Vendors, venues and contacts",description:"Manage supplier and event contact records.",scope:"Shared master records",actions:ACTIONS},
 prices:{label:"Supplier prices",description:"Manage supplier price records.",scope:"Shared master records",actions:["view","add","edit"]},
 formulas:{label:"Editable calculations",description:"Manage meal rules, alcohol guides and calculation settings.",scope:"Shared rules",actions:["view","add","edit"]},
 accounts:{label:"User accounts & role permissions",description:"Manage accounts, access rules, titles and diagnostics.",scope:"Admin only",actions:ACTIONS,adminOnly:true}
};
export const DATASET_FEATURE={
 recipe:"recipes",po_recipe_notes:"recipes",po_recipe_images:"recipes",ingredients:"ingredients",
 vendor_data:"vendors",venue:"vendors",contacts:"vendors",po_supplier_prices:"prices",
 po_rules:"formulas",po_alcohol_matrix:"formulas",po_settings:"formulas"
};
export function defaults(role){
 return Object.fromEntries(Object.entries(FEATURES).map(([key,feature])=>[key,role==="Admin"?[...feature.actions]:
  key==="recipeBook"&&["Standard user","Bartenders"].includes(role)?["view"]:
  role==="Standard user"&&key==="orders"?[...ACTIONS]:role==="Standard user"&&key==="word"?["view"]:[]]));
}
export function normalizePermissions(input){
 if(!input||typeof input!=="object"||Array.isArray(input))throw Error("INVALID_PERMISSIONS");
 const out=defaults("");
 for(const [key,actions] of Object.entries(input)){
  const feature=Object.hasOwn(FEATURES,key)?FEATURES[key]:null;
  if(!feature||!Array.isArray(actions)||new Set(actions).size!==actions.length||actions.some(x=>!feature.actions.includes(x))||feature.adminOnly&&actions.length)throw Error("INVALID_PERMISSIONS");
  if(actions.length&&!actions.includes("view"))throw Error("VIEW_PERMISSION_REQUIRED");
  out[key]=ACTIONS.filter(x=>actions.includes(x));
 }
 if(out.word.length&&!out.orders.includes("view"))throw Error("VIEW_PERMISSION_REQUIRED");
 return out;
}
export function can(profile,feature,action="view"){
 if(!profile||profile.mustReset||profile.must_reset||!Object.hasOwn(FEATURES,feature)||!FEATURES[feature].actions.includes(action))return false;
 if(profile.finance)return action==="view"&&["orders","word"].includes(feature);
 if(profile.role==="Admin")return true;
 if(!["Standard user","Bartenders"].includes(profile.role)||FEATURES[feature].adminOnly)return false;
 const matrix=profile.permissions??defaults(profile.role);
 const allowed=matrix[feature]||[];
 return allowed.includes("view")&&allowed.includes(action)&&(feature!=="word"||matrix.orders?.includes("view"));
}
export const canManage=profile=>["recipes","ingredients","vendors","prices","formulas","accounts"].some(feature=>can(profile,feature));
