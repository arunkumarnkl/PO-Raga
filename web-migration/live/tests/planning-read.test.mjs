import test from "node:test";
import assert from "node:assert/strict";
import {planningReads} from "../public/planning-read.mjs";
test("overlapping planning reads share gateway recovery and keep distinct bodies",async()=>{
 const get=planningReads(()=>1,async()=>{});let n=0;
 const load=()=>get("/api/planning",async()=>++n<3?new Response("",{status:503}):Response.json({n}));
 const results=await Promise.all([load(),load(),load()].map(async r=>(await r).json()));
 assert.deepEqual(results,[{n:3},{n:3},{n:3}]);assert.equal(n,3);
 const a=load();get();const b=load();await Promise.all([a,b]);assert.equal(n,5);
});
test("planning respects long cooldowns, account changes and safe diagnostics",async()=>{
 let user=1,n=0;
 const get=planningReads(()=>user,async()=>{user++});
 const unavailable=async()=>{n++;return new Response("private",{status:503,headers:{"Retry-After":"60","cf-ray":"abc-LHR"}});};
 await assert.rejects(get("/api/planning",unavailable),e=>/503.*abc-LHR/.test(e.message)&&!e.message.includes("private"));assert.equal(n,1);
 await assert.rejects(get("/api/auth/me",async()=>new Response(null,{status:503})),{name:"AbortError"});
});