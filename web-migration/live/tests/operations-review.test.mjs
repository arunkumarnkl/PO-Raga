import test from 'node:test';
import assert from 'node:assert/strict';
import '../public/planning-engine.mjs';
import '../public/planning-method.mjs';
import {floorSessionBasis} from '../public/event-seating.mjs';
import {reuseWithinHall} from '../public/cclg-engine.mjs';
import {rankMasterDishes} from '../public/food-recipe-ui.mjs';
import {requireMasterSelection} from '../menu-master-selection.mjs';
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
test('unknown IDs and cloned legacy rows cannot become new selections',async()=>{
 const db={prepare:()=>({bind:(...ids)=>({all:async()=>({results:ids.filter(id=>id==='master').map(id=>({id,name:'Paneer'}))})})})};
 const legacy={eventUid:'a',id:'manual-event-a',name:'Legacy'};
 await requireMasterSelection(db,[legacy,{eventUid:'b',id:'master',name:'Paneer'}],[legacy]);
 await assert.rejects(requireMasterSelection(db,[{id:'master',name:'Other'}]),/SELECT_ACTIVE/);
 await assert.rejects(requireMasterSelection(db,[legacy]),/SELECT_ACTIVE/);
 await assert.rejects(requireMasterSelection(db,[legacy,{...legacy,eventUid:'b'}],[legacy]),/SELECT_ACTIVE/);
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
