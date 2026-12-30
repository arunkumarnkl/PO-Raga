import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {normalizeSavedDraft} from '../public/menu-saved-draft.mjs';
import {DRAFT_KIND,PIN,makePin} from '../menu-approval-lock.mjs';
import {manageClientReview,clientReviewApi,clientReviewPage,clientTokenHash,reviewExpiry} from '../menu-client-review.mjs';
const origin='https://ragasaan-po-menu-staging.example.workers.dev';
const date=new Date(Date.now()+3*86400000).toISOString().slice(0,10);
function fixture(){const sql=new DatabaseSync(':memory:');sql.exec(`CREATE TABLE sales_settings(version INTEGER PRIMARY KEY,config TEXT); CREATE TABLE ops_event_sheet(event_id TEXT PRIMARY KEY,revision INTEGER,status TEXT,payload TEXT,planner_approved_at INTEGER,client_approved_at INTEGER); CREATE TABLE ms_dishes(id TEXT PRIMARY KEY,name TEXT,category TEXT,subcategory TEXT,data_json TEXT,revision INTEGER,archived INTEGER,master_uid TEXT); CREATE TABLE ms_workbook_cards(code TEXT PRIMARY KEY,title TEXT,position INTEGER); CREATE TABLE ms_workbook_card_items(code TEXT,entry_id TEXT PRIMARY KEY,section TEXT,subsection TEXT,display_name TEXT,revision INTEGER,match_status TEXT,master_uid TEXT,position INTEGER); CREATE TABLE ms_events(id TEXT PRIMARY KEY,planning_event_id TEXT,event_date TEXT,status TEXT,event_json TEXT,revision INTEGER); CREATE TABLE ms_client_links(id TEXT PRIMARY KEY,menu_event_id TEXT,token_hash TEXT UNIQUE,label TEXT,expires_at TEXT,revoked_at TEXT,legacy_created_by TEXT,created_at TEXT DEFAULT CURRENT_TIMESTAMP); CREATE TABLE ms_design_submissions(id TEXT PRIMARY KEY,menu_event_id TEXT,client_link_id TEXT,revision INTEGER,design_json TEXT,status TEXT,submitted_at TEXT DEFAULT CURRENT_TIMESTAMP);`);
 const financeSchema=readFileSync(new URL('../migrations/0019_ops_kitchen_event_finance.sql',import.meta.url),'utf8');
 for(const table of ['ops_finance_contracts','ops_finance_extras']){
  const ddl=financeSchema.match(new RegExp('CREATE TABLE IF NOT EXISTS '+table+' \\([\\s\\S]*?\\n\\);'));
  assert.ok(ddl,'Missing migration schema for '+table);sql.exec(ddl[0]);
 }
 const draft=normalizeSavedDraft({sourceRevision:3,snapshot:{format:'ragasaan-event-v2',title:'Test',venue:'Venue',date,sessions:[{id:'dinner',name:'Dinner',serviceMode:'Buffet'}],items:[{id:'d1',name:'Paneer',sessionId:'dinner',menuCourse:'Other',allergens:['Milk'],mayContain:['Nuts'],dietaryType:'vegetarian'}]},designs:{}});
 sql.prepare('INSERT INTO ops_event_sheet VALUES(?,?,?,?,NULL,NULL)').run('e1',3,'Draft',JSON.stringify({eventInfo:{sessions:[{name:'Dinner',pax:120,hall:'Main'}],dayPhone:'secret phone'},financeNotes:'secret finance',supplierNotes:'secret supplier'}));sql.prepare('INSERT INTO ms_events VALUES(?,?,?,?,?,?)').run('unified-draft:e1','e1',date,'draft',JSON.stringify({kind:DRAFT_KIND,draft}),4);
 const db={prepare(q){const s=sql.prepare(q);return {first:async()=>s.get(),all:async()=>({results:s.all()}),bind(...a){return {first:async()=>s.get(...a),run:async()=>({meta:s.run(...a)}),all:async()=>({results:s.all(...a)})}}}}};return {sql,db};}
const manage=(db,x)=>manageClientReview(new Request(origin+'/api/ops/client-review/e1',{method:'POST',body:JSON.stringify(x)}),db,'e1','actor');
const api=(db,invite,x,o=origin)=>clientReviewApi(new Request(origin+'/api/client-review',{method:'POST',headers:{Origin:o,'Content-Type':'application/json',Authorization:'Bearer '+(invite?.token??invite)},body:JSON.stringify({accessCode:invite?.accessCode,...x})}),db,origin);
async function invite(db,shareCatalogue=false){const r=await manage(db,{action:'create',sheetRevision:3,menuRevision:4,...(shareCatalogue?{shareCatalogue}:{})});assert.equal(r.status,200);const j=await r.json();assert.match(j.accessCode,/^[0-9]{6}$/);assert.match(new URL(j.url).hash,/^#[a-f0-9]{64}$/);return {token:new URL(j.url).hash.slice(1),accessCode:j.accessCode};}
const answer={action:'respond',decision:'accept',sheetRevision:3,menuRevision:4,reviewed:true,note:''};
test('Invitation secret stored only as a digest; client sees allowlisted event and menu data',async()=>{const {db,sql}=fixture();try{const token=await invite(db),row=sql.prepare('SELECT * FROM ms_client_links').get();assert.equal(row.token_hash,await clientTokenHash(token.token));assert.notEqual(row.token_hash,token.token);assert.notEqual(JSON.parse(row.label).accessCodeHash,token.accessCode);assert.ok(!Object.values(JSON.parse(row.label)).includes(token.accessCode));const result=await api(db,token,{action:'view'}),raw=await result.text(),j=JSON.parse(raw);assert.equal(result.status,200);assert.equal(j.event.sessions[0].guests,120);assert.deepEqual(j.menu[0].dishes[0].declared,['Milk']);assert.deepEqual(j.menu[0].dishes[0].may,['Nuts']);assert.doesNotMatch(raw,/secret phone|secret finance|secret supplier|token_hash|unified-draft/);}finally{sql.close();}});
test('Accept creates one receipt only and never changes approval state or event revision',async()=>{const {db,sql}=fixture();try{const token=await invite(db);assert.equal((await api(db,token,answer)).status,200);assert.equal((await api(db,token,answer)).status,409);assert.equal((await api(db,token,{action:'view'})).status,200);const s=sql.prepare('SELECT * FROM ops_event_sheet').get();assert.equal(s.revision,3);assert.equal(s.status,'Draft');assert.equal(s.client_approved_at,null);const receipts=await (await manage(db,{action:'receipts'})).json();assert.equal(receipts.receipts.length,1);assert.equal(receipts.receipts[0].decision,'accept');}finally{sql.close();}});
test('Requests for changes require a comment; submitted evidence is not approval',async()=>{const {db,sql}=fixture();try{const token=await invite(db);assert.equal((await api(db,token,{...answer,decision:'changes'})).status,400);assert.equal((await api(db,token,{...answer,decision:'changes',note:'Change starter'})).status,200);assert.equal(sql.prepare('SELECT status FROM ms_design_submissions').get().status,'changes_requested');}finally{sql.close();}});
test('Wrong origin, stale revisions, revoked links and expired links fail closed',async()=>{const {db,sql}=fixture();try{const token=await invite(db);assert.equal((await api(db,token,{action:'view'},'https://evil.example')).status,403);assert.equal((await api(db,'0'.repeat(64),{action:'view'})).status,404);sql.exec('UPDATE ms_events SET revision=5');assert.equal((await api(db,token,{action:'view'})).status,404);sql.exec('UPDATE ms_events SET revision=4');await manage(db,{action:'revoke'});assert.equal((await api(db,token,{action:'view'})).status,404);const next=await invite(db);sql.exec("UPDATE ms_client_links SET expires_at='2000-01-01T00:00:00Z'");assert.equal((await api(db,next,{action:'view'})).status,404);}finally{sql.close();}});
test('Staff cannot create a stale invitation or share an already approved Event Sheet',async()=>{const {db,sql}=fixture();try{assert.equal((await manage(db,{action:'create',sheetRevision:2,menuRevision:4})).status,409);sql.exec("UPDATE ops_event_sheet SET planner_approved_at=1,status='Planner Reviewed'");assert.equal((await manage(db,{action:'create',sheetRevision:3,menuRevision:4})).status,409);assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM ms_client_links').get().n,0);}finally{sql.close();}});
test('Public page never includes a token or private record and denies framing; expiry bounded',async()=>{const r=clientReviewPage(new Request(origin+'/client-review'));assert.match(r.headers.get('Content-Security-Policy'),/frame-ancestors 'none'/);assert.equal(r.headers.get('Referrer-Policy'),'no-referrer');assert.match(await r.text(),/history.replaceState/);assert.throws(()=>reviewExpiry('2000-01-01'));assert.equal(reviewExpiry('2099-01-01',Date.parse('2026-01-01T00:00:00Z')),'2026-01-08T00:00:00.000Z');});

test('Forwarded link alone, wrong access code, and access code alone expose no event or response',async()=>{const {db,sql}=fixture();try{const link=await invite(db);for(const [inv,x] of [[link.token,{action:'view'}],[link,{action:'view',accessCode:'a'.repeat(32)}],[link,{...answer,accessCode:''}],[{token:'0'.repeat(64),accessCode:link.accessCode},{action:'view'}]]){const r=await api(db,inv,x);assert.equal(r.status,404);assert.deepEqual(await r.json(),{ok:false,error:'CLIENT_REVIEW_UNAVAILABLE'});}assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM ms_design_submissions').get().n,0);assert.equal((await api(db,link,{action:'view'})).status,200);}finally{sql.close();}});
test('Access codes are independently random per invite, bound to their link, and prior no-code links fail closed',async()=>{const {db,sql}=fixture();try{const a=await invite(db),b=await invite(db);assert.notEqual(a.token,b.token);assert.equal((await api(db,{token:a.token,accessCode:a.accessCode===b.accessCode?'abcdef':b.accessCode},{action:'view'})).status,404);assert.equal((await api(db,b,{action:'view',accessCode:b.accessCode.toUpperCase().replaceAll('-','')})).status,200);sql.exec("UPDATE ms_client_links SET label=json_remove(label,'$.accessCodeHash')");assert.equal((await api(db,a,{action:'view'})).status,404);}finally{sql.close();}});
test('Public review page waits for explicit code entry rather than loading confidential data on startup',async()=>{const r=clientReviewPage(new Request(origin+'/client-review'));const page=await r.text();assert.match(page,/id="access-code" type="password"/);assert.match(page,/\$\('open-review'\)\.onclick=load/);assert.match(page,/JSON\.stringify\(\{\.\.\.x,accessCode\}\)/);assert.doesNotMatch(page,/submit\('changes'\);load\(\)/);});


test('Client proposes existing guest count and meal changes; staff sees canonical receipt and all saved records remain unchanged',async()=>{const {db,sql}=fixture();try{const link=await invite(db),before=sql.prepare('SELECT * FROM ops_event_sheet').get(),menu=sql.prepare('SELECT * FROM ms_events').get();const request={...answer,decision:'changes',proposals:{guestCounts:[{sessionIndex:0,guests:145}],menuRequests:[{mealIndex:0,request:'Replace Paneer with another starter'}]}};assert.equal((await api(db,link,request)).status,200);const saved=JSON.parse(sql.prepare('SELECT design_json FROM ms_design_submissions').get().design_json);assert.deepEqual(saved.proposals.guestCounts,[{sessionIndex:0,name:'Dinner',hall:'Main',previous:120,requested:145}]);assert.equal(saved.proposals.menuRequests[0].name,'Dinner');const receipts=await (await manage(db,{action:'receipts'})).json();assert.match(receipts.receipts[0].proposalSummary,/120 → 145 guests/);assert.match(receipts.receipts[0].proposalSummary,/Replace Paneer/);assert.deepEqual(sql.prepare('SELECT * FROM ops_event_sheet').get(),before);assert.deepEqual(sql.prepare('SELECT * FROM ms_events').get(),menu);}finally{sql.close();}});
test('Reject nonexistent or duplicate sessions, invalid quantities, unknown fields and attempts to edit allergens',async()=>{const {db,sql}=fixture();try{const link=await invite(db);for(const proposals of [{guestCounts:[{sessionIndex:1,guests:5}]},{guestCounts:[{sessionIndex:0,guests:-1}]},{guestCounts:[{sessionIndex:0,guests:1.5}]},{guestCounts:[{sessionIndex:0,guests:100001}]},{guestCounts:[{sessionIndex:0,guests:120}]},{guestCounts:[{sessionIndex:0,guests:130},{sessionIndex:0,guests:140}]},{guestCounts:[{sessionIndex:0,guests:130,name:'Fake'}]},{menuRequests:[{mealIndex:1,request:'change'}]},{menuRequests:[{mealIndex:0,request:'change',allergens:[]}]},{menuRequests:[{mealIndex:0,request:' '}]},{menuRequests:[{mealIndex:0,request:'x'.repeat(401)}]},{allergens:[]}])assert.equal((await api(db,link,{...answer,decision:'changes',note:'review',proposals})).status,400);assert.equal(sql.prepare('SELECT COUNT(*) n FROM ms_design_submissions').get().n,0);}finally{sql.close();}});
test('Acceptance cannot include proposals and a stale client cannot submit proposed changes',async()=>{const {db,sql}=fixture();try{const link=await invite(db),proposals={guestCounts:[{sessionIndex:0,guests:0}]};assert.equal((await api(db,link,{...answer,proposals})).status,400);sql.exec('UPDATE ops_event_sheet SET revision=4');assert.equal((await api(db,link,{...answer,decision:'changes',proposals})).status,404);assert.equal(sql.prepare('SELECT COUNT(*) n FROM ms_design_submissions').get().n,0);}finally{sql.close();}});
test('Client proposal form uses textContent and sends only scoped proposals; script parses',async()=>{const r=clientReviewPage(new Request(origin+'/client-review'));const html=await r.text();assert.match(html,/id="proposals"/);assert.match(html,/function collectProposals/);assert.match(html,/Use Request changes instead/);const script=html.match(/<script nonce="[^"]+">([\s\S]*?)<\/script>/)[1];assert.doesNotThrow(()=>new Function(script));});

function addMaster(sql,id,name,overrides={},archived=0){sql.prepare('INSERT INTO ms_dishes(id,name,category,subcategory,data_json,revision,archived) VALUES(?,?,?,?,?,?,?)').run(id,name,'Main','Vegetarian',JSON.stringify({allergens:['Milk'],mayContain:[],dietaryType:'vegetarian',price:'SECRET_PRICE',desc:'SECRET_INTERNAL',...overrides}),1,archived);}
test('Selection link is explicitly opted in and catalogue projection excludes private fields, archived, ambiguous and incomplete records',async()=>{const {db,sql}=fixture();try{addMaster(sql,'d2','Dal');addMaster(sql,'d3','Hidden',{},1);addMaster(sql,'d4','Twin');addMaster(sql,'d5','Twin');addMaster(sql,'d6','Unknown',{allergens:null});const ordinary=await invite(db);assert.equal((await (await api(db,ordinary,{action:'view'})).json()).catalogue,undefined);const link=await invite(db,true),raw=await (await api(db,link,{action:'view'})).text(),data=JSON.parse(raw);assert.deepEqual(data.catalogue.map(d=>d.id),['d2']);assert.doesNotMatch(raw,/SECRET_PRICE|SECRET_INTERNAL|Hidden|Twin|Unknown/);assert.equal((await api(db,{token:link.token,accessCode:ordinary.accessCode},{action:'view'})).status,404);}finally{sql.close();}});
test('Structured selections and preferences are canonical receipt evidence only',async()=>{const {db,sql}=fixture();try{addMaster(sql,'d2','Dal');const link=await invite(db,true),before=sql.prepare('SELECT * FROM ms_events').get(),sheet=sql.prepare('SELECT * FROM ops_event_sheet').get();const selection={add:[{mealIndex:0,course:'General / Buffet Items',dishId:'d2',dishRevision:1}],remove:[{mealIndex:0,dishIndex:0}],preferences:{welcome:'Welcome',dietaryNotes:'Check dairy'}};assert.equal((await api(db,link,{...answer,proposals:{selection}})).status,400);assert.equal((await api(db,link,{...answer,decision:'changes',proposals:{selection}})).status,200);const r=(await (await manage(db,{action:'receipts'})).json()).receipts[0];assert.match(r.proposalSummary,/add Dal/);assert.match(r.proposalSummary,/remove Paneer/);assert.match(r.proposalSummary,/Table Menu Card welcome message/);assert.deepEqual(r.proposals.selection.add[0].declared,['Milk']);assert.deepEqual(sql.prepare('SELECT * FROM ms_events').get(),before);assert.deepEqual(sql.prepare('SELECT * FROM ops_event_sheet').get(),sheet);}finally{sql.close();}});
test('Forged dish IDs, revisions, courses, declarations and removals fail; changed catalogue invalidates opt-in link',async()=>{const {db,sql}=fixture();try{addMaster(sql,'d2','Dal');const ordinary=await invite(db),link=await invite(db,true),a={mealIndex:0,course:'General / Buffet Items',dishId:'d2',dishRevision:1};for(const selection of [{add:[{...a,dishId:'missing'}]},{add:[{...a,dishRevision:9}]},{add:[{...a,course:'Unknown'}]},{add:[{...a,declared:[]}]},{add:[a,a]},{remove:[{mealIndex:0,dishIndex:99}]},{preferences:{allergens:[]}}])assert.equal((await api(db,link,{...answer,decision:'changes',proposals:{selection}})).status,400);assert.equal((await api(db,ordinary,{...answer,decision:'changes',proposals:{selection:{add:[a]}}})).status,400);sql.exec('UPDATE ms_dishes SET revision=2');assert.equal((await api(db,link,{action:'view'})).status,404);assert.equal((await api(db,link,{...answer,decision:'changes',proposals:{selection:{add:[a]}}})).status,404);assert.equal(sql.prepare('SELECT COUNT(*) n FROM ms_design_submissions').get().n,0);}finally{sql.close();}});
test('Selection UI remains opt-in, searchable, uses textContent and browser script parses',async()=>{const page=await clientReviewPage(new Request(origin+'/client-review')).text();assert.match(page,/Choose dishes from the shared catalogue/);assert.match(page,/Array.isArray\(model.catalogue\)/);assert.match(page,/function collectSelection/);assert.doesNotThrow(()=>new Function(page.match(/<script nonce="[^"]+">([\s\S]*?)<\/script>/)[1]));});

test('Final-menu revision review uses narrow two-secret portal and rejects stale or forbidden invitations',async()=>{
 const {sql,db}=fixture();
 try{
  const saved=JSON.parse(sql.prepare('SELECT event_json FROM ms_events').get().event_json),pin=makePin({ok:true,sourceRevision:3,revision:4,saved:saved.draft},3);
  const payload=JSON.parse(sql.prepare('SELECT payload FROM ops_event_sheet').get().payload);payload[PIN]=pin;
  sql.prepare("UPDATE ops_event_sheet SET status='Final',revision=4,planner_approved_at=1,client_approved_at=1,payload=?").run(JSON.stringify(payload));
  saved.draft.sourceRevision=4;saved.draft.snapshot.items[0].allergens.push('Mustard');
  sql.prepare('UPDATE ms_events SET revision=5,event_json=?').run(JSON.stringify(saved));
  sql.exec('CREATE TABLE weekly_planning_state(singleton INTEGER PRIMARY KEY,payload TEXT,revision INTEGER)');
  sql.prepare('INSERT INTO weekly_planning_state VALUES(1,?,7)').run(JSON.stringify({events:[{id:'e1'}]}));
  const issue=()=>manageClientReview(new Request(origin+'/api/ops/client-review/e1',{method:'POST',body:JSON.stringify({action:'create-revision',sheetRevision:4,menuRevision:5})}),db,'e1','actor',{authorizedPlanningRevision:7});
  assert.equal((await manage(db,{action:'create',sheetRevision:4,menuRevision:5})).status,409);
  const result=await issue();assert.equal(result.status,200);
  const j=await result.json(),link={token:new URL(j.url).hash.slice(1),accessCode:j.accessCode};
  const view=await api(db,link,{action:'view'});assert.equal(view.status,200);
  const model=await view.json();assert.equal(model.revisionReview,true);assert.deepEqual(model.event.sessions,[]);assert.ok(model.menu[0].dishes[0].declared.includes('Mustard'));
  assert.equal(model.portal,undefined);assert.equal(model.catalogue,undefined);assert.equal(model.drinks,undefined);assert.doesNotMatch(JSON.stringify(model),/secret phone|secret finance|secret supplier/);
  assert.equal((await api(db,{...link,accessCode:'0'.repeat(32)},{action:'view'})).status,404);
  assert.equal((await api(db,link,{...answer,sheetRevision:4,menuRevision:5,proposals:{guestCounts:[{sessionIndex:0,guests:200}]}})).status,400);
  assert.equal((await api(db,link,{...answer,sheetRevision:4,menuRevision:5})).status,200);
  const receipt=JSON.parse(sql.prepare('SELECT design_json FROM ms_design_submissions').get().design_json);assert.equal(receipt.revisionReview,true);assert.equal(receipt.decision,'accept');
  assert.equal(sql.prepare('SELECT revision FROM ops_event_sheet').get().revision,4);
  sql.prepare('UPDATE weekly_planning_state SET payload=?').run(JSON.stringify({events:[{id:'e1',clientPortalSettings:{revision:1,permissions:{food:'hidden'}}}]}));
  assert.equal((await issue()).status,409);
  sql.exec('UPDATE ms_events SET revision=6');assert.equal((await api(db,link,{action:'view'})).status,404);
 }finally{sql.close();}
});

test('Five incorrect PINs block both review and payment until expiry, without affecting another invitation',async()=>{
 const {db,sql}=fixture();try{
  const a=await invite(db),b=await invite(db),wrong=a.accessCode==='000000'?'000001':'000000';
  for(let i=0;i<5;i++)assert.equal((await api(db,a,{action:i%2?'payment-view':'view',accessCode:wrong})).status,404);
  assert.equal((await api(db,a,{action:'view'})).status,404);
  assert.equal((await api(db,b,{action:'view'})).status,200);
  sql.exec("UPDATE ms_client_links SET label=json_set(label,'$.pinUntil',0)");
  assert.equal((await api(db,a,{action:'view'})).status,200);
 }finally{sql.close();}
});
test('Leading zeros and original grouped codes are accepted only with their matching invitation',async()=>{
 const {db,sql}=fixture();try{
  const a=await invite(db);
  const setDigest=sql.prepare("UPDATE ms_client_links SET label=json_set(label,'$.accessCodeHash',?)");
  setDigest.run(await clientTokenHash('po-raga-client-review-pin-v2:'+a.token+':000007'));
  assert.equal((await api(db,a,{action:'view',accessCode:'000007'})).status,200);
  assert.equal((await api(db,a,{action:'view',accessCode:'7'})).status,404);
  setDigest.run(await clientTokenHash('po-raga-client-review-code-v1:'+await clientTokenHash(a.token)+':'+ 'abcd'.repeat(8)));
  assert.equal((await api(db,a,{action:'view',accessCode:Array(8).fill('ABCD').join('-')})).status,200);
 }finally{sql.close();}
});

test('Review-only invitation displays grouped dishes after a successful code check with Worker keepNames',async()=>{
 const html=await clientReviewPage(new Request(origin+'/client-review')).text();
 const script=html.match(/<script nonce="[^"]+">([\s\S]*?)<\/script>/)[1];
 // Reproduce the wrapper added to nested functions by the Worker bundler.
 const bundled=script.replace(/const rank\s*=\s*([^;]+);/,'const rank=__name($1,"rank");');
 assert.match(bundled,/const rank=__name/);
 const nodes=new Map(),created=[];
 class Node {
  value='';prepend(){} append(){} replaceChildren(){} setAttribute(){} addEventListener(){} querySelectorAll(){return [];}
 }
 const document={
  querySelector(){return null;},getElementById(id){if(!html.includes('id="'+id+'"'))return null;if(!nodes.has(id))nodes.set(id,new Node());return nodes.get(id);},
  createElement(){const n=new Node();created.push(n);return n;},createTextNode(){return new Node();}
 };
 const menu=[{name:'Dinner',declared:['Milk'],may:[],dishes:[{course:'Main Course',name:'Paneer',declared:['Milk'],may:[]}]}];
 let catalogue;
 const fetch=async()=>Response.json({ok:true,catalogue,event:{title:'QA',sessions:[{name:'Dinner',guests:200}]},menu,submitted:false});
 const collect=new Function('document','history','location','fetch',bundled+';return collectSelection;')(document,{replaceState(){}},{hash:'#'+'a'.repeat(64),pathname:'/client-review'},fetch);
 nodes.get('access-code').value='000007';
 await nodes.get('open-review').onclick();
 assert.match(nodes.get('status').textContent,/Review the saved revision/);
 assert.equal(nodes.get('response').hidden,false);
 for(const value of ['Main Course','Paneer','Milk'])assert.ok(created.some(n=>n.textContent===value),value);
 assert.ok(!created.some(n=>n.id==='menu-builder'));
 nodes.get('open-review').disabled=false;
 catalogue=[{id:'d2',name:'Dal',category:'Main Course',revision:2,cuisine:'Indian',dietary:'vegan',declared:[],may:[]}];
 nodes.get('access-code').value='000007';
 await nodes.get('open-review').onclick();
 assert.ok(created.some(n=>n.id==='menu-builder'));
 const search=created.find(n=>n.type==='search');
 search.value='missing dish';search.oninput();
 assert.ok(created.some(n=>n.textContent?.startsWith('No matching dishes')));
 search.value='dal';search.oninput();
 const course=created.find(n=>n.onchange&&n!==search&&n.onchange!==undefined&&n.onchange===search.oninput);
 course.value='Main Course';course.onchange();
 created.findLast(n=>n.textContent==='+ Add to Main Course').onclick();
 assert.deepEqual(collect().add,[{mealIndex:0,course:'Main Course',dishId:'d2',dishRevision:2}]);
 created.findLast(n=>n.textContent==='Undo').onclick();
 assert.equal(collect(),undefined);
});

test('Client acceptance succeeds when D1 counts triggered commercial writes, without accepting duplicates',async()=>{
 const {db,sql}=fixture();
 try{
  const link=await invite(db);
  sql.exec('CREATE TABLE audit(receipt TEXT); CREATE TRIGGER receipt_audit AFTER INSERT ON ms_design_submissions BEGIN INSERT INTO audit VALUES(NEW.id); END;');
  const prepare=db.prepare.bind(db);
  db.prepare=q=>{
   const stmt=prepare(q);
   if(!q.includes('INSERT OR IGNORE INTO ms_design_submissions'))return stmt;
   return {bind(...args){
    const bound=stmt.bind(...args);
    return {...bound,run:async()=>{
     const count=()=>sql.prepare('SELECT total_changes() AS n').get().n;
     const before=count();
     await bound.run();
     return {meta:{changes:count()-before}};
    }};
   }};
  };
  const result=await api(db,link,answer);
  assert.equal(result.status,200);
  assert.equal((await result.json()).receipt,sql.prepare('SELECT receipt FROM audit').get().receipt);
  assert.equal((await api(db,link,answer)).status,409);
  assert.equal(sql.prepare('SELECT count(*) AS n FROM audit').get().n,1);
 }finally{sql.close();}
});

test('Silver Soft receipt survives only a matching Planner confirmation, with one accepted Finance line',async()=>{
 const {verifyPortalAcceptance}=await import('../menu-client-review.mjs');
 const {drinksApprovalWhere,receiptCommercialQuote}=await import('../drinks-commercial-client.mjs');
 const {drinksPackageRoute}=await import('../drinks-package-api.mjs');
 const {DEFAULT_PACKAGES,packagePOPrefill}=await import('../public/drinks-package-master.mjs');
 const {preparedNames}=await import('../po-api.mjs');
 const {db,sql}=fixture();
 try{
  sql.exec(`CREATE TABLE weekly_planning_state(singleton INTEGER PRIMARY KEY,payload TEXT,revision INTEGER,updated_by,updated_at);
   CREATE TABLE po_master_snapshots(dataset TEXT,payload TEXT);
   CREATE TABLE po_hybrid_guides(ingredient_id,meal,method,rate,fixed_units,bands_json,active,revision);
   CREATE TABLE ops_mixer_upgrade_draft(event_id,revision,status,payload);
   ALTER TABLE ops_finance_extras ADD COLUMN operational_key TEXT;
   ALTER TABLE ops_finance_extras ADD COLUMN operational_target TEXT;`);
  for(const file of ['20261127c_drinks_package_master','20261212_drinks_commercial','20261212b_drinks_finance_projection','20261212d_drinks_client_acceptance']){
   sql.exec(readFileSync(new URL('../migrations/'+file+'.sql',import.meta.url),'utf8'));
  }
  for(const name of preparedNames)sql.prepare('INSERT INTO po_master_snapshots VALUES(?,?)').run(name,'[["id"]]');
  const silver=structuredClone(DEFAULT_PACKAGES.find(p=>p.id==='silver-soft'));
  silver.groups=[{id:'water',name:'Water',kind:'product',fixed:false,limit:1,choices:[{label:'Still water',ref:'product:4'}],formula:{method:'manual-review',servingsPerGuest:null}}];
  sql.prepare("INSERT INTO ops_drinks_package_master VALUES(1,?,1,'planner')").run(JSON.stringify([silver]));
  sql.prepare("UPDATE po_master_snapshots SET payload=? WHERE dataset='ingredients'").run(JSON.stringify([['id','item','category','unit'],['4','Still water','Water','ml']]));
  const event={id:'e1',ownerAccountId:'planner',sessions:[{name:'Dinner',pax:120}]};
  sql.prepare('INSERT INTO weekly_planning_state VALUES(1,?,9,NULL,NULL)').run(JSON.stringify({events:[event]}));
  const line={classification:'add-on',pax:120,ratePence:500,discountPence:0,netPence:60000,vatPence:12000,grossPence:72000};
  const payload={projectionVersion:1,financeIds:{package:'finance1'},labels:{package:'Silver Soft'},amounts:{package:line,grossPence:72000},terms:{pax:120,vatBasisPoints:2000}};
  sql.prepare("INSERT INTO ops_drinks_commercial(id,event_id,scope_type,scope_slot,package_id,classification,payload,updated_by) VALUES('soft','e1','soft','Dinner','silver-soft','add-on',?,'planner')").run(JSON.stringify(payload));
  const draft={shareWithClient:true,masterRevision:1,selection:{soft:[{packageId:'silver-soft',session:'Dinner',selected:{water:['Still water']}}],alcohol:null,special:[]},commercialWrite:{version:1,rows:[{id:'soft',packageId:'silver-soft',payload}]}};
  sql.prepare("INSERT INTO ops_drinks_package_requests VALUES('e1',?,1,'planner')").run(JSON.stringify(draft));
  const portal=await manageClientReview(new Request(origin+'/api/ops/client-review/e1',{method:'POST',body:JSON.stringify({action:'create',sheetRevision:3,menuRevision:4,sharePortal:true,shareDrinks:true})}),db,'e1','planner',{authorizedPlanningRevision:9});
  const j=await portal.json();assert.equal(portal.status,200,JSON.stringify(j.error));assert.equal(j.drinksShared,true);
  const link={token:new URL(j.url).hash.slice(1),accessCode:j.accessCode};
  const view=await (await api(db,link,{action:'view'})).json();
  assert.equal(view.drinks?.commercialQuote.grossPence,72000,view.error);
  assert.equal(view.beerMenu?.items.length,10);
  const response={...answer,acceptedSections:view.acceptanceSections.map(s=>s.key)};
  const r=await api(db,link,response),result=await r.json();
  assert.equal(r.status,200,result.error);
  assert.equal((await api(db,link,response)).status,409);
  assert.equal(sql.prepare('SELECT evidence_ref FROM ops_drinks_commercial_acceptance').get().evidence_ref,result.receipt);
  sql.exec('CREATE TABLE locks(event_id TEXT PRIMARY KEY, revision INTEGER)');
  const lock=sql.prepare('INSERT INTO locks SELECT ?,1'+drinksApprovalWhere+' ON CONFLICT(event_id) DO UPDATE SET revision=revision+1 WHERE locks.revision=1');
  const lockSheet=id=>lock.run(id,id,id).changes;
  assert.equal(lockSheet('e1'),0);assert.equal(lockSheet('other'),1);
  sql.exec("INSERT INTO locks VALUES('e1',1)");
  assert.equal(lockSheet('e1'),0);
  assert.equal(sql.prepare('SELECT client_status FROM ops_finance_extras').get().client_status,'Draft');
  db.batch=async statements=>{
   sql.exec('BEGIN');
   try{const results=[];for(const s of statements)results.push(await s.run());sql.exec('COMMIT');return results;}
   catch(e){sql.exec('ROLLBACK');throw e;}
  };
  const approve=()=>drinksPackageRoute(new Request(origin+'/api/drinks-packages/event/e1',{method:'POST',body:JSON.stringify({action:'approve',expectedRevision:1,masterRevision:1})}),{DB:db},{id:'planner',role:'Standard user'},()=>true,{role:'Planner'});
  const approval=await approve();
  assert.equal(approval.status,200,await approval.text());
  event.approvedDrinksPackages=JSON.parse(sql.prepare('SELECT payload FROM weekly_planning_state').get().payload).events[0].approvedDrinksPackages;
  assert.equal(event.approvedDrinksPackages.draftRevision,1);
  assert.equal(event.approvedDrinksPackages.items[0].ref,'product:4');
  assert.ok(packagePOPrefill(event.approvedDrinksPackages,event.sessions,{}).warnings.some(w=>w.includes('Still water: manual procurement review required')));
  assert.equal(lockSheet('e1'),1);
  assert.deepEqual(sql.prepare('SELECT client_status,unit_sale_pence,billing_status FROM ops_finance_extras').all().map(r=>({...r})),[{client_status:'Accepted',unit_sale_pence:60000,billing_status:'Unbilled'}]);
  const verify=()=>verifyPortalAcceptance(db,'e1',result.receipt,3,4,event);
  assert.match((await verify()).evidence,/Online Client Portal acceptance/);
  assert.equal((await api(db,link,{action:'view'})).status,404);
  const accepted=JSON.parse(sql.prepare('SELECT design_json FROM ms_design_submissions').get().design_json).commercialAcceptance;
  const confirmed={...accepted,rows:[{id:'soft',revision:2,status:'Confirmed'}]};
  await assert.rejects(()=>receiptCommercialQuote(db,'e1',confirmed,{receiptId:'unrelated',accepted,approved:event.approvedDrinksPackages}),/STALE/);
  event.approvedDrinksPackages.draftRevision=2;
  await assert.rejects(verify,/STALE/);
  event.approvedDrinksPackages.draftRevision=1;
  sql.exec("UPDATE ops_drinks_commercial SET revision=revision+1");
  await assert.rejects(verify,/STALE/);
  sql.exec("UPDATE ops_event_sheet SET status='Final',planner_approved_at=1,client_approved_at=1");
  assert.equal((await (await approve()).json()).error,'REOPEN_EVENT_SHEET_FIRST');
 }finally{sql.close();}
});
