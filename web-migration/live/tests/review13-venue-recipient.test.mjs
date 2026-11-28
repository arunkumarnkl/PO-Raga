import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {cleanVenueRecipient,validVenueRecipientReview,validVenueRecipientRevocation,venueReviewSnapshot,recipientStatus,venueRecipientView,saveVenueRecipient,revokeVenueRecipient} from "../venue-handover-recipient.mjs";
const hash="a".repeat(64),input={action:"review",expectedRevision:0,confirm:true,snapshotHash:hash,recipient:"Venue@Example.com"};
const progress={id:"event-1",final:true,revision:3,handoverNotice:{revision:3},sections:[
 {id:"information",status:"Complete",departments:["Venue"],value:{date:"2026-12-10",no:"E1",venue:"Hall"}},
 {id:"sessions",status:"Complete",departments:["Venue"],value:{sessions:[{name:"Dinner",pax:100,hall:"A"}]}}
]};
test("venue recipient requires a single valid mailbox and explicit review",()=>{
 assert.equal(cleanVenueRecipient(input.recipient),"Venue@example.com");
 for(const v of ["a@example.com,b@example.com","a\r\n@example.com","a..b@example.com","a@-example.com","a@example","a b@example.com"])assert.equal(cleanVenueRecipient(v),null);
 assert.equal(validVenueRecipientReview(input),true);
 for(const v of [{...input,confirm:false},{...input,snapshotHash:"bad"},{...input,expectedRevision:-1},{...input,extra:true}])assert.equal(validVenueRecipientReview(v),false);
 assert.equal(validVenueRecipientRevocation({action:"revoke",expectedRevision:1,confirm:true}),true);
 assert.equal(validVenueRecipientRevocation({action:"revoke",expectedRevision:0,confirm:true}),false);
});
test("recipient review is bound to the specific event and exact current preview",async()=>{
 const snapshot=await venueReviewSnapshot("event-1",progress);
 assert.match(snapshot.snapshotHash,/^[a-f0-9]{64}$/);
 assert.equal(await venueReviewSnapshot("event-2",progress),null);
 const changed=structuredClone(progress);changed.sections[1].value.sessions[0].pax=101;
 assert.notEqual((await venueReviewSnapshot("event-1",changed)).snapshotHash,snapshot.snapshotHash);
 const row={status:"reviewed",sheet_revision:3,snapshot_hash:snapshot.snapshotHash,recipient_email:"venue@example.com",revision:1};
 assert.equal(recipientStatus(row,snapshot,3),"reviewed");
 assert.equal(recipientStatus(row,snapshot,4),"review-required");
 assert.equal(recipientStatus(row,null,3),"review-required");
 assert.equal(recipientStatus({...row,status:"revoked"},snapshot,3),"revoked");
 assert.equal(venueRecipientView(row,snapshot,3).sharingEnabled,false);
});
test("write and revocation use conditional revision guards and report conflicts",async()=>{
 const statements=[];const db={prepare(sql){return {bind(...args){return {sql,args}}}},async batch(rows){statements.push(...rows);return [{meta:{changes:0}}]}};
 const sheet={revision:3,status:"Final",planner_approved_at:1,client_approved_at:1,payload:"{}"};
 const context={eventId:"event-1",input,sheet,planningRevision:8,snapshot:{snapshotHash:hash},releaseRows:[],actor:"planner"};
 assert.equal((await saveVenueRecipient(db,context)).error,"REVISION_CONFLICT");
 assert.ok(statements[0].sql.includes("ops_venue_handover_recipient.revision=?"));
 assert.ok(statements[0].sql.includes("weekly_planning_state"));
 assert.ok(statements[0].sql.includes("ops_event_section_release"));
 assert.ok(statements[1].sql.includes("WHERE changes()=1"));
 assert.equal((await revokeVenueRecipient(db,{eventId:"event-1",input:{action:"revoke",expectedRevision:1,confirm:true},actor:"planner"})).error,"REVISION_CONFLICT");
 assert.equal((await saveVenueRecipient(db,{...context,snapshot:{snapshotHash:"b".repeat(64)}})).error,"VENUE_RECIPIENT_REVIEW_REQUIRED");
});
test("recipient API stays inside authenticated, CSRF checked operations route",()=>{
 const src=readFileSync(new URL("../ops-core.mjs",import.meta.url),"utf8");
 const route=src.slice(src.indexOf("const venueRecipientPath"),src.indexOf("const venueHandoverPreviewPath"));
 assert.ok(src.includes('method!=="GET"&&!csrfOkay(request,session)'));
 assert.ok(route.includes("canPlannerEdit(session,access,found.event)"));
 assert.ok(route.includes('sheet.revision===Number(rev)'));
 assert.ok(route.includes("venueReviewSnapshot(id,current)"));
 assert.ok(route.includes("result.ok?200:result.status||422"));
});
