import test from "node:test";
import assert from "node:assert/strict";
import {categoryLocationColumns} from "../public/products-ui.mjs";
test("Category supplier columns use stored planning types, not vendor names",()=>{
 const cols=[{key:"warehouse",name:"Raga-Unit"},{key:"vendor:1",name:"Supplier A",planningTypes:["DRINKS"]},{key:"vendor:2",name:"Supplier B",planningTypes:["CCLG"]},{key:"vendor:3",name:"Supplier C",planningTypes:["LINEN"]},{key:"vendor:4",name:"Supplier D",planningTypes:["ICE"]},{key:"vendor:5",name:"Supplier E",planningTypes:["FURNITURE"]},{key:"vendor:6",name:"Supplier F",planningTypes:["DRINKS","CCLG"]}];
 for(const [category,expected] of [["Water",["vendor:1","vendor:6"]],["Wine",["vendor:1","vendor:6"]],["Glassware",["vendor:2","vendor:6"]],["Linen",["vendor:3"]],["Ice",["vendor:4"]],["Furniture",["vendor:5"]]]){
  assert.deepEqual(categoryLocationColumns(cols,category,[{category,item:"Sample"}]).map(c=>c.key),["warehouse",...expected]);
 }
 assert.deepEqual(categoryLocationColumns(cols,"",[]),cols);
 assert.deepEqual(categoryLocationColumns(cols,"Unclassified",[{category:"Unclassified"}]),cols);
});
