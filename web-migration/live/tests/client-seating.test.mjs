import test from "node:test";
import assert from "node:assert/strict";
import {projectClientSeating,normalizeClientDietary,applyClientDietary} from "../client-seating.mjs";
const event={sessions:[{name:"Dinner",hall:"A",pax:10}],hall:"A"};
const raw={eventInfo:{sessions:event.sessions,hall:"A"},seating:[{id:"table-one",number:"1",session:"Dinner",hall:"A",capacity:10,layout:{x:300,y:400,rotation:0,shape:"round"},requirements:[{seat:2,diet:"Vegetarian",allergy:"Milk",notes:"Private catering note",guestName:"Private guest"}]}],floorFixtures:[{id:"bar-one",session:"Dinner",hall:"A",type:"Bar",label:"Internal fixture label",x:600,y:400,width:100,height:50,rotation:0}],clientApprovalEvidence:"Previous evidence"};
const permissions={dietary:"edit"};
const model={portal:projectClientSeating(raw),permissions};
const changes=[{tableId:"table-one",seat:2,diet:"Vegan",allergy:"Milk"},{tableId:"table-one",seat:0,diet:"Vegetarian",allergy:""}];
const evidence={decision:"changes",reviewed:true,proposals:{dietaryChanges:normalizeClientDietary(changes,model)}};
test("Client projection preserves table geometry while withholding names and private instructions",()=>{
 assert.equal(model.portal.floorPlan.tables[0].layout.x,300);
 assert.equal(model.portal.floorPlan.fixtures[0].type,"Bar");
 assert.deepEqual(model.portal.dietaryTables[0].requirements,[{seat:2,diet:"Vegetarian",allergy:"Milk"}]);
 assert.ok(!JSON.stringify(model.portal).includes("Private"));
 assert.ok(!JSON.stringify(model.portal).includes("Internal fixture label"));
});
test("Applies exact reviewed table and seat changes without losing internal records or geometry",()=>{
 const r=applyClientDietary(raw,evidence,permissions,event);
 assert.equal(r.data.seating[0].requirements[0].diet,"Vegan");
 assert.equal(r.data.seating[0].requirements[0].guestName,"Private guest");
 assert.equal(r.data.seating[0].requirements[0].notes,"Private catering note");
 assert.deepEqual(r.data.seating[0].requirements[1],{seat:0,diet:"Vegetarian",allergy:"",notes:""});
 assert.deepEqual(r.data.seating[0].layout,raw.seating[0].layout);
 assert.deepEqual(r.data.floorFixtures,raw.floorFixtures);
 assert.equal(r.data.clientApprovalEvidence,undefined);
 assert.equal(raw.seating[0].requirements.length,1);
});
test("Rejects hidden access, invalid seats, unknown tables, empty changes and duplicate requirements",()=>{
 assert.throws(()=>normalizeClientDietary(changes,{...model,permissions:{dietary:"view"}}),/INVALID_DIETARY_REQUEST/);
 for(const rows of [[{...changes[0],seat:11}],[{...changes[0],tableId:"unknown"}],[{...changes[0],diet:"",allergy:""}],[changes[0],changes[0]]])assert.throws(()=>normalizeClientDietary(rows,model),/INVALID_DIETARY_REQUEST/);
});
test("Rejects stale dietary declarations, locked sheets, and changed session halls",()=>{
 const changed=structuredClone(raw);changed.seating[0].requirements[0].allergy="Egg";
 assert.throws(()=>applyClientDietary(changed,evidence,permissions,event),/DIETARY_REQUIREMENTS_CHANGED/);
 assert.throws(()=>applyClientDietary({...raw,proMenuApproval:{}},evidence,permissions,event),/CLIENT_REVIEW_STALE/);
 assert.throws(()=>applyClientDietary(raw,evidence,permissions,{...event,sessions:[{name:"Dinner",hall:"B",pax:10}]}),/SEATING_REQUIRES_REVIEW/);
});
