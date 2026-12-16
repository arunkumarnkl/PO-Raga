import test from "node:test";
import assert from "node:assert/strict";
import {normalizeEventAlcoholService,validateAlcoholServiceCommercialPlan,assertAlcoholServiceCommercialTransition} from "../drinks-alcohol-service-policy.mjs";
const sessions=[{name:"Reception",pax:120},{name:"Dinner",pax:150}];
const policy=normalizeEventAlcoholService({source:"client",cocktailMax:1,mocktailMax:1,cocktails:["recipe:A"],mocktails:["recipe:B"]},{sessions,products:[],recipes:[{id:"recipe:A",category:"Cocktail"},{id:"recipe:B",category:"Mocktail"}]});
const selection={alcohol:null,soft:sessions.map(s=>({session:s.name,packageId:"soft-drinks-mixers",mixersRequired:true,selected:{}})),special:[]};
const plan={missing:[],scopes:sessions.map(s=>({type:"soft",packageId:"soft-drinks-mixers",calculationMode:"Full",sessions:[s.name],mixersRequired:true})),items:[{kind:"recipe",ref:"recipe:A",sessions:["Reception","Dinner"]}]};
test("Service quotation requires covered sessions, permitted recipes and no unpriced special requests",()=>{
 const args={selection,policy,plan,sessions};
 assert.deepEqual(validateAlcoholServiceCommercialPlan(args),["Reception","Dinner"]);
 assert.throws(()=>validateAlcoholServiceCommercialPlan({...args,plan:{...plan,scopes:plan.scopes.slice(0,1)}}),/ALCOHOL_SERVICE_REQUIRES_FULL_SOFT_MIXER_COVERAGE/);
 assert.throws(()=>validateAlcoholServiceCommercialPlan({...args,plan:{...plan,missing:["missing product"]}}),/PACKAGE_MAPPING_OR_SELECTION_INCOMPLETE/);
 assert.throws(()=>validateAlcoholServiceCommercialPlan({...args,plan:{...plan,items:[{kind:"recipe",ref:"recipe:unapproved",sessions:["Dinner"]}]}}),/RECIPE_NOT_APPROVED_FOR_SERVICE_SESSION/);
 assert.throws(()=>validateAlcoholServiceCommercialPlan({...args,selection:{...selection,special:[{label:"Extra"}]}}),/UNPRICED_SERVICE_REQUEST_REVIEW_REQUIRED/);
});
test("Service commercial transition protects existing charges and prevents unclassified overwrites or premature publication",()=>{
 const records=[{status:"Provisional"}],previous={alcoholService:policy,commercialWrite:{version:1}};
 assert.doesNotThrow(()=>assertAlcoholServiceCommercialTransition({commercial:true}));
 assert.doesNotThrow(()=>assertAlcoholServiceCommercialTransition({previous,records,commercial:true}));
 assert.throws(()=>assertAlcoholServiceCommercialTransition({records,commercial:true}),/ALCOHOL_SERVICE_EXISTING_COMMERCIAL_REVIEW_REQUIRED/);
 assert.throws(()=>assertAlcoholServiceCommercialTransition({previous,records}),/ALCOHOL_SERVICE_COMMERCIAL_SAVE_REQUIRED/);
 assert.throws(()=>assertAlcoholServiceCommercialTransition({previous,records:[{status:"Confirmed"}],commercial:true}),/ALCOHOL_SERVICE_EXISTING_COMMERCIAL_REVIEW_REQUIRED/);
 assert.doesNotThrow(()=>assertAlcoholServiceCommercialTransition({shareWithClient:true,commercial:true}));
 assert.throws(()=>assertAlcoholServiceCommercialTransition({shareWithClient:true}),/ALCOHOL_SERVICE_INTEGRATION_PENDING/);
 for(const patch of [{partialSave:true},{approved:{}},{mixer:{status:"Client accepted"}}]){
  assert.throws(()=>assertAlcoholServiceCommercialTransition({commercial:true,...patch}),/ALCOHOL_SERVICE_INTEGRATION_PENDING/);
 }
});
