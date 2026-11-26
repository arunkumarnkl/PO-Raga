import test from "node:test";
import assert from "node:assert/strict";
import {operationsRoute} from "../ops-core.mjs";

const event={
 id:"event-test",no:"1",date:"2026-11-25",
 title:"Test celebration",venueId:"temp-test",
 plannerId:"2",
 sessions:[{name:"Dinner",pax:200,hall:"Main Hall"}]
};

const payload={
 brideName:"Test Bride",
 menus:[{
  session:"Dinner",course:"Starter",
  servingType:"Plated",dishes:["Paneer Tikka"]
 }],
 financeNotes:"Private finance information",
 staffingNotes:"Private staffing information"
};

function database(saved=true){
 return {
  prepare(sql){
   return {
    bind(){return this;},
    async first(){
     if(sql.includes("ops_team_access"))return null;
     if(sql.includes("weekly_planning_state"))
      return {revision:1,payload:JSON.stringify({
       events:[event],
       temporaryVenues:[{id:"temp-test",name:"Test Venue"}]
      })};
     if(sql.includes("ops_event_sheet"))
      return saved?{
       revision:3,status:"Draft",
       payload:JSON.stringify(payload)
      }:null;
     throw Error("Unexpected query: "+sql);
    },
    async all(){
     if(sql.includes("po_master_snapshots"))return {results:[]};
     throw Error("Unexpected query: "+sql);
    }
   };
  }
 };
}

const planner={
 id:"planner-2",role:"Standard user",
 policyRole:"Planner",planner_contact_id:"2"
};

const request=()=>new Request(
 "http://localhost/api/ops/menu/designer-handoff?eventId=event-test"
);

test("Assigned Planner receives only designer handoff fields",async()=>{
 const res=await operationsRoute(
  request(),{DB:database()},planner,()=>true,{role:"Planner"}
 );
 assert.equal(res.status,200);
 const body=await res.json();
 assert.equal(body.event.venue,"Test Venue");
 assert.equal(body.event.sessions[0].pax,200);
 assert.equal(body.source.revision,3);
 assert.deepEqual(body.menu.menus[0].dishes,["Paneer Tikka"]);
 assert.ok(!JSON.stringify(body).includes("Private finance"));
 assert.ok(!JSON.stringify(body).includes("Private staffing"));
});

test("Unassigned Planner cannot retrieve designer handoff",async()=>{
 const res=await operationsRoute(
  request(),{DB:database()},
  {...planner,planner_contact_id:"3"},
  ()=>true,{role:"Planner"}
 );
 assert.equal(res.status,404);
});

test("Unsaved Event Sheet does not invent menu choices",async()=>{
 const res=await operationsRoute(
  request(),{DB:database(false)},planner,()=>true,{role:"Planner"}
 );
 assert.equal(res.status,200);
 const body=await res.json();
 assert.equal(body.source.saved,false);
 assert.deepEqual(body.menu.menus,[]);
});
