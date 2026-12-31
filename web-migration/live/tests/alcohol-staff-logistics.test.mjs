import test from "node:test";
import assert from "node:assert/strict";
import {alcoholLogisticsSettings,alcoholLogisticsQuote,alcoholLogisticsInput} from "../public/alcohol-staff-logistics.mjs";
import {mountAlcoholLogisticsControls} from "../public/alcohol-logistics-ui.mjs";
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

test("actual selected cocktail varieties replace a stale maximum on preview and save",()=>{
 const sessions=[session("Reception",200)];
 const packages=[{id:"gold",name:"Gold",type:"alcohol",enabled:true,price:10,groups:[
  {id:"cocktails",name:"Cocktails",kind:"recipe",limit:3,choices:[{label:"Mojito"},{label:"Martini"},{label:"Daiquiri"}]},
  {id:"mocktails",name:"Mocktails",kind:"recipe",choices:[{label:"Virgin Mojito"}]}
 ]}];
 const selection={alcohol:{packageId:"gold",selected:{cocktails:["Mojito"],mocktails:["Virgin Mojito"]}},soft:[]};
 const terms={classification:"add-on",vatBasis:"inclusive",vatBasisPoints:2000};
 const [scope]=commercialQuoteScopes(selection,packages,sessions,{});
 assert.deepEqual(scope.cocktailCounts,{Reception:1});
 for(const [minutes,mix,gross] of [[179,0,45000],[180,1,85000]]){
  const quote=commercialQuoteTerms(scope,{...terms,services:{transport:false,sessions:[input("Reception",{cocktails:3,minutes})]}}).services;
  assert.equal(quote.sessions[0].cocktails,1);
  assert.equal(quote.sessions[0].mix,mix);
  assert.equal(quote.grossPence,gross);
  assert.equal(quote.lines.filter(x=>x.label==="Mixologist").reduce((n,x)=>n+x.grossPence,0),mix*40000);
 }
});
test("actual service picks, custom cocktails and per-session scope; no limit charged",()=>{
 const sessions=[session("Reception",200),session("Dinner",200)];
 const packages=[{id:"gold",name:"Gold",type:"alcohol",enabled:true,price:10,groups:[]}];
 const selection={alcohol:{packageId:"gold",selected:{},recipeService:"reception"},soft:[]};
 const policy={cocktailMax:3,cocktails:["one"],mocktailMax:3,mocktails:["mocktail"],sharedSessions:["Reception","Dinner"],earlyExceptions:[]};
 const [scope]=commercialQuoteScopes(selection,packages,sessions,{alcoholService:policy,customRecipes:[{id:"custom1",type:"Cocktail"},{id:"custom2",type:"Mocktail"}]});
 assert.deepEqual(scope.cocktailCounts,{Reception:2,Dinner:0});
 const terms={classification:"add-on",vatBasis:"inclusive",vatBasisPoints:2000,services:{transport:false,sessions:[input("Reception",{cocktails:3,minutes:180,mixologists:1}),input("Dinner",{cocktails:3,minutes:180})]}};
 const quote=commercialQuoteTerms(scope,terms).services;
 assert.deepEqual(quote.sessions.map(s=>[s.cocktails,s.suggestedMix,s.mix]),[[2,2,1],[0,0,0]]);
 const [empty]=commercialQuoteScopes(selection,packages,sessions,{alcoholService:{...policy,cocktails:[]}});
 assert.deepEqual(empty.cocktailCounts,{Reception:0,Dinner:0});
 assert.equal(commercialQuoteTerms(empty,{...terms,services:{transport:false,sessions:[input("Reception",{cocktails:3,minutes:180}),input("Dinner",{cocktails:3,minutes:180})]}}).services.lines.some(l=>l.label==="Mixologist"),false);
});

test("quote controls display the server's actual count and update the 3-hour suggestion",()=>{
 class Element{
  constructor(tag,doc){this.tagName=tag;this.ownerDocument=doc;this.children=[];this._value="";this.listeners={};}
  append(n){n.parentElement=this;this.children.push(n);}
  set value(v){this._value=String(v??"");}get value(){return this._value;}
  addEventListener(name,fn){this.listeners[name]=fn;}
  reportValidity(){return true;}
 }
 const doc={createElement:tag=>new Element(tag,doc)},host=doc.createElement("div");
 const controls=mountAlcoholLogisticsControls(host,{name:"Gold",sessions:[session("Reception",200)],cocktailCounts:{Reception:1},savedTerms:{services:{transport:false,sessions:[input("Reception",{cocktails:3,minutes:180})]}}});
 const all=n=>[n,...n.children.flatMap(all)],find=label=>all(host).find(n=>n.tagName==="input"&&n.parentElement.textContent===label);
 const cocktails=find("Cocktail varieties"),minutes=find("Cocktail service minutes");
 assert.equal(cocktails.value,"1");assert.equal(cocktails.readOnly,true);
 for(const [duration,count] of [[179,0],[180,1]]){
  minutes.value=duration;minutes.parentElement.parentElement.listeners.input();
  assert.ok(all(host).some(n=>n.textContent==="Suggested · 2 bar staff · "+count+" mixologists · 0 wine waiters"));
  const row=controls.read().sessions[0];assert.equal(row.cocktails,1);assert.equal(row.minutes,duration);
 }
});
