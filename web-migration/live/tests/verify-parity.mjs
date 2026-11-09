// Compare exactly against the Python purchasing engine using private GitHub masters.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {calculateOrder} from "../po-engine.mjs";
const root=path.resolve("..","database");
const datasets=["ingredients","recipe","po_rules","po_settings","po_alcohol_matrix","po_supplier_prices"];
const data=Object.fromEntries(datasets.map(name=>[name,JSON.parse(fs.readFileSync(path.join(root,name+".json"),"utf8")).rows]));
const cases=JSON.parse(fs.readFileSync(process.argv[2]||"/tmp/po_reference_cases.json","utf8"));
let verified=0;
for(const scenario of cases){
 const actual=calculateOrder(data,scenario.input);
 const normalize=rows=>Object.fromEntries(rows.map(r=>[r.id,r]));
 const expected=normalize(scenario.expected),got=normalize(actual.order);
 assert.deepEqual(Object.keys(got).sort(),Object.keys(expected).sort(),scenario.case+" ingredient IDs");
 for(const [id,ref] of Object.entries(expected)){
  const row=got[id];
  for(const key of ["quantity","computed","unit","source"])assert.equal(row[key],ref[key],scenario.case+" "+id+" "+key);
  for(const key of ["net","rawDemand"])assert.ok(Math.abs(row[key]-ref[key])<=0.011,scenario.case+" "+id+" "+key+" expected "+ref[key]+" got "+row[key]);
 }
 const excludedA=[...actual.excludedAlcohol].sort(),excludedB=[...scenario.excluded].sort();
 assert.deepEqual(excludedA,excludedB,scenario.case+" excluded cocktail alcohol");
 verified++;console.log("Python parity PASS:",scenario.case,"("+(Object.keys(got).length)+" products)");
}
console.log("Verified",verified,"real-master scenarios against the legacy Python purchasing engine");
