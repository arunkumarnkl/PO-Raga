import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {suggestEventSheet} from '../public/event-sheet-templates.mjs';
import {drinksSessionList,hallSetupGroups,barServiceTable,tableDrinksMarkup} from '../public/event-seating-ui.mjs';
import {inferOvernightFinish,integratedItinerary,requiredTimeline,mandatoryTimelineKind,requiredTimelineWarnings,eveningArrival,barServiceChoice} from '../public/run-sheet-model.mjs';

import {halfHourChoices} from '../public/staffing-summary.mjs';

const source=readFileSync(new URL('../public/operations-workspaces.mjs',import.meta.url),'utf8');
const css=readFileSync(new URL('../public/operations-workspaces.css',import.meta.url),'utf8');
const start=source.indexOf(' function hallInstructionText(');
const end=source.indexOf('\n function reusePastEventSheet(',start);
assert.ok(start>=0&&end>start,'Event Sheet renderer source must exist');
// Execute the real renderer and form reader with isolated, non-persistent state.
const common=source.slice(source.indexOf('const esc='),source.indexOf('const statusText='));
const {eventSheetLogistics,readEventSheetLogistics}=new Function('suggestEventSheet','drinksSessionList','inferOvernightFinish','integratedItinerary','hallSetupGroups','barServiceTable','tableDrinksMarkup','halfHourChoices','requiredTimeline','mandatoryTimelineKind','requiredTimelineWarnings','eveningArrival','barServiceChoice',common+'\n'+source.slice(start,end)+'\nconst state={sheet:null}; const chronologyMarkup=()=>""; const drinksReconciliationMarkup=()=>""; return {eventSheetLogistics,readEventSheetLogistics};')(suggestEventSheet,drinksSessionList,inferOvernightFinish,integratedItinerary,hallSetupGroups,barServiceTable,tableDrinksMarkup,halfHourChoices,requiredTimeline,mandatoryTimelineKind,requiredTimelineWarnings,eveningArrival,barServiceChoice);
const sessions=[{name:'Lunch',hall:'Hall A',pax:140,pack:'Full'},{name:'Dinner',hall:'Hall B',pax:220,pack:'TableOnly'}];
const event={id:'test',hall:'Default Hall',sessions,eventType:'Wedding'};
const data={eventInfo:{sessions},hallSetup:[{session:'Dinner',hall:'Hall B',layout:'Round tables',tables:22,notes:'Keep entrance clear'},{session:'Breakfast',hall:'Old Hall',notes:'Saved old setup'},{session:'Lunch',hall:'Hall A',equipment:'Tray stand'},{session:'Lunch',hall:'Hall A',notes:'Extra setup'}],approvedDrinksPackages:[{name:'Gold',sessions:['Dinner'],items:[{group:'Wine',label:'Merlot'}]},{name:'Standard Soft',sessions:['Lunch'],items:[{group:'Soft Drinks',label:'Coke'}]}]};
const html=eventSheetLogistics(event,data,{});
const hall=html.slice(html.indexOf('Hall Setup &amp; Venue Instructions'),html.indexOf('Suppliers, Bookings &amp; Delivery Plan'));
const bar=html.slice(html.indexOf('Packages, Staffing &amp; Department Handover'));

test('hall-first setup renders both separate tables with saved notes and actual meal allocations',()=>{
 assert.ok(hall.includes('Setup Instructions'));
 assert.ok(bar.includes('data-bar-service-table'));
 for(const name of ['Hall A','Hall B','Old Hall','Lunch','Dinner','Breakfast'])assert.ok(hall.includes(name));
 assert.ok(hall.includes('Keep entrance clear'));assert.ok(hall.includes('Saved old setup'));
 assert.ok(hall.includes('Tray stand'));assert.ok(hall.includes('Extra setup'));
 assert.ok(bar.includes('Coke'));assert.ok(bar.includes('Merlot'));
 assert.equal((bar.match(/Standard Soft/g)||[]).length,0);
 assert.match(bar,/<th>Selected drinks<\/th>/);
 assert.equal((hall.match(/data-hall-row=/g)||[]).length,4);
 assert.equal((bar.match(/data-bar-row=/g)||[]).length,4);
});
test('blank setup is available for actual meal sessions only',()=>{
 const empty=eventSheetLogistics(event,{eventInfo:{sessions},hallSetup:[]},{});
 const setup=empty.slice(empty.indexOf('Hall Setup &amp; Venue Instructions'),empty.indexOf('Suppliers, Bookings &amp; Delivery Plan'));
 assert.equal((setup.match(/data-hall-row=/g)||[]).length,2);
 assert.ok(setup.includes('Hall A'));assert.ok(setup.includes('Hall B'));
 assert.ok(!setup.includes('Breakfast'));
 assert.ok(!setup.includes('Default Hall'));
});
test('removing the selected row preserves other saved entries, including layout-only data',()=>{
 const row=(id,fields)=>({dataset:{hallRow:id},querySelector(sel){const name=sel.match(/\[name="([^"]+)"\]/)?.[1];return {value:fields[name]??''};}});
 const rows=[row('0',{hallSession:'Lunch',hallTables:'4'}),row('1',{hallSession:'Dinner',hallNotes:'keep me'}),row('2',{hallLayout:'Theatre'})];
 const form={querySelectorAll(sel){return sel==='[data-hall-row]'?rows:[];},elements:{namedItem(){return null;}}};
 const result=readEventSheetLogistics(form,rows[0]);
 assert.equal(result.hallSetup.length,2);
 assert.equal(result.hallSetup[0].notes,'keep me');assert.equal(result.hallSetup[1].layout,'Theatre');
});
test('Hall Setup is full-width with responsive inner grid rules',()=>{
 assert.ok(css.includes('[data-doc-section="setup"]{grid-column:1/-1!important}'));
 assert.ok(css.includes('@container event-sheet-section (min-width:480px)'));
 assert.ok(css.includes('@container event-sheet-section (min-width:760px)'));
});

test('compact Event Sheet sections use independent balanced columns; wide sections remain outside the stack',()=>{
 const start=source.indexOf('// Wide sections retain their full width.');
 const end=source.indexOf('if(floorContent)form.append(floorContent);',start);
 assert.ok(start>=0&&end>start);
 const markup=source.slice(start,end);
 const ids=['information','sessions','itinerary','setup','suppliers','food','drinks','staffing','instructions','personalisation','client','orders','finance','kitchen','dietary'];
 const nodes=Object.fromEntries(ids.map(id=>[id,{id}]));
 const form={children:[],querySelector:()=>null,append(n){this.children.push(n)}};
 const document={createElement:()=>({children:[],dataset:{},append(n){this.children.push(n)}})};
 new Function('form','section','document',markup)(form,id=>nodes[id],document);
 const stack=form.children.find(n=>n.className==='ops-event-compact-stack');
 assert.ok(stack);
 assert.deepEqual(stack.children.map(n=>n.id),['staffing','personalisation','client','orders','kitchen']);
 assert.deepEqual(form.children.filter(n=>n!==stack).map(n=>n.id),['information','sessions','itinerary','setup','suppliers','food','drinks','dietary']);
 assert.match(source,/layout\.append\(finance\)/);assert.match(source,/anchor\('Finance',finance/);
 for(const n of [...form.children.filter(n=>n!==stack),...stack.children])assert.equal(n,nodes[n.id]);
 assert.match(css,/\.ops-event-compact-stack\{column-count:1;column-gap:8px;column-fill:balance/);
 assert.match(css,/@container \(min-width:850px\)\{\.ops-event-fixed-content \.ops-event-compact-stack\{column-count:2\}\}/);
 assert.match(css,/@container \(min-width:1350px\)\{\.ops-event-fixed-content \.ops-event-compact-stack\{column-count:3\}\}/);
 assert.match(css,/break-inside:avoid-column/);
});

test('integrated itinerary shows shared meal start and finish in its single live-editable row',()=>{
 const sharedTiming={canSave:true,planningRevision:7,sessions:[{session:'Lunch',supported:true,matchCount:1,candidate:{start:'12:00',end:'14:00'}},{session:'Dinner',supported:true,matchCount:2,candidate:{start:'18:00',end:'20:00'}}],barSessions:[]};
 const html=eventSheetLogistics(event,{...data,itinerary:[]},{sharedTiming});
 const meal=html.split('<tr data-itinerary-row=').find(x=>x.includes('value="Lunch service"'));
 assert.ok(meal);
 assert.match(meal,/name="itinStart" type="time"[^>]*value="12:00"/);
 assert.match(meal,/name="itinEnd" type="time"[^>]*value="14:00"/);
 assert.equal((html.match(/<input name="itinActivity"[^>]*value="Lunch service"/g)||[]).length,1);
 assert.doesNotMatch(html,/data-ops-action="save-shared-timing"/);
 assert.match(meal,/data-timing-link=/);
});

test('Bar service uses compact columns, meal order and a single shared table',()=>{
 const bar=html.slice(html.indexOf('data-bar-service-table'));
 assert.match(bar,/<col style="width:18%"><col style="width:35%"><col style="width:47%">/);
 assert.ok(bar.indexOf('data-bar-package-session="Lunch"')<bar.indexOf('data-bar-package-session="Dinner"'));
 assert.match(bar,/Lunch<span class="bar-pax"> · 140 PAX/);
 assert.equal((bar.match(/data-event-package-picker/g)||[]).length,1);
});

test('reference itinerary uses seven columns but preserves all existing named controls',()=>{
 const itinerary=html.slice(html.indexOf('Event Overview &amp; Itinerary'),html.indexOf('Hall Setup &amp; Venue Instructions'));
 assert.match(itinerary,/<th>Open \/ Start<\/th><th>Close \/ End<\/th><th>Activity<\/th><th>Hall<\/th><th>Ownership<\/th><th>Instructions<\/th><th>Action<\/th>/);
 for(const name of ['itinStart','itinEnd','itinActivity','itinSession','itinHall','itinTeam','itinNotes'])assert.ok(itinerary.includes('name="'+name+'"'),name);
 assert.ok(!hall.includes('reference-setup-fields'));assert.ok(hall.includes('name="hallSetupText"'));assert.ok(hall.includes('type="hidden" name="hallTables"'));
 assert.ok(!hall.includes('More setup fields'));
});
test('linked supplier bookings appear in same coordination table without becoming editable supplier records',()=>{
 const h=eventSheetLogistics(event,{...data,supplierPlan:[{kind:'DJ',supplier:'External DJ',notes:'Sound check'}]},{bookings:[{type:'CCLG',supplier:'Venue',status:'Booked'}],drinkSupplier:'Drinks vendor',drinkOrder:'To order'});
 const section=h.slice(h.indexOf('Suppliers, Bookings &amp; Delivery Plan'),h.indexOf('Packages, Staffing &amp; Department Handover'));
 assert.equal((section.match(/<table/g)||[]).length,1);
 assert.equal((section.match(/class="reference-linked-supplier"/g)||[]).length,2);
 assert.equal((section.match(/data-supplier-row=/g)||[]).length,1);
 assert.ok(section.includes('External DJ'));assert.ok(section.includes('Drinks vendor'));
});


test('new hall notes override legacy display without dropping stored setup fields',()=>{
 const html=eventSheetLogistics(event,{...data,hallSetup:[{session:'Dinner',hall:'Hall B',tables:22,layout:'Round tables',setupText:'New instruction only'}]},{});
 assert.match(html,/name="hallTables" value="22"/);
 assert.match(html,/name="hallSetupText"[^>]*>New instruction only<\/textarea>/);
 assert.ok(html.includes('data-hall-fixed="yes"'));
 assert.ok(html.includes('data-ops-action="hall-location-add"'));
});

test('Meal editor allocates eight columns including counters, package and remove',()=>{
 const css=readFileSync(new URL('../public/operations-theme.css',import.meta.url),'utf8');
 const widths=Array.from(css.matchAll(/\.ops-meal-session-table th:nth-child\((\d+)\)\{width:(\d+)%\}/g),m=>[Number(m[1]),Number(m[2])]);
 assert.deepEqual(widths.map(([i])=>i),[1,2,3,4,5,6,7,8]);
 assert.equal(widths.reduce((sum,[,w])=>sum+w,0),100);
 assert.ok(widths[6][1]>=18 && widths[7][1]>=4);
 assert.match(css,/\.ops-meal-session-table th\{white-space:nowrap/);
 assert.match(css,/:has\(> \.ops-meal-session-table\)\{[^}]*overflow-x:auto/);
});
