import test from 'node:test';
import assert from 'node:assert/strict';
import {allergenFingerprint,printReceiptStatus,currentAllergenDraft,allergenPrintDepartments,attachAllergenReprints} from '../menu-allergen-revisions.mjs';
import {makePin,PIN,DRAFT_KIND} from '../menu-approval-lock.mjs';
const base=()=>({sourceRevision:3,snapshot:{format:'ragasaan-event-v2',sessions:[{id:'dinner',name:'Dinner',serviceMode:'Buffet'}],items:[{id:'d1',name:'Paneer',sessionId:'dinner',menuCourse:'Other',allergens:['Milk'],mayContain:[],dietaryType:'vegetarian'},{id:'d2',name:'Rice',sessionId:'dinner',menuCourse:'Other',allergens:[],mayContain:[],dietaryType:'vegan'}]},designs:{}});
test('Design, print order, and unrelated sheet revision do not trigger an allergen reprint',async()=>{
 const old=base(),next=base();next.designs.a4={textColor:'#ffffff'};next.snapshot.items.reverse();next.sourceRevision=4;
 assert.equal(await allergenFingerprint(old),await allergenFingerprint(next));
});
test('Dish replacement, declaration, description and dietary changes trigger reprint',async()=>{
 const old=base(),hash=await allergenFingerprint(old);
 for(const update of [d=>d.snapshot.items.pop(),d=>d.snapshot.items[0].allergens.push('Mustard'),d=>d.snapshot.items[0].mayContain.push('Nuts'),d=>d.snapshot.items[0].name='Malai Paneer',d=>d.snapshot.items[0].desc='New recipe',d=>d.snapshot.items[0].dietaryType='none']){
  const next=base();update(next);assert.notEqual(await allergenFingerprint(next),hash);
 }
});
test('Departments have independent receipts; first print and no-print states are distinct',()=>{
 const kitchen={fingerprint:'a'},operations={fingerprint:'b'};
 assert.equal(printReceiptStatus(null,'b'),'Not printed');assert.equal(printReceiptStatus(kitchen,'b'),'Reprint required');assert.equal(printReceiptStatus(operations,'b'),'Up to date');
});
test('Current menu is available before approval; approved pin survives a sheet revision bump, but stale newer menu does not masquerade as current',()=>{
 const draft=base(),row={id:'unified-draft:e1',planning_event_id:'e1',status:'draft',revision:4,event_json:JSON.stringify({kind:DRAFT_KIND,draft})};
 const sheet={event_id:'e1',revision:3,status:'Draft',payload:'{}'};
 assert.equal(currentAllergenDraft(sheet,row).revision,4);
 const pin=makePin({ok:true,revision:4,sourceRevision:3,saved:draft},3);
 const final={...sheet,revision:4,status:'Final',planner_approved_at:1,client_approved_at:1,payload:JSON.stringify({[PIN]:pin})};
 assert.equal(currentAllergenDraft(final,row).revision,4);
 const changed=base();changed.snapshot.items[0].name='Changed dish';assert.equal(currentAllergenDraft(final,{...row,revision:5,event_json:JSON.stringify({kind:DRAFT_KIND,draft:changed})}),null);
});

test('Planner never receives departmental print alerts despite broad event-section read permissions',()=>{
 const allow=()=>true;
 assert.deepEqual(allergenPrintDepartments({policyRole:'Planner'},{role:'Planner'},false,allow),[]);
 assert.deepEqual(allergenPrintDepartments({policyRole:'Standard user'},{role:'OPM'},false,allow),[]);
 assert.deepEqual(allergenPrintDepartments({policyRole:'Kitchen'},{role:null},true,allow),['Kitchen']);
 assert.deepEqual(allergenPrintDepartments({policyRole:'GM'},{role:'GM'},false,allow),['Operations']);
});
test('Dashboard emits alerts only for previously printed, changed content and never for planners',async()=>{
 const current=base(),row={planning_event_id:'e1',status:'draft',revision:4,event_json:JSON.stringify({kind:DRAFT_KIND,draft:current})},sheet={event_id:'e1',revision:3,status:'Draft',payload:'{}'};
 const maps={sheets:new Map([['e1',sheet]]),drafts:new Map([['e1',row]])};
 const fp=await allergenFingerprint(current),receipts=[{event_id:'e1',department:'Kitchen',fingerprint:'old',printedAt:1},{event_id:'e1',department:'Operations',fingerprint:fp,printedAt:2}];
 const db={prepare(){return {bind(...args){return {async all(){return {results:receipts.filter(r=>args.includes(r.department))}}}}}}};
 assert.deepEqual((await attachAllergenReprints(db,[{id:'e1'},{id:'never'}],maps,['Kitchen','Operations']))[0].allergenReprints,[{department:'Kitchen',printedAt:1}]);
 assert.deepEqual(await attachAllergenReprints(null,[{id:'e1'}],maps,[]),[{id:'e1'}]);
 assert.equal((await attachAllergenReprints(db,[{id:'e1'}],maps,['Operations']))[0].allergenReprints,undefined);
});
