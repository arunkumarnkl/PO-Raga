import * as api from "../staffing-mail-revisions.mjs";
function test(api){
 const assert=(x,m)=>{if(!x)throw Error(m)};let n=0;const check=(x,m)=>{assert(x,m);n++};
 const row={role:"Floor staff",count:6,start:"07:00",end:"14:00",line:"Floor staff 6"},section={title:"Event A",details:["Planner: X"],rows:[row]},prior={section,dispatchKey:"old",to:"agency@example.com"};
 check(api.staffingRevision(section,null).type==="New","initial");
 check(api.staffingRevision(section,prior)===null,"unchanged");
 const revised=api.staffingRevision({...section,rows:[{...row,count:4}]},prior);
 check(revised.type==="Revised"&&revised.section.rows[1].count===2&&revised.section.rows[1].role.startsWith("CANCEL"),"reduced");
 check(revised.next.rows.length===1,"no cancellation rows in next snapshot");
 const moved=api.staffingRevision({...section,rows:[{...row,start:"08:00"}]},prior);
 check(moved.section.rows[1].count===6&&moved.section.rows[1].start==="07:00","revised timing cancels previous");
 const cancel=api.staffingRevision(null,prior);check(cancel.type==="Cancellation"&&cancel.next===null&&cancel.section.rows[0].count===6,"cancel");
 check(api.staffingRevision(null,{...prior,section:null})===null,"repeat cancellation suppressed");
 check(api.staffingRevision(section,{...prior,section:null}).type==="Reinstated","reinstate");
 check(api.staffingRevision(null,null)===null,"no inferred previous order");
 check(api.staffingRevision({...section,rows:[{...row,count:3},{...row,count:3}]},prior).section.rows.every(r=>!r.role.startsWith("CANCEL")),"split same timing");
 return n;
}
test(api);
