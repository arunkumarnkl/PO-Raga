import test from "node:test";
import assert from "node:assert/strict";
import {createEventSoftOffer,customSoftBases,customSoftDraft,customSoftSelected,eventPackageOptions,assertCustomSoftSelection,customSoftPriceReviewKey} from "../event-custom-soft.mjs";
import {normalizePackageRequest,buildApprovedPackagePlan,packageProjection} from "../public/drinks-package-master.mjs";
const id="event-soft-00000000-0000-4000-8000-000000000001";
const group=(id,kind,choices,extra={})=>({id,name:id,kind,choices:choices.map(([label,ref])=>({label,ref})),fixed:false,limit:1,formula:{method:"existing-po",servingsPerGuest:null},...extra});
const soft={id:"gold-soft",name:"Gold Soft",type:"soft",enabled:true,price:7,duration:360,minGuests:0,mealAddOn:0,tableWineAddOn:0,groups:[group("fizzy","product",[["Cola","product:1"],["Lemonade","product:2"]]),group("cocktails","recipe",[["Martini","recipe:Martini"],["Mojito","recipe:Mojito"]]),group("mocktails","recipe",[["Virgin Mojito","recipe:Virgin Mojito"]])],included:[],notes:""};
const alcohol={id:"gold",type:"alcohol",name:"Gold",enabled:true,groups:[group("mixers","product",[["Tonic","product:3"]],{fixed:true})],mixerUpgrades:[{format:"Canned",mappings:[{groupId:"mixers",label:"Tonic",ref:"product:4"}] }]};
const packages=[soft,alcohol],options={products:[{id:"product:1",label:"Cola"},{id:"product:2",label:"Lemonade"},{id:"product:3",label:"Tonic"},{id:"product:4",label:"Canned tonic"}],recipes:[{id:"recipe:Martini",label:"Martini"},{id:"recipe:Mojito",label:"Mojito"},{id:"recipe:Virgin Mojito",label:"Virgin Mojito"}]};
const input={name:"Custom soft wedding",basis:soft.id,price:9.5,cost:4,groups:[{id:"fizzy",labels:["Cola","Lemonade"],limit:1},{id:"cocktails",labels:["Martini","Mojito"],limit:1}],mixerFormat:"Canned",mixerLabels:["Canned tonic"]};
const define=(offer=input)=>createEventSoftOffer({eventId:"event-soft",input:offer,packages,options,id});
const selection={alcohol:null,soft:[{session:"Lunch",packageId:id,selected:{fizzy:["Cola"],cocktails:["Martini"]},mixersRequired:true}],special:[]};
test("Custom Soft keeps mapped mixer format, recipe allowance and event prices private",()=>{
 const offer=define(),scoped=eventPackageOptions(packages,{eventCustomSoft:offer},"event-soft");
 assert.equal(offer.definition.price,9.5);assert.equal(offer.definition.manualCost,4);
 assert.equal(offer.definition.groups.find(g=>g.id==="mixers").choices[0].ref,"product:4");
 assert.equal(offer.definition.groups.some(g=>g.id==="mocktails"),false);
 assert.equal(packages.length,2);
 assert.throws(()=>eventPackageOptions(packages,{eventCustomSoft:offer},"different-event"),/INVALID_EVENT_CUSTOM_SOFT/);
 assert.throws(()=>normalizePackageRequest(selection,packages,["Lunch"]),/INVALID_PACKAGE/);
 const client=packageProjection([offer.definition],false)[0];assert.equal(client.price,undefined);assert.equal(client.manualCost,undefined);
 assert.deepEqual(customSoftBases(packages,options)[0].mixerFormats.map(x=>x.format),["Regular","Canned"]);
 assert.doesNotThrow(()=>assertCustomSoftSelection(normalizePackageRequest(selection,scoped,["Lunch"]),offer,[]));
 const plan=buildApprovedPackagePlan(selection,scoped,[{name:"Lunch",pax:100}],options);
 assert.deepEqual(plan.missing,[]);assert.deepEqual(plan.items.map(i=>i.ref).sort(),["product:1","product:4","recipe:Martini"]);
});
test("unmapped formats, noneligible drinks, invalid limits and unstated price/cost fail closed",()=>{
 for(const bad of [{...input,cost:null},{...input,price:"9.50"},{...input,mixerFormat:"Glass Btl"},{...input,mixerLabels:["Tonic"]},{...input,groups:[{id:"fizzy",labels:["Cola"],limit:2}]},{...input,groups:[{id:"fizzy",labels:["Unknown"],limit:1}]}])
  assert.throws(()=>define(bad),/CUSTOM_SOFT/);
 const offer=define(),scoped=eventPackageOptions(packages,{eventCustomSoft:offer},"event-soft");
 assert.throws(()=>normalizePackageRequest({...selection,soft:[{...selection.soft[0],mixersRequired:false}]},scoped,["Lunch"]),/CUSTOM_SOFT_MIXER_FORMAT_FIXED/);
 assert.throws(()=>normalizePackageRequest({...selection,soft:[{...selection.soft[0],selected:{fizzy:["Cola","Lemonade"]}}]},scoped,["Lunch"]),/INVALID_SELECTION_LIMIT_OR_OPTION/);
});
test("private custom soft draft selects one eligible meal and can be reused on other meals of the same event",()=>{
 const offer=define(),draft=customSoftDraft({previous:null,offer,packages,sessions:["Lunch","Dinner"],requests:[],masterRevision:5,session:"Lunch"});
 assert.equal(draft.classificationPending,true);assert.equal(draft.shareWithClient,false);
 assert.equal(draft.selection.soft[0].packageId,id);assert.deepEqual(draft.selection.soft[0].selected.mixers,["Canned tonic"]);
 const prior={selection:{alcohol:{packageId:"gold",selected:{mixers:["Tonic"]}},soft:[],special:[]}};
 assert.throws(()=>customSoftDraft({previous:prior,offer,packages,sessions:["Dinner"],requests:[],masterRevision:5,session:"Dinner"}),/COVERED_BY_ALCOHOL/);
 const covered={...selection,alcohol:{packageId:"gold"},soft:[{...selection.soft[0],session:"Dinner"}]};assert.equal(customSoftSelected(covered,offer),false);
});
test("price review key changes with meal, eligible choice or configured mixer and cost",async()=>{
 const offer=define(),key=await customSoftPriceReviewKey(selection,offer,[],[]);
 assert.match(key,/^[a-f0-9]{64}$/);
 assert.notEqual(await customSoftPriceReviewKey({...selection,soft:[{...selection.soft[0],session:"Dinner"}]},offer,[],[]),key);
 assert.notEqual(await customSoftPriceReviewKey({...selection,soft:[{...selection.soft[0],selected:{fizzy:["Lemonade"],cocktails:["Martini"]}}]},offer,[],[]),key);
 assert.notEqual(await customSoftPriceReviewKey(selection,{...offer,definition:{...offer.definition,manualCost:5}},[],[]),key);
});
