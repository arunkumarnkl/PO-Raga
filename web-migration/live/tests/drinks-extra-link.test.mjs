import test from "node:test";
import assert from "node:assert/strict";
import {linkDrinksExtra} from "../drinks-extra-link.mjs";
const gold={packageId:"gold",name:"Gold",type:"alcohol",sessions:["Reception","Dinner"],price:16.99};
const diamond={...gold,packageId:"diamond",name:"Diamond",price:19.99};
const event={id:"event-1",approvedDrinksPackages:{scopes:[gold]}};
const extra={id:"extra-1",event_id:event.id,category:"Package Upgrade",client_status:"Accepted",revision:2,quantity:300,units:1,unit_sale_pence:250};
const link={extraId:extra.id,extraRevision:2,packageId:"diamond",sessions:["Reception","Dinner"]};
test("Accepted manually priced upgrade links one existing sale without altering package prices or PO items",()=>{
 const plan={scopes:[diamond],items:[{ref:"product:1",sessions:["Dinner"]}]};
 const r=linkDrinksExtra(event,plan,extra,link);
 assert.equal(r.plan.scopes[0].extraSaleId,extra.id);
 assert.equal(r.plan.scopes[0].saleSource,"post-contract");
 assert.equal(r.plan.scopes[0].price,19.99);
 assert.equal(extra.unit_sale_pence,250);
 assert.deepEqual(r.plan.items,plan.items);
 assert.equal(r.history.length,1);
 assert.equal(event.approvedDrinksPackages.scopes[0].name,"Gold");
});
test("Wrong event, stale, unaccepted, unrelated or repeated sale is rejected",()=>{
 const plan={scopes:[diamond]};
 for(const x of [{event_id:"other"},{client_status:"Draft"},{revision:3},{category:"Food"},{units:2}])
  assert.throws(()=>linkDrinksExtra(event,plan,{...extra,...x},link),/ACCEPTED_DRINKS_EXTRA_REQUIRED/);
 assert.throws(()=>linkDrinksExtra({...event,appliedDrinksExtras:[{extraId:extra.id}]},plan,extra,link),/DRINKS_EXTRA_ALREADY_APPLIED/);
 assert.throws(()=>linkDrinksExtra(event,{scopes:[gold]},extra,{...link,packageId:"gold"}),/DRINKS_EXTRA_MUST_LINK_CHANGED_PACKAGE/);
 assert.throws(()=>linkDrinksExtra(event,plan,extra,{...link,sessions:["Dinner"]}),/DRINKS_EXTRA_MUST_LINK_CHANGED_PACKAGE/);
});
test("Reapproval retains linked source and prevents silent replacement or removal",()=>{
 const applied=linkDrinksExtra(event,{scopes:[diamond]},extra,link);
 const current={...event,approvedDrinksPackages:applied.plan,appliedDrinksExtras:applied.history};
 assert.equal(linkDrinksExtra(current,{scopes:[diamond]},null,null).plan.scopes[0].extraSaleId,extra.id);
 assert.throws(()=>linkDrinksExtra(current,{scopes:[gold]},null,null),/LINKED_PACKAGE_CHANGE_REQUIRES_EXTRA_REVIEW/);
 assert.throws(()=>linkDrinksExtra(current,{scopes:[]},null,null),/LINKED_PACKAGE_CHANGE_REQUIRES_EXTRA_REVIEW/);
 const platinum={...diamond,packageId:"platinum",name:"Platinum"};
 const next={...extra,id:"extra-2",revision:1};
 const r=linkDrinksExtra(current,{scopes:[platinum]},next,{...link,extraId:next.id,extraRevision:1,packageId:"platinum"});
 assert.equal(r.history.length,2);assert.equal(r.plan.scopes[0].extraSaleId,next.id);
});
test("One accepted soft package sale can cover several separately selected meal scopes",()=>{
 const lunch={packageId:"gold-soft",name:"Gold Soft",type:"soft",sessions:["Lunch"],price:6.5};
 const breakfast={...lunch,sessions:["Breakfast"]};
 const soft={...extra,category:"Drinks"};
 const r=linkDrinksExtra({id:event.id},{scopes:[lunch,breakfast]},soft,{...link,packageId:"gold-soft",sessions:["Breakfast","Lunch"]});
 assert.equal(r.history.length,1);assert.ok(r.plan.scopes.every(s=>s.extraSaleId===extra.id));
});
