import test from 'node:test';
import assert from 'node:assert/strict';
import {prepareItineraryMenuSync,prepareMenuItinerarySync} from '../itinerary-menu-sync.mjs';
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

test('menu builder timing projection updates linked starts and preserves finishes, hidden rows and general activities',()=>{
 const inputSheet={...previous,payload:JSON.stringify({itinerary:[{...raw.itinerary[0],session:'Dinner',activity:'Dinner service',end:'01:00',notes:'Keep finish'},{...raw.itinerary[1],session:'Dinner',activity:'Starter service',hidden:true},{activity:'Speeches',start:'22:00',end:'22:15',notes:'Keep notes'}]})};
 const updated={...draft,snapshot:{...draft.snapshot,sessions:draft.snapshot.sessions.map(m=>({...m,time:'20:00',courseTimes:{Starter:'20:15'}}))}};
 const result=prepareMenuItinerarySync({event:{sessions:[{name:'Dinner',hall:'Main Hall',pack:'Full'}]},sheet:inputSheet,draft:updated,previousDraft:draft});
 assert.equal(result.itinerary.find(r=>r.activity==='Dinner service').start,'20:00');
 assert.equal(result.itinerary.find(r=>r.activity==='Dinner service').endDay,1);
 assert.equal(result.itinerary.find(r=>r.activity==='Dinner service').notes,'Keep finish');
 assert.equal(result.itinerary.find(r=>r.activity==='Starter service').start,'20:15');
 assert.equal(result.itinerary.find(r=>r.activity==='Starter service').hidden,true);
 assert.equal(result.itinerary.find(r=>r.activity==='Speeches').notes,'Keep notes');
 assert.equal(prepareMenuItinerarySync({event:{},sheet:inputSheet,draft,previousDraft:draft}),null);
 assert.equal(prepareMenuItinerarySync({event:{},sheet:{...inputSheet,status:'Final'},draft:updated,previousDraft:draft}),null);
});
