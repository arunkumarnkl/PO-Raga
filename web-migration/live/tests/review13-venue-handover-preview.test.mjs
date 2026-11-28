import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {venueExternalPreview,venueExternalPreviewDocument} from "../venue-external-handover.mjs";
const fixture=()=>({final:true,revision:3,handoverNotice:{revision:3},sections:[
 {id:"information",status:"Complete",departments:["Venue"],value:{date:"2026-12-01",no:"E1",venue:"Hall",title:"PRIVATE title",phone:"PRIVATE phone"}},
 {id:"sessions",status:"Complete",departments:["Venue"],units:[{status:"Complete",value:{sessions:[{name:"Dinner",pax:120,hall:"A",pack:"PRIVATE package"}]}}]},
 {id:"itinerary",departments:["Venue"],units:[{status:"Complete",value:{rows:[{activity:"<script>",start:"18:00",end:"01:00",endDay:1,team:"PRIVATE contact",notes:"PRIVATE note"}]}},{status:"Needs review",value:{rows:[{activity:"PRIVATE draft"}]}}]},
 {id:"setup",departments:["Venue"],units:[{status:"Complete",value:{rows:[{hall:"A",tables:12,layout:"Round",seating:"PRIVATE names"}]}}]},
 {id:"instructions",departments:["Venue"],status:"Complete",value:{notes:"PRIVATE instruction"}},
 {id:"staffing",departments:["Operations"],status:"Complete",value:{counts:{private:20}}}
]});
test("external venue preview restricts fields and released units",()=>{const p=venueExternalPreview(fixture());assert.equal(p.previewOnly,true);assert.equal(p.sessions[0].pax,120);assert.equal(p.itinerary.length,1);assert.equal(p.setup[0].tables,12);assert.ok(!/private/i.test(JSON.stringify(p)));});
test("external venue preview requires current final and fully released sessions",()=>{const p=fixture();assert.equal(venueExternalPreview({...p,final:false}),null);assert.equal(venueExternalPreview({...p,handoverNotice:{revision:2}}),null);p.sections[1].units[0].status="Needs review";assert.equal(venueExternalPreview(p),null);});
test("external venue preview HTML escapes values and is never cached",async()=>{const response=venueExternalPreviewDocument(fixture());const html=await response.text();assert.ok(html.includes("&lt;script&gt;"));assert.ok(!html.includes("<script>"));assert.ok(html.includes("Next day"));assert.ok(html.includes("Not shared"));assert.equal(response.headers.get("Cache-Control"),"private, no-store");assert.ok(response.headers.get("Content-Security-Policy").includes("frame-ancestors 'none'"));});
test("venue handover preview remains inside authorised operations endpoint",()=>{const src=readFileSync(new URL("../ops-core.mjs",import.meta.url),"utf8");const segment=src.slice(src.indexOf("const venueHandoverPreviewPath"),src.indexOf("const handoverPath"));assert.ok(segment.includes('method!=="GET"'));assert.ok(segment.includes("canPlannerEdit(session,access,found.event)"));assert.ok(segment.includes('sheet.revision!==Number(rev)'));assert.ok(segment.includes('maps.releases,["Venue"],false'));assert.ok(segment.includes("attachHandoverNotices"));});
