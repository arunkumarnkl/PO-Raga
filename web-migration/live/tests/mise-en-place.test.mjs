import test from "node:test";
import assert from "node:assert/strict";
import {miseCell,miseBasis} from "../mise-en-place.mjs";
test("blank and explicit zero are distinct, existing session quantities sum without mutation",()=>{
 assert.equal(miseCell([]).quantity,null);
 assert.equal(miseCell([{quantity:null}]).quantity,null);
 assert.equal(miseCell([{quantity:0}]).quantity,0);
 assert.equal(miseCell([{quantity:4},{quantity:6}]).quantity,10);
 assert.equal(miseCell([{quantity:4}],{prepareQty:2}).quantity,2);
});
test("completion basis changes with existing quantity revisions and event details",()=>{
 const e={id:"e",date:"2026-12-10",venueId:"v",sessions:[]},items=[{id:"a",zone:"GREEN",name:"Rice",unit:"Kg"}],q=[{zone:"GREEN",itemId:"a",session:"Dinner",quantity:3,revision:1}];
 const first=miseBasis(e,items,q,[],1);
 assert.notEqual(first,miseBasis(e,items,[{...q[0],revision:2}],[],1));
 assert.notEqual(first,miseBasis({...e,venueId:"v2"},items,q,[],1));
 assert.notEqual(first,miseBasis(e,items,q,[],2));
});
