import test from 'node:test';import assert from 'node:assert/strict';
import {readMenuDraft} from '../menu-saved-draft-store.mjs';import {recoverMenuDraft} from '../public/menu-saved-draft.mjs';import {makePin} from '../menu-approval-lock.mjs';
const draft={sourceRevision:2,designs:{a4:{menuHeading:'Dinner buffet'}},snapshot:{format:'ragasaan-event-v2',sessions:[{id:'lunch',name:'Lunch',serviceMode:'Buffet'}],items:[{id:'dish',name:'Paneer',sessionId:'lunch',menuCourse:'Other',dietaryType:'vegetarian',allergens:['Milk'],mayContain:[]}]}};
const row={status:'draft',planning_event_id:'event',revision:7,event_json:JSON.stringify({kind:'po-raga-unified-designer-draft-v1',draft})};
const db={prepare:()=>({bind:()=>({first:async()=>row})})};
test('stale menu remains ineligible for approval; explicit editor recovery preserves prior menu and design',async()=>{
 const regular=await readMenuDraft(db,'event',3);assert.equal(regular.saved,null);assert.equal(regular.stale,true);assert.equal(regular.previousDraft,undefined);assert.throws(()=>makePin(regular,3),/PRO_MENU_REVIEW_REQUIRED/);
 const recovery=await readMenuDraft(db,'event',3,{recover:true});assert.equal(recovery.saved,null);assert.equal(recovery.previousDraft.sourceRevision,2);const editable=recoverMenuDraft(recovery,3);assert.equal(editable.sourceRevision,3);assert.equal(editable.designs.a4.menuHeading,'Dinner buffet');assert.deepEqual(editable.snapshot.items[0].allergens,['Milk']);assert.equal(JSON.parse(row.event_json).draft.sourceRevision,2);assert.throws(()=>makePin(recovery,3),/PRO_MENU_REVIEW_REQUIRED/);
});
test('recovery rejects locked, mismatched or invalid future revisions',async()=>{const data=await readMenuDraft(db,'event',3,{recover:true});assert.throws(()=>recoverMenuDraft({...data,locked:true},3));assert.throws(()=>recoverMenuDraft(data,4));assert.throws(()=>recoverMenuDraft({...data,previousDraft:{...draft,sourceRevision:4}},3));});
