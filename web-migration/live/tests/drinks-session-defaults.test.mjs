import test from "node:test";
import assert from "node:assert/strict";
import {normalizePackageMaster,packageProjection,packageDisplayName,choiceDefaultForSession,normalizePackageRequest} from "../public/drinks-package-master.mjs";

const choice=(label,ref,extra={})=>({label,ref,...extra});
const pkg={id:"soft-config-test",name:"Example soft",type:"soft",format:"Canned",enabled:true,price:5,duration:0,minGuests:0,included:[],notes:"",mealAddOn:0,tableWineAddOn:0,groups:[{id:"example",name:"Example category",kind:"product",fixed:false,limit:1,optional:true,formula:{method:"existing-po"},choices:[
 choice("Product A","product:example-a",{defaultSelected:true,defaultSessions:["Breakfast"]}),
 choice("Product B","product:example-b",{defaultSessions:["Lunch","Dinner"]})
]}]};
test("format labels and session defaults survive master persistence and client projection without exposing product refs",()=>{
 const [saved]=normalizePackageMaster([pkg]);
 assert.equal(saved.format,"Canned");
 assert.equal(packageDisplayName(saved),"Example soft · Canned");
 assert.equal(packageDisplayName({...saved,name:"Example soft Canned"}),"Example soft Canned");
 const [projected]=packageProjection([saved]);
 assert.equal(projected.format,"Canned");
 const [a,b]=projected.groups[0].choices;
 assert.equal(choiceDefaultForSession(a,"Breakfast"),true);
 assert.equal(choiceDefaultForSession(a,"Lunch"),false);
 assert.equal(choiceDefaultForSession(b,"Lunch"),true);
 assert.equal(choiceDefaultForSession(b,"Dinner"),true);
 assert.equal(Object.hasOwn(a,"ref"),false);
 assert.equal(choiceDefaultForSession({defaultSelected:true},"Lunch"),true);
 assert.equal(choiceDefaultForSession({defaultSelected:true,defaultSessions:[]},"Dinner"),false);
});
test("session defaults cannot exceed the category cap; invalid format is rejected",()=>{
 const bad=structuredClone(pkg);bad.groups[0].choices[1].defaultSessions.push("Breakfast");
 assert.throws(()=>normalizePackageMaster([bad]),/SESSION_DEFAULT_SELECTION_EXCEEDS_LIMIT/);
 assert.throws(()=>normalizePackageMaster([{...pkg,format:"Unknown"}]),/INVALID_SOFT_DRINK_FORMAT/);
 assert.throws(()=>normalizePackageMaster([{...pkg,type:"alcohol"}]),/INVALID_SOFT_DRINK_FORMAT/);
 const duplicate=structuredClone(pkg);duplicate.groups[0].choices[0].defaultSessions=["Breakfast","Breakfast"];
 assert.throws(()=>normalizePackageMaster([duplicate]),/DUPLICATE_PACKAGE_ENTRY/);
});
test("event selection still validates against assigned package and allows explicit override",()=>{
 const packages=normalizePackageMaster([pkg]);
 const req={alcohol:null,soft:[{session:"Breakfast",packageId:pkg.id,selected:{example:["Product B"]}}],special:[]};
 assert.deepEqual(normalizePackageRequest(req,packages,["Breakfast"]).soft[0].selected.example,["Product B"]);
 req.soft[0].selected.example.push("Product A");
 assert.throws(()=>normalizePackageRequest(req,packages,["Breakfast"]),/INVALID_SELECTION_LIMIT_OR_OPTION/);
});
