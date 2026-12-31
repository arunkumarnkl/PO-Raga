import test from "node:test";
import assert from "node:assert/strict";
import {alcoholLogisticsSettings,alcoholLogisticsQuote,alcoholLogisticsInput,alcoholChargeNotes,barLogisticsSessions,dinnerCocktailTiming,BAR_LOGISTICS_SLOT,eventBarSettings} from "../public/alcohol-staff-logistics.mjs";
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

test("Beverage cards publish event-wide rates and no dinner hours in proposals",()=>{
 const notes=alcoholChargeNotes({type:"alcohol",serviceSettings:{mixologistRate:45000,transportRate:80000}});
 assert.match(notes.join(" "),/£450 per person for eligible Dinner/);
 assert.match(notes.join(" "),/£800 once per event/);
 assert.match(notes.join(" "),/Reception only: no mixologist/);
 assert.doesNotMatch(notes.join(" "),/3 hours or more/);
 assert.match(notes.join(" "),/include markup and VAT/);
 assert.ok(alcoholChargeNotes({type:"soft"}).length);
 assert.deepEqual(alcoholChargeNotes({type:"soft",id:"no-drinks"}),[]);
 assert.deepEqual(alcoholChargeNotes({type:"alcohol",chargeNotes:notes}),notes);
});

test("event-wide Bar logistics uses actual evening selection, midnight cutoff and shared team",()=>{
 const sessions=[session("Breakfast",80),session("Reception",180),session("Dinner",200)];
 const packages=[{id:"standard-soft",name:"Standard Soft",type:"soft",price:10,enabled:true},{id:"gold",name:"Gold",type:"alcohol",price:20,enabled:true,groups:[{id:"cocktails",name:"Cocktails",kind:"recipe",limit:3,choices:[{label:"Mojito"}]}]}];
 const selection={alcohol:{packageId:"gold",selected:{cocktails:["Mojito"]}},soft:[{packageId:"standard-soft",session:"Breakfast"}]};
 const [scope]=commercialQuoteScopes(selection,packages,sessions,{eventWide:true,calc:{dinnerStart:"21:00",eventFinish:"01:30"}}).filter(x=>x.eventBar);
 assert.deepEqual(scope.sessions,[session("Reception",180),session("Dinner",200)]);
 assert.equal(scope.timing.minutes,180);assert.deepEqual(scope.cocktailCounts,{Reception:1,Dinner:1});
 const abc={classification:"add-on",vatBasis:"inclusive",vatBasisPoints:2000,services:{cocktailMode:"dinner",transport:true,sessions:[input("Reception",{cocktails:3}),input("Dinner",{cocktails:3})]}};
 const t=commercialQuoteTerms(scope,abc),q=t.services;
 assert.equal(q.grossPence,160000);assert.equal(q.lines.filter(x=>x.label==="Bar staff").length,1);
 assert.equal(q.lines.find(x=>x.label==="Bar staff").quantity,2);
 assert.equal(q.lines.find(x=>x.label==="Mixologist").quantity,1);
 const payload=buildCommercialPayload(t,{package:scope.name,wine:"Wine"},{package:"id",wine:"id"},"");
 assert.equal(payload.amounts.package.grossPence,160000);assert.equal(payload.amounts.grossPence,160000);
 const persisted={id:"id",event_id:"evt",revision:1,status:"Confirmed",payload:JSON.stringify(payload)};
 assert.equal(projectCommercialQuoteRow(persisted).grossPence,160000);
 assert.equal(drinksPaymentSummary(persisted).grossPence,160000);
 assert.equal(projectCommercialQuoteRow(persisted).eventBar,true);
 assert.equal(commercialQuoteTerms(scope,{...abc,services:{...abc.services,cocktailMode:"reception"}}).services.grossPence,120000);
 const [short]=commercialQuoteScopes(selection,packages,sessions,{eventWide:true,calc:{dinnerStart:"19:00",eventFinish:"22:30"}}).filter(x=>x.eventBar);
 assert.equal(short.timing.minutes,150);
 assert.equal(commercialQuoteTerms(short,abc).services.grossPence,120000);
 const [unknown]=commercialQuoteScopes(selection,packages,sessions,{eventWide:true,calc:{dinnerStart:"19:00"}}).filter(x=>x.eventBar);
 assert.throws(()=>commercialQuoteTerms(unknown,abc),/TIMING_REVIEW_REQUIRED/);
});
test("soft-only / client-supplied scopes have the same stable charge, excluding Breakfast",()=>{
 const sessions=[session("Breakfast",80),session("Lunch",150),session("Reception",180),session("Dinner",201)];
 const packages=[{id:"standard-soft",name:"Standard Soft",type:"soft",price:10,enabled:true},{id:"alternative",name:"Alternative",type:"soft",price:10,enabled:true}];
 const selection={alcohol:null,soft:sessions.map(s=>({session:s.name,packageId:"standard-soft"}))};
 const scope=commercialQuoteScopes(selection,packages,sessions,{eventWide:true}).find(x=>x.eventBar);
 const alternate=commercialQuoteScopes({...selection,soft:selection.soft.map(x=>({...x,packageId:"alternative"}))},packages,sessions,{eventWide:true}).find(x=>x.eventBar);
 assert.equal(scope.slot,alternate.slot);assert.equal(scope.packageId,alternate.packageId);assert.equal(scope.sessions.length,3);
 const t=commercialQuoteTerms(scope,{classification:"add-on",vatBasis:"inclusive",vatBasisPoints:2000,services:{cocktailMode:"none",transport:true,sessions:scope.sessions.map(s=>input(s.name))}});
 assert.equal(t.services.grossPence,187500); // Lunch 2, shared evening 3, one transport.
 assert.equal(t.services.lines.filter(x=>x.label==="Transport").length,1);
 assert.ok(!commercialQuoteScopes({soft:[{session:"Breakfast",packageId:"standard-soft"}]},packages,sessions,{eventWide:true}).some(x=>x.eventBar));
});
