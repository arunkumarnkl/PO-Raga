import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {suggestEventSheet} from '../public/event-sheet-templates.mjs';
import {drinksSessionList} from '../public/event-seating-ui.mjs';
import {inferOvernightFinish} from '../public/run-sheet-model.mjs';

const source=readFileSync(new URL('../public/operations-workspaces.mjs',import.meta.url),'utf8');
const css=readFileSync(new URL('../public/operations-workspaces.css',import.meta.url),'utf8');
const start=source.indexOf(' function eventSheetLogistics(');
const end=source.indexOf('\n function reusePastEventSheet(',start);
assert.ok(start>=0&&end>start,'Event Sheet renderer source must exist');
// Execute the real renderer and form reader with isolated, non-persistent state.
const common=source.slice(source.indexOf('const esc='),source.indexOf('const statusText='));
const {eventSheetLogistics,readEventSheetLogistics}=new Function('suggestEventSheet','drinksSessionList','inferOvernightFinish',common+'\n'+source.slice(start,end)+'\nconst state={sheet:null}; const chronologyMarkup=()=>""; const drinksReconciliationMarkup=()=>""; return {eventSheetLogistics,readEventSheetLogistics};')(suggestEventSheet,drinksSessionList,inferOvernightFinish);
const sessions=[{name:'Lunch',hall:'Hall A',pax:140,pack:'Full'},{name:'Dinner',hall:'Hall B',pax:220,pack:'TableOnly'}];
const event={id:'test',hall:'Default Hall',sessions,eventType:'Wedding'};
const data={eventInfo:{sessions},hallSetup:[{session:'Dinner',hall:'Hall B',layout:'Round tables',tables:22,notes:'Keep entrance clear'},{session:'Breakfast',hall:'Old Hall',notes:'Saved old setup'},{session:'Lunch',hall:'Hall A',equipment:'Tray stand'},{session:'Lunch',hall:'Hall A',notes:'Extra setup'}],approvedDrinksPackages:[{name:'Gold',sessions:['Dinner'],items:[{group:'Wine',label:'Merlot'}]},{name:'Standard Soft',sessions:['Lunch'],items:[{group:'Soft Drinks',label:'Coke'}]}]};
const html=eventSheetLogistics(event,data,{});
const hall=html.slice(html.indexOf('Hall Setup &amp; Venue Instructions'),html.indexOf('Suppliers, Bookings &amp; Delivery Plan'));
const group=name=>{
 const index=hall.indexOf('data-hall-group="'+name+'"');
 const next=hall.indexOf('<section class="ops-hall-meal"',index+1);
 assert.ok(index>=0,'Missing meal: '+name);
 return hall.slice(index,next<0?undefined:next);
};
test('planning meal headings retain order, halls and guest counts',()=>{
 assert.ok(hall.indexOf('data-hall-group="Lunch"')<hall.indexOf('data-hall-group="Dinner"'));
 assert.ok(group('Lunch').includes('140 guests'));assert.ok(group('Dinner').includes('Hall B'));
});
test('venue, table and bar groups and session-specific selected drinks',()=>{
 for(const label of ['Venue Setup','Table Setup','Bar Setup'])assert.ok(group('Lunch').includes(label));
 assert.ok(group('Lunch').includes('Coke'));assert.ok(!group('Lunch').includes('Merlot'));
 assert.ok(group('Dinner').includes('Merlot'));assert.ok(!group('Dinner').includes('Coke'));
 assert.equal((group('Lunch').match(/Standard Soft/g)||[]).length,1);
});
test('unlinked saved setup remains visible and no missing session setup is invented',()=>{
 assert.ok(group('Breakfast').includes('Saved old setup'));assert.ok(group('Breakfast').includes('Previous / unlinked session'));
 const empty=eventSheetLogistics(event,{eventInfo:{sessions},hallSetup:[]},{});
 for(const name of ['Lunch','Dinner'])assert.ok(empty.includes('data-hall-group="'+name+'"'));
 assert.ok(eventSheetLogistics({id:'empty',sessions:[],hall:''},{eventInfo:{sessions:[]},hallSetup:[]},{}).includes('data-hall-group=""'));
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
 const ids=['information','sessions','itinerary','setup','suppliers','food','drinks','staffing','instructions','personalisation','client','orders','finance','kitchen'];
 const nodes=Object.fromEntries(ids.map(id=>[id,{id}]));
 const form={children:[],querySelector:()=>null,append(n){this.children.push(n)}};
 const document={createElement:()=>({children:[],dataset:{},append(n){this.children.push(n)}})};
 new Function('form','section','document',markup)(form,id=>nodes[id],document);
 const stack=form.children.find(n=>n.className==='ops-event-compact-stack');
 assert.ok(stack);
 assert.deepEqual(stack.children.map(n=>n.id),['drinks','staffing','instructions','personalisation','client','orders','finance']);
 assert.deepEqual(form.children.filter(n=>n!==stack).map(n=>n.id),['information','sessions','itinerary','setup','suppliers','food','kitchen']);
 for(const n of [...form.children.filter(n=>n!==stack),...stack.children])assert.equal(n,nodes[n.id]);
 assert.match(css,/\.ops-event-compact-stack\{column-count:1;column-gap:8px;column-fill:balance/);
 assert.match(css,/@container \(min-width:850px\)\{\.ops-event-fixed-content \.ops-event-compact-stack\{column-count:2\}\}/);
 assert.match(css,/@container \(min-width:1350px\)\{\.ops-event-fixed-content \.ops-event-compact-stack\{column-count:3\}\}/);
 assert.match(css,/break-inside:avoid-column/);
});
