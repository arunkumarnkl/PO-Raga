import test from "node:test";
import assert from "node:assert/strict";
import {amendmentProcurementDiff,mixerPOReviewDigest} from "../drinks-amendment-po-preview.mjs";
const row=(id,ingredient,source,quantity,unit="Case")=>({id,ingredient,source,quantity,unit});
test("Mixer replacement shows removed supplier SKU and new supplier and warehouse demand without duplicating existing rows",()=>{
 const before={order:[row("1","Regular mixer","Supplier A",8),row("2","Water","Unit",3)]};
 const after={order:[row("3","Premium mixer","Supplier B",4),row("3","Premium mixer","Supplier B",2),row("2","Water","Unit",3),row("3","Premium mixer","Unit",1)]};
 const original=JSON.stringify(before),proposed=JSON.stringify(after),diff=amendmentProcurementDiff(before,after);
 assert.deepEqual(diff.map(x=>[x.product,x.source,x.previous,x.proposed]),[["1","Supplier A",8,0],["3","Supplier B",0,6],["3","Unit",0,1]]);
 assert.equal(JSON.stringify(before),original);assert.equal(JSON.stringify(after),proposed);
});
test("Procurement comparison distinguishes purchase units and supplier offers and fails closed on invalid demand",()=>{
 const a=row("1","Mixer","Supplier A",2),b={...a,unit:"Bottle"};
 assert.equal(amendmentProcurementDiff({order:[a]},{order:[b]}).length,2);
 assert.deepEqual(amendmentProcurementDiff({order:[a]},{order:[{...a}]}),[]);
 assert.throws(()=>amendmentProcurementDiff({order:[a]},{order:[{...a,quantity:-1}]}),/MIXER_AMENDMENT_PO_REVIEW_REQUIRED/);
 assert.throws(()=>amendmentProcurementDiff({}, {order:[]}),/MIXER_AMENDMENT_PO_REVIEW_REQUIRED/);
});

test("PO review digest binds the exact saved order, quote and proposed calculation",async()=>{
 const basis={requestId:"r",eventId:"evt",record:{id:"po",revision:4,plan_json:"{}",snapshot_json:"{}"},quotePayload:"{}",proposedPlan:"{}",proposedSnapshot:'{"order":[]}',changesJSON:"[]"};
 const hash=await mixerPOReviewDigest(basis);
 assert.match(hash,/^[a-f0-9]{64}$/);
 assert.equal(await mixerPOReviewDigest(structuredClone(basis)),hash);
 for(const changed of [{requestId:"other"},{eventId:"other"},{record:{...basis.record,revision:5}},{record:{...basis.record,snapshot_json:'{"order":[]}' }},{quotePayload:'{"next":{}}'},{proposedPlan:'{"changed":true}'},{proposedSnapshot:'{"order":[1]}'},{changesJSON:'[1]'}])assert.notEqual(await mixerPOReviewDigest({...basis,...changed}),hash);
});
