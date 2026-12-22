import test from "node:test";
import assert from "node:assert/strict";
import {createEventAlcoholOffer,eventScopedPackages,customAlcoholDraft,assertCustomAlcoholRecipeLimits,customAlcoholPriceReviewKey,customAlcoholBases} from "../event-custom-alcohol.mjs";
import {normalizePackageRequest,buildApprovedPackagePlan,packageProjection} from "../public/drinks-package-master.mjs";
const id="event-alcohol-00000000-0000-4000-8000-000000000000";
const make=(id,kind,choices,extra={})=>({id,name:id,kind,fixed:false,limit:1,choices:choices.map(([label,ref])=>({label,ref})),formula:{method:"existing-po",servingsPerGuest:null},...extra});
const basis={id:"gold",name:"Gold",type:"alcohol",enabled:true,price:20,duration:360,minGuests:0,mealAddOn:0,tableWineAddOn:0,included:[],notes:"",groups:[
 make("spirits","product",[["Gin","product:1"],["Vodka","product:2"],["Unknown",""]]),
 make("mixers","product",[["Tonic","product:3"]],{fixed:true}),
 make("cocktails","recipe",[["Martini","recipe:Martini"],["Mojito","recipe:Mojito"]]),
 make("mocktails","recipe",[["Virgin Mojito","recipe:Virgin Mojito"]])
]};
const options={products:[{id:"product:1",label:"Gin"},{id:"product:2",label:"Vodka"},{id:"product:3",label:"Tonic"}],recipes:[{id:"recipe:Martini",label:"Martini"},{id:"recipe:Mojito",label:"Mojito"},{id:"recipe:Virgin Mojito",label:"Virgin Mojito"}],recipeProducts:[{id:"1",alcoholic:true},{id:"2",alcoholic:true},{id:"3",alcoholic:false}]};
const input={basis:"gold",name:"Bespoke evening",price:18.5,cost:7.25,groups:[{id:"spirits",labels:["Gin","Vodka"],limit:1},{id:"mixers",labels:["Tonic"],limit:1},{id:"cocktails",labels:["Martini","Mojito"],limit:1}]};
const define=(offer=input)=>createEventAlcoholOffer({eventId:"event-a",input:offer,packages:[basis],options,id});
const selection={alcohol:{packageId:id,selected:{spirits:["Gin"],cocktails:["Martini"]}},soft:[],special:[]};
const sessions=[{name:"Dinner",pax:100}];
test("a custom offer is private to its event and does not modify the shared master",()=>{
 const before=JSON.stringify(basis),offer=define(),master=[basis];
 assert.equal(offer.definition.manualCost,7.25);assert.equal(offer.definition.price,18.5);
 assert.equal(eventScopedPackages(master,offer,"event-a").length,2);
 assert.equal(master.length,1);assert.equal(JSON.stringify(basis),before);
 assert.throws(()=>eventScopedPackages(master,offer,"event-b"),/INVALID_EVENT_CUSTOM_ALCOHOL/);
 assert.throws(()=>normalizePackageRequest(selection,master,["Dinner"]),/INVALID_PACKAGE/);
 const client=packageProjection(eventScopedPackages(master,offer,"event-a"),false).find(x=>x.id===id);
 assert.equal(client.manualCost,undefined);assert.equal(client.price,undefined);
 assert.equal(client.groups.some(x=>x.id==="mocktails"),false);
 assert.deepEqual(client.groups.find(x=>x.id==="spirits").choices.map(x=>x.label),["Gin","Vodka"]);
 assert.equal(customAlcoholBases(master,options)[0].groups[0].choices.find(x=>x.label==="Unknown").mapped,false);
});
test("only explicitly priced, mapped choices from an existing tier are accepted",()=>{
 for(const price of [null,"18",NaN,18.555,-1])assert.throws(()=>define({...input,price}),/PRICE_AND_COST/);
 assert.throws(()=>define({...input,cost:null}),/PRICE_AND_COST/);
 for(const groups of [
 [{id:"unknown",labels:["Gin"],limit:1},input.groups[1]],
 [{id:"spirits",labels:["Gin"],limit:2},input.groups[1]],
 [{id:"spirits",labels:["Vodka","Vodka"],limit:1},input.groups[1]],
 [{id:"spirits",labels:["Unknown"],limit:1},input.groups[1]],
 input.groups.filter(g=>g.id!=="mixers"),
 [input.groups[1]]
 ])assert.throws(()=>define({...input,groups}),/CUSTOM_ALCOHOL/);
});
test("draft is unshared, classification pending and selections strictly obey the configured limit",()=>{
 const offer=define(),draft=customAlcoholDraft({previous:null,offer,packages:[basis],sessions:["Dinner"],requests:[],masterRevision:4});
 assert.equal(draft.shareWithClient,false);assert.equal(draft.classificationPending,true);
 assert.equal(draft.selection.alcohol.packageId,id);assert.equal(draft.masterRevision,4);
 assert.deepEqual(draft.selection.alcohol.selected.mixers,["Tonic"]);
 const scoped=eventScopedPackages([basis],offer,"event-a");
 assert.throws(()=>normalizePackageRequest({...selection,alcohol:{...selection.alcohol,selected:{spirits:["Gin","Vodka"]}}},scoped,["Dinner"]),/INVALID_SELECTION_LIMIT_OR_OPTION/);
 const plan=buildApprovedPackagePlan(selection,scoped,sessions,options);
 assert.deepEqual(plan.missing,[]);assert.deepEqual(plan.items.map(x=>x.ref).sort(),["product:1","product:3","recipe:Martini"]);
 assert.equal(plan.scopes[0].packageId,id);
 assert.equal(plan.scopes[0].price,18.5);
});
test("custom-made cocktails consume the configured choice allowance and cannot enter an absent category",()=>{
 const offer=define(),withoutRecipe={...selection,alcohol:{...selection.alcohol,selected:{spirits:["Gin"]}}},recipes=[{type:"Cocktail",name:"Custom"}];
 assert.doesNotThrow(()=>assertCustomAlcoholRecipeLimits(withoutRecipe,offer,recipes,{complete:true}));
 assert.throws(()=>assertCustomAlcoholRecipeLimits(selection,offer,recipes),/RECIPE_LIMIT_EXCEEDED/);
 assert.throws(()=>assertCustomAlcoholRecipeLimits(withoutRecipe,offer,[{type:"Mocktail"}]),/RECIPE_LIMIT_EXCEEDED/);
 assert.throws(()=>assertCustomAlcoholRecipeLimits(withoutRecipe,offer,[],{complete:true}),/RECIPE_SELECTION_INCOMPLETE/);
 const plan=buildApprovedPackagePlan(withoutRecipe,eventScopedPackages([basis],offer,"event-a"),sessions,{...options,eventCustomAlcoholId:id,eventCustomRecipes:recipes});
 assert.deepEqual(plan.missing,[]);
});
test("the commercial review fingerprint changes with selected products, offer cost, price and custom recipes",async()=>{
 const offer=define(),key=await customAlcoholPriceReviewKey(selection,offer,[],[]);
 assert.match(key,/^[a-f0-9]{64}$/);
 for(const args of [
 [{...selection,alcohol:{...selection.alcohol,selected:{spirits:["Vodka"],cocktails:["Martini"]}}},offer,[],[]],
 [selection,{...offer,definition:{...offer.definition,manualCost:8}},[],[]],
 [selection,offer,[{packageId:id,price:20}],[]],
 [selection,offer,[],[{type:"Cocktail",name:"Custom"}]]
 ])assert.notEqual(await customAlcoholPriceReviewKey(...args),key);
});
