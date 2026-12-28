import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import '../public/planning-engine.mjs';
const source=readFileSync(new URL('../public/planning.mjs',import.meta.url),'utf8');
const weekOf=d=>globalThis.WeeklyPlanning.periodRange("Mon–Sun",d).start;
const bands=new Function("PMode","weekOf","dates","let previousWeek;return dates.map(date=>{const e={date};"+source.slice(source.indexOf('const monday=PMode==='),source.indexOf('previousWeek=monday;')+20)+"return band})");
test("Monday boundaries follow visible dates in both calendar tables",()=>{
 const dates=["2027-04-29","2027-05-01","2027-05-02","2027-05-03","2027-05-03","2027-05-20"];
 for(const view of ["year","month"])assert.deepEqual(bands(view,weekOf,dates),["rp-week-start","","","rp-week-start","","rp-week-start"]);
 for(const view of ["week","five"])assert.ok(bands(view,weekOf,dates).every(x=>!x));
 assert.doesNotMatch(source,/"Split"|data-op="split-day"/);
});
