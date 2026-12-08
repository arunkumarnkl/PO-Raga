import test from "node:test";
import assert from "node:assert/strict";
import {dispatchQuantitySnapshot,dispatchQuantityChanges} from "../dispatch-quantity-history.mjs";
const row=(id,qty,unit="each",source="PO")=>({id,name:id,unit,source,events:{e:{qty},other:{qty:99}}});
test("snapshot includes only selected event and preserves source identity",()=>{
 const a=dispatchQuantitySnapshot([row("glass",3),row("glass",4,"each","Kitchen"),row("missing",null)],"e");
 assert.equal(a.length,2);assert.deepEqual(a.map(r=>r.qty).sort(),[3,4]);assert.notEqual(a[0].key,a[1].key);
});
test("unknown historical baseline cannot be treated as zero",()=>{
 assert.equal(dispatchQuantityChanges(undefined,dispatchQuantitySnapshot([row("glass",3)],"e")),null);
});
test("added, removed and changed quantities are reported separately",()=>{
 const before=dispatchQuantitySnapshot([row("A",4),row("B",5),row("C",3)],"e");
 const current=dispatchQuantitySnapshot([row("A",6),row("C",3),row("D",2)],"e");
 assert.deepEqual(dispatchQuantityChanges(before,current).map(x=>[x.name,x.printed,x.current,x.change]),[["A",4,6,2],["B",5,0,-5],["D",0,2,2]]);
 assert.deepEqual(dispatchQuantityChanges(current,current),[]);
});
test("changed units do not imply a numerical difference",()=>{
 const before=dispatchQuantitySnapshot([row("glass",3,"case")],"e"),current=dispatchQuantitySnapshot([row("glass",3,"each")],"e");
 assert.equal(dispatchQuantityChanges(before,current)[0].change,null);
});
