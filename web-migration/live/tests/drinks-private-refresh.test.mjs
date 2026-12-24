import test from "node:test";
import assert from "node:assert/strict";
import {refreshUncommittedDrinksDraft} from "../drinks-private-refresh.mjs";
const context={masterRevision:4,packages:[],sessions:["Dinner"],requests:[]};
const draft={selection:{alcohol:null,soft:[],special:[]},customRecipes:[],masterRevision:3,shareWithClient:false,showPrices:false,status:"Draft"};
test("refresh preserves an unshared draft and requires review",()=>{
 const result=refreshUncommittedDrinksDraft(draft,context);
 assert.equal(result.masterRevision,4);assert.equal(result.classificationPending,true);
 assert.equal(result.shareWithClient,false);assert.equal(draft.masterRevision,3);
});
test("protected or invalid drafts cannot be refreshed",()=>{
 for(const change of [{shareWithClient:true},{status:"Approved"},{commercialWrite:{}},{eventCustomAlcohol:{}},{priceOverrides:[{}]},{customRecipes:[{}]},{selection:{alcohol:{packageId:"missing",selected:{}},soft:[],special:[]}}]){
  assert.throws(()=>refreshUncommittedDrinksDraft({...draft,...change},context),/DRINKS_PRIVATE_REFRESH_REVIEW_REQUIRED/);
 }
});
