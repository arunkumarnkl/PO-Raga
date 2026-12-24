import test from 'node:test';
import assert from 'node:assert/strict';
import {sheetClocks} from '../sheet-clocks.mjs';
import {suggestionEvent,staffingShiftSuggestion,dayTeams} from '../public/staffing-summary.mjs';
import '../public/planning-engine.mjs';
import '../public/planning-method.mjs';
const M=globalThis.WeeklyMethod;
test('Itinerary clocks feed OP/SEC/CL without editing any manual row',()=>{
 const rows=[['Crew access and set-up','10:00','10:03',''],['Lunch service','12:00','14:00','Lunch'],['Canapé service','18:00','19:00','Dinner'],['Dinner service','19:00','20:00','Dinner'],['Dessert service','21:00','21:30','Dinner']].map(([activity,start,end,session])=>({activity,start,end,session}));
 const e={sheetClocks:sheetClocks(rows),calc:{},waiterShifts:[{start:'08:00',end:'17:00',breakMinutes:60}]};
 const before=JSON.stringify(e),m={...M,barMeals:()=>({lunch:true,evening:true})};
 const f=staffingShiftSuggestion(m,e,'Floor waiter',6),b=staffingShiftSuggestion(m,e,'Bar staff',2);
 assert.deepEqual([f.start,f.end,b.start,b.end,b.breakMinutes],['09:30','22:00','10:30','22:00',30]);
 assert.deepEqual(dayTeams(6,5,f.start,f.end,'12:00','21:30',true),[['Opening',5,'09:30','21:30'],['Second',1,'12:00','21:30'],['Closing',5,'21:30','22:00']]);
 assert.equal(JSON.stringify(e),before);
 assert.equal(suggestionEvent(m,{...e,calc:{lunchStart:'13:00'}}).calc.lunchStart,'13:00');
 rows[1].start='13:30';
 assert.equal(staffingShiftSuggestion(m,{...e,sheetClocks:sheetClocks(rows)},'Bar staff',2).start,'12:00');
});
test('Ignore hidden, conflicting and invalid times and free text',()=>{
 assert.deepEqual(sheetClocks([{activity:'Lunch',start:'10:00'},{activity:'Lunch',start:'12:00'},{activity:'Dinner',start:'99:00'},{activity:'Breakfast',start:'07:00',hidden:true},{activity:'Dinner',start:'19:00',notes:'private'}]),{dinnerStart:'19:00'});
});

test('Provisional service informs only shift advice, approved exclusions win',()=>{
 const e={sessions:[{name:'Lunch',pax:120},{name:'Dinner',pax:100}],sheetClocks:sheetClocks([
 {activity:'Bar service',session:'Lunch',start:'12:00'},{activity:'Bar service',session:'Dinner',start:'18:00'},
 {activity:'Dessert service',session:'Dinner',end:'21:30'}])};
 const b=staffingShiftSuggestion(M,e,'Bar staff',2);
 assert.deepEqual([b.start,b.end,b.breakMinutes],['10:30','22:00',30]);
 assert.equal(e.drinkPackages,undefined);
 assert.equal(M.barMeals(suggestionEvent(M,{...e,approvedDrinksPackages:{scopes:[]}})).lunch,0);
});
