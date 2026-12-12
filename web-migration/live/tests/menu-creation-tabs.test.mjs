import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {builderCourses,builderCourseService,createBuilderDish,changeDraftMeal,normalizeSavedDraft,reorderPrintItems} from '../public/menu-saved-draft.mjs';
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
const bridge=read('../../../scripts/menu-renderer-lab-bridge.mjs');
const css=read('../../../scripts/menu-renderer-preview.mjs');
test('linked menu creation retains advanced course tools behind the compact session editor',()=>{
 assert.match(bridge,/mealChips\.after\(styleRow,setupMessage,setupButton,courseChips\)/);
 assert.match(bridge,/const filterKey=\(\)=>JSON\.stringify\(\[mealPick\.value,baseMeal\(\)\?\.serviceMode,coursePick\.value,baseMeal\(\)\?\.courseServices\?\.\[coursePick\.value\]/);
 assert.match(bridge,/filterState\.set\(key,/);
 assert.match(bridge,/categoryFilter/);
 assert.match(bridge,/subcategoryFilter/);
 assert.match(bridge,/for\(const \[category,rows\] of grouped\(items\)\)/);
 assert.match(bridge,/i\.sessionId===mealPick\.value&&i\.menuCourse===coursePick\.value/);
 assert.match(bridge,/workSummary\.hidden=printStudio\|\|menuBuildOnly/);
 assert.match(bridge,/if\(menuBuildOnly\)\{if\(output\.contains\(paper\)\|\|output\.contains\(summary\)\)output\.replaceChildren\(\);showEditors\(\);renderCompactMenu\(\);status\.textContent='';return;/);
 assert.match(css,/\.lab-menu-columns\{display:grid;grid-template-columns:minmax\(0,1fr\) minmax\(0,1fr\)/);
 assert.match(css,/#lab-workspace\[data-menu-build-only\] #po-raga-lab-output\{display:none!important\}/);
 assert.match(bridge,/if\(summary\.parentNode!==output\|\|liveTotals\.parentNode!==output\)output\.replaceChildren\(summary,liveTotals\)/);
});
test('course-wise buffet reuses existing validated per-course service and preserves dish declarations',()=>{
 let meal={id:'dinner',name:'Dinner',serviceMode:'Plated Service',time:'',courseServices:{},courseTimes:{}};
 for(const course of ['Starter','Main Course','Dessert'])meal=builderCourseService(meal,course,'Buffet');
 assert.deepEqual(meal.courseServices,{Starter:'Buffet','Main Course':'Buffet',Dessert:'Buffet'});
 assert.ok(builderCourses(meal).includes('Main Course'));
 const catalog=[{id:'d1',name:'Dal',category:'Vegetarian',subcategory:'Lentils',dietaryType:'vegetarian',allergens:['Milk'],mayContain:[]}];
 const row=createBuilderDish(catalog,'d1',meal,'Main Course',[],'uid-1');
 assert.deepEqual(row.allergens,['Milk']);
 assert.throws(()=>createBuilderDish(catalog,'d1',meal,'Main Course',[row],'uid-2'),/already selected/);
});

test('compact editor filters sessions; printed summary retains four-session pages and shared save contract',()=>{
 assert.match(bridge,/const visible=compactMealFilter\?meals\.filter\(m=>m\.id===compactMealFilter\):meals/);assert.match(bridge,/for\(const meal of visible\)/);assert.match(css,/for\(let offset=0;offset<groups.length;offset\+=4\)/);
 assert.match(bridge,/summaryBox\(native,items.map/);
 assert.match(bridge,/compactAddDish\(meal,course,station,id\)/);
 assert.match(bridge,/createBuilderDish\(dishCatalogue,id,current,course,eventRecords,eventUid\(\),station\?\.id\)/);
 assert.match(bridge,/saveButton.textContent='Sync & Save'/);
 assert.match(bridge,/saveMealButton.hidden=true/);
 assert.match(bridge,/if\(envelope.liveSave===true&&menuBuildOnly&&!printReviewOnly\)/);
 assert.match(bridge,/if\(!liveSave\|\|!active\|\|linkedRevision===null\|\|printReviewOnly/);
 assert.match(css,/\.lab-card-session-grid\{display:grid;grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
 assert.match(css,/groups.slice\(offset,offset\+4\)/);
 assert.match(css,/if\(entry\?\.rows.length>1\)/);
 assert.match(css,/window.ragasaanSummaryFits=allFit/);
});
