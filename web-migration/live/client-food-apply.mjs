import {normalizeSavedDraft,createBuilderDish} from "./public/menu-saved-draft.mjs";
import {canonicalDishKey} from "./food-menu-dedup.mjs";
const courseLabel=(s,c)=>c.startsWith("station:")?s.stations?.find(st=>"station:"+st.id===c)?.name||c:c==="Other"?"General / Buffet Items":c;
export function applyClientFoodSelection(saved,selection,catalogue){
 const draft=normalizeSavedDraft(saved),s=draft.snapshot;
 const meals=s.sessions.filter(m=>s.items.some(i=>i.sessionId===m.id));
 const additions=selection?.add||[],removals=selection?.remove||[];
 if(!additions.length&&!removals.length||additions.length+removals.length>40)throw Error("INVALID_FOOD_SELECTION");
 const removed=new Set(),changes=[];
 for(const r of removals){
  const m=meals[r.mealIndex],i=m&&s.items.filter(x=>x.sessionId===m.id)[r.dishIndex];
  if(!m||m.name!==r.meal||!i||i.name!==r.name||courseLabel(m,i.menuCourse)!==r.course||removed.has(i))throw Error("CLIENT_MENU_CHANGED");
  removed.add(i);changes.push({action:"Remove",meal:m.name,course:r.course,name:i.name});
 }
 const items=s.items.filter(i=>!removed.has(i)),recipes=[];
 for(const a of additions){
  const m=meals[a.mealIndex],matches=m?[...new Set(s.items.filter(i=>i.sessionId===m.id&&courseLabel(m,i.menuCourse)===a.course).map(i=>i.menuCourse))]:[];
  const d=catalogue.find(x=>x.id===(a.selectionId||a.dishId));
  if(!m||m.name!==a.meal||matches.length!==1||!d||d.pending||a.pending||(d.recipeId||d.id)!==a.dishId||(d.recipeRevision||d.revision)!==a.dishRevision||d.name!==a.name||JSON.stringify([d.declared,d.may,d.dietary])!==JSON.stringify([a.declared,a.may,a.dietary]))throw Error("RECIPE_OR_COURSE_REQUIRES_REVIEW");
  const course=matches[0];
  if(items.some(i=>i.sessionId===m.id&&i.menuCourse===course&&canonicalDishKey(i.name)===canonicalDishKey(d.name)))throw Error("DUPLICATE_MENU_DISH");
  const item=createBuilderDish([{id:a.dishId,name:d.name,category:d.category,subcategory:d.subcategory,desc:"",allergens:d.declared,mayContain:d.may,dietaryType:d.dietary}],a.dishId,m,course,items,"client-"+items.length);
  items.push(item);recipes.push({id:a.dishId,revision:a.dishRevision});changes.push({action:"Add",meal:m.name,course:a.course,name:d.name});
 }
 if(!items.length||meals.some(m=>!items.some(i=>i.sessionId===m.id)))throw Error("EMPTY_MEAL_REQUIRES_REVIEW");
 return {draft:normalizeSavedDraft({...draft,snapshot:{...s,items}}),changes,recipes};
}
