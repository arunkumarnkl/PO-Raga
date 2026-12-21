import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {floorAttachmentScopes,floorAttachmentRequestError} from "../public/event-seating.mjs";
import {requiredTimeline,mandatoryTimelineKind,barServiceChoice,requiredTimelineWarnings} from "../public/run-sheet-model.mjs";
import {prepareOperationalSchedule} from "../event-timing-model.mjs";
const event={hall:"Main Hall",sessions:[{name:"Lunch",pax:100},{name:"Dinner",hall:"Ballroom",pax:200}]};
const source=p=>readFileSync(new URL(p,import.meta.url),"utf8");
const req={name:"floor plan.pdf",session:"Dinner",hall:"Ballroom",expectedRevision:6,base64:"JVBERi0="};
test("floor scope agrees exactly with saved Planning event, including hall fallback",()=>{
 assert.deepEqual(floorAttachmentScopes(event),[["Lunch","Main Hall"],["Dinner","Ballroom"]]);
 assert.equal(floorAttachmentRequestError(req,event,6),"");
 assert.equal(floorAttachmentRequestError({...req,session:"Lunch",hall:"Main Hall"},event,6),"");
 assert.equal(floorAttachmentRequestError({...req,hall:"New Hall"},event,6),"FLOOR_ATTACHMENT_SCOPE_CHANGED");
});
test("floor attachment validation distinguishes wrong revision, malformed name and excessive bytes",()=>{
 assert.equal(floorAttachmentRequestError(req,event,7),"FLOOR_ATTACHMENT_REVISION_CONFLICT");
 assert.equal(floorAttachmentRequestError({...req,name:"../sample.pdf"},event,6),"FLOOR_ATTACHMENT_NAME_INVALID");
 assert.equal(floorAttachmentRequestError({...req,name:"C:\\sample.pdf"},event,6),"FLOOR_ATTACHMENT_NAME_INVALID");
 assert.equal(floorAttachmentRequestError({...req,base64:""},event,6),"INVALID_FLOOR_ATTACHMENT");
 assert.equal(floorAttachmentRequestError({...req,base64:"a".repeat(6990513)},event,6),"FLOOR_ATTACHMENT_TOO_LARGE");
});
test("floor UI uses saved event and both API paths validate the same scope",()=>{
 const ui=source("../public/operations-workspaces.mjs"),api=source("../ops-core.mjs");
 assert.match(ui,/floorAttachmentScopes\(state\.sheet\?\.event\|\|event\(\)\)/);
 assert.match(api,/floorAttachmentRequestError\(x,found\.event,sheet\?\.revision\|\|0\)/);
 assert.match(api,/floorAttachmentScopes\(found\.event\)\.some/);
});
const mealSessions=[{name:"Lunch",pax:100,hall:"Main Hall",pack:"Full"},{name:"Dinner",pax:200,hall:"Ballroom",pack:"Full"}];
const bars=rows=>rows.filter(r=>mandatoryTimelineKind(r)==="bar");
test("a package alone does not create mandatory bar service or last orders",()=>{
 const rows=requiredTimeline([],mealSessions,{packages:[{sessions:["Lunch","Dinner"],calculationMode:"Full"}]});
 assert.equal(bars(rows).length,0);
 assert.equal(rows.filter(r=>mandatoryTimelineKind(r)==="last").length,0);
 assert.ok(!requiredTimelineWarnings(rows).some(x=>/bar/i.test(x)));
});
const activeBars=[
 {session:"Lunch",hall:"Main Hall",activity:"Bar service",start:"12:00",end:"14:00",timingLink:JSON.stringify(["bar","Lunch",""])},
 {session:"Dinner",hall:"Ballroom",activity:"Bar service",start:"18:00",end:"00:30",timingLink:JSON.stringify(["bar","Dinner",""])}
];
test("preserve existing timed bar services and allow explicit removal of one hall",()=>{
 assert.equal(barServiceChoice("Lunch",{},activeBars),"yes");
 const both=requiredTimeline(activeBars,mealSessions);assert.equal(bars(both).length,2);
 const one=requiredTimeline(both,mealSessions,{barChoices:{Lunch:"no",Dinner:"yes"}});
 assert.deepEqual(bars(one).map(r=>r.session),["Dinner"]);
 assert.equal(one.find(r=>mandatoryTimelineKind(r)==="last").session,"Dinner");
 const none=requiredTimeline(one,mealSessions,{barChoices:{Lunch:"no",Dinner:"no"}});
 assert.equal(bars(none).length,0);assert.equal(none.some(r=>mandatoryTimelineKind(r)==="last"),false);
});
test("explicit bar required makes times actionable; no-bar package can still have a staffed service",()=>{
 const rows=requiredTimeline([],mealSessions,{barChoices:{Lunch:"yes",Dinner:"no"}});
 assert.deepEqual(bars(rows).map(r=>r.session),["Lunch"]);
 assert.ok(requiredTimelineWarnings(rows).some(x=>x.includes("Bar service")));
});
test("portal rechecks saved menu before preview or share, and preview success records the reviewed revision",()=>{
 const ui=source("../public/operations-workspaces.mjs"),api=source("../menu-client-review.mjs");
 const section=ui.slice(ui.indexOf('const action=[\'client-review-select\''),ui.indexOf('if(action===\'revoke\'&&!window.confirm'));
 assert.match(section,/await call\("\/api\/ops\/menu\/saved-draft\?eventId="\+encodeURIComponent\(id\)\+"&working=1"\)/);
 assert.match(section,/eventMenuSummary\(latest,revision\)\.state!==\'draft\'/);
 assert.match(section,/review\.result\?\.revision===latest\.revision/);
 assert.match(ui,/state\.portalPreviewReview=latestReview/);
 assert.match(api,/model\.sheetRevision!==x\.sheetRevision\|\|model\.menuRevision!==x\.menuRevision/);
 assert.match(api,/EVENT_REVIEW_EXPIRED/);
});
test("reopening a stored PO always reloads live product mappings and never invents a destination",()=>{
 const ui=source("../public/po-ui.mjs"),start=ui.indexOf("async function openDraft("),end=ui.indexOf("savedServiceLink=",start);
 const section=ui.slice(start,end);
 assert.match(section,/call\("\/api\/po\/options"\)/);
 assert.doesNotMatch(section,/options\|\|call/);
 assert.match(section,/options=lookupOptions;populateOptions/);
 assert.match(ui,/options\?\.orderDestinations/,"Registered destinations are available without a product mapping");
 assert.match(ui,/!availableRoutes\.includes\(select\.value\)/,"Invalid destinations remain blocked");
 assert.match(ui,/No valid destination/);
 assert.match(ui,/Availability not confirmed · quantity and route retained/);
});
test("server schedule confirms no staffed bar without bar times and preserves unrelated Planning data",()=>{
 const input={access:"10:00",meals:[{session:"Lunch",start:"12:00",end:"14:00"},{session:"Dinner",start:"18:00",end:"22:00"}],bars:[{session:"Lunch",required:false},{session:"Dinner",required:false}],lastOrders:"",carriages:"23:00",clearance:""};
 const planning={...event,sessions:mealSessions,calc:{barOpen:"11:00",barClose:"23:00",barLastOrders:"22:45"},po:{id:"saved-po"}};
 const result=prepareOperationalSchedule(planning,{itinerary:activeBars},input);
 assert.equal(result.ok,true,result.error);
 assert.equal(result.event.calc.barOpen,undefined);
 assert.deepEqual(result.event.po,planning.po);
 assert.equal(bars(result.sheet.itinerary).length,0);
 assert.equal(result.sheet.itinerary.some(r=>mandatoryTimelineKind(r)==="last"),false);
});
test("removing visible shared bar leaves the remaining linked same-hall service visible",()=>{
 const sessions=mealSessions.map(s=>({...s,hall:"Main Hall"})),rows=[
  {...activeBars[0],start:"12:00",end:"22:00"},
  {...activeBars[1],hall:"Main Hall",start:"12:00",end:"22:00",hidden:true}
 ];
 const result=requiredTimeline(rows,sessions,{barChoices:{Lunch:"no",Dinner:"yes"}});
 assert.equal(bars(result).length,1);assert.equal(bars(result)[0].hidden,false);
});
