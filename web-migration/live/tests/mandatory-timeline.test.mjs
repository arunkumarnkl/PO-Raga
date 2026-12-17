import test from "node:test";
import assert from "node:assert/strict";
import {requiredTimeline,requiredTimelineWarnings,mandatoryTimelineKind} from "../public/run-sheet-model.mjs";
import {prepareOperationalSchedule,operationalTimingIssues} from "../event-timing-model.mjs";
const sessions=[{name:"Reception",pax:100,hall:"A",pack:"Reception"},{name:"Dinner",pax:100,hall:"A",pack:"Reception"}];
const event={id:"test",sessions,calc:{},hall:"A"};
test("Required rows are derived without inventing clock times or duplicating last orders",()=>{
 const barChoices={Reception:"yes",Dinner:"yes"};
 const rows=requiredTimeline([],sessions,{barChoices}),kind=k=>rows.filter(r=>mandatoryTimelineKind(r)===k);
 for(const [k,n] of [["meal",2],["bar",2],["last",1],["access",1],["carriages",1]])assert.equal(kind(k).length,n);
 assert.ok(rows.every(r=>!r.start&&!r.end));assert.equal(requiredTimelineWarnings(rows).length,7);
 assert.equal(requiredTimeline(rows,sessions,{barChoices}).length,rows.length);
 assert.ok(!requiredTimeline([],sessions).some(r=>["bar","last"].includes(mandatoryTimelineKind(r))),"Packages do not require a staffed bar");
 const no=requiredTimeline([],sessions.map(s=>({...s,pack:"No drinks"})),{barChoices:{Reception:"no",Dinner:"no"}});
 assert.ok(!no.some(r=>["bar","last"].includes(mandatoryTimelineKind(r))));
});
test("Shared timing updates carriages and clearance and rejects invalid sequences",()=>{
 const sheet={itinerary:requiredTimeline([],sessions)};
 const input={access:"10:00",meals:[{session:"Reception",start:"17:00",end:"18:00"},{session:"Dinner",start:"19:00",end:"22:00"}],bars:[{session:"Reception",required:true,start:"17:00",end:"18:00"},{session:"Dinner",required:true,start:"19:00",end:"00:00"}],lastOrders:"23:30",carriages:"00:30",clearance:"01:30"};
 const result=prepareOperationalSchedule(event,sheet,input);assert.ok(result.ok);
 assert.equal(result.event.calc.eventFinish,"00:30");assert.equal(result.event.calc.dinnerFinish,"01:30");assert.equal(result.event.calc.barClose,"00:00");
 assert.deepEqual(operationalTimingIssues(result.event,result.sheet),[]);
 for(const change of [{carriages:"20:00"},{clearance:"00:15"},{carriages:""}])assert.equal(prepareOperationalSchedule(event,sheet,{...input,...change}).ok,false);
});
