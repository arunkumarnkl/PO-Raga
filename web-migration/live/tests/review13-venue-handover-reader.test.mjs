import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {validVenueAccessInput,claimVenueAttempt,readVenueAccess,venueAccessApi,venueAccessPage} from "../venue-handover-reader.mjs";
const token="a".repeat(64),code="b".repeat(32),origin="https://example.test";
test("venue reader requires one well-formed separate code and bearer token",()=>{
 assert.equal(validVenueAccessInput(token,{accessCode:code}),true);
 assert.equal(validVenueAccessInput(token,{accessCode:code.match(/.{4}/g).join("-").toUpperCase()}),true);
 for(const input of [{accessCode:"1234"},{accessCode:code,extra:true},null,[],{accessCode:12}])assert.equal(validVenueAccessInput(token,input),false);
 assert.equal(validVenueAccessInput("bad",{accessCode:code}),false);
});
test("unknown credentials do not read planning or create throttle records",async()=>{
 let reads=0;
 const db={prepare(sql){reads++;assert.ok(sql.includes("WHERE token_hash=?"));return {bind(){return {first:async()=>null}}}}};
 assert.deepEqual(await readVenueAccess(db,token,{accessCode:code},1000),{ok:false,error:"VENUE_ACCESS_UNAVAILABLE"});
 assert.equal(reads,1);
 assert.equal((await readVenueAccess(db,"bad",{accessCode:code},1000)).ok,false);
 assert.equal(reads,1);
});
test("throttle uses conditional atomic write, resets on rotation or window expiry",async()=>{
 let sql,args,changes=1;
 const db={prepare(s){sql=s;return {bind(...a){args=a;return {run:async()=>({meta:{changes}})}}}}};
 assert.equal(await claimVenueAttempt(db,{event_id:"event-1",revision:2},1000),true);
 assert.deepEqual(args,["event-1",2,1000,"event-1",2,1000,700,700,700]);
 assert.ok(sql.includes("attempts<20"));assert.ok(sql.includes("grant_revision<>excluded.grant_revision"));assert.ok(sql.includes("revoked_at IS NULL"));
 changes=0;assert.equal(await claimVenueAttempt(db,{event_id:"event-1",revision:2},1000),false);
});
test("both public routes remain disabled even on the configured origin",async()=>{
 const env={VENUE_HANDOVER_ORIGIN:origin,DB:{prepare(){throw Error("must not read");}}};
 const req=new Request(origin+"/api/venue-handover",{method:"POST",headers:{Origin:origin,Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify({accessCode:code})});
 const response=await venueAccessApi(req,env);
 assert.equal(response.status,404);assert.equal(response.headers.get("Cache-Control"),"private, no-store");assert.equal((await response.json()).error,"VENUE_ACCESS_UNAVAILABLE");
 assert.equal(venueAccessPage(new Request(origin+"/venue-handover"),env).status,404);
});
test("production gateway isolates venue access and browser page avoids persistent secrets",()=>{
 const gateway=readFileSync(new URL("../../../scripts/menu-production-worker.mjs",import.meta.url),"utf8");
 const source=readFileSync(new URL("../venue-handover-reader.mjs",import.meta.url),"utf8");
 assert.ok(gateway.includes("u.pathname==='/venue-handover'||u.pathname==='/api/venue-handover'"));
 assert.ok(source.includes('credentials:"omit"'));assert.ok(source.includes('history.replaceState(null,"",location.pathname)'));
 assert.ok(!source.includes("localStorage"));assert.ok(!source.includes("innerHTML"));
 assert.ok(source.indexOf("constantVenueDigest(grant.code_hash,expected)")<source.indexOf("SELECT payload,revision FROM weekly_planning_state"));
 assert.ok(source.includes("g.revoked_at IS NULL"));assert.ok(source.includes("s.payload=?"));assert.ok(source.includes("w.revision=?"));
});
