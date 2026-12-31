import test from "node:test";
import assert from "node:assert/strict";
import {alcoholLogisticsSettings,alcoholLogisticsQuote,alcoholLogisticsInput,alcoholChargeNotes} from "../public/alcohol-staff-logistics.mjs";
import {commercialQuoteScopes,commercialQuoteTerms} from "../drinks-commercial-quote.mjs";
import {buildCommercialPayload} from "../drinks-commercial-service.mjs";
import {projectCommercialQuoteRow} from "../drinks-commercial-client.mjs";
import {drinksPaymentSummary} from "../drinks-commercial-payments.mjs";
const session=(name,pax)=>({name,pax});
const input=(name,extra={})=>({name,tables:0,cocktails:0,minutes:0,wineWaiters:0,barStaff:null,mixologists:null,...extra});
test("bar minimum through 200 and guest ratio above 200",()=>{
 for(const [pax,count] of [[0,0],[1,2],[150,2],[200,2],[201,3],[225,3],[226,4]]){
  const q=alcoholLogisticsQuote({}, {transport:false,sessions:[input("Dinner")]},[session("Dinner",pax)],2000);
  assert.equal(q.sessions[0].bar,count);
 }
});
test("cocktail threshold, optional wine, per-event transport and VAT-inclusive prices",()=>{
 const q=alcoholLogisticsQuote({}, {transport:true,sessions:[
  input("Reception",{cocktails:3,minutes:179,tables:7}),
  input("Dinner",{cocktails:3,minutes:180,tables:7,wineWaiters:3})
 ]},[session("Reception",200),session("Dinner",226)],2000);
 assert.deepEqual(q.sessions.map(s=>[s.bar,s.mix,s.suggestedWine]),[[2,0,3],[4,3,3]]);
 assert.equal(q.lines.filter(l=>l.label==="Transport").length,1);
 assert.equal(q.grossPence,2*22500+4*22500+3*40000+3*20000+75000);
 assert.equal(q.netPence+q.vatPence,q.grossPence);
 assert.deepEqual(alcoholLogisticsQuote(q.settings,alcoholLogisticsInput(q),[session("Reception",200),session("Dinner",226)],2000),q);
});
test("invalid rates, missing sessions and ineligible mixologists are rejected",()=>{
 assert.throws(()=>alcoholLogisticsSettings({barRate:-1}));
 assert.throws(()=>alcoholLogisticsQuote({}, {transport:true,sessions:[]},[session("Dinner",10)],2000));
 assert.throws(()=>alcoholLogisticsQuote({}, {transport:false,sessions:[input("Dinner",{cocktails:2,minutes:179,mixologists:2})]},[session("Dinner",10)],2000));
});
test("approved commercial totals and Finance include the same separate service lines once",()=>{
 const sessions=[session("Dinner",200)],packages=[{id:"gold",name:"Gold",type:"alcohol",enabled:true,price:10}];
 const scope=commercialQuoteScopes({alcohol:{packageId:"gold",tableWine:false},soft:[]},packages,sessions)[0];
 const terms=commercialQuoteTerms(scope,{classification:"add-on",vatBasis:"inclusive",vatBasisPoints:2000,services:{transport:true,sessions:[input("Dinner",{cocktails:2,minutes:180,wineWaiters:1})]}});
 const payload=buildCommercialPayload(terms,{package:"Gold",wine:"Wine"},{package:"id",wine:"id"},"");
 const service=2*22500+2*40000+20000+75000;
 assert.equal(payload.amounts.grossPence,200*1000+service);
 const row={id:"id",event_id:"event",revision:1,status:"Confirmed",payload:JSON.stringify(payload)};
 const client=projectCommercialQuoteRow(row),finance=drinksPaymentSummary(row);
 assert.equal(client.grossPence,finance.grossPence);
 assert.equal(client.services.reduce((n,l)=>n+l.grossPence,0),service);
 assert.equal(finance.services.reduce((n,l)=>n+l.grossPence,0),service);
});

test("Alcohol cards publish conditional selling rates using package settings",()=>{
 const notes=alcoholChargeNotes({type:"alcohol",serviceSettings:{mixologistRate:45000,transportRate:80000}});
 assert.match(notes.join(" "),/£450 per person per session/);
 assert.match(notes.join(" "),/£800 per event/);
 assert.match(notes.join(" "),/3 hours or more/);
 assert.match(notes.join(" "),/include markup and VAT/);
 assert.deepEqual(alcoholChargeNotes({type:"soft"}),[]);
 assert.deepEqual(alcoholChargeNotes({type:"alcohol",chargeNotes:notes}),notes);
});
