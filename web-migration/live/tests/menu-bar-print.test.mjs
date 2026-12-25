import {test} from 'node:test';
import assert from 'node:assert/strict';
import {beveragePrintPlan} from '../public/menu-linked-library.mjs';
import {normalizePackageRequest} from '../public/drinks-package-master.mjs';
const drinks={'cocktails':'Bellini',mocktails:'Virgin Mojito',welcome:'Prosecco',beer:'Lager','wine-red':'Merlot',spirits:'Vodka','shots-0':'Tequila',mixers:'Tonic',water:'Hildon',fizzy:'Coke','table-juice':'Apple'};
const plan=recipeService=>({selection:{alcohol:{recipeService}},scopes:[{type:'alcohol',packageId:'gold'}],items:Object.entries(drinks).map(([groupId,label])=>({packageId:'gold',groupId,label}))});
test('No alcohol, no beverage print. Unspecified service requires review',()=>{
 assert.throws(()=>beveragePrintPlan(null),/alcohol package/);
 assert.throws(()=>beveragePrintPlan(plan()),/Whole day/);
});
test('Print service survives save and validation',()=>{
 const raw={alcohol:{packageId:'gold',selected:{},recipeService:'reception'},soft:[],special:[]};
 const save=()=>normalizePackageRequest(raw,[{id:'gold',type:'alcohol',groups:[]}],['Dinner']);
 assert.equal(save().alcohol.recipeService,'reception');raw.alcohol.recipeService='unknown';assert.throws(save,/INVALID_RECIPE_SERVICE/);
});
for(const mode of ['reception','whole-day'])test(mode+' alcohol menu excludes soft drinks and prints two labels per recipe',()=>{
 const {sections,reception,tags}=beveragePrintPlan(plan(mode));
 assert.deepEqual(sections.flatMap(s=>s.items),[...(mode==='whole-day'?['Bellini','Virgin Mojito']:[]),'Prosecco','Lager','Merlot','Vodka','Tequila']);
 assert.deepEqual(reception.flatMap(s=>s.items),mode==='reception'?['Bellini','Virgin Mojito']:[]);
 assert.deepEqual(tags.map(t=>t.label),['Bellini','Bellini','Virgin Mojito','Virgin Mojito']);
 assert.match(sections.at(-1).note,/two hours after dinner only/);
});

test('Reception-only package without other bar selections has its own page and no empty main menu',()=>{
 const p=plan('reception');p.items=[];p.customRecipes=[{type:'Mocktail',name:'Mango cooler'}];
 const out=beveragePrintPlan(p);
 assert.deepEqual(out.sections,[]);
 assert.deepEqual(out.reception,[{name:'Mocktails',items:['Mango cooler']}]);
 assert.equal(out.tags.length,2);
});
