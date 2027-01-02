import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {WINES,wineKey,wineMatches,wineCard,wineListRoute,releasedWines,validateWineSelection} from '../wine-list.mjs';

function fixture(){
 const db=new DatabaseSync(':memory:');
 db.exec("CREATE TABLE ms_settings(key TEXT PRIMARY KEY,value_json TEXT,updated_at TEXT,updated_by_po_user_id TEXT); CREATE TABLE po_master_snapshots(dataset TEXT PRIMARY KEY,payload TEXT,row_count INTEGER,revision INTEGER,imported_at TEXT); CREATE TABLE po_master_audit(audit_id TEXT,dataset TEXT,operation TEXT,record_key TEXT,actor_id TEXT,before_json TEXT,after_json TEXT,revision INTEGER,changed_at INTEGER)");
 const rows=[['id','sku','item','category','unit','Bottle Size','case size','Yield','Source','unit_price','price_basis'],[1,'100001',WINES[0].name,'Wines','Bottle',750,6,1,'Supplier',30,'Single']];
 db.prepare("INSERT INTO po_master_snapshots VALUES('ingredients',?,?,1,'')").run(JSON.stringify(rows),1);
 const DB={prepare(q){const bind=(...args)=>{const s=db.prepare(q);return {first:()=>s.get(...args),all:()=>({results:s.all(...args)}),run:()=>({meta:s.run(...args)})}};return {bind,...bind()}} ,batch(stmts){db.exec('BEGIN');try{const out=stmts.map(s=>s.run());db.exec('COMMIT');return out}catch(e){db.exec('ROLLBACK');throw e}}};
 return {db,DB};
}
test('PDF catalogue has unique references and exact normalized matching',()=>{
 assert.equal(WINES.length,18);assert.equal(new Set(WINES.map(w=>w.id)).size,18);
 assert.equal(wineKey('Élément Terre'),'element terre');
 assert.equal(wineMatches(WINES[0],[{item:WINES[0].name,category:'Wines'}]).length,1);
 assert.equal(wineMatches(WINES[0],[{item:'Merlot',category:'Wines'}]).length,0);
});
test('release snapshots restrict choices and never accept duplicate or unreleased IDs',()=>{
 const cards=wineCard({mappings:{'WINE-001':'1'}},[{id:'1',sku:'100001'}],{images:false});
 assert.equal(cards[0].productId,'1');assert.equal(cards[0].sku,'100001');
 const release={items:cards};
 assert.equal(releasedWines(release).length,18);
 assert.deepEqual(releasedWines(null),[]);
 assert.equal(validateWineSelection(release,['WINE-001'])[0].productId,'1');
 assert.throws(()=>validateWineSelection(null,['WINE-001']));
 assert.throws(()=>validateWineSelection(release,['WINE-001','WINE-001']));
 assert.throws(()=>validateWineSelection(release,['unknown']));
});
test('admin links and creates products with reviewed purchase details, with revision protection',async()=>{
 const {db,DB}=fixture(),env={DB},session={id:'admin',role:'Admin'};
 const get=()=>wineListRoute(new Request('https://example.test/api/wine-list'),env,session,()=>true);
 const data=await (await get()).json();
 assert.deepEqual(data.items[0].matches,['1']);
 const mappings=data.items.map(w=>({id:w.id,productId:w.id==='WINE-001'?'1':''}));
 mappings[1]={id:'WINE-002',create:{source:'Supplier',bottleSize:750,caseSize:6,price:12,basis:'Single'}};
 const post=()=>wineListRoute(new Request('https://example.test/api/wine-list',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({expectedRevision:data.revision,masterRevision:data.masterRevision,mappings})}),env,session,()=>true);
 const saved=await post();assert.equal(saved.status,200,await saved.clone().text());
 assert.equal((await saved.json()).created,1);
 assert.equal((await post()).status,409);
 const master=JSON.parse(db.prepare("SELECT payload FROM po_master_snapshots").get().payload);
 assert.equal(master.length,3);assert.equal(master[2][2],WINES[1].name);
 assert.equal(db.prepare('SELECT count(*) n FROM po_master_audit').get().n,1);
});
test('non-admin cannot write product mappings',async()=>{
 const {DB}=fixture();
 const r=await wineListRoute(new Request('https://example.test/api/wine-list',{method:'POST',body:'{}'}),{DB},{id:'p',role:'Planner'},()=>true);
 assert.equal(r.status,403);
});

test('private portal requires staff release and records reviewed wine choices',async()=>{
 const {salesRoute}=await import('../sales.mjs');
 const {readFileSync}=await import('node:fs');
 const {db,DB}=fixture();
 for(const name of ['20261223_sales_proposals','20261223c_sales_studio'])
  db.exec(readFileSync(new URL('../migrations/'+name+'.sql',import.meta.url),'utf8'));
 const hash=async s=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),x=>x.toString(16).padStart(2,'0')).join('');
 const data={title:'Test event',client:'Client',email:'client@example.test',date:'2030-01-01',media:[],lines:[],sessions:[{name:'Dinner',pax:20}],requests:[],inviteToken:'token'};
 db.prepare("INSERT INTO sales_cases VALUES(?,?,?,?,?,?,?, ?,NULL)").run('case','staff',1,'Shared',JSON.stringify(data),'now',await hash('case:token:12345'),'2031-01-01T00:00:00.000Z');
 const origin='https://example.test';
 const api=async(x,staff=false)=>{
  const r=await salesRoute(new Request(origin,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({id:'case',...(staff?{}:{token:'token',code:'12345'}),...x})}),{DB},staff?{session:{id:'staff',role:'Admin'}}:{});
  return r.json();
 };
 assert.equal((await api({action:'open'})).wine.items.length,0);
 assert.ok((await api({action:'wineSelect',rev:1,items:['WINE-001']})).error);
 assert.ok((await api({action:'wineRelease',rev:1,confirmRequest:true})).error);
 assert.ok((await api({action:'wineAccess',rev:1})).ok);
 assert.ok((await api({action:'wineRelease',rev:2},true)).ok);
 const view=await api({action:'open'});assert.equal(view.wine.items.length,18);assert.equal(view.data.wineRelease,undefined);
 assert.ok((await api({action:'wineSelect',rev:3,items:['WINE-001']})).ok);
 assert.ok((await api({action:'wineApprove',rev:4},true)).ok);
 const saved=JSON.parse(db.prepare("SELECT data FROM sales_cases WHERE id='case'").get().data);
 assert.equal(saved.menu.wines[0].name,WINES[0].name);
});
