import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {linkedMenuSummary} from '../public/menu-linked-library.mjs';
const source=readFileSync(new URL('../menu-admin.mjs',import.meta.url),'utf8');
const listSql=source.match(/"(SELECT id,name,event_date,venue,party_no,status,revision,updated_at FROM ms_events WHERE [^"\n]+)"/)[1];
const detailSql=source.match(/"(SELECT id,name,event_date,venue,party_no,status,event_json,revision,planning_event_id FROM ms_events WHERE [^"\n]+)"/)[1];
function dbFixture(){
 const db=new DatabaseSync(':memory:');
 db.exec('CREATE TABLE ms_events(id TEXT PRIMARY KEY,name TEXT,event_date TEXT,venue TEXT,party_no TEXT,status TEXT,event_json TEXT,revision INTEGER,updated_at INTEGER,planning_event_id TEXT)');
 const insert=db.prepare('INSERT INTO ms_events VALUES(?,?,?,?,?,?,?,?,?,?)');
 for(const [id,data] of [['old-1',{items:[]}],['old-2',{kind:'legacy-menu'}],['unified-draft:event-1',{kind:'po-raga-unified-designer-draft-v1'}]])insert.run(id,'Addington Palace','2026-11-25','Addington Palace','1','draft',JSON.stringify(data),1,1,'event-1');
 return db;
}
test('Archive search excludes linked designer records but preserves historical rows',()=>{const db=dbFixture();try{assert.deepEqual(db.prepare(listSql).all('','%%','%%').map(r=>r.id).sort(),['old-1','old-2']);assert.equal(db.prepare(listSql).all('Addington','%Addington%','%Addington%').length,2);assert.equal(db.prepare('SELECT count(*) AS n FROM ms_events').get().n,3);}finally{db.close();}});
test('Archive detail does not expose the linked draft through historical route',()=>{const db=dbFixture();try{assert.equal(db.prepare(detailSql).get('unified-draft:event-1'),undefined);assert.equal(db.prepare(detailSql).get('old-1').id,'old-1');}finally{db.close();}});
const snapshot=n=>({sessions:[{id:'dinner',name:'Dinner'}],items:Array.from({length:n},()=>({sessionId:'dinner'}))});
test('Current saved draft count reflects designer additions',()=>{const r=linkedMenuSummary({fresh:{snapshot:snapshot(5)},saved:{revision:4,stale:false,saved:{snapshot:snapshot(6)}}});assert.equal(r.meals[0].count,6);assert.match(r.label,/revision 4/);});
test('Stale or absent draft shows current Event Sheet, not stale designer counts',()=>{for(const saved of [{stale:true,saved:{snapshot:snapshot(6)}},{stale:false,saved:null}]){const r=linkedMenuSummary({fresh:{snapshot:snapshot(5)},saved});assert.equal(r.meals[0].count,5);assert.match(r.label,/Event Sheet/);}});
