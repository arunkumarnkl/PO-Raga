import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {weeklyMenuWeek,weeklyMenuEntry,orderWeeklyMenuEvents,weeklyMenuPrintDocument} from "../public/weekly-food-menu.mjs";
const src=path=>readFileSync(new URL(path,import.meta.url),"utf8");
const event={id:"e1",no:"10",date:"2026-12-01",venue:"Venue & Co",sessions:[{name:"Dinner",pax:150}],privateClient:"PRIVATE"};
const final={revision:3,status:"Final",planner_approved_at:1,client_approved_at:2};
const raw={menus:[{session:"Dinner",course:"Main Course",servingType:"Buffet",dishes:["Dal","Rice <special>"]}],privateClient:"PRIVATE"};
const locked={ok:true,locked:true,approvalStatus:"Final",revision:2,sourceRevision:3,saved:{printApproval:false,sourceRevision:3,snapshot:{sessions:[{id:"dinner",name:"Dinner",serviceMode:"Buffet",time:"19:00"}],items:[{name:"Approved Paneer",sessionId:"dinner",menuCourse:"Main Course",allergens:["Milk"],mayContain:[]}]}}};
test("weekly menu period is Monday to Sunday and rejects invalid dates",()=>{
 assert.deepEqual(weeklyMenuWeek("2026-11-30"),{start:"2026-11-30",end:"2026-12-07"});
 for(const date of ["2026-12-01","2026-02-30","2026-13-01","bad"])assert.equal(weeklyMenuWeek(date),null);
});
test("final locked Pro menu wins over legacy draft, and only food fields are projected",()=>{
 const entry=weeklyMenuEntry(event,final,raw,locked);
 assert.equal(entry.printable,true);
 assert.equal(entry.meals[0].pax,150);
 assert.deepEqual(entry.meals[0].courses[0].dishes,["Approved Paneer"]);
 assert.ok(!JSON.stringify(entry).includes("PRIVATE"));
 assert.ok(!JSON.stringify(entry).includes("Milk"));
});
test("drafts, missing dual approval and broken approved pins cannot print",()=>{
 for(const sheet of [null,{...final,status:"Draft"},{...final,client_approved_at:null}])assert.equal(weeklyMenuEntry(event,sheet,raw).printable,false);
 assert.equal(weeklyMenuEntry(event,final,raw,{...locked,sourceRevision:2}).printable,false);
 assert.equal(weeklyMenuEntry(event,final,raw,{ok:false}).printable,false);
});
test("legacy final course menu is explicitly marked for verification",()=>{
 const entry=weeklyMenuEntry(event,final,raw);
 assert.equal(entry.legacy,true);assert.equal(entry.printable,true);
 assert.match(entry.status,/verify/);
 assert.equal(weeklyMenuEntry(event,final,{}).printable,false);
});
test("weekly print orders event numbers naturally, starts each event page, excludes drafts and escapes names",()=>{
 const ten=weeklyMenuEntry(event,final,raw),two={...ten,id:"e2",no:"2"},draft={...ten,id:"e3",no:"1",printable:false};
 assert.deepEqual(orderWeeklyMenuEvents([ten,two,draft]).map(e=>e.no),["1","2","10"]);
 const html=weeklyMenuPrintDocument("2026-11-30",[ten,two,draft]);
 assert.equal((html.match(/class="weekly-menu-page"/g)||[]).length,2);
 assert.ok(html.indexOf("Event No 2<")<html.indexOf("Event No 10<"));
 assert.ok(!html.includes("Event No 1<"));assert.match(html,/Rice &lt;special&gt;/);assert.match(html,/Venue &amp; Co/);
 assert.throws(()=>weeklyMenuPrintDocument("2026-11-30",[draft]));
 assert.match(src("../public/event-document-print.css"),/\.weekly-menu-page\{[^}]*break-after:page/);
});
test("Kitchen report is permission-scoped, final-only for Kitchen accounts and included in public build",()=>{
 const api=src("../ops-core.mjs"),route=api.slice(api.indexOf(' if(path==="/api/ops/kitchen/weekly-food-menu"'),api.indexOf('return reply({ok:true,week:week.start,events:orderWeeklyMenuEvents(entries)});'));
 assert.match(route,/permitted\(session,"kitchenDashboard"\)/);
 assert.match(route,/allowedEvent\(session,access,e,kitchen\)/);
 assert.match(route,/e\.date>=week\.start&&e\.date<week\.end/);
 assert.match(route,/sheet\.planner_approved_at&&sheet\.client_approved_at/);
 assert.match(route,/lockedSummary\(raw,sheet\)/);
 assert.match(src("../scripts/embed-static.mjs"),/"weekly-food-menu\.mjs"/);
});
test("auto-hide ribbon retains access from hover, keyboard and topbar and uses full width on desktop",()=>{
 const app=src("../public/app.mjs"),css=src("../public/operations-theme.css"),html=src("../public/index.html");
 assert.match(html,/id="ops-sidebar-toggle"[^>]*aria-controls="ops-sidebar"/);
 for(const name of ["pointerenter","pointerleave","focusin","focusout","Escape"])assert.ok(app.includes(name));
 assert.match(css,/padding-left:10px!important/);
 assert.match(css,/\.ops-sidebar\.is-open\{transform:translateX\(0\)/);
 assert.match(css,/prefers-reduced-motion:reduce/);
});
