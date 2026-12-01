import * as api from "../supplier-mail-revisions.mjs";
function test(api){
 const assert=(v,m)=>{if(!v)throw Error(m)};
 const current={reference:"PO-1",lines:["Plates · 100 Each","Jugs · 5 Each"],logistics:{date:"2026-12-05"}},prior={snapshot:current,dispatchKey:"old"};
 assert(api.supplierRevision(current,null).type==="New","new");
 assert(api.supplierRevision(current,prior)===null,"unchanged");
 const revised=api.supplierRevision({...current,lines:["Plates · 80 Each"]},prior);
 assert(revised.type==="Revised"&&revised.removed.length===2,"removed or replaced lines");
 assert(revised.next.lines.length===1,"new snapshot");
 assert(api.supplierRevision(null,prior).type==="Cancellation","cancel");
 assert(api.supplierRevision(null,{snapshot:null})===null,"no repeat cancel");
 assert(api.supplierRevision(current,{snapshot:null}).type==="Reinstated","reinstated");
 assert(api.supplierRevision({...current,logistics:{date:"2026-12-06"}},prior).type==="Revised","logistics change");
 assert(api.supplierRevision(null,null)===null,"no inferred submission");
 return 9;
}
test(api);
