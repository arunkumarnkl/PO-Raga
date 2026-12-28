import test from "node:test";import assert from "node:assert/strict";import {DatabaseSync} from "node:sqlite";import {readFileSync} from "node:fs";import {supplierMatchingDraftRoute,cleanMatchingDraft} from "../supplier-matching-draft.mjs";import {exactMatchSuggestions} from "../public/supplier-catalogue-import.mjs";
test("Matching draft persists per user, guards revisions and does not touch masters",async()=>{
 const sql=new DatabaseSync(":memory:");try{sql.exec(readFileSync(new URL("../migrations/20261204_supplier_matching_drafts.sql",import.meta.url),"utf8"));
 const db={prepare(q){const s=sql.prepare(q);return {bind(...a){return {first:async()=>s.get(...a),run:async()=>({meta:{changes:Number(s.run(...a).changes)}})};}};}};
 const call=(actor,input)=>supplierMatchingDraftRoute(new Request("https://test.invalid/draft",input?{method:"POST",body:JSON.stringify(input)}:{}),db,actor);
 assert.equal((await call("a",{expectedRevision:0,rows:[["SKU"],["123"]]})).status,200);
 assert.deepEqual((await (await call("a")).json()).rows,[["SKU"],["123"]]);
 assert.deepEqual((await (await call("b")).json()).rows,[]);
 assert.equal((await call("a",{expectedRevision:0,rows:[]})).status,409);
 assert.equal((await call("a",{expectedRevision:1,rows:[]})).status,200);
 assert.throws(()=>cleanMatchingDraft({expectedRevision:0,rows:[[{}]]}));
 assert.deepEqual(exactMatchSuggestions(" Dinner  Plate ",[{sku:"1",name:"dinner plate"},{sku:"2",name:"side plate"}]),["1"]);
 }finally{sql.close();}
});
