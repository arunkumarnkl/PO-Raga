import test from "node:test";
import assert from "node:assert/strict";
import {softCardSections} from "../public/drinks-package-ui.mjs";
const water={name:"Water",value:"Still water"},juice={name:"Juice",value:"Apple (default; confirm in PO)"};
const Dinner={false:[water,juice],true:[water,juice,{name:"Mixers",value:"Tonic"}]};
for(const id of ["standard-soft","table-only"])test(id+" groups only identical lists and retains default juice guidance",()=>{
 const pkg={id,type:"soft"},options={softPackageInclusions:{[id]:{Breakfast:{false:[water]},Lunch:Dinner,Dinner}}};
 assert.deepEqual(softCardSections(pkg,options),[{meals:["Breakfast"],items:[water]},{meals:["Lunch","Dinner"],items:[water,juice]}]);
 assert.equal(softCardSections({...pkg,mixersDefault:true},options).at(-1).items.at(-1).value,"Tonic");
});
test("No invented inclusions or changes to alcohol cards",()=>{
 assert.deepEqual(softCardSections({type:"alcohol",id:"standard-soft"}),[]);
 assert.deepEqual(softCardSections({type:"soft",id:"table-only"})[0].items,[]);
});
