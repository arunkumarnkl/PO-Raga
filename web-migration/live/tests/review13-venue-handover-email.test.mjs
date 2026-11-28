import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {validVenueMailInput,venueMailDraft,venueMailKey,venueMailReview,submitVenueMail} from "../venue-handover-email.mjs";
const token="a".repeat(64),origin="https://example.test";
const context={eventId:"event-1",origin,recipient:{recipient_email:"venue@example.test"},snapshot:{preview:{event:{no:"E12"}}},grant:{sheet_revision:3,expires_at:1796000000}};
test("venue mail accepts only the token and reviewed confirmation, never a separate code",()=>{
 assert.equal(validVenueMailInput({action:"preview",token}),true);
 assert.equal(validVenueMailInput({action:"send",token,reviewKey:token,confirm:true}),true);
 for(const x of [{action:"preview",token,accessCode:"secret"},{action:"send",token,reviewKey:token,confirm:false},{action:"preview",token:"bad"},{action:"send",token,reviewKey:token,confirm:true,to:"other@example.test"}])assert.equal(validVenueMailInput(x),false);
});
test("venue email links to the reviewed recipient with separate code instructions",()=>{
 const draft=venueMailDraft(context,token,"sender@example.test");
 assert.equal(draft.to,"venue@example.test");assert.ok(draft.body.includes(origin+"/venue-handover#"+token));assert.ok(draft.body.includes("separate verified channel"));
 assert.equal(venueMailDraft({...context,recipient:{recipient_email:"a@example.test,b@example.test"}},token,"sender@example.test"),null);
 assert.notEqual(venueMailKey("event-1",1),venueMailKey("event-1",2));
});
test("sharing gate prevents preview, sender lookup, database claims and send",async()=>{
 const env={VENUE_HANDOVER_ORIGIN:origin,DB:{prepare(){throw Error("must not read");}}};
 assert.equal((await venueMailReview(env,context,{action:"preview",token},1000,()=>{throw Error("must not look up");})).error,"VENUE_SHARING_DISABLED");
 assert.equal((await submitVenueMail(env,context,{action:"send",token,reviewKey:token,confirm:true},()=>{throw Error("must not send");})).error,"VENUE_SHARING_DISABLED");
});
test("venue mail route is scoped and atomic claim binds current grant and review",()=>{
 const route=readFileSync(new URL("../ops-core.mjs",import.meta.url),"utf8");
 const src=readFileSync(new URL("../venue-handover-email.mjs",import.meta.url),"utf8");
 const segment=route.slice(route.indexOf("const venueMailPath"),route.indexOf("const venueGrantPath"));
 assert.ok(segment.includes("canPlannerEdit(session,access,found.event)"));
 assert.ok(segment.includes("venueSharingEnabled(env,u.origin)"));
 assert.ok(src.includes("INSERT OR IGNORE INTO po_mail_dispatch"));
 for(const part of ["g.token_hash=?","g.revoked_at IS NULL","r.recipient_email=?","s.payload=?","w.revision=?"])assert.ok(src.includes(part));
 assert.ok(src.includes("HANDOVER_STATUS_UNKNOWN_CHECK_SENT_ITEMS"));
});
