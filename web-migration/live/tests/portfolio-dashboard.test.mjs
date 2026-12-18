import test from "node:test";import assert from "node:assert/strict";import {isMyPortfolioTask} from "../portfolio-allocation.mjs";
test("Personal portfolio queue includes own direct and role queue tasks plus review duties",()=>{const rule={ownerRole:"Operations",reviewerRole:"Management"};assert.equal(isMyPortfolioTask("Operations","a",rule,{}),true);assert.equal(isMyPortfolioTask("Operations","a",rule,{assignedUserId:"a"}),true);assert.equal(isMyPortfolioTask("Operations","a",rule,{assignedUserId:"b"}),false);assert.equal(isMyPortfolioTask("Management","m",rule,{assignedUserId:"b"}),true);assert.equal(isMyPortfolioTask("Finance","f",rule,{}),false);assert.equal(isMyPortfolioTask("Admin","x",rule,{assignedUserId:"b"}),true);});

import {groupPortfolioTasks} from "../public/portfolio-ui.mjs";
test("Portfolio uses existing category names, operational order and correct resolved counts",()=>{const tasks=[{category:"Orders",record:{status:"Completed"}},{category:"Menu",record:{status:"In progress"}},{category:"Orders",record:{status:"Not required"}},{category:"Custom",record:{status:"Blocked"}}];const groups=groupPortfolioTasks(tasks);assert.deepEqual(groups.map(g=>g.category),["Menu","Orders","Custom"]);assert.equal(groups[1].items.length,2);assert.equal(groups[1].resolved,2);assert.equal(groups[0].resolved,0);});


import {portfolioRoute} from "../portfolio-allocation.mjs";
import {readFileSync} from "node:fs";
test("Portfolio lists master and one-time venue names without exposing raw IDs",async()=>{
 const data={events:[
  {id:"registered",date:"2026-12-18",venueId:"1",plannerId:"planner-a"},
  {id:"temporary",date:"2026-12-19",venueId:"temp-1",plannerId:"planner-a"},
  {id:"renamed",date:"2026-12-20",venueId:"2",plannerId:"planner-b"},
  {id:"archived",date:"2026-12-21",venueId:"3",plannerId:"planner-a"},
  {id:"unresolved",date:"2026-12-22",venueId:"missing-id",plannerId:"planner-a"},
  {id:"snapshot",date:"2026-12-23",venueId:"old-id",venueName:"Historic name",plannerId:"planner-a"},
  {id:"unset",date:"2026-12-24",plannerId:"planner-a"}
 ],temporaryVenues:[{id:"temp-1",name:"Private event venue"}],
 venueProfiles:{"2":{name:"Updated venue"}},venueArchive:{"3":{archived:true}}};
 const db={prepare(sql){return {
  bind(){return this;},
  async first(){if(sql.includes("weekly_planning_state"))return {payload:JSON.stringify(data)};throw Error("Unexpected first: "+sql);},
  async all(){
   if(sql.includes("po_master_snapshots"))return {results:[{dataset:"venue",payload:JSON.stringify([["id","name"],[1,"Registered venue"],[2,"Original venue"],[3,"Archived venue"]])}]};
   if(sql.includes("ops_portfolio_"))return {results:[]};
   throw Error("Unexpected all: "+sql);
  }
 };}};
 const get=async(path,session={role:"Admin",id:"admin"})=>{
  const response=await portfolioRoute(new Request("https://example.test/api/portfolio/"+path),{DB:db},session,()=>false);
  return {status:response.status,data:await response.json()};
 };
 const list=await get("events");assert.equal(list.status,200);
 assert.deepEqual(list.data.events.map(e=>e.venue),["Registered venue","Private event venue","Updated venue","Archived venue","Venue unavailable","Historic name","Venue not set"]);
 for(const e of list.data.events)assert.equal((await get("event/"+e.id)).data.event.venue,e.venue);
 const planner={role:"Standard user",id:"a",planner_contact_id:"planner-a"};
 const restricted=await get("events",planner);assert.equal(restricted.status,200);
 assert.ok(!restricted.data.events.some(e=>e.id==="renamed"));
 assert.equal((await get("event/renamed",planner)).status,404);
});
test("Supplier settings use the new heading and normalise only old saved labels",()=>{
 const html=readFileSync(new URL("../public/index.html",import.meta.url),"utf8");
 const app=readFileSync(new URL("../public/app.mjs",import.meta.url),"utf8");
 assert.match(html,/<h3 data-section-title="vendors">Suppliers &amp; Prices<\/h3>/);
 assert.match(app,/key==="vendors"&&\/\^\(\?:Venues & Suppliers\|Vendors, Venues, Contacts & Prices\)\$\/i\.test\(title\.trim\(\)\)/);
});
