import * as api from "../yellow-ops.mjs";
function test(api){
 const assert=(v,m)=>{if(!v)throw Error(m)};let n=0;const check=(v,m)=>{assert(v,m);n++};
 const e={id:"evt",date:"2026-12-05",venue:"Venue",halls:["Main","Reception"],yellowFinanceWarnings:[]};
 const manual={id:"YPR-1",name:"Trays",source:"Kitchen",category:"Service",unit:"Each",events:{evt:{qty:5,sessions:[{name:"Lunch",quantity:2},{name:"Dinner",quantity:3}]}}};
 const linked={id:"finance-extra-a",name:"Extra set",source:"Finance extra",category:"Service",unit:"Set",events:{evt:{qty:4,halls:[{hall:"Main",qty:4}]}}};
 const hand={status:"Ready for Operations",version:1},raw=[{itemId:"YPR-1",session:"Lunch",quantity:2,revision:1}];
 const basis=(event=e,rows=[manual,linked],h=hand,s=raw)=>JSON.stringify(api.yellowPackingBasis(event,rows,h,s));
 check(basis()===basis(e,[linked,manual]),"row ordering");
 check(basis()===basis(e,[manual,linked,{id:"blank",source:"Kitchen",events:{}}]),"blank catalogue row ignored");
 check(basis()!==basis(e,[manual,{...linked,events:{evt:{qty:6,halls:[{hall:"Main",qty:6}]}}}]),"finance quantity");
 check(basis()!==basis(e,[manual]),"cancellation");
 check(basis()!==basis({...e,yellowFinanceWarnings:[{name:"Extra",status:"Needs review"}]}),"finance warning");
 check(basis()!==basis(e,[manual,linked],{...hand,version:2}),"handover revision");
 check(basis()!==basis(e,[manual,linked],hand,[{...raw[0],revision:2}]),"manual revision");
 check(basis()!==basis({...e,date:"2026-12-06"}),"event date");
 check(api.yellowReceiptStatus("a",null)==="To prepare","initial");
 check(api.yellowReceiptStatus("a",{fingerprint:"a"})==="Prepared","prepared");
 check(api.yellowReceiptStatus("a",{fingerprint:"a",printed_at:1,last_printed_fingerprint:"a"})==="Printed","printed");
 check(api.yellowReceiptStatus("b",{fingerprint:"a",printed_at:1,last_printed_fingerprint:"a"})==="Needs reprint","reprint");
 check(api.yellowReceiptStatus("b",{fingerprint:"a"})==="Needs review","review");
 check(api.yellowReceiptStatus("a",{fingerprint:"a",printed_at:1},true)==="Needs reprint","blocked");
 check(api.yellowReceiptStatus("c",{fingerprint:"b",last_printed_fingerprint:"a"})==="Needs reprint","historical print retained");
 return n;
}
test(api);
