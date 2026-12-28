import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {menuChangeRoute,menuChangeDiff,menuChangeCandidate,menuChangeReceiptId} from '../menu-change-approval.mjs';
import {makePin,canonicalMenus,DRAFT_KIND,PIN} from '../menu-approval-lock.mjs';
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

function fixture(){
 const sql=new DatabaseSync(':memory:');
 sql.exec(`
 CREATE TABLE ops_event_sheet(event_id TEXT PRIMARY KEY,revision INTEGER,status TEXT,payload TEXT,planner_approved_at INTEGER,client_approved_at INTEGER,updated_by TEXT,updated_at INTEGER);
 CREATE TABLE ms_events(id TEXT PRIMARY KEY,planning_event_id TEXT,status TEXT,revision INTEGER,event_json TEXT);
 CREATE TABLE weekly_planning_state(singleton INTEGER PRIMARY KEY,revision INTEGER,payload TEXT);
 CREATE TABLE ms_client_links(id TEXT PRIMARY KEY,menu_event_id TEXT,label TEXT,revoked_at TEXT);
 CREATE TABLE ms_design_submissions(id TEXT PRIMARY KEY,menu_event_id TEXT,client_link_id TEXT,revision INTEGER,design_json TEXT,status TEXT,submitted_at TEXT DEFAULT CURRENT_TIMESTAMP);
 CREATE TABLE ops_operations_audit(id TEXT PRIMARY KEY,event_id TEXT,record_type TEXT,record_id TEXT,action TEXT,payload TEXT,actor_id TEXT,recorded_at INTEGER DEFAULT (unixepoch()));
 CREATE TABLE ops_event_section_release(event_id TEXT,section_id TEXT,fingerprint TEXT,state TEXT,reason TEXT,updated_by TEXT,updated_at INTEGER DEFAULT (unixepoch()),PRIMARY KEY(event_id,section_id));
 `);
 const event={id:'e1',date:'2026-12-01',no:'EV1',title:'Test event',venueId:'v',sessions:[{name:'Dinner',pax:100,hall:'Hall A'}]};
 const base={...sheet,payload:JSON.stringify({[PIN]:pin,menus:canonicalMenus(pin),clientApprovalEvidence:'Original approval'})};
 const a=draft();a.sourceRevision=4;a.snapshot.items[0].allergens.push('Mustard');
 const r=row(a);
 sql.prepare('INSERT INTO weekly_planning_state VALUES(1,7,?)').run(JSON.stringify({events:[event]}));
 sql.prepare('INSERT INTO ops_event_sheet VALUES(?,?,?,?,?,?,?,?)').run(base.event_id,base.revision,base.status,base.payload,1,1,'original',1);
 sql.prepare('INSERT INTO ms_events VALUES(?,?,?,?,?)').run(r.id,r.planning_event_id,r.status,r.revision,r.event_json);
 sql.exec(readFileSync(new URL('../migrations/20261128c_event_release_history.sql',import.meta.url),'utf8'));
 const db={
  prepare(q){return {bind(...args){const stmt=sql.prepare(q);return {async first(){return stmt.get(...args)||null},async all(){return {results:stmt.all(...args)}},async run(){return {meta:stmt.run(...args)}}}}}},
  async batch(stmts){sql.exec('BEGIN');try{const out=[];for(const s of stmts)out.push(await s.run());sql.exec('COMMIT');return out;}catch(e){sql.exec('ROLLBACK');throw e;}}
 };
 const route=(method,body)=>menuChangeRoute(new Request('https://example.test',{method,...(method==='POST'?{body:JSON.stringify(body)}:{})}),db,{event,planningRevision:7,actor:'authorised-user'});
 return {sql,base,route,a};
}
test('Real SQLite: dual approval releases revised menu atomically and preserves original archive',async()=>{
 const {sql,base,route}=fixture();
 try{
  const {proposal:p}=await route('GET');
  assert.ok(p);const exact={baseRevision:p.baseRevision,menuRevision:p.menuRevision,fingerprint:p.fingerprint};
  assert.equal((await route('POST',{...exact,menuRevision:99,action:'planner'})).ok,false);
  assert.equal((await route('POST',{...exact,action:'client'})).error,'CLIENT_ACCEPTANCE_EVIDENCE_REQUIRED');
  const first=await route('POST',{...exact,action:'planner'});
  assert.equal(first.ok,true);assert.equal(first.release.released,false);
  assert.equal(sql.prepare('SELECT payload FROM ops_event_sheet').get().payload,base.payload);
  const second=await route('POST',{...exact,action:'client',evidence:'Verified acceptance via email'});
  assert.equal(second.ok,true);assert.equal(second.release.released,true,JSON.stringify(second));
  const saved=sql.prepare('SELECT revision,status,payload FROM ops_event_sheet').get();
  assert.equal(saved.revision,5);assert.equal(saved.status,'Final');
  assert.deepEqual(JSON.parse(saved.payload)[PIN].draft.snapshot.items[0].allergens,['Milk','Mustard']);
  const history=sql.prepare('SELECT sheet_revision,sheet_payload FROM ops_event_release_history ORDER BY sheet_revision').all();
  assert.deepEqual(history.map(r=>r.sheet_revision),[4,5]);
  assert.equal(history[0].sheet_payload,base.payload);assert.equal(history[1].sheet_payload,saved.payload);
  assert.equal((await route('POST',{...exact,action:'release'})).ok,false);
 }finally{sql.close();}
});
test('Real SQLite: declined changes cannot release the approved menu',async()=>{
 const {sql,base,route}=fixture();
 try{
  const {proposal:p}=await route('GET');const exact={baseRevision:p.baseRevision,menuRevision:p.menuRevision,fingerprint:p.fingerprint};
  assert.equal((await route('POST',{...exact,action:'decline'})).ok,true);
  assert.equal((await route('POST',{...exact,action:'planner'})).error,'MENU_CHANGE_DECLINED');
  assert.equal(sql.prepare('SELECT payload FROM ops_event_sheet').get().payload,base.payload);
 }finally{sql.close();}
});

test('Real SQLite: only a current accepted client portal receipt can approve the revised menu',async()=>{
 const {sql,route}=fixture();
 try{
  const {proposal:p}=await route('GET'),exact={baseRevision:p.baseRevision,menuRevision:p.menuRevision,fingerprint:p.fingerprint};
  assert.equal((await route('POST',{...exact,action:'client-receipt',receiptId:'forged'})).error,'CLIENT_ACCEPTANCE_RECEIPT_REQUIRED');
  const label=JSON.stringify({revisionReview:true,sheetRevision:p.baseRevision,menuRevision:p.menuRevision});
  const evidence=JSON.stringify({revisionReview:true,reviewed:true,sheetRevision:p.baseRevision,menuRevision:p.menuRevision,decision:'accept',note:''});
  sql.prepare('INSERT INTO ms_client_links VALUES(?,?,?,NULL)').run('link','unified-draft:e1',label);
  sql.prepare('INSERT INTO ms_design_submissions(id,menu_event_id,client_link_id,revision,design_json,status) VALUES(?,?,?,?,?,?)').run('receipt','unified-draft:e1','link',p.menuRevision,evidence,'submitted');
  assert.equal((await route('GET')).proposal.clientResponse.decision,'accept');
  assert.equal((await route('POST',{...exact,action:'client-receipt',receiptId:'wrong'})).ok,false);
  const accepted=await route('POST',{...exact,action:'client-receipt',receiptId:'receipt'});
  assert.equal(accepted.proposal.approvals.client,true);assert.equal(accepted.release.released,false);
  assert.equal((await route('POST',{...exact,action:'planner'})).release.released,true);
  assert.match(JSON.parse(sql.prepare('SELECT payload FROM ops_event_sheet').get().payload).clientApprovalEvidence,/receipt$/);
 }finally{sql.close();}
});

test('Real SQLite: individual planner approvals accumulate without releasing unapproved changes',async()=>{
 const {sql,base,route,a}=fixture();
 try{
  a.snapshot.items.push({...a.snapshot.items[0],id:'d2',name:'Rice',allergens:[]});
  sql.prepare('UPDATE ms_events SET event_json=?').run(JSON.stringify({kind:DRAFT_KIND,draft:a}));
  const {proposal:p}=await route('GET'),exact={baseRevision:p.baseRevision,menuRevision:p.menuRevision,fingerprint:p.fingerprint};
  assert.equal(p.changes.length,2);
  const ids=p.changes.map(c=>c.id);assert.equal(new Set(ids).size,2);
  const post=(changeIds)=>route('POST',{...exact,action:'planner-selected',changeIds});
  assert.equal((await post(['forged'])).error,'INVALID_MENU_CHANGE_SELECTION');
  assert.equal((await post([ids[0],ids[0]])).error,'INVALID_MENU_CHANGE_SELECTION');
  const client=await route('POST',{...exact,action:'client',evidence:'Written acceptance'});
  assert.equal(client.release.released,false);
  const first=await post([ids[0]]);assert.equal(first.ok,true);assert.equal(first.proposal.approvals.planner,false);assert.deepEqual(first.proposal.approvals.plannerItems,[ids[0]]);assert.equal(first.release.released,false);
  assert.equal(sql.prepare('SELECT payload FROM ops_event_sheet').get().payload,base.payload);
  assert.equal((await post([ids[0]])).ok,true);
  assert.equal(sql.prepare("SELECT count(*) AS n FROM ops_operations_audit WHERE record_type='menu-change-item-approval'").get().n,1);
  const last=await post([ids[1]]);assert.equal(last.proposal.approvals.planner,true);assert.equal(last.release.released,true);
  assert.equal(sql.prepare('SELECT revision FROM ops_event_sheet').get().revision,5);
  assert.equal(sql.prepare('SELECT sheet_payload FROM ops_event_release_history WHERE sheet_revision=4').get().sheet_payload,base.payload);
 }finally{sql.close();}
});
test('Individual receipts cannot carry over to a materially changed proposal',async()=>{
 const {sql,route,a}=fixture();
 try{
  a.snapshot.items.push({...a.snapshot.items[0],id:'d2',name:'Rice',allergens:[]});
  sql.prepare('UPDATE ms_events SET event_json=?').run(JSON.stringify({kind:DRAFT_KIND,draft:a}));
  const {proposal:p}=await route('GET'),exact={baseRevision:p.baseRevision,menuRevision:p.menuRevision,fingerprint:p.fingerprint};
  assert.equal((await route('POST',{...exact,action:'planner-selected',changeIds:[p.changes[0].id]})).ok,true);
  a.snapshot.items[1].name='Pilau rice';sql.prepare('UPDATE ms_events SET revision=6,event_json=?').run(JSON.stringify({kind:DRAFT_KIND,draft:a}));
  const {proposal:q}=await route('GET');assert.notEqual(q.fingerprint,p.fingerprint);assert.deepEqual(q.approvals.plannerItems,[]);
  assert.equal((await route('POST',{...exact,action:'planner-selected',changeIds:[p.changes[1].id]})).error,'MENU_REVISION_CONFLICT');
 }finally{sql.close();}
});
