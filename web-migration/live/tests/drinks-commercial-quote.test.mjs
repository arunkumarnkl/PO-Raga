import test from "node:test";
import assert from "node:assert/strict";
import {commercialQuoteScopes,previewCommercialQuote} from "../drinks-commercial-quote.mjs";
const packages=[
 {id:"gold",name:"Gold",type:"alcohol",price:15,tableWineAddOn:2},
 {id:"soft",name:"Soft",type:"soft",price:5},
 {id:"no-drinks",name:"No drinks",type:"soft",price:null},
 {id:"table-only",name:"Table only",type:"soft",price:null}
];
const sessions=[{name:"Lunch",pax:200},{name:"Reception",pax:300},{name:"Dinner",pax:300}];
const selection={alcohol:{packageId:"gold",tableWine:true},soft:[{session:"Lunch",packageId:"soft"},{session:"Dinner",packageId:"soft"}]};
const input={classification:"add-on",wineClassification:"add-on",vatBasis:"exclusive",vatBasisPoints:2000};
test("shared alcohol scope, covered soft exclusion, and separate wine charge",()=>{
 const rows=commercialQuoteScopes(selection,packages,sessions);
 assert.equal(rows.length,2);
 assert.equal(rows[0].slot,"shared");
 assert.equal(rows[0].pax,300);
 assert.equal(rows[1].slot,"Lunch");
 const quote=previewCommercialQuote(rows[0],input);
 assert.equal(quote.package.netPence,450000);
 assert.equal(quote.wine.netPence,60000);
 assert.equal(quote.grossPence,612000);
 assert.equal(previewCommercialQuote(rows[0],{...input,classification:"contract"}).grossPence,72000);
 assert.equal(previewCommercialQuote(rows[0],{...input,vatBasis:"inclusive"}).grossPence,510000);
});
test("require commercial classification, override justification and upgrade baseline review",()=>{
 const [scope]=commercialQuoteScopes(selection,packages,sessions);
 assert.throws(()=>previewCommercialQuote(scope,{...input,classification:""}),/DRINKS_CLASSIFICATION_REQUIRED/);
 assert.throws(()=>previewCommercialQuote(scope,{...input,paxOverride:250}),/DRINKS_PAX_OVERRIDE_REASON_REQUIRED/);
 assert.throws(()=>previewCommercialQuote(scope,input,{packageId:"prior",terms:{}}),/DRINKS_UPGRADE_BASELINE_REVIEW_REQUIRED/);
 const [different]=commercialQuoteScopes(selection,packages,sessions.map(s=>s.name==="Dinner"?{...s,pax:250}:s));
 assert.equal(different.paxReview,true);
 const split=previewCommercialQuote(different,input);assert.equal(split.package.pax,300);assert.equal(split.wine.pax,250);assert.equal(split.wine.netPence,50000);
});
test("no-drinks is excluded and missing master price is not treated as a free add-on",()=>{
 const rows=commercialQuoteScopes({soft:[{session:"Reception",packageId:"no-drinks"},{session:"Lunch",packageId:"table-only"}]},packages,sessions);
 assert.equal(rows.length,1);
 assert.throws(()=>previewCommercialQuote(rows[0],input),/DRINKS_PACKAGE_PRICE_REQUIRED/);
 assert.equal(previewCommercialQuote(rows[0],{...input,classification:"contract"}).grossPence,0);
});

test("upgrade charges use confirmed contract baseline and retain cumulative paid add-on basis",()=>{
 const [scope]=commercialQuoteScopes(selection,packages,sessions);
 const upgraded={...scope,packageId:"diamond",ratePence:2000};
 const prior={packageId:"gold",status:"Confirmed",terms:{classification:"contract",ratePence:1500,vatBasis:"exclusive",vatBasisPoints:2000}};
 const q=previewCommercialQuote(upgraded,input,prior);assert.equal(q.package.netPence,150000);
 const later={...upgraded,packageId:"platinum",ratePence:2500};
 assert.equal(previewCommercialQuote(later,input,{packageId:"diamond",status:"Confirmed",terms:{...prior.terms,classification:"add-on",ratePence:2000,upgradeBaselinePence:1500}}).package.netPence,300000);
 assert.throws(()=>previewCommercialQuote(upgraded,{...input,vatBasis:"inclusive"},prior),/DRINKS_UPGRADE_BASELINE_REVIEW_REQUIRED/);
 assert.throws(()=>previewCommercialQuote(upgraded,input,{...prior,status:"Provisional"}),/DRINKS_UPGRADE_BASELINE_REVIEW_REQUIRED/);
});
