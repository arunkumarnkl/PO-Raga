import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {basicInitialDraft} from '../public/menu-basic-workspace.mjs';
import {builderCourses,createBuilderDish,changeDraftMeal,normalizeSavedDraft} from '../public/menu-saved-draft.mjs';
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
const master={id:'dish-1',name:'Paneer Tikka',category:'Starter',subcategory:'Indian',desc:'',dietaryType:'vegetarian',allergens:['Milk'],mayContain:['Mustard']};
test('Basic uses meal and service before the common course and dish builder, without creating a Planning event',()=>{
 const d=basicInitialDraft({title:'Tasting menu',meal:'Dinner',style:'course-buffet'});
 assert.equal(d.sourceRevision,1);assert.equal(d.snapshot.planningEventNo,'');assert.deepEqual(d.snapshot.items,[]);assert.deepEqual(d.designs,{});assert.deepEqual(normalizeSavedDraft(d,{allowEmpty:true}).designs,{});
 assert.deepEqual(d.snapshot.sessions[0].courseServices,{Starter:'Buffet','Main Course':'Buffet',Dessert:'Buffet'});
 const m=d.snapshot.sessions[0];assert.ok(builderCourses(m).includes('Starter'));
 const row=createBuilderDish([master],master.id,m,'Starter',[],'dish-uid');
 const saved=normalizeSavedDraft({...d,snapshot:{...d.snapshot,items:[row]},designs:{}});
 assert.deepEqual(saved.snapshot.items[0].allergens,['Milk']);assert.deepEqual(saved.snapshot.items[0].mayContain,['Mustard']);assert.equal(saved.printApproval,false);
 assert.throws(()=>basicInitialDraft({title:'Menu',meal:'Dinner',style:''}),/Unsupported/);
});
test('Explicit service change reassigns populated dishes and incompatible print formats safely',()=>{
 const initial=basicInitialDraft({title:'Menu',meal:'Lunch',style:'Buffet'}),meal=initial.snapshot.sessions[0];
 const dish={...createBuilderDish([master],master.id,meal,'Other',[],'dish-uid'),draftPrintFormats:['a4'],draftTagCopies:{}};
 const d=normalizeSavedDraft({...initial,snapshot:{...initial.snapshot,items:[dish]},designs:{}});
 const next=changeDraftMeal(d,d.snapshot,d.designs,{type:'edit-meal',mealId:meal.id,name:'Lunch',mode:'Plated Service',reassign:true});
 assert.equal(next.snapshot.items[0].menuCourse,'Main Course');assert.deepEqual(next.snapshot.items[0].draftPrintFormats,['half-a4']);assert.deepEqual(next.snapshot.items[0].allergens,['Milk']);
 assert.equal(d.snapshot.items[0].menuCourse,'Other');assert.equal(next.printApproval,false);
});
test('Menu Studio has no second dish builder or separate print sidebar; Event Sheet prints directly',()=>{
 const html=read('../public/index.html'),app=read('../public/app.mjs'),basic=read('../public/menu-basic-workspace.mjs'),ops=read('../public/operations-workspaces.mjs'),studio=read('../public/menu-linked-library.mjs'),bridge=read('../../../scripts/menu-renderer-lab-bridge.mjs');
 assert.doesNotMatch(html,/data-ops-target="open-event-print-studio"/);
 assert.match(app,/showTool\("ops-basic-menu-workspace"\);basicMenu.open\(\)/);
 assert.match(basic,/\{mount,menuBuildOnly:true,temporaryMenu:true/);
 assert.match(basic,/expectedRevision:expected,draft:clean/);
 assert.match(ops,/\["planner","Co-Ordinator"\]/);assert.ok(ops.includes("data-ops-action=\"print-event-sheet:'+kind+'\""));assert.match(ops,/a\.startsWith\("print-event-sheet:"\)/);
 assert.doesNotMatch(ops,/getElementById\("open-event-print-studio"\)/);
 assert.match(studio,/printPresentationDraft\(base,input\)/);
 assert.match(bridge,/workBuild\.hidden=printStudio/);
 assert.match(bridge,/workView==='style'&&printStudio&&editing&&!printReviewOnly/);
});
