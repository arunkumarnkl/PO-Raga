import test from "node:test";
import assert from "node:assert/strict";
import {floorSessionBasis,generateSessionTables,validateSeating} from "../public/event-seating.mjs";
import "../public/planning-engine.mjs";
const E=globalThis.WeeklyPlanning;
const event={venueId:"v",hall:"H",sessions:[{name:"Lunch",pax:43,hall:"H"},{name:"Dinner",pax:30,hall:"H"}]};
test("Cabaret and theatre preserve exact capacity; theatre contributes seats but no dining tables",()=>{
 let n=0,id=()=>`r-${++n}`;
 let seating=generateSessionTables([],event.sessions,"Lunch","H",10,"theatre",id);
 seating=generateSessionTables(seating,event.sessions,"Dinner","H",8,"cabaret",id);
 assert.ok(validateSeating(seating,event.sessions));
 const data={seating,menus:[{session:"Lunch",servingType:"Buffet"},{session:"Dinner",servingType:"Plated"}]};
 const [l,d]=floorSessionBasis(event,data);
 assert.equal(l.chairs,43);assert.equal(l.tables,0);assert.ok(l.complete);
 assert.equal(d.chairs,30);assert.equal(d.tables,4);assert.equal(d.style,"Table service");assert.ok(d.complete);
 const changed=floorSessionBasis(event,{...data,eventInfo:{sessions:[{name:"Lunch",pax:44,hall:"H"}]}});
 assert.ok(changed.every(x=>!x.synced&&!x.complete));
});
test("Incomplete work cannot show a print/email completion code",()=>{
 assert.equal(E.completionCode(false,true),"N");assert.equal(E.completionCode(true,false),"Y");
 assert.equal(E.completionCode(true,true),"PE");assert.equal(E.completionCode(false,false,false),"—");
 assert.equal(E.orderCompletion({po:{status:"Needs review"}},"Drinks"),"N");
 assert.equal(E.orderCompletion({po:{status:"Ready"}},"Drinks"),"Y");
});
