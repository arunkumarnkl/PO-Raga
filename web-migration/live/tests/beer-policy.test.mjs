import test from 'node:test';
import assert from 'node:assert/strict';
import {BEER_KEGS,beerKegProducts,publicBeerKegs,validateBeerOrder} from '../beer-keg-catalog.mjs';
import {policyList,validatePolicies} from '../policy-library.mjs';
const headers=['id','sku','item','category','unit','unit_price','price_basis','case size'];
const matrix=[headers,['11','100011','Fosters','Beer Keg','Keg',220,'Single',1]];
test('menu prices and existing product identity',()=>{
 assert.equal(BEER_KEGS.length,10);
 assert.deepEqual(BEER_KEGS.map(x=>x.salePence),[39900,40900,44900,44900,44900,41900,44900,42900,39900,56900]);
 const p=beerKegProducts(matrix)[0];
 assert.equal(p.status,'Ready');assert.equal(p.sku,'100011');assert.equal(p.costPence,22000);
 assert.equal(publicBeerKegs([p])[0].costPence,undefined);
});
test('ambiguous and incomplete products never become ready',()=>{
 assert.equal(beerKegProducts([...matrix,['12','100012','Fosters Keg','Beer Keg','Keg',230,'Single',1]])[0].status,'Ambiguous');
 assert.equal(beerKegProducts([headers,['11','100011','Fosters','Beer Keg','Keg','','Single',1]])[0].status,'Cost required');
 assert.equal(beerKegProducts([headers,['11','100011','Fosters','Beer Keg','Bottle',220,'Single',1]])[0].status,'Review product unit / SKU');
});
test('minimum is across brands',()=>{
 assert.throws(()=>validateBeerOrder([{beerKegSku:'1',qty:2}]));
 assert.doesNotThrow(()=>validateBeerOrder([{beerKegSku:'1',qty:2},{beerKegSku:'2',qty:1}]));
 assert.doesNotThrow(()=>validateBeerOrder([{qty:1}]));
});
test('policies retain destinations and edits',()=>{
 const c={terms:'Contract',payment:'Payment'},p=policyList(c);
 assert.equal(p.length,4);assert.match(p[1].text,/Over 240 days — 25%/);
 p[1].text='Updated cancellation policy';p.push({id:'extra-policy',module:'Event proposals',section:'Cancellation policy',title:'Extra',text:'Extra text',enabled:true});
 const saved=validatePolicies(p);assert.equal(policyList({...c,policyLibrary:saved})[1].text,'Updated cancellation policy');
 p[0].enabled=false;assert.throws(()=>validatePolicies(p));
});
