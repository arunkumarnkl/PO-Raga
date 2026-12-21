// Yellow Zone classification is a display/dispatch responsibility, never a
// rewrite of the PO source. Identifiers and source quantities remain unchanged.
export const YELLOW_CATEGORIES=[
 "Warehouse CCLG & service equipment",
 "Tea, coffee & creams",
 "Canapé & Service Accessories",
 "Glassware"
];
const norm=x=>String(x??"").trim().toLowerCase();
export function yellowCategory(item,{kitchenAccessory=false}={}){
 if(kitchenAccessory)return YELLOW_CATEGORIES[2];
 const category=norm(item?.category||item?.department);
 const name=norm(item?.name||item?.item);
 if(/\b(accessor|equipment|cclg)\b/.test(category)&&
  /\b(wooden (?:katoris?|plates?|spoons?|cones?|cups?|shot cups?|cocktail sticks?)|bamboo boats?|hot towels?|silver spoons?|shot glasses?|cocktail sticks?|newspaper cones?|special trays?|rectangular trays?|round trays?|square trays?|serving slates?)\b/.test(name))
  return YELLOW_CATEGORIES[2];
 if(/\b(glassware|glasses|glass ware)\b/.test(category)||/\b(martini|whisky tumbler|cocktail glasses|mocktail glasses|wine glass|champagne glass|shot glasses|slimjim|hurricane glass|jaggerbomb glass)\b/.test(name))
  return YELLOW_CATEGORIES[3];
 if(/^(tea|coffee|cream)$/.test(category)||/\b(tea bags?|tea\s*\/\s*coffee|coffee powder|coffee flask|hot water urn|double\/whip cream|coconut cream)\b/.test(name))
  return YELLOW_CATEGORIES[1];
 if(/\b(unit list|accessor|crockery|cutlery|tableware|serving ware|equipment|linen|warehouse item)\b/.test(category)||
  /\b(thalis?|katoris?|ramekins?|remikens?|bowls?|plates?|jugs?|trays?|trolleys?|table numbers|cutlery|crockery|flasks?|urns?|chilling tubs?|linen|napkins?|service equipment)\b/.test(name)){
  // Furniture and ice retain their existing dedicated order routes.
  if(/\b(furniture|chairs?|chivari|chiavari|ice bags?)\b/.test(category+" "+name))return "";
  return YELLOW_CATEGORIES[0];
 }
 return "";
}
// Keep the original four categories for historical manual records and receipts.
export const KITCHEN_YELLOW_CATEGORIES=Object.freeze([YELLOW_CATEGORIES[1],YELLOW_CATEGORIES[2]]);
export function kitchenYellowCategory(item,options){
 const category=yellowCategory(item,options);
 return KITCHEN_YELLOW_CATEGORIES.includes(category)?category:"";
}
export const yellowCatalogId=productId=>"YPR-"+String(productId).replace(/\.0+$/,"");
export function splitWarehouseZoneRows(rows){
 const blue=[],yellow=[];
 for(const row of rows||[]){
  const item=row.item||row;
  const category=item.officeZone==="BLUE"?"":kitchenYellowCategory(item);
  if(category)yellow.push({...row,yellowCategory:category});
  else blue.push(row);
 }
 return {blue,yellow};
}
// Manual Kitchen entries and PO allocations are intentionally kept as separate
// sources until a human resolves possible SKU/name overlaps.
export function yellowRowConflict(a,b){
 const sku=x=>norm(x.productSku||x.product_sku||"");
 const name=x=>norm(x.name||x.item?.name||x.itemName);
 return !!(sku(a)&&sku(b)&&sku(a)===sku(b)||name(a)&&name(b)&&name(a)===name(b));
}
