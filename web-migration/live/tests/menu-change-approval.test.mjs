import test from 'node:test';
import assert from 'node:assert/strict';
import {menuChangeDiff,menuChangeCandidate,menuChangeReceiptId} from '../menu-change-approval.mjs';
import {makePin,DRAFT_KIND,PIN} from '../menu-approval-lock.mjs';
const draft=()=>({sourceRevision:3,snapshot:{format:'ragasaan-event-v2',sessions:[{id:'dinner',name:'Dinner',serviceMode:'Buffet'}],items:[{id:'d1',name:'Paneer',sessionId:'dinner',menuCourse:'Other',allergens:['Milk'],mayContain:[],dietaryType:'vegetarian'}]},designs:{}});
const old=draft(),pin=makePin({ok:true,sourceRevision:3,revision:4,saved:old},3);
const sheet={event_id:'e1',status:'Final',revision:4,planner_approved_at:1,client_approved_at:1,payload:JSON.stringify({[PIN]:pin})};
const row=d=>({id:'unified-draft:e1',planning_event_id:'e1',revision:5,status:'draft',event_json:JSON.stringify({kind:DRAFT_KIND,draft:d})});
test('Only material menu changes produce previous / revised notifications',async()=>{
 const a=draft();a.sourceRevision=4;a.designs.a4={titleFontSize:24};
 assert.equal(await menuChangeCandidate(sheet,row(a)),null);
 a.snapshot.items[0].allergens.push('Mustard');
 const p=await menuChangeCandidate(sheet,row(a));assert.equal(p.changes.length,1);assert.deepEqual(p.changes[0].before.declared,['Milk']);assert.deepEqual(p.changes[0].after.declared,['Milk','Mustard']);assert.equal(p.structural,false);
 const b=structuredClone(a);b.designs.a4.titleFontSize=26;
 assert.equal((await menuChangeCandidate(sheet,row(b))).fingerprint,p.fingerprint);
 assert.notEqual(menuChangeReceiptId(p,'planner'),menuChangeReceiptId(p,'client'));
 a.snapshot.items[0].name='New dish';assert.notEqual((await menuChangeCandidate(sheet,row(a))).fingerprint,p.fingerprint);
});
test('Stale or unapproved bases cannot create final menu amendment; structural changes are held',async()=>{
 const a=draft();a.snapshot.items[0].name='New dish';
 assert.equal(await menuChangeCandidate(sheet,row(a)),null);
 a.sourceRevision=4;a.snapshot.sessions[0].time='19:30';
 assert.equal((await menuChangeCandidate(sheet,row(a))).structural,true);
 assert.equal(await menuChangeCandidate({...sheet,status:'Draft'},row(a)),null);
 assert.equal(await menuChangeCandidate(sheet,{...row(a),planning_event_id:'other'}),null);
 assert.equal(menuChangeDiff(old,old).changes.length,0);
});
