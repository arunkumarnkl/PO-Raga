import test from "node:test";
import assert from "node:assert/strict";
import {alcoholServiceAcceptancePrefix,assertAlcoholServiceFirstRelease} from "../drinks-alcohol-service-policy.mjs";
import {validatePlan} from "../po-api.mjs";
const sessions=[{name:"Reception",pax:120},{name:"Dinner",pax:150}];
const policy={version:1,source:"client",overrides:[],cocktailMax:2,mocktailMax:1,cocktails:["recipe:A"],mocktails:[],earlyExceptions:[],sharedSessions:["Reception","Dinner"]};
const draft={revision:3,payload:JSON.stringify({alcoholService:policy,selection:{alcohol:null,soft:[]},masterRevision:2,commercialWrite:{version:1}})};
const context={eventId:"event-1",draft,sessions};
test("Service acceptance proof changes with exact draft, service supply, recipe choice, or actual session PAX",async()=>{
 const proof=await alcoholServiceAcceptancePrefix(context);
 assert.match(proof,/^Service agreement [0-9a-f]{64}: $/);
 assert.equal(proof,await alcoholServiceAcceptancePrefix(structuredClone(context)));
 for(const patch of [
  {eventId:"event-2"},
  {draft:{...draft,revision:4}},
  {draft:{...draft,payload:JSON.stringify({...JSON.parse(draft.payload),alcoholService:{...policy,source:"external"}})}},
  {draft:{...draft,payload:JSON.stringify({...JSON.parse(draft.payload),alcoholService:{...policy,cocktails:[]}})}},
  {sessions:[{name:"Reception",pax:121},{name:"Dinner",pax:150}]}
 ])assert.notEqual(proof,await alcoholServiceAcceptancePrefix({...context,...patch}));
 await assert.rejects(()=>alcoholServiceAcceptancePrefix({...context,draft:{...draft,payload:"{}"}}),/ALCOHOL_SERVICE_ACCEPTANCE_REQUIRED/);
});
test("Service first release requires authorised Planner, provisional quotation and no existing order or approved snapshot",()=>{
 const args={policy,managed:{rows:[{status:"Provisional"}]},approved:null,hasLinkedOrder:false,plannerAuthorised:true};
 assert.doesNotThrow(()=>assertAlcoholServiceFirstRelease(args));
 assert.throws(()=>assertAlcoholServiceFirstRelease({...args,plannerAuthorised:false}),/PLANNER_ALCOHOL_SERVICE_REQUIRED/);
 for(const patch of [{approved:{}},{hasLinkedOrder:true}])assert.throws(()=>assertAlcoholServiceFirstRelease({...args,...patch}),/ALCOHOL_SERVICE_AMENDMENT_REQUIRED/);
 for(const managed of [null,{rows:[]},{rows:[{status:"Confirmed"}]}])assert.throws(()=>assertAlcoholServiceFirstRelease({...args,managed}),/ALCOHOL_SERVICE_COMMERCIAL_SAVE_REQUIRED/);
});
test("Early meal drinks are allowed for linked service validation only, not ordinary standalone orders",()=>{
 const body={drinks:[{name:"Test mocktail",servings:20,session:"Breakfast"}]};
 assert.throws(()=>validatePlan(body),/INVALID_DRINK_SESSION/);
 assert.equal(validatePlan({...body,planningEventId:"event-1"}).drinks[0].session,"Breakfast");
 assert.throws(()=>validatePlan({...body,planningEventId:"event-1",drinks:[{...body.drinks[0],session:"Other"}]}),/INVALID_DRINK_SESSION/);
});
