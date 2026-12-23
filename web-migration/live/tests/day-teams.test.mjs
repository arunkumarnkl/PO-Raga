import test from 'node:test';
import assert from 'node:assert/strict';
import {teamPeak,dayTeams} from '../public/staffing-summary.mjs';
test('Count simultaneous shifts once and exclude a handover at the same minute',()=>{
const rows=dayTeams(20,6,'07:00','01:00','11:00','22:00',true);
assert.deepEqual(rows,[['Opening',6,'07:00','22:00'],['Second',14,'11:00','22:00'],['Closing',6,'22:00','01:00']]);
const list=rows.map(([,count,start,end])=>({count,start,end}));
assert.equal(teamPeak(list),20);
assert.equal(teamPeak([...list,{count:15,start:'00:00',end:'02:00'}]),21);
assert.equal(dayTeams(20,6,'07:00','01:00','11:00','22:00')[0][3],'01:00');
assert.equal(dayTeams(3,6,'07:00','01:00','11:00','22:00').length,1);
});
