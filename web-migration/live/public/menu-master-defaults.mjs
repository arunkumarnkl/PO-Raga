// Shared Master Settings projection: only meal print defaults, never raw settings or images.
import {allowedDraftFormats} from './menu-renderer-preview-package.mjs';
const keys=['breakfast','lunch','dinner','hi-tea','late-night'];
const modes=['Buffet','Thali','Multi Stations','Plated Service','Bowl Food','Canapé','Live Station','Other'];
const courses=['Other','Canapé','Live Station','Starter','Main Course','Dessert'];
const formats=['a4','a4-live','half-a4','a8-grid','foldtags-grid','a6-grid','canape-grid'];
const object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
function selection(x){return Array.isArray(x)&&x.length<=formats.length&&new Set(x).size===x.length&&x.every(f=>formats.includes(f))?[...x]:null;}
export function projectMealDefaults(value){
 const result={};if(!object(value))return result;
 for(const key of keys){
  const input=Object.hasOwn(value,key)?value[key]:null;
  if(!object(input)||!modes.includes(input.service))continue;
  const rule={service:input.service,categoryFormats:{},courseServices:{}};
  const general=selection(input.formats);if(general!==null)rule.formats=general;
  for(const course of courses){
   const chosen=selection(input.categoryFormats?.[course]);if(chosen!==null)rule.categoryFormats[course]=chosen;
   const service=input.courses?.[course]?.default;
   if(['Starter','Main Course','Dessert'].includes(course)&&['Plated Service','Buffet','Bowl Food','Thali'].includes(service))rule.courseServices[course]=service;
  }
  result[key]=rule;
 }
 return result;
}
export async function readMealDefaults(db){
 try{
  const row=await db.prepare('SELECT value_json,revision FROM ms_settings WHERE key=?').bind('meal_defaults_v1').first();
  if(!row)return {status:'not-configured',revision:null,rules:{}};
  if(!Number.isSafeInteger(row.revision)||row.revision<1||typeof row.value_json!=='string'||row.value_json.length>100000)return {status:'unavailable',revision:null,rules:{}};
  const rules=projectMealDefaults(JSON.parse(row.value_json));
  return {status:Object.keys(rules).length?'configured':'not-configured',revision:row.revision,rules};
 }catch{return {status:'unavailable',revision:null,rules:{}};}
}
function mealKey(meal){
 const id=String(meal?.id||'').toLowerCase(),name=String(meal?.name||'').trim().toLowerCase();
 for(const [key,label] of [['breakfast','breakfast'],['lunch','lunch'],['dinner','dinner'],['hi-tea','hi tea'],['late-night','late night snack']])if(id===key||name===label)return key;
 return '';
}
// A setting is a suggestion for new dishes, not a constraint on saved choices.
// Never change the Event Sheet service mode; only use a matching, compatible rule.
export function chooseMealFormats(config,meal,course,fallback){
 const normal=selection(fallback);if(normal===null)throw Error('Invalid renderer defaults');
 const allowed=allowedDraftFormats(meal,course);
 const safeFallback=normal.filter(f=>allowed.includes(f));
 if(config?.status!=='configured')return safeFallback;
 const key=mealKey(meal),rule=Object.hasOwn(config.rules||{},key)?config.rules[key]:null;
 if(!rule||rule.service!==meal.serviceMode)return safeFallback;
 if(meal.serviceMode==='Plated Service'&&['Starter','Main Course','Dessert'].includes(course)){
  const expected=rule.courseServices?.[course]||'Plated Service';
  if((meal.courseServices?.[course]||'Plated Service')!==expected)return safeFallback;
 }
 const perCourse=Object.hasOwn(rule.categoryFormats||{},course)?rule.categoryFormats[course]:undefined;
 // Do not apply generic plated-meal format choices to fixed canapé/live courses.
 const chosen=selection(perCourse===undefined&&!(meal.serviceMode==='Plated Service'&&['Canapé','Live Station'].includes(course))?rule.formats:perCourse);
 return chosen!==null&&chosen.every(f=>allowed.includes(f))?chosen:safeFallback;
}
