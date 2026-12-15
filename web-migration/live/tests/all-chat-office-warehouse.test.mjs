import test from "node:test";
import assert from "node:assert/strict";
import {officeWarehouseDemand,officeDispatchRows} from "../office-warehouse-demand.mjs";
const event={id:"event-1",hall:"Hall A",sessions:[{name:"Dinner",hall:"Hall A"}]};
const catalogue=[{id:"po-1",zone:"BLUE",name:"Water",unit:"case",pack:12},{id:"YPR-2",zone:"YELLOW",name:"Serving spoon",unit:"Each",pack:1}];
const water={zone:"BLUE",itemId:"po-1",name:"Water",unit:"case",qty:2,session:"Dinner",hall:"Hall A"};
const spoon={zone:"YELLOW",itemId:"YPR-2",name:"Serving spoon",unit:"Each",qty:3,session:"",hall:"Hall A"};
test("Office demand uses separate stable identities and replaces rather than accumulates edited quantities",()=>{
 const first=officeWarehouseDemand([water,spoon],event,catalogue),next=officeWarehouseDemand([{...water,qty:5},spoon],event,catalogue);
 const rows=x=>officeDispatchRows(new Map([[event.id,x]]),"BLUE");
 assert.equal(rows(first).length,1);
 assert.equal(rows(first)[0].id,rows(next)[0].id);
 assert.equal(rows(next)[0].events[event.id].qty,5);
 assert.equal(rows(next)[0].pack,12);
 assert.equal(rows(next)[0].officeRequirement,true);
 assert.equal(officeDispatchRows(new Map([[event.id,next]]),"YELLOW")[0].events[event.id].qty,3);
 assert.deepEqual(rows(officeWarehouseDemand([],event,catalogue)),[]);
});
test("Unmapped, duplicate, invalid-unit or stale hall requirements never become automatic packing quantities",()=>{
 for(const bad of [{...water,itemId:"missing"},{...water,unit:"bottle"},{...water,hall:"Other hall"},{...water,qty:0},{...water,session:"Lunch"}]){
  const result=officeWarehouseDemand([bad],event,catalogue);assert.equal(result.allocations.length,0);assert.equal(result.warnings.length,1);
 }
 const result=officeWarehouseDemand([water,water],event,catalogue);
 assert.equal(result.allocations.length,1);assert.equal(result.warnings.length,1);
});
