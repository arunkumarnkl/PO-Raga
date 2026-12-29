// Presentation only: existing capability keys and server checks stay unchanged.
// Empty groups intentionally have no switches until separate authorisation exists.
export const PERMISSION_MODULES=Object.freeze([
 [
  "dashboard",
  "Dashboard",
  []
 ],
 [
  "planning",
  "Event Planning",
  [
   "planning",
   "batchAssign",
   "batchAssignOverwrite"
  ]
 ],
 ["takeaway","Takeaway orders",["takeaway"]],
 [
  "staffing",
  "Staffing",
  [
   "staffTiming",
   "kitchenStaffing"
  ]
 ],
 [
  "purchaseOrders",
  "Purchase Orders",
  [
   "orders",
   "word"
  ]
 ],
 [
  "admin",
  "Admin",
  []
 ],
 [
  "usersPortfolio",
  "Users & Portfolio",
  [
   "accounts"
  ]
 ],
 [
  "settings",
  "Settings",
  [
   "formulas",
   "menuAdmin",
   "menuTemplates"
  ]
 ],
 [
  "menuRecipe",
  "Menu & Recipe",
  [
   "recipeBook",
   "recipes",
   "menuMaster",
   "menuEvents"
  ]
 ],
 [
  "products",
  "Products",
  [
   "ingredients",
   "prices",
   "supplierCatalogue",
   "supplierCataloguePrices"
  ]
 ],
 [
  "finance",
  "Finance",
  ["financeStaffing","pettyCash"]
 ],
 [
  "eventSheet",
  "Event Sheet",
  [
   "eventSheets"
  ]
 ],
 [
  "kitchen",
  "Kitchen",
  [
   "kitchenDashboard",
   "kitchenPacking"
  ]
 ],
 [
  "warehouse",
  "Warehouse Dispatch",
  []
 ],
 [
  "suppliers",
  "Supplier Management",
  [
   "vendors"
  ]
 ],
 [
  "reports",
  "Reports",
  [
   "reports"
  ]
 ],
 [
  "clientPortal",
  "Client Portal",
  [
   "menuClients"
  ]
 ],
 [
  "venueOperations",
  "Venue",
  ["venueProfiles"]
 ]
].map(([id,label,keys])=>Object.freeze({id,label,keys:Object.freeze(keys)})));
export function permissionModuleRows(features){
 const seen=new Set();
 const modules=PERMISSION_MODULES.map(m=>({...m,entries:m.keys.map(key=>{
  if(!Object.hasOwn(features,key)||seen.has(key))throw Error("INVALID_MODULE_MAPPING");
  seen.add(key);return [key,features[key]];
 })}));
 if(Object.keys(features).some(key=>!seen.has(key)))throw Error("UNMAPPED_PERMISSION");
 return modules;
}
