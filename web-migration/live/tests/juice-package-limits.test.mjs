import test from "node:test";
import assert from "node:assert/strict";
import {effectivePackageGroup,normalizePackageRequest,packageProjection} from "../public/drinks-package-master.mjs";
const choices=["Orange","Apple","Pineapple","Mango"].map(label=>({label,ref:""}));
const group={id:"juice",name:"Fruit juices",kind:"product",fixed:false,limit:null,choices};
const packages=[{id:"soft-test",name:"Soft test",type:"soft",enabled:true,groups:[group]}];
const request=values=>({alcohol:null,soft:[{session:"Lunch",packageId:"soft-test",selected:{juice:values}}],special:[]});
test("unbounded juice choices use an optional maximum of two",()=>{
 assert.equal(effectivePackageGroup(group).limit,2);
 assert.equal(effectivePackageGroup(group).optional,true);
 assert.equal(effectivePackageGroup({...group,limit:1}).limit,1);
 assert.equal(effectivePackageGroup({...group,limit:3}).limit,3);
 assert.equal(effectivePackageGroup({...group,fixed:true}).limit,null);
 assert.equal(effectivePackageGroup({...group,id:"mixers",mixerGroup:true}).limit,null);
 assert.equal(packageProjection(packages)[0].groups[0].limit,2);
});
test("server rejects a third juice for an unbounded group",()=>{
 assert.doesNotThrow(()=>normalizePackageRequest(request(["Orange","Apple"]),packages,["Lunch"]));
 assert.throws(()=>normalizePackageRequest(request(["Orange","Apple","Mango"]),packages,["Lunch"]),/INVALID_SELECTION_LIMIT_OR_OPTION/);
 const one=[{...packages[0],groups:[{...group,limit:1}]}];
 assert.throws(()=>normalizePackageRequest(request(["Orange","Apple"]),one,["Lunch"]),/INVALID_SELECTION_LIMIT_OR_OPTION/);
 const three=[{...packages[0],groups:[{...group,limit:3}]}];
 assert.doesNotThrow(()=>normalizePackageRequest(request(["Orange","Apple","Mango"]),three,["Lunch"]));
});
