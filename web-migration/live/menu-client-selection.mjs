// Client-safe projection and proposal validation. Never writes to D1.
import {canonicalDishKey} from './food-menu-dedup.mjs';
const validId=v=>typeof v==='string'&&/^[a-zA-Z0-9][a-zA-Z0-9:_-]{0,127}$/.test(v);
const validText=(v,max)=>typeof v==='string'&&v.trim().length>0&&v.length<=max;
const labels=v=>Array.isArray(v)&&v.length<=30&&v.every(s=>validText(s,110));
const obj=v=>v&&typeof v==='object'&&!Array.isArray(v);
const allowed=(v,keys)=>obj(v)&&Object.keys(v).every(k=>keys.includes(k));
const invalid=()=>{throw Error('INVALID_CLIENT_SELECTION');};
export async function clientCatalogue(db,includeCards=false){
 const rows=(await db.prepare("SELECT id,name,category,subcategory,data_json,revision FROM ms_dishes WHERE archived=0 AND id NOT GLOB 'card-recipe-[0-9]*' ORDER BY id LIMIT ?").bind(2501).all()).results||[];
 if(rows.length>2500)throw Error('CLIENT_CATALOGUE_LIMIT');
 const counts=new Map();
 for(const row of rows){const k=canonicalDishKey(row.name);counts.set(k,(counts.get(k)||0)+1);}
 const result=[];
 for(const row of rows){
  let d;try{d=JSON.parse(row.data_json);}catch{continue;}
  const k=canonicalDishKey(row.name);
  if(!k||counts.get(k)!==1||!validId(row.id)||!validText(row.name,180)||!validText(row.category,100)||typeof row.subcategory!=='string'||row.subcategory.length>100||!Number.isSafeInteger(row.revision)||row.revision<1||!labels(d?.allergens)||!labels(d?.mayContain)||!['vegetarian','vegan','not_specified'].includes(d.dietaryType))continue;
  result.push({id:row.id,revision:row.revision,name:row.name,category:row.category,subcategory:row.subcategory,declared:[...d.allergens],may:[...d.mayContain],dietary:d.dietaryType});
 }
 if(!includeCards)return result;
 const items=(await db.prepare(`SELECT c.title,i.entry_id,i.section,i.subsection,i.display_name,i.revision AS itemRevision,
  i.match_status,d.id AS recipeId,d.revision AS recipeRevision,d.data_json
  FROM ms_workbook_cards c JOIN ms_workbook_card_items i ON i.code=c.code
  LEFT JOIN ms_dishes d ON d.master_uid=i.master_uid AND d.archived=0
  ORDER BY c.position,i.position`).all()).results||[];
 if(!items.length)return result;
 const placements=items.map(i=>{
  let data;
  try{data=JSON.parse(i.data_json);}catch{data=null;}
  const verified=["Exact Match","Admin confirmed"].includes(i.match_status)&&validId(i.recipeId)
   &&labels(data?.allergens)&&labels(data?.mayContain)&&["vegetarian","vegan","not_specified"].includes(data?.dietaryType);
  return {id:"card:"+i.entry_id,revision:i.itemRevision,recipeRevision:i.recipeRevision||0,
   recipeId:verified?i.recipeId:null,cuisine:i.title,name:i.display_name,category:i.section||"",subcategory:i.subsection||"",
   pending:!verified,declared:verified?data.allergens:[],may:verified?data.mayContain:[],dietary:verified?data.dietaryType:"not_specified"};
 });
 const listed=new Set(placements.map(row=>row.recipeId));
 return [...placements,...result.filter(row=>!listed.has(row.id)).map(row=>({...row,cuisine:"Other Recipe Book dishes"}))];
}
export function normalizeClientSelection(input,model){
 if(input===undefined)return undefined;
 if(!Array.isArray(model.catalogue)||!allowed(input,['add','remove','preferences']))invalid();
 const add=input.add??[],remove=input.remove??[],prefs=input.preferences??{};
 if(!Array.isArray(add)||!Array.isArray(remove)||add.length+remove.length>40||!allowed(prefs,['bride','groom','welcome','dietaryNotes','designNotes']))invalid();
 const added=new Set(),removed=new Set(),byId=new Map(model.catalogue.map(d=>[d.id,d]));
 const removals=remove.map(x=>{
  if(!allowed(x,['mealIndex','dishIndex'])||!Number.isSafeInteger(x.mealIndex)||x.mealIndex<0||!Number.isSafeInteger(x.dishIndex)||x.dishIndex<0)invalid();
  const meal=model.menu[x.mealIndex],dish=meal?.dishes[x.dishIndex],key=x.mealIndex+':'+x.dishIndex;
  if(!dish||removed.has(key))invalid();removed.add(key);
  return {mealIndex:x.mealIndex,meal:meal.name,dishIndex:x.dishIndex,name:dish.name,course:dish.course};
 });
 const additions=add.map(x=>{
  if(!allowed(x,['mealIndex','course','dishId','dishRevision'])||!Number.isSafeInteger(x.mealIndex)||x.mealIndex<0||!validId(x.dishId)||!validText(x.course,180))invalid();
  const meal=model.menu[x.mealIndex],d=byId.get(x.dishId),key=x.mealIndex+':'+x.course+':'+(d?.recipeId||d?.id);
  if(!meal||!d||d.revision!==x.dishRevision||!(meal.dishes.some(i=>i.course===x.course)||(!meal.dishes.length&&x.course===(d.category||'Menu')))||added.has(key)||meal.dishes.some((i,n)=>i.course===x.course&&canonicalDishKey(i.name)===canonicalDishKey(d.name)&&!removed.has(x.mealIndex+':'+n)))invalid();
  added.add(key);return {mealIndex:x.mealIndex,meal:meal.name,course:x.course,dishId:d.recipeId||d.id,dishRevision:d.recipeRevision||d.revision,...(d.cuisine?{cuisine:d.cuisine,selectionId:d.id,pending:!!d.pending}:{}),name:d.name,declared:d.declared,may:d.may,dietary:d.dietary};
 });
 const preferences={};
 for(const [k,max] of Object.entries({bride:90,groom:90,welcome:300,dietaryNotes:400,designNotes:400})){
  if(Object.hasOwn(prefs,k)){if(!validText(prefs[k],max))invalid();preferences[k]=prefs[k].trim();}
 }
 if(!additions.length&&!removals.length&&!Object.keys(preferences).length)return undefined;
 return {add:additions,remove:removals,preferences};
}
export function selectionSummary(s){
 if(!s)return [];
 const labels={bride:'Bride name',groom:'Groom name',welcome:'Table Menu Card welcome message',dietaryNotes:'Dietary requirements (verify with catering team)',designNotes:'Design / logo preferences'};
 return [...(s.remove||[]).map(x=>x.meal+' / '+x.course+': remove '+x.name),...(s.add||[]).map(x=>x.meal+' / '+x.course+': add '+x.name+(x.pending?' (recipe and allergen review required)':' (verify current declarations)')),...Object.entries(s.preferences||{}).map(([k,v])=>(labels[k]||k)+': '+v)];
}
