import "../public/planning-engine.mjs";
function test(E){
 const assert=(v,m)=>{if(!v)throw Error(m)};
 const plans=[{id:"a",start:"2026-11-27",end:"2026-12-01"},{id:"b",start:"2026-12-02",end:"2026-12-06"},{id:"c",start:"2026-12-07",end:"2026-12-13"},{id:"d",start:"2026-12-28",end:"2027-01-03"}];
 const g=E.fiveWeekGroups(plans,"2026-12-01");assert(g.length===5,"five weeks");assert(g[0].start==="2026-11-30"&&g[4].end==="2027-01-03","year boundary");assert(g[0].plans.map(p=>p.id).join(",")==="a,b","custom periods");assert(g[2].plans.length===0,"empty weeks");assert(g.flatMap(w=>w.plans).length===4,"no duplicates");assert(E.fiveWeekGroups(plans,"2026-12-08")[0].start==="2026-12-07","next arrow");
 const state={plans,events:[{id:"e",date:"2026-12-03",planId:"b",dispatch:"Printed",po:{status:"Ready"}},{id:"f",date:"2026-12-10",planId:"c",dispatch:"Prepared"}]};
 E.moveEvent(state,"e","c");assert(state.events[0].date==="2026-12-03"&&state.events[0].planId==="c","unchanged date");assert(state.events[0].dispatch==="Needs reprint"&&state.events[1].dispatch==="Needs review","dispatch review");assert(E.eventList(state,plans[2]).length===2,"assignment grouping");return 9;
}
test(globalThis.WeeklyPlanning);
