import test from "node:test";
import assert from "node:assert/strict";
import {effectivePackageGroup,normalizePackageRequest,normalizePackageMaster,packageProjection} from "../public/drinks-package-master.mjs";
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

test("table juices and explicit unlimited rules do not inherit the additional juice cap",()=>{
 const table={...group,id:"table-juice",name:"Table juice"};
 const recipe={...group,id:"cocktail-juice",kind:"recipe"};
 const unlimited={...group,unrestricted:true};
 assert.equal(effectivePackageGroup(table).limit,null);
 assert.equal(effectivePackageGroup({...table,limit:1}).limit,1);
 assert.equal(effectivePackageGroup(recipe).limit,null);
 assert.equal(effectivePackageGroup(unlimited).limit,null);
 const p={...packages[0],price:0,duration:0,minGuests:0,included:[],notes:"",mealAddOn:0,tableWineAddOn:0,groups:[group,table].map(g=>({...g,formula:{method:"existing-po"}}))};
 const normalized=normalizePackageMaster([p]);
 const combined={alcohol:null,soft:[{session:"Lunch",packageId:p.id,selected:{juice:["Orange","Apple"],"table-juice":["Orange","Apple","Mango"]}}],special:[]};
 assert.doesNotThrow(()=>normalizePackageRequest(combined,normalized,["Lunch"]));
 combined.soft[0].selected.juice.push("Mango");
 assert.throws(()=>normalizePackageRequest(combined,normalized,["Lunch"]),/INVALID_SELECTION_LIMIT_OR_OPTION/);
 const configured=normalizePackageMaster([{...p,groups:[{...p.groups[0],unrestricted:true}]}]);
 assert.equal(packageProjection(configured)[0].groups[0].unrestricted,true);
 assert.equal(effectivePackageGroup(packageProjection(configured)[0].groups[0]).limit,null);
 assert.doesNotThrow(()=>normalizePackageRequest(request(["Orange","Apple","Mango"]),configured,["Lunch"]));
 assert.throws(()=>normalizePackageMaster([{...p,groups:[{...p.groups[0],unrestricted:true,limit:2}]}]),/UNRESTRICTED_GROUP_HAS_LIMIT/);
});
