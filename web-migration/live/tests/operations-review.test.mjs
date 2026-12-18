import test from 'node:test';
import assert from 'node:assert/strict';
import '../public/planning-engine.mjs';
import '../public/planning-method.mjs';
import {floorSessionBasis} from '../public/event-seating.mjs';
import {reuseWithinHall} from '../public/cclg-engine.mjs';
import {rankMasterDishes,linkCardRows,cardSuggestions} from '../public/food-recipe-ui.mjs';

const M=globalThis.WeeklyMethod;
for(const [name,style,pax,counters,expected] of [
 ['Dinner','Buffet',200,1,10],['Lunch','Thali',200,2,12],
 ['Dinner','Buffet Multi',200,undefined,12],['Dinner','Buffet',300,2,17],
 ['Dinner','Thali',400,undefined,24],['Breakfast','Thali',90,1,5]
])test([name,style,pax,counters].join(' '),()=>{
 const e={sessions:[{name,pax}],calc:{},waiterShifts:[]};
 e.floorBasis=floorSessionBasis(e,{eventInfo:{sessions:[{name,style,pax,counters}]}});
 const row=M.staffCalc({venues:[],staffMatrix:{}},e).rows[0];
 assert.equal(row.staff,expected);
 assert.equal(row.counter.opening,Math.ceil(expected/2));
 assert.equal(row.counter.closing,Math.floor(expected/2));
 assert.ok(row.counter.duty<=expected);
 e.calc.counterInputs={[name]:{count:2,team:8}};
 assert.ok(M.staffCalc({venues:[],staffMatrix:{}},e).rows[0].staff>=16);
});
test('only eligible lines, glass washing and order switches',()=>{
 const reuse=(id,order={})=>reuseWithinHall(id,{reuse:true},order);
 for(const id of ['SG10','SG22','SG11','C100b','SG19','SG20','SG21'])assert.ok(reuse(id));
 for(const id of ['G110','G111']){assert.ok(!reuse(id));assert.ok(reuse(id,{washingConfirmed:true}));}
 for(const id of ['G100','G101','C100a','THALI','SG12'])assert.ok(!reuse(id,{washingConfirmed:true}));
 assert.ok(!reuse('SG10',{reuseService:false}));
});
test('ranking preserves ambiguous dishes and filters categories',()=>{
 const dishes=[{name:'Paneer Tikka Masala',category:'Main'},{name:'Paneer Tikka',category:'Starter'},{name:'Paneer Tikka',category:'Main'}];
 assert.deepEqual(rankMasterDishes(dishes,'paneer-tikka'),[dishes[1],dishes[2],dishes[0]]);
 assert.deepEqual(rankMasterDishes(dishes,'tik','Starter'),[dishes[1]]);
});
test('Crowne Plaza request, four lunch-to-dinner staff, overnight finish',()=>{
 const result=M.shiftTransport([[4,'08:00','15:00',30],[4,'12:00','21:00',30],[5,'17:30','01:00',30],[2,'11:00','00:30',60]].map(([count,start,end,breakMinutes])=>({count,start,end,breakMinutes})));
 assert.deepEqual([result.posts,result.peak,result.minutes/60],[15,11,120]);
 assert.equal(result.waves.at(-1).time,1500);
});
test('Fairmont request, unknown break treated as zero for comparison only',()=>{
 const result=M.shiftTransport([[6,'12:00','21:00',30],[9,'15:00','21:00',0],[7,'15:30','23:00',30],[3,'12:00','23:00',30],[2,'15:30','23:00',30]].map(([count,start,end,breakMinutes])=>({count,start,end,breakMinutes})));
 assert.deepEqual([result.posts,result.peak,result.minutes/60],[27,27,199.5]);
});
import {menuAdminRoute} from '../menu-admin.mjs';
import {DatabaseSync} from 'node:sqlite';
test('card suggestions preserve existing IDs and avoid ambiguous or partial names',()=>{
 const a={id:'1',name:'Bhindi Masala'},b={id:'2',name:'Tikka'},c={id:'3',name:'Tikka'};
 const match=cardSuggestions([a,b,c]);
 assert.equal(match({name:'BHINDI-MASALA'}),a);
 assert.equal(match({name:'Tikka'}),null);
 assert.equal(match({name:'Bhindi'}),null);
 assert.equal(match({dishId:'3',name:'Tikka'}),c);
});
test('only selected food card links are saved, conflicts stay pending and Studio is untouched',async()=>{
 const db=new DatabaseSync(':memory:');
 db.exec(`CREATE TABLE ms_workbook_cards(code TEXT);
 INSERT INTO ms_workbook_cards VALUES('ABC');
 CREATE TABLE ms_dishes(id TEXT,master_uid TEXT,name TEXT,archived INT);
 INSERT INTO ms_dishes VALUES('a','d1','Dal',0),('b','d2','Rice',0),('c','d3','Archived',1);
 CREATE TABLE ms_workbook_card_items(entry_id TEXT,code TEXT,position INT,section TEXT,subsection TEXT,source_name TEXT,display_name TEXT,master_uid TEXT,match_status TEXT,revision INT DEFAULT 1);
 INSERT INTO ms_workbook_card_items(entry_id,code,revision) VALUES('one','ABC',1),('two','ABC',2),('three','ABC',1);`);
 const DB={prepare(sql){
  const stmt=db.prepare(sql);
  return {bind:(...args)=>({first:()=>stmt.get(...args),run:()=>({meta:stmt.run(...args)})})};
 }};
 const call=async(path,method,body)=>{
  const request=new Request('https://example.test'+path,{method,body:JSON.stringify(body),headers:{'Content-Type':'application/json'}});
  const res=await menuAdminRoute(request,{DB},{role:'Admin'},()=>true);
  const data=await res.json();if(!res.ok)throw Error(data.error);return data;
 };
 const rows=['one','two','three'].map(entryId=>({entryId,name:'Guest wording',revision:1}));
 const failed=await linkCardRows(call,'ABC',[[rows[0],{id:'a'}],[rows[1],{id:'b'}]]);
 assert.equal(failed.size,1);assert.equal(failed.get(rows[1]),'REVISION_CONFLICT');
 assert.equal(rows[0].revision,2);assert.equal(rows[1].revision,1);
 const saved=db.prepare("SELECT * FROM ms_workbook_card_items ORDER BY rowid").all();
 assert.deepEqual(saved.map(x=>x.master_uid),['d1',null,null]);
 assert.equal(saved[0].display_name,'Guest wording');
 assert.equal(saved[0].match_status,'Admin confirmed');
 const path='/api/menu/admin/food-cards/ABC/items';
 for(const recipeId of ['', 'c','missing'])await assert.rejects(call(path,'POST',{name:'Rice',recipeId}),/SELECT_ACTIVE/);
 await assert.rejects(call(path,'POST',{name:'Other',recipeId:'b'}),/USE_MASTER_DISH_NAME/);
 await call(path,'POST',{name:'Rice',recipeId:'b',confirmed:true});
 assert.equal(db.prepare("SELECT master_uid FROM ms_workbook_card_items WHERE display_name='Rice'").get().master_uid,'d2');
 db.close();
});
