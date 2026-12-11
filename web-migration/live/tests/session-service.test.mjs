import test from "node:test";
import assert from "node:assert/strict";
import {normalizeSessionService,requiresCourseSelection,defaultCourseSelection,sessionServiceIssues,validServiceCatalogue} from "../public/session-service.mjs";
const catalogue=[{id:"Buffet",label:"Buffet · Single"},{id:"Plated Service",label:"Plated"},{id:"Buffet Multi",label:"Buffet · Course-wise"}];
test("Meal service choices and course selections survive normalisation without changing older records",()=>{
 assert.deepEqual(normalizeSessionService({}),{});
 const prior={style:"Plated Service",courseSelection:defaultCourseSelection("Plated Service")};
 assert.deepEqual(normalizeSessionService({},prior),prior);
 assert.deepEqual(normalizeSessionService({style:"Buffet",courseSelection:[]},prior),{style:"Buffet",courseSelection:[]});
 assert.equal(normalizeSessionService({courseSelection:[{course:"Unknown",style:"Buffet"}]}),null);
 assert.equal(normalizeSessionService({courseSelection:[prior.courseSelection[0],prior.courseSelection[0]]}),null);
});
test("Incomplete draft service selections are warned without guessing values",()=>{
 assert.ok(validServiceCatalogue(catalogue));
 assert.equal(validServiceCatalogue([...catalogue,catalogue[0]]),false);
 assert.ok(requiresCourseSelection("Plated Service"));
 assert.equal(requiresCourseSelection("Buffet"),false);
 assert.deepEqual(defaultCourseSelection("Buffet Multi").map(x=>x.style),["Buffet","Buffet","Buffet"]);
 const base={name:"Dinner",pax:100,hall:"Main"};
 assert.equal(sessionServiceIssues([base],catalogue).length,1);
 assert.equal(sessionServiceIssues([{...base,style:"Plated Service"}],catalogue).length,1);
 assert.deepEqual(sessionServiceIssues([{...base,style:"Plated Service",courseSelection:defaultCourseSelection("Plated Service")}],catalogue),[]);
});
