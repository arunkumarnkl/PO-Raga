import test from 'node:test';
import assert from 'node:assert/strict';
import {beerMenuProjection,validateBeerRequests} from '../beer-keg-catalog.mjs';
import {policyList} from '../policy-library.mjs';
import {normalizeClientProposals,clientProposalSummary} from '../menu-client-review.mjs';
test('beer menu shows selling prices and configured terms without product costs or SKUs',()=>{
 const policies=policyList();policies.find(p=>p.id==='beer-keg-terms').text='Three keg minimum';
 const menu=beerMenuProjection(policies);
 assert.equal(menu.items.length,10);assert.equal(menu.terms,'Three keg minimum');
 assert.deepEqual(menu.items[0],{name:'Fosters',salePence:39900});
});
test('beer requests use server prices and allow mixed brands with a total minimum',()=>{
 const menu=beerMenuProjection();
 assert.deepEqual(validateBeerRequests([{name:'Fosters',qty:2,salePence:1},{name:'Stella',qty:1}],menu),
 [{name:'Fosters',salePence:39900,qty:2},{name:'Stella',salePence:40900,qty:1}]);
 for(const input of [[{name:'Fosters',qty:2}],[{name:'Unknown',qty:3}],[{name:'Fosters',qty:1},{name:'Fosters',qty:2}],[{name:'Fosters',qty:1.5}]])assert.throws(()=>validateBeerRequests(input,menu));
 assert.deepEqual(validateBeerRequests(undefined,menu),[]);
});
test('event portal rejects keg requests when drinks are not shared',()=>{
 assert.throws(()=>normalizeClientProposals({beerKegs:[{name:'Fosters',qty:3}]},{event:{sessions:[]},menu:[]}));
 assert.match(clientProposalSummary({beerKegs:[{name:'Fosters',qty:3,salePence:39900}]}),/Fosters × 3/);
});
