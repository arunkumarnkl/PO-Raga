import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {venueSharingEnabled,venueGrantManagementView,validVenueGrantRevocation,readVenueGrant} from "../venue-handover-grant.mjs";
const now=Date.parse("2026-11-28T12:00:00Z")/1000,hash="a".repeat(64);
const context={eventId:"event-1",eventDate:"2026-12-01",sheet:{revision:2,status:"Final",planner_approved_at:1,client_approved_at:1},recipient:{revision:3,status:"reviewed",sheet_revision:2,snapshot_hash:hash},snapshot:{snapshotHash:hash}};
const grant={event_id:context.eventId,revision:1,recipient_revision:3,sheet_revision:2,snapshot_hash:hash,expires_at:now+100,revoked_at:null,token_hash:"secret-token",code_hash:"secret-code"};
test("issuance remains disabled even with matching deployment origin",()=>{
 assert.equal(venueSharingEnabled({VENUE_HANDOVER_ORIGIN:"https://example.test"},"https://example.test"),false);
 const view=venueGrantManagementView(grant,context,false,now);
 assert.equal(view.canIssue,false);assert.equal(view.canRevoke,true);
 assert.equal(view.status,"current");assert.ok(!JSON.stringify(view).includes("secret"));
});
test("management status distinguishes revoked, expired and stale grants",()=>{
 assert.equal(venueGrantManagementView(null,context,false,now).status,"not-issued");
 assert.equal(venueGrantManagementView({...grant,revoked_at:now},context,false,now).status,"revoked");
 assert.equal(venueGrantManagementView({...grant,expires_at:now},context,false,now).status,"expired");
 assert.equal(venueGrantManagementView(grant,{...context,snapshot:null},false,now).status,"review-required");
 assert.equal(venueGrantManagementView({...grant,revoked_at:now},context,false,now).canRevoke,false);
});
test("management reader excludes credential digests and revoke requires explicit confirmation",async()=>{
 let sql="",id="";
 const db={prepare(s){sql=s;return {bind(v){id=v;return {first:async()=>null}}}}};
 await readVenueGrant(db,"event-1");assert.equal(id,"event-1");assert.ok(!sql.includes("token_hash"));assert.ok(!sql.includes("code_hash"));
 assert.equal(validVenueGrantRevocation({action:"revoke",confirm:true,expectedGrantRevision:1}),true);
 assert.equal(validVenueGrantRevocation({action:"revoke",confirm:false,expectedGrantRevision:1}),false);
 assert.equal(validVenueGrantRevocation({action:"revoke",confirm:true,expectedGrantRevision:0}),false);
});
test("grant API is scoped and revocation does not require a current final sheet",()=>{
 const src=readFileSync(new URL("../ops-core.mjs",import.meta.url),"utf8");
 const route=src.slice(src.indexOf("const venueGrantPath"),src.indexOf("const venueRecipientPath"));
 assert.ok(src.includes('method!=="GET"&&!csrfOkay(request,session)'));
 assert.ok(route.includes("canPlannerEdit(session,access,found.event)"));
 assert.ok(route.indexOf('input?.action==="revoke"')<route.indexOf('if(method==="POST"&&!enabled)'));
 assert.ok(route.indexOf('if(method==="POST"&&!enabled)')<route.indexOf("issueVenueGrant(env"));
 assert.ok(route.includes('u.origin+"/venue-handover#"'));
});
