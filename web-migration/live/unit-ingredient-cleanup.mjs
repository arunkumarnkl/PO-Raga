// Approved category corrections for the legacy Unit-sourced Garnish entries.
// Keep the original IDs, supplier/source, units, yields and price data.
const corrections=new Map([
 ["172",[/\blime juice\b/i,"Cocktail Juices"]],
 ["173",[/\blemon juice\b/i,"Cocktail Juices"]],
 ["174",[/\bmango puree\b/i,"Puree"]],
 ["175",[/\bblack salt\b/i,"Cocktail Seasonings"]],
 ["176",[/\bamchur powder\b/i,"Cocktail Seasonings"]],
 ["177",[/\bcoffee powder\b/i,"Coffee"]],
 ["179",[/\bearl\s*grey tea\b/i,"Tea"]],
 ["181",[/\bwhip cream\b/i,"Cream"]],
 ["182",[/\bcoconut cream\b/i,"Cream"]],
 ["183",[/\benglish breakfast tea\b/i,"Tea"]],
 ["185",[/\btabas+c?co sauce\b/i,"Cocktail Seasonings"]]
]);
export function updateUnitIngredientCategories(rows){
 const header=rows[0],id=header.indexOf("id"),name=header.indexOf("item"),source=header.indexOf("Source"),category=header.indexOf("category");
 if([id,name,source,category].some(x=>x<0))throw Error("Ingredient master is missing required headers");
 const changed=[];
 const updated=rows.map((row,i)=>{
  const key=String(row[id]??"").replace(/\.0+$/,""),match=i&&corrections.get(key);
  if(!match||!match[0].test(String(row[name]))||String(row[source]).trim().toLowerCase()!=="unit"||String(row[category]).trim().toLowerCase()!=="garnish")return row;
  const next=[...row];next[category]=match[1];changed.push({id:key,item:next[name],category:next[category]});return next;
 });
 return {rows:updated,changed};
}
