import test from 'node:test';
import assert from 'node:assert/strict';
import {referenceMealKind,referenceMenuColumns,eventMenuSummaryMarkup} from '../public/menu-event-summary.mjs';
import {eventSheetPrintDocument} from '../public/event-seating-ui.mjs';
const names=['Breakfast','Lunch','Reception','Dinner','Hi Tea'];
const sessions=names.map((name,i)=>({id:'s'+i,name,time:['08:00','12:00','18:00','20:00','16:00'][i],serviceMode:'Buffet'}));
const dish=(sessionId,name,menuCourse,allergens=[],mayContain=[])=>({sessionId,name,menuCourse,allergens,mayContain,dietaryType:'vegetarian'});
const items=[dish('s0','Breakfast dish','Other'),dish('s1','Lunch dish','Other',['Milk']),dish('s2','Canapé dish','Canapé',['Gluten']),dish('s3','Main dish','Main Course',['Milk'],['Nuts']),dish('s3','Dessert dish','Dessert'),dish('s3','Starter dish','Starter'),dish('s4','Tea dish','Other')];
const result={ok:true,sourceRevision:5,revision:2,saved:{sourceRevision:5,printApproval:false,snapshot:{sessions,items}}};
test('reference projection uses separate daytime and evening stacks without losing dishes or allergens',()=>{
 const html=eventMenuSummaryMarkup(result,5,'',null,{reference:true});
 assert.match(html,/data-menu-columns="2"/);
 assert.doesNotMatch(html,/data-menu-columns="3"/);
 for(const item of items)assert.equal(html.split('<strong>'+item.name+'</strong>').length-1,1,item.name);
 assert.match(html,/Declared: Milk/);assert.match(html,/May contain: Nuts/);assert.match(html,/No entries recorded — verify/);
 assert.match(html,/Meal-wise consolidated declarations/);
 assert.match(html,/General \/ Buffet Items/);
 const kinds=[...html.matchAll(/data-meal-kind="([^"]+)"/g)].map(m=>m[1]);
 assert.deepEqual(kinds,['breakfast','lunch','hi-tea','reception','dinner']);
 assert.equal((html.match(/class="reference-menu-stack"/g)||[]).length,2);
 assert.ok(html.indexOf('<h5>Starter · Buffet</h5>')<html.indexOf('<h5>Main Course · Buffet</h5>'));
 assert.ok(html.indexOf('<h5>Main Course · Buffet</h5>')<html.indexOf('<h5>Dessert · Buffet</h5>'));
});
test('reference output is revision-gated and shared by planner print',()=>{
 assert.doesNotMatch(eventMenuSummaryMarkup(result,6,'',null,{reference:true}),/Main dish/);
 const html=eventSheetPrintDocument('planner',{id:'e',no:'E1',sessions:[]},{revision:5,status:'Draft',data:{},menuReview:result});
 assert.ok(html.includes(eventMenuSummaryMarkup(result,5,'',null,{reference:true})));
 assert.doesNotMatch(html,/data-menu-columns="3"/);
});

import {readFileSync} from 'node:fs';
test('editable reference menu retains existing meal, course, timing and dish handlers',()=>{
 const bridge=readFileSync(new URL('../../../scripts/menu-renderer-lab-bridge.mjs',import.meta.url),'utf8');
 assert.ok(bridge.includes("card.dataset.mealKind=mealKind"));
 assert.ok(bridge.includes("if(two)grid.append(left,right,other);else grid.append(left)"));
 assert.ok(bridge.includes("courseGrid.className='lab-reference-courses'"));
 assert.ok(bridge.includes("stack.append(card)"));
 // Run the actual editor classifier against the same cases as the print summary.
 const classifier=bridge.match(/const kind=name=>\{[^\n]+\};/)?.[0];
 assert.ok(classifier,'Editor meal classifier must be present');
 const kind=Function(classifier+'return kind;')();
 for(const name of ['Breakfast','Lunch','Hi-Tea','High Tea','Afternoon Tea','Reception','Canapés','Dinner','Dinner 2','Late Night',''])assert.equal(kind(name),referenceMealKind(name),name);

 assert.ok(bridge.includes("compactGroup(group,meal,native,course,station,number)"));
 assert.ok(bridge.includes("compactGroup(group,meal,native,course,null,number)"));
 assert.ok(bridge.includes("compactTiming(meal,null,time.value)"));
 assert.ok(bridge.includes("compactPicker(meal,course,station,items,key)"));
 assert.ok(bridge.includes("data-live-menu-editor=yes"));
});
test('reference summary preserves other meals, unknown courses and a single meal layout',()=>{
 const meal={name:'Late Night',service:'Other',dishes:[{name:'Extra dish',course:'Custom course',declared:[],may:[]}],declared:[],may:[]};
 const html=referenceMenuColumns([meal]);
 assert.match(html,/data-meal-kind="other"/);
 assert.match(html,/<h5>Custom course<\/h5>/);
 assert.equal((html.match(/<strong>Extra dish<\/strong>/g)||[]).length,1);
 assert.doesNotMatch(html,/data-menu-columns="2"/);
});
test('Event Details package selector mirrors the existing revision-checked Bar picker without a second data source',()=>{
 const ui=readFileSync(new URL('../public/drinks-package-ui.mjs',import.meta.url),'utf8');
 assert.ok(ui.includes('detailControl.removeAttribute("name")'));
 assert.ok(ui.includes('x.detailControl.value=control.value'));
 assert.ok(ui.includes('x.detailControl.disabled=locked||x.detailName.value!==x.name||secondary'));
 assert.ok(ui.includes('x.control.dispatchEvent(new Event("change",{bubbles:true}))'));
 assert.ok(ui.includes('expectedRevision:event.revision,masterRevision:master.revision'));
 assert.ok(ui.includes('host.savePackageDraftIfDirty=()=>dirty?run(false,true):Promise.resolve(true)'));
 assert.ok(ui.includes('Pricing, client sharing & approval'));
 assert.ok(ui.includes('Share reviewed quotation with client'));
 assert.ok(ui.includes('Commercial classification & quotation'));
});

test('Course headings show the correct serving style once, dishes keep one explicit declaration line',()=>{
 const mixed={...result,saved:{...result.saved,snapshot:{sessions:[{id:'x',name:'Dinner',time:'19:00',serviceMode:'Plated Service',courseServices:{Starter:'Buffet','Main Course':'Plated Service'}}],items:[dish('x','S1','Starter',['Milk'],['Nuts']),dish('x','S2','Starter',[],[]),dish('x','M1','Main Course',['Gluten']),dish('x','C1','Canapé',['Sesame'])]}}};
 for(const reference of [true,false]){
  const html=eventMenuSummaryMarkup(mixed,5,'',null,{reference});
  assert.equal((html.match(/<h5>Starter · Buffet<\/h5>/g)||[]).length,1);
  assert.match(html,/<h5>Main Course · Plated Service<\/h5>/);
  assert.match(html,/<h5>Canapé<\/h5>/);
  assert.doesNotMatch(html,/<small>[^<]*(Buffet|Plated Service|Canapé)/);
  assert.equal((html.match(/class="ops-allergen-line"/g)||[]).length,4);
  assert.match(html,/title="Declared allergens">Milk<\/span> · <span[^>]*>MC: Nuts/);
  assert.match(html,/title="Declared allergens">No entries recorded — verify<\/span><\/div>/);
  assert.doesNotMatch(html,/MC: No entries recorded|>D: /);
  assert.match(html,/MC = may contain. Blank MC = no entries recorded — verify before service/);
  assert.match(html,/An empty declaration is not confirmation/);
 }
});
