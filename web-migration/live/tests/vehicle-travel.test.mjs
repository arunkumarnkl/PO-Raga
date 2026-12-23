import test from "node:test";
import assert from "node:assert/strict";
import {estimate,travelRows,travelRates} from "../public/vehicle-travel.mjs";
const p={rate:60,free:0,minimum:0},r={id:"agency:a",mode:"return",trip:"All day",miles:300,vehicles:2,trips:1,agreed:null,...p};
const rates=travelRates({"agency:a":p,"staff:a":{...p,rate:45}},[{id:"a"}],[{id:"a"}]);
test("shared vehicles count once across shifts, each additional journey counts independently",()=>{
 assert.equal(estimate(r),7200);
 assert.equal(estimate({...r,mode:"one"}),3600);
 assert.equal(estimate({...r,trips:2}),14400);
 assert.equal(estimate({...r,free:100}),6000);
 assert.equal(estimate({...r,free:600,minimum:1000}),0);
 assert.equal(estimate({...r,miles:20,minimum:1000}),2000);
 assert.equal(estimate({...r,rate:45,vehicles:1}),2700);
});
test("agency and staff defaults stay distinct and prior travel agreements retain the saved rate",()=>{
 assert.deepEqual(travelRows([r],rates),[r]);
 assert.throws(()=>travelRows([{...r,id:"staff:a"}],rates));
 assert.deepEqual(travelRows([r],{"agency:a":{...p,rate:40}},[r]),[r]);
 assert.throws(()=>travelRows([{...r,rate:95}],rates));
 assert.deepEqual(travelRows([r],{},[r]),[r]);
 assert.throws(()=>travelRates({"agency:b":p},[],[]));
 assert.throws(()=>travelRows([r,{...r,trip:" ALL DAY "}],rates));
 for(const field of ["rate","free","minimum","trips","miles","vehicles","agreed"])assert.throws(()=>travelRows([{...r,[field]:-1}],rates,[]));
});