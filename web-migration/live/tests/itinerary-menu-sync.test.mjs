import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {writeMenuDraft} from '../menu-saved-draft-store.mjs';
import {prepareItineraryMenuSync,prepareMenuItinerarySync,prepareWholeSheetItinerarySync} from '../itinerary-menu-sync.mjs';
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

test('menu save and itinerary revision persist together in a SQLite transaction',async()=>{
 const sql=new DatabaseSync(':memory:');
 try{
 sql.exec("CREATE TABLE ops_event_sheet(event_id TEXT PRIMARY KEY,revision INTEGER,status TEXT,payload TEXT,planner_approved_at INTEGER,client_approved_at INTEGER,updated_by TEXT,updated_at INTEGER); CREATE TABLE ms_events(id TEXT PRIMARY KEY,planning_event_id TEXT,owner_po_user_id TEXT,name TEXT,event_date TEXT,venue TEXT,party_no TEXT,status TEXT,event_json TEXT,revision INTEGER,updated_at INTEGER); CREATE TABLE ops_event_section_release(event_id TEXT,section_id TEXT,state TEXT,updated_at INTEGER);");
 const savedRaw={itinerary:[{...raw.itinerary[0],session:'Dinner',activity:'Dinner service',end:'01:00'},{...raw.itinerary[1],session:'Dinner',activity:'Starter service'}]};
 const sheet={...previous,payload:JSON.stringify(savedRaw)};
 sql.prepare('INSERT INTO ops_event_sheet(event_id,revision,status,payload) VALUES(?,?,?,?)').run('e1',3,'Draft',sheet.payload);
 sql.prepare('INSERT INTO ms_events(id,planning_event_id,status,event_json,revision) VALUES(?,?,?,?,?)').run(row.id,'e1','draft',row.event_json,8);
 sql.prepare('INSERT INTO ops_event_section_release(event_id,section_id,state) VALUES(?,?,?)').run('e1','itinerary','released');
 const db={prepare(q){const st=sql.prepare(q);let a=[];return {bind(...x){a=x;return this;},first:async()=>st.get(...a)||null,run:async()=>({meta:{changes:Number(st.run(...a).changes)}})};},async batch(stmts){sql.exec('BEGIN');try{const results=[];for(const stmt of stmts)results.push(await stmt.run());sql.exec('COMMIT');return results;}catch(e){sql.exec('ROLLBACK');throw e;}}};
 const event={id:'e1',title:'Example event',venue:'Example venue',date:'2026-12-20',sessions:[{name:'Dinner',hall:'Main Hall',pack:'Full'}]};
 const updated={...draft,snapshot:{...draft.snapshot,sessions:draft.snapshot.sessions.map(m=>({...m,time:'20:00',courseTimes:{Starter:'20:15'}}))}};
 const result=await writeMenuDraft(db,event,'staff',3,8,updated,{timingSheet:sheet,validateItinerary:()=>true});
 assert.deepEqual(result,{ok:true,revision:9,sourceRevision:4,itinerarySynced:true});
 const stored=sql.prepare('SELECT revision,payload FROM ops_event_sheet WHERE event_id=?').get('e1');
 assert.equal(stored.revision,4);
 assert.equal(JSON.parse(stored.payload).itinerary.find(r=>r.activity==='Dinner service').start,'20:00');
 assert.equal(JSON.parse(sql.prepare('SELECT event_json FROM ms_events WHERE id=?').get(row.id).event_json).draft.sourceRevision,4);
 assert.equal(sql.prepare('SELECT state FROM ops_event_section_release').get().state,'review');
 assert.equal((await writeMenuDraft(db,event,'staff',3,8,updated,{timingSheet:sheet,validateItinerary:()=>true})).ok,false);
 assert.equal(sql.prepare('SELECT revision FROM ops_event_sheet').get().revision,4);
 }finally{sql.close();}
});

test('whole-sheet timing-only edit synchronizes but unrelated material changes stay subject to review',()=>{
 const before={...raw,specialRequests:'Keep existing instructions',eventInfo:{date:'2026-12-20',title:'Example'}};
 const after={...next,eventInfo:{title:'Example',date:'2026-12-20'},specialRequests:before.specialRequests};
 const result=prepareWholeSheetItinerarySync({...input,raw:before,next:after});
 assert.equal(result.row.revision,9);
 assert.equal(JSON.parse(result.row.event_json).draft.sourceRevision,4);
 assert.throws(()=>prepareWholeSheetItinerarySync({...input,raw:before,next:{...after,specialRequests:'Changed instructions'}}),/SAVE_ITINERARY_BEFORE_OTHER_CHANGES/);
 assert.equal(prepareWholeSheetItinerarySync({...input,raw:before,next:{...before,specialRequests:'Changed instructions'}}),null);
});
