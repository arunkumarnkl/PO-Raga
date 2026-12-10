import test from 'node:test';
import assert from 'node:assert/strict';
import {referenceMenuColumns,eventMenuSummaryMarkup} from '../public/menu-event-summary.mjs';
import {eventSheetPrintDocument} from '../public/event-seating-ui.mjs';
const names=['Breakfast','Lunch','Reception','Dinner','Hi Tea'];
const sessions=names.map((name,i)=>({id:'s'+i,name,time:['08:00','12:00','18:00','20:00','16:00'][i],serviceMode:'Buffet'}));
const dish=(sessionId,name,menuCourse,allergens=[],mayContain=[])=>({sessionId,name,menuCourse,allergens,mayContain,dietaryType:'vegetarian'});
const items=[dish('s0','Breakfast dish','Other'),dish('s1','Lunch dish','Other',['Milk']),dish('s2','Canapé dish','Canapé',['Gluten']),dish('s3','Main dish','Main Course',['Milk'],['Nuts']),dish('s3','Dessert dish','Dessert'),dish('s3','Starter dish','Starter'),dish('s4','Tea dish','Other')];
const result={ok:true,sourceRevision:5,revision:2,saved:{sourceRevision:5,printApproval:false,snapshot:{sessions,items}}};
test('reference projection groups daytime meals and evening courses without losing dishes or allergens',()=>{
 const html=eventMenuSummaryMarkup(result,5,'',null,{reference:true});
 assert.match(html,/data-menu-columns="2"/);
 assert.match(html,/data-menu-columns="3"/);
 for(const item of items)assert.equal(html.split('<strong>'+item.name+'</strong>').length-1,1,item.name);
 assert.match(html,/Declared: Milk/);assert.match(html,/May contain: Nuts/);assert.match(html,/No entries recorded — verify/);
 assert.match(html,/Meal-wise consolidated declarations/);
 assert.match(html,/Other courses/);
});
test('reference output is revision-gated and shared by planner print',()=>{
 assert.doesNotMatch(eventMenuSummaryMarkup(result,6,'',null,{reference:true}),/Main dish/);
 const html=eventSheetPrintDocument('planner',{id:'e',no:'E1',sessions:[]},{revision:5,status:'Draft',data:{},menuReview:result});
 assert.ok(html.includes(eventMenuSummaryMarkup(result,5,'',null,{reference:true})));
 assert.match(html,/data-menu-columns="3"/);
});

import {readFileSync} from 'node:fs';
test('editable reference menu retains existing meal, course, timing and dish handlers',()=>{
 const bridge=readFileSync(new URL('../../../scripts/menu-renderer-lab-bridge.mjs',import.meta.url),'utf8');
 assert.ok(bridge.includes("card.dataset.referenceMeal=daytime?'daytime':'wide'"));
 assert.ok(bridge.includes("courseGrid.dataset.referenceColumns=String(evening&&courses.length>1?3:1)"));
 assert.ok(bridge.includes("compactGroup(group,meal,native,course,station,number)"));
 assert.ok(bridge.includes("compactGroup(group,meal,native,course,null,number)"));
 assert.ok(bridge.includes("compactTiming(meal,null,time.value)"));
 assert.ok(bridge.includes("compactPicker(meal,course,station,items,key)"));
 assert.ok(bridge.includes("data-live-menu-editor=yes"));
});
test('Event Details package selector mirrors the existing revision-checked Bar picker without a second data source',()=>{
 const ui=readFileSync(new URL('../public/drinks-package-ui.mjs',import.meta.url),'utf8');
 assert.ok(ui.includes('detailControl.removeAttribute("name")'));
 assert.ok(ui.includes('x.detailControl.value=control.value'));
 assert.ok(ui.includes('x.detailControl.disabled=locked||x.detailName.value!==x.name||secondary'));
 assert.ok(ui.includes('x.control.dispatchEvent(new Event("change",{bubbles:true}))'));
 assert.ok(ui.includes('expectedRevision:event.revision,masterRevision:master.revision'));
 assert.ok(ui.includes('host.savePackageDraftIfDirty=()=>dirty?run(false,true):Promise.resolve(true)'));
 assert.ok(ui.includes('Client sharing / pricing / finance options'));
});
