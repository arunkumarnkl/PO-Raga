import test from "node:test";
import assert from "node:assert/strict";
import {normalizeEventAlcoholService,partitionAlcoholRequirements,validateSavedAlcoholService,resolveDraftAlcoholService,validateAlcoholServicePackage} from "../drinks-alcohol-service-policy.mjs";

const products=[{id:"vodka",alcoholic:true},{id:"gin",alcoholic:true},{id:"juice",alcoholic:false}];
const recipes=[{id:"recipe:A",category:"Vodka"},{id:"recipe:B",category:"Mocktails"}];
const ctx={sessions:["Breakfast","Reception","Dinner"],products,recipes};
const draft={source:"client",overrides:[{productId:"gin",source:"ragasaan"}],cocktailMax:2,mocktailMax:1,cocktails:["recipe:A"],mocktails:["recipe:B"]};

test("client alcohol default and individual Ragasaan override keep Reception/Dinner shared",()=>{
 const policy=normalizeEventAlcoholService(draft,ctx);
 assert.deepEqual(policy.sharedSessions,["Reception","Dinner"]);
 const rows=[{productId:"vodka",quantity:10},{productId:"gin",quantity:4},{productId:"juice",quantity:15}];
 const result=partitionAlcoholRequirements(rows,products,policy);
 assert.deepEqual(result.procurement,rows.slice(1));
 assert.deepEqual(result.external,[{...rows[0],supplySource:"client"}]);
 assert.deepEqual(result.unassigned,[]);
 assert.equal(rows[0].quantity,10);
});
test("planner limits are maxima and apply to master and custom choices together",()=>{
 assert.doesNotThrow(()=>normalizeEventAlcoholService({...draft,cocktails:[]},ctx));
 assert.throws(()=>normalizeEventAlcoholService({...draft,cocktailMax:0},ctx),/DRINK_CHOICE_LIMIT_EXCEEDED/);
 assert.throws(()=>normalizeEventAlcoholService(draft,{...ctx,customRecipes:[{type:"Cocktail"},{type:"Cocktail"}]}),/DRINK_CHOICE_LIMIT_EXCEEDED/);
 assert.throws(()=>normalizeEventAlcoholService({...draft,cocktails:["recipe:B"]},ctx),/INVALID_DRINK_RECIPE_CHOICE/);
});
test("early meal exceptions require an existing meal and explicit planner selection",()=>{
 assert.throws(()=>normalizeEventAlcoholService(draft,{...ctx,sessions:["Breakfast"]}),/DRINK_SERVICE_SESSION_REQUIRED/);
 const policy=normalizeEventAlcoholService({...draft,earlyExceptions:["Breakfast"]},{...ctx,sessions:["Breakfast"]});
 assert.deepEqual(policy.earlyExceptions,["Breakfast"]);
 assert.deepEqual(policy.sharedSessions,[]);
 assert.throws(()=>normalizeEventAlcoholService({...draft,earlyExceptions:["Hi Tea"]},ctx),/INVALID_EARLY_DRINKS_EXCEPTION/);
});
test("only alcohol products may be overridden; unavailable products fail closed",()=>{
 assert.throws(()=>normalizeEventAlcoholService({...draft,overrides:[{productId:"juice",source:"client"}]},ctx),/INVALID_ALCOHOL_PRODUCT_OVERRIDE/);
 assert.throws(()=>normalizeEventAlcoholService({...draft,source:"none",overrides:[]},ctx),/COCKTAIL_ALCOHOL_SOURCE_REQUIRED/);
 assert.throws(()=>normalizeEventAlcoholService(draft,{...ctx,alcoholPackage:true}),/ALCOHOL_PACKAGE_REQUIRES_RAGASAAN_DEFAULT/);
 assert.throws(()=>partitionAlcoholRequirements([{productId:"unknown"}],products,normalizeEventAlcoholService(draft,ctx)),/UNVERIFIED_DRINK_PRODUCT/);
});
test("unassigned alcohol must remain visible for review, never silently ordered",()=>{
 const policy=normalizeEventAlcoholService({source:"none",cocktailMax:0,mocktailMax:0},ctx);
 const result=partitionAlcoholRequirements([{productId:"vodka",quantity:3}],products,policy);
 assert.deepEqual(result.procurement,[]);
 assert.deepEqual(result.unassigned,[{productId:"vodka",quantity:3,supplySource:"none"}]);
});

test("canonical draft policy round trips without altering existing events",()=>{
 const policy=normalizeEventAlcoholService(draft,ctx);
 assert.deepEqual(validateSavedAlcoholService(JSON.parse(JSON.stringify(policy)),ctx),policy);
 assert.deepEqual(resolveDraftAlcoholService({previous:policy,context:ctx,planner:false}),policy);
 assert.equal(resolveDraftAlcoholService({context:ctx,planner:false}),null);
 assert.throws(()=>validateSavedAlcoholService(policy,{...ctx,sessions:["Reception"]}),/DRINK_SERVICE_SESSIONS_CHANGED/);
 assert.throws(()=>resolveDraftAlcoholService({input:draft,context:ctx,planner:false}),/PLANNER_ALCOHOL_SERVICE_REQUIRED/);
 assert.throws(()=>resolveDraftAlcoholService({input:draft,context:ctx,planner:true,partialSave:true}),/PLANNER_ALCOHOL_SERVICE_REQUIRED/);
 assert.throws(()=>resolveDraftAlcoholService({input:null,previous:policy,context:ctx,planner:true}),/ALCOHOL_SERVICE_REMOVAL_REQUIRES_REVIEW/);
});
test("mixer service covers all Reception and Dinner sessions and needs a policy",()=>{
 const policy=normalizeEventAlcoholService(draft,ctx);
 const row=session=>({session,packageId:"soft-drinks-mixers",mixersRequired:true});
 const selection={alcohol:null,soft:[row("Reception"),row("Dinner")]};
 assert.doesNotThrow(()=>validateAlcoholServicePackage(selection,policy,ctx.sessions));
 assert.throws(()=>validateAlcoholServicePackage(selection,null,ctx.sessions),/ALCOHOL_SERVICE_CONFIGURATION_REQUIRED/);
 assert.throws(()=>validateAlcoholServicePackage({...selection,soft:[row("Dinner")]},policy,ctx.sessions),/SHARED_RECEPTION_DINNER_SERVICE_REQUIRED/);
 assert.throws(()=>validateAlcoholServicePackage({...selection,soft:[row("Breakfast")]},policy,ctx.sessions),/INVALID_MIXER_SERVICE_SESSION/);
});
