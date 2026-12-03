import * as api from "../finance-warehouse-review.mjs";
function test(api){
 const assert=(v,m)=>{if(!v)throw Error(m)};
 let n=0;const check=(v,m)=>{assert(v,m);n++};
 for(const zone of ["PURPLE","GREEN"]){
 const d={extraId:"extra-"+zone,target:"Warehouse",key:"custom:Warehouse:"+zone,name:"Combined set",quantity:4,status:"Confirmed",revision:2};
 const s={extraId:d.extraId,sourceRevision:2,reviewRevision:1,name:d.name,quantity:4,unit:"Set",hall:"Main"};
 const base=["event",zone,[],[]],empty={allocations:[],warnings:[]};
 const good=api.reviewedDispatchExtras([d],[s],zone,["Main"]);
 check(good.allocations[0].quantity===4&&!good.warnings.length,"reviewed quantity");
 check(api.financePackingBasis(base,empty)===base,"legacy fingerprint unchanged");
 check(JSON.stringify(api.financePackingBasis(base,good))!==JSON.stringify(base),"new extra invalidates receipt");
 const changed=api.reviewedDispatchExtras([{...d,revision:3,quantity:6}],[s],zone,["Main"]);
 check(changed.allocations[0].quantity===4&&changed.warnings.length===1,"preserve stale quantity");
 check(JSON.stringify(api.financePackingBasis(base,changed))!==JSON.stringify(api.financePackingBasis(base,good)),"source change invalidates receipt");
 check(api.reviewedDispatchExtras([],[s],zone,["Main"]).warnings.length===1,"cancellation alert");
 check(api.reviewedDispatchExtras([d],[] ,zone,["Main"]).warnings.length===1,"unreviewed blocked");
 check(api.reviewedDispatchExtras([{...d,status:"Provisional"}],[],zone,["Main"]).allocations.length===0,"no provisional packing");
 check(api.reviewedDispatchExtras([d],[s],zone,["Other"]).warnings.length===1,"hall changed");
 }
 return n;
}
test(api);
