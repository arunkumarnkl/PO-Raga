import test from 'node:test';
import assert from 'node:assert/strict';
import {prepareItineraryMenuSync} from '../itinerary-menu-sync.mjs';
import {DRAFT_KIND,PIN} from '../menu-approval-lock.mjs';
import {normalizeSavedDraft} from '../public/menu-saved-draft.mjs';
const draft=normalizeSavedDraft({sourceRevision:3,designs:{a4:{textColor:'#123456'}},snapshot:{format:'ragasaan-event-v2',sessions:[{id:'d',name:'Dinner',time:'19:00',serviceMode:'Plated Service',courseTimes:{Starter:'19:30'}}],items:[{id:'one',name:'Example dish',sessionId:'d',menuCourse:'Starter',dietaryType:'vegetarian',allergens:['Milk'],mayContain:['Nuts']}]}});
const previous={revision:3,status:'Draft',planner_approved_at:null,client_approved_at:null};
const row={id:'unified-draft:e1',planning_event_id:'e1',status:'draft',revision:8,event_json:JSON.stringify({kind:DRAFT_KIND,draft})};
const raw={itinerary:[{timingLink:JSON.stringify(['meal','Dinner','']),start:'19:00'},{timingLink:JSON.stringify(['course','Dinner','Starter']),start:'19:30'}]};
const next={itinerary:[{...raw.itinerary[0],start:'20:00'},{...raw.itinerary[1],start:'20:15'}]};
const input={eventId:'e1',previous,row,raw,next,expectedMenuRevision:8};
test('itinerary save prepares a matching menu revision, preserving dishes and design',()=>{
 const sync=prepareItineraryMenuSync(input),result=JSON.parse(sync.row.event_json).draft;
 assert.equal(sync.row.revision,9);
 assert.equal(result.sourceRevision,4);
 assert.equal(result.snapshot.sessions[0].time,'20:00');
 assert.equal(result.snapshot.sessions[0].courseTimes.Starter,'20:15');
 assert.deepEqual(result.snapshot.items,draft.snapshot.items);
 assert.deepEqual(result.designs,draft.designs);
 assert.ok(sync.guard.args.includes(row.event_json));
});
test('timing change rejects a stale or absent observed menu revision',()=>{
 for(const expectedMenuRevision of [7,undefined])assert.throws(()=>prepareItineraryMenuSync({...input,expectedMenuRevision}),/MENU_DRAFT_REVISION_CONFLICT/);
});
test('approved and stale menu snapshots are never automatically rebased',()=>{
 assert.equal(prepareItineraryMenuSync({...input,previous:{...previous,status:'Final'}}),null);
 assert.equal(prepareItineraryMenuSync({...input,raw:{...raw,[PIN]:{}}}),null);
 assert.equal(prepareItineraryMenuSync({...input,previous:{...previous,revision:4}}),null);
});
