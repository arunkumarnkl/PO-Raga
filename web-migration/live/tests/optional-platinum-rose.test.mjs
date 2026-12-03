
import test from "node:test";
import assert from "node:assert/strict";
import {
 DEFAULT_PACKAGES,normalizePackageMaster,
 packageProjection,buildApprovedPackagePlan
} from "../public/drinks-package-master.mjs";

function fixture(){
 const p=structuredClone(DEFAULT_PACKAGES.find(p=>p.id==="platinum"));
 p.groups=p.groups.filter(g=>g.id==="wine-rose");
 p.groups[0].optional=true;
 return normalizePackageMaster([p]);
}

const selection=labels=>({
 alcohol:{packageId:"platinum",selected:{"wine-rose":labels}},
 soft:[],special:[]
});

const sessions=[{name:"Dinner",pax:200}];
const options={products:[],recipes:[],requests:[]};

test("Platinum permits no optional rose selection",()=>{
 const result=buildApprovedPackagePlan(
  selection([]),fixture(),sessions,options
 );
 assert.deepEqual(result.missing,[]);
});

test("Unmapped selected rose blocks approval",()=>{
 const packages=fixture();
 const label=packages[0].groups[0].choices[0].label;
 const result=buildApprovedPackagePlan(
  selection([label]),packages,sessions,options
 );
 assert.equal(result.missing.length,1);
});

test("Optional rose retains maximum one and client projection",()=>{
 const packages=fixture();
 const g=packages[0].groups[0];

 g.choices.push({label:"Second rose",ref:""});

 assert.equal(
  packageProjection(packages,true)[0].groups[0].optional,true
 );

 assert.throws(()=>buildApprovedPackagePlan(
  selection(g.choices.map(c=>c.label)),
  packages,sessions,options
 ),/INVALID_SELECTION_LIMIT_OR_OPTION/);
});
