import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {newMenuRequest,reviewMenuRequest,isPOReadyRequest,REQUEST_CATEGORIES} from "../public/menu-request-rules.mjs";

const scope={id:"req-00000000-0000-4000-a000-000000000000",actorId:"planner-test",at:1764000000,
 eventSessions:[{name:"Reception"},{name:"Dinner"}]};
const request=(category="Drink")=>newMenuRequest({
 category,name:"Custom "+category,description:"Client requested special preparation",
 session:"Reception",source:"Client request recorded by planner",
 allergenNote:"Unverified — needs Ops check",quantityNote:"Servings to confirm"
},scope);

test("Four request types are accepted with description and planner-recorded client origin",()=>{
 assert.deepEqual(REQUEST_CATEGORIES,["Food","Drink","Cocktail","Mocktail"]);
 for(const category of REQUEST_CATEGORIES){
  const item=request(category);
  assert.equal(item.status,"Pending Ops");
  assert.equal(item.source,"Client request recorded by planner");
  assert.equal(item.revision,1);
  assert.equal(item.history[0].action,"submitted");
 }
});

test("Missing description, missing event session or forged category are rejected",()=>{
 assert.throws(()=>newMenuRequest({category:"Food",name:"Dish",session:"Dinner",description:""},scope));
 assert.throws(()=>newMenuRequest({category:"Food",name:"Dish",session:"Lunch",description:"Full"},scope));
 assert.throws(()=>newMenuRequest({category:"Medication",name:"Drug",session:"Dinner",description:"Full"},scope));
});

test("Drink verification requires existing Product ID, and then becomes PO review-ready",()=>{
 const raw=request("Drink");
 assert.throws(()=>reviewMenuRequest(raw,{decision:"verify",masterType:"Product",masterRef:"123"},
  {actorId:"ops",at:1764000010,productExists:()=>false}),/verified Product ID/);
 const ok=reviewMenuRequest(raw,{decision:"verify",masterType:"Product",masterRef:"123"},
  {actorId:"ops",at:1764000010,productExists:id=>id==="123"});
 assert.equal(ok.status,"Ready for PO review");
 assert.equal(ok.masterRef,"123");
 assert.equal(ok.revision,2);
 assert.equal(ok.history.length,2);
 assert.equal(isPOReadyRequest(ok),true);
});

test("Cocktails and mocktails require existing verified Recipe Book recipes",()=>{
 for(const category of ["Cocktail","Mocktail"]){
  const raw=request(category);
  assert.throws(()=>reviewMenuRequest(raw,{decision:"verify",masterType:"Recipe",masterRef:"Unknown"},
   {actorId:"ops",at:1764000010,recipeExists:()=>false}),/verified Recipe Book recipe/);
  const yes=reviewMenuRequest(raw,{decision:"verify",masterType:"Recipe",masterRef:"Custom "+category},
   {actorId:"ops",at:1764000010,recipeExists:x=>x==="Custom "+category});
  assert.ok(isPOReadyRequest(yes));
 }
});

test("Food cannot bypass Menu Studio approval",()=>{
 const raw=request("Food");
 assert.throws(()=>reviewMenuRequest(raw,{decision:"verify",masterType:"Recipe",masterRef:"Dish"},
  {actorId:"ops",at:1764000010,recipeExists:()=>true}),/Menu Studio/);
 const moved=reviewMenuRequest(raw,{decision:"send-to-menu-studio",note:"Check dish, allergens and preparation"},
  {actorId:"ops",at:1764000010});
 assert.equal(moved.status,"Awaiting Menu Studio");
 assert.equal(isPOReadyRequest(moved),false);
});

test("Unmapped requests remain blocked; Ops may request more details or master update",()=>{
 const raw=request("Drink");
 assert.throws(()=>reviewMenuRequest(raw,{decision:"master-update",note:""},
  {actorId:"ops",at:1764000010}),/Ops review note/);
 const pending=reviewMenuRequest(raw,{decision:"master-update",note:"Create new product mapping"},
  {actorId:"ops",at:1764000010});
 assert.equal(pending.status,"Master update needed");
 assert.equal(isPOReadyRequest(pending),false);
 const needs=reviewMenuRequest(raw,{decision:"needs-details",note:"Specify quantity and allergen details"},
  {actorId:"ops",at:1764000010});
 assert.equal(needs.status,"Needs details");
});

test("Event navigation and server-authorised review route exist on development branch",()=>{
 const planning=readFileSync(new URL("../public/planning.mjs",import.meta.url),"utf8");
 const server=readFileSync(new URL("../weekly-planning.mjs",import.meta.url),"utf8");
 const app=readFileSync(new URL("../public/app.mjs",import.meta.url),"utf8");
 assert.match(planning,/function specialRequestsView\(/);
 assert.match(planning,/function reviewSpecialRequest\(/);
 assert.match(planning,/case "event-special"/);
 assert.match(app,/openPlanningPanel\("Special Requests"\)/);
 assert.match(server,/access.role!=="OPM"\|\|!can\(session,"planning","edit"\)/);
 assert.match(server,/MENU_REQUEST_REVISION_CONFLICT/);
 assert.match(server,/menuRequests:old\?\.menuRequests\|\|\[\]/);
});
