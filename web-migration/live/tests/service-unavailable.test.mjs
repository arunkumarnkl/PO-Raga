import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const source=readFileSync(new URL("../public/app.mjs",import.meta.url),"utf8");
const code=source.slice(source.indexOf("async function call(path"),source.indexOf("// Cross-workspace preparation alerts"));
function fixture(first,delay=fn=>fn()){
 let calls=0;
 const call=new Function("fetch","setTimeout","signedIn","errorText",code+";return call")(
 ()=>++calls===1?first:Response.json({ok:true}),delay,{}, {D1_NOT_CONFIGURED:"Database unavailable"});
 return {call,count:()=>calls};
}
const proxy=(after="1")=>new Response("<html>private</html>",{status:503,headers:{"cf-ray":"abc-LHR","Retry-After":after}});
test("A read honours a short Retry-After and recovers once",async()=>{
 const f=fixture(proxy(),(fn,ms)=>{assert.equal(ms,1000);fn()});
 assert.deepEqual(await f.call("/api/test"),{ok:true});assert.equal(f.count(),2);
});
test("Long cooldown preserves safe reference without exposing proxy content",async()=>{
 const f=fixture(proxy("60"));
 await assert.rejects(f.call("/api/test"),e=>/HTTP 503 · Ref abc-LHR/.test(e.message)&&!e.message.includes("private"));
 assert.equal(f.count(),1);
});
test("Uncertain writes never replay and include recovery guidance",async()=>{
 for(const method of ["POST","PATCH","PUT","DELETE"]){
 const f=fixture(proxy());
 await assert.rejects(f.call("/api/test",method),/Action unconfirmed/);assert.equal(f.count(),1);
 }
});
test("Keep database diagnostics on JSON errors",async()=>{
 const f=fixture(Response.json({error:"D1_NOT_CONFIGURED"},{status:503}));
 await assert.rejects(f.call("/api/test","POST"),/Database unavailable · HTTP 503/);
});
test("Cancelled read is never retried",async()=>{
 const c=new AbortController(),f=fixture(proxy(),fn=>{c.abort();fn()});
 await assert.rejects(f.call("/api/test","GET",null,{},c.signal),{name:"AbortError"});assert.equal(f.count(),1);
});

test("Two consecutive gateway failures recover on the final GET attempt",async()=>{
 let count=0;const waits=[];
 const call=new Function("fetch","setTimeout","signedIn","errorText",code+";return call")(
 ()=>++count<3?proxy("0"):Response.json({ok:true}),(fn,ms)=>{waits.push(ms);fn()}, {}, {});
 assert.deepEqual(await call("/api/ops/events"),{ok:true});
 assert.deepEqual(waits,[350,1000]);assert.equal(count,3);
});
test("Persistent failure stops after three reads and preserves the safe Ray ID",async()=>{
 let count=0;
 const call=new Function("fetch","setTimeout","signedIn","errorText",code+";return call")(
 ()=>{count++;return proxy()},fn=>fn(),{},{});
 await assert.rejects(call("/api/ops/events"),/HTTP 503 · Ref abc-LHR/);
 assert.equal(count,3);
});

test("Concurrent module reads share one 503 retry sequence and return independent objects",async()=>{
 const f=fixture(proxy("0")),url="/api/ops/events";
 const [a,b]=await Promise.all([f.call(url),f.call(url)]);
 assert.equal(f.count(),2);a.ok=false;assert.equal(b.ok,true);
 await f.call(url);assert.equal(f.count(),3);
});
test("An intervening write separates workspace reads and is never replayed",async()=>{
 const f=fixture(Response.json({ok:true})),url="/api/ops/events";
 await Promise.all([f.call(url),f.call("/api/test","POST",{}),f.call(url)]);
 assert.equal(f.count(),3);
});
