import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {sharedEventTemplate,reuseEventSheetSections,REUSABLE_SHEET_SECTIONS} from '../public/event-sheet-templates.mjs';

const source=readFileSync(new URL('../ops-core.mjs',import.meta.url),'utf8');
const start=source.indexOf(' if(path==="/api/ops/event-sheet/copy-sources"');
const end=source.indexOf(' // Client collaboration uses',start);
assert.ok(start>=0&&end>start);
const run=new Function('path','u','method','access','session','db','state','loadLookupMasters','canPlannerEdit','permitted','reply','fail','sharedEventTemplate','reuseEventSheetSections','REUSABLE_SHEET_SECTIONS','return (async()=>{'+source.slice(start,end)+'})()');
const event=(id,venueId,eventType,date,owner,meals)=>({id,venueId,eventType,date,owner,title:'Private '+id,no:'PRIVATE'+id,sessions:meals.map(name=>({name}))});
const events=[
 event('target','v1','Wedding','2026-11-30','me',['Lunch','Dinner']),
 event('other-venue','v2','Wedding','2026-11-25','other',['Lunch','Dinner']),
 event('same-venue','v1','Corporate Event','2026-11-21','other',['Lunch']),
 event('same-old','v1','Corporate Event','2026-10-10','other',['Lunch']),
 event('future','v1','Wedding','2026-12-05','other',['Lunch','Dinner']),
 event('own','v1','Wedding','2026-11-20','me',['Dinner'])
];
const rows=events.map(e=>({event_id:e.id,revision:2,status:e.id==='same-old'?'Final':'Draft'}));
const data={hallSetup:[{session:'Lunch',layout:'Round tables',tables:20,notes:'Private client information'}],itinerary:[{activity:'Guest arrival',start:'12:00',notes:'Private client information'}],brideName:'Private client information'};
const db={prepare(){return {all:async()=>({results:rows}),bind(){return {first:async()=>({payload:JSON.stringify(data),revision:2,status:'Final'})};}};}};
const call=(path,query,role='Planner',allow=true)=>run(path,new URL('https://example.test'+path+'?'+query),'GET',{role},{owner:'me'},db,async()=>({data:{events}}),async()=>({venues:[{id:'v1',name:'Venue A'},{id:'v2',name:'Venue B'}]}),(session,access,e)=>allow&&e.owner===session.owner,()=>allow,x=>x,(err,status)=>({err,status}),sharedEventTemplate,reuseEventSheetSections,REUSABLE_SHEET_SECTIONS);
test('venue profiles prioritise same venue and group cross-planner history with approved exemplar',async()=>{
 const result=await call('/api/ops/event-sheet/copy-sources','exclude=target');
 assert.ok(result.sources[0].sameVenue);
 assert.ok(result.sources.some(x=>x.eventId==='same-old'&&x.recordCount===2));
 assert.ok(!result.sources.some(x=>x.eventId==='future'));
 assert.ok(!JSON.stringify(result.sources.filter(x=>x.sharedTemplate)).includes('Private'));
});
test('cross-planner profile preview contains structure only; no notes, identities, counts or confirmed times',async()=>{
 const result=await call('/api/ops/event-sheet/copy-source/same-old','target=target&profile=1');
 assert.ok(!JSON.stringify(result).includes('Private client information'));
 assert.ok(!result.sections.some(x=>x.key==='notes'));
 assert.equal(result.data.hallSetup[0].layout,'Round tables');
 assert.equal(result.data.hallSetup[0].tables,'');
 assert.equal(result.data.itinerary[0].start,'');
});
test('venue template access cannot bypass destination edit permissions',async()=>{
 assert.equal((await call('/api/ops/event-sheet/copy-sources','exclude=same-old')).status,403);
 assert.equal((await call('/api/ops/event-sheet/copy-sources','exclude=target','Finance')).status,403);
 assert.equal((await call('/api/ops/event-sheet/copy-source/same-old','target=other-venue')).status,403);
});
