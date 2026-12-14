import test from "node:test";
import assert from "node:assert/strict";
import {commercialQuoteScopes,previewCommercialQuote} from "../drinks-commercial-quote.mjs";
import {prepareCommercialDraft} from "../drinks-commercial-draft.mjs";
import {authorizeDrinksDiscountChange} from "../drinks-package-commercial.mjs";

const event={sessions:[{name:"Reception",pax:300},{name:"Dinner",pax:250}]};
const scopes=commercialQuoteScopes({alcohol:{packageId:"gold",tableWine:true}},[{id:"gold",name:"Gold",type:"alcohol",price:15,tableWineAddOn:2}],event.sessions);
const input={type:"alcohol",slot:"shared",classification:"add-on",wineClassification:"add-on",expectedCommercialRevision:0,vatBasis:"exclusive",vatBasisPoints:2000,discount:{kind:"percent",value:1000},wineDiscount:{kind:"fixed",value:5000},overrideReason:"Planner approved 10% and £50 wine discount"};
const make=(override={})=>prepareCommercialDraft({event,scopes,inputs:[input],records:[],legacyExtras:[],actor:{id:"planner-1",role:"Planner",plannerDiscountAuthorised:true},planningRevision:1,draftRevision:1,...override});

test("authorised Planner sets package and wine discount on the same atomic draft",()=>{
 const r=make(),row=r.rows[0];
 assert.equal(row.status,"Provisional");
 assert.equal(row.payload.terms.pax,300);
 assert.equal(row.payload.terms.wine.pax,250);
 assert.equal(row.payload.amounts.package.netPence,405000);
 assert.equal(row.payload.amounts.wine.netPence,45000);
 assert.equal(row.payload.amounts.grossPence,540000);
 assert.equal(row.payload.reason,input.overrideReason);
 assert.deepEqual(row.payload.amounts,previewCommercialQuote(scopes[0],input));
});
test("authorisation must be established by the server and discount changes require a reason",()=>{
 assert.throws(()=>make({actor:{id:"planner-2",role:"Planner"}}),/DRINKS_DISCOUNT_ROLE_FORBIDDEN/);
 assert.throws(()=>make({actor:{id:"client",role:"Client",plannerDiscountAuthorised:true}}),/ROLE_FORBIDDEN/);
 assert.throws(()=>authorizeDrinksDiscountChange("Client",{},input,{plannerAuthorised:true}),/DRINKS_DISCOUNT_ROLE_FORBIDDEN/);
 assert.throws(()=>make({inputs:[{...input,overrideReason:""}]}),/DRINKS_DISCOUNT_REASON_REQUIRED/);
 assert.throws(()=>make({inputs:[{...input,discount:{kind:"percent",value:10001}}]}),/INVALID_DRINKS_COMMERCIAL_INPUT/);
});
test("omitted discount preserves saved value; explicit null is a reviewed removal",()=>{
 const prior=make().rows[0],records=[{id:prior.id,revision:1,scope_type:"alcohol",scope_slot:"shared",package_id:"gold",status:"Provisional",payload:JSON.stringify(prior.payload)}];
 const {discount,wineDiscount,...rest}=input;
 const kept=make({records,inputs:[{...rest,expectedCommercialRevision:1}]}).rows[0];
 assert.deepEqual(kept.payload.terms.discount,discount);
 assert.deepEqual(kept.payload.terms.wine.discount,wineDiscount);
 const removed=make({records,inputs:[{...rest,expectedCommercialRevision:1,discount:null,wineDiscount:null}]}).rows[0];
 assert.equal(removed.payload.terms.discount,null);
 assert.equal(removed.payload.terms.wine.discount,null);
 assert.deepEqual(removed.payload.financeIds,prior.payload.financeIds);
});
