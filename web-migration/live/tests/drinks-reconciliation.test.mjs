import test from 'node:test';
import assert from 'node:assert/strict';
import {projectDrinksPO,compareDrinksInputs,drinksReconciliationMarkup} from '../public/drinks-reconciliation.mjs';
const event={id:'e1',date:'2026-12-01',venueId:'v1',no:'12',hall:'Main'};
const sessions=[{name:'Lunch',pax:120,hall:'Main',pack:'Full'},{name:'Dinner',pax:220,hall:'Other',pack:'Table drinks'}];
const source={sessions,arrivalTime:'10:00',drinkSupplier:'Supplier A',drinkOrder:'Ordered',drinksPO:{linked:true,status:'Issued'}};
const info={...event,arrivalTime:'10:00',eventNo:'12',sessions};
test('Expose only linked status, never PO identity, prices or quantities',()=>{
 assert.deepEqual(projectDrinksPO({po:{id:'secret',status:'Ready',items:[1],total:99}}),{linked:true,status:'Ready'});
 assert.deepEqual(projectDrinksPO({po:null}),{linked:false,status:null});
 assert.deepEqual(projectDrinksPO({po:{status:'<unsafe>'}}),{linked:true,status:'Unknown'});
});
test('Matching inputs are not certification that an issued order is current',()=>{
 const r=compareDrinksInputs(event,source,info);assert.equal(r.state,'matching');assert.equal(r.poStatus,'Issued');
 assert.match(drinksReconciliationMarkup(event,source,info),/does not certify the supplier PO is current/);
});
test('Detect changed guest counts, hall, package and order-relevant event metadata without mutating anything',()=>{
 const other={...info,arrivalTime:'11:00',sessions:[{...sessions[0],pax:140,pack:'No drinks',hall:'Another'},sessions[1]]};
 const before=JSON.stringify([event,source,other]);const r=compareDrinksInputs(event,source,other);
 assert.equal(r.state,'differences');assert.deepEqual(r.changes.map(c=>c.kind),['arrival','session']);assert.equal(JSON.stringify([event,source,other]),before);
});
test('Repeated meal names and removed or reordered sessions remain distinct',()=>{
 const repeated={...source,sessions:[sessions[0],{...sessions[1],name:'Lunch'}]};
 const r=compareDrinksInputs(event,repeated,{...info,sessions:[repeated.sessions[1]]});assert.equal(r.changes.filter(c=>c.kind==='session').length,2);
});
test('Missing package, invalid counts, missing source or unsaved sheet cannot be classified as matching',()=>{
 for(const x of [null,{...info,sessions:[{...sessions[0],pack:''}]},{...info,sessions:[{...sessions[0],pax:-1}]}])assert.equal(compareDrinksInputs(event,source,x).state,'unavailable');
 assert.equal(compareDrinksInputs(event,null,info).state,'unavailable');assert.equal(drinksReconciliationMarkup(event,null,info),'');
});
test('Needs review status remains visible and text is escaped; panel cannot issue or save an order',()=>{
 const r=drinksReconciliationMarkup(event,{...source,drinkSupplier:'<script>alert(1)</script>',drinksPO:{linked:true,status:'Needs review'}},info);
 assert.match(r,/apply the latest Planning details before reissuing/);assert.match(r,/&lt;script&gt;/);assert.doesNotMatch(r,/<script>|<form|<button/);
});
