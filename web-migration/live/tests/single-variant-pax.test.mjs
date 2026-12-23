import test from 'node:test';
import assert from 'node:assert/strict';
import {DEFAULT_PACKAGES,packageVariantReview,packageServings,packagePOPrefill} from '../public/drinks-package-master.mjs';
import {interpolateGuide} from '../po-engine.mjs';
import {inheritPackageChoices} from '../package-inheritance.mjs';
const products=['Bacardi White 750ml','Bacardi Spiced Black 750ml','Chivas Regal 12 Years 750ml','Chivas Regal 15 Years 700ml','Coke Zero 1.75 litr','Cîroc Red Berry 750ml','Orange Juice 1lit'].map((label,i)=>({id:'product:'+i,label}));
test('review across tiers is explicit, repeatable and leaves recipes, existing products and aliases alone',()=>{
 const draft=inheritPackageChoices(DEFAULT_PACKAGES),before=structuredClone(draft);
 const review=()=>packageVariantReview(draft,products,'alcohol');
 const rows=review();
 assert.deepEqual(draft,before);
 for(const name of ['Gold','Diamond','Platinum']){
  const refs=rows.filter(r=>r.tier===name&&r.option).map(r=>r.option.id);
  assert.equal(refs.filter(x=>x==='product:0').length,1);
  assert.equal(refs.filter(x=>x==='product:2').length,1);
  assert.ok(refs.filter(x=>x==='product:4').length<=1);
  assert.ok(refs.filter(x=>x==='product:5').length<=1);
  assert.equal(refs.filter(x=>x==='product:6').length,2);
 }
 for(const r of rows)if(r.option)r.choice.ref=r.option.id;
 assert.equal(review().filter(r=>r.option).length,0);
 assert.ok(review().some(r=>r.choice.label==='Sprite'&&r.reason));
});
test('skip ambiguous, archived and incompatible formats',()=>{
 const ps=structuredClone(DEFAULT_PACKAGES);
 assert.ok(!packageVariantReview(ps,[...products,products[0]],'alcohol').some(r=>r.choice.label==='Bacardi'&&r.option));
 const soft=ps.filter(p=>p.type==='soft');
 assert.ok(packageVariantReview(soft,products,'soft').some(r=>r.option));
 for(const p of soft)p.format='Canned';
 assert.ok(!packageVariantReview(soft,products,'soft').some(r=>r.option));
 for(const p of soft)p.enabled=false;
 assert.deepEqual(packageVariantReview(soft,products,'soft'),[]);
});
test('decimal servings round upward without floating point overordering',()=>{
 for(const pax of [0,1,49,50,99,100,101,150,199,200,201,500,1000])for(const hundredths of [1,7,14,25,33,50,55,100,110,150,200,2000]){
  assert.equal(packageServings(pax,hundredths/100),Math.ceil(pax*hundredths/100));
 }
 assert.equal(packageServings(100,1e-7),1);
 assert.equal(packageServings(100,0.07000000000000002),8);
});
test('all package scopes use the correct meal PAX for configured recipes',()=>{
 for(const p of [...DEFAULT_PACKAGES,{id:'event-soft-test',type:'soft'},{id:'event-alcohol-test',type:'alcohol'}]){
  const sessions=p.type==='soft'?['Breakfast','Lunch','Dinner']:['Reception','Dinner'];
  const plan={scopes:[{type:p.type,packageId:p.id,sessions}],items:[{productName:'Test',kind:'recipe',sessions,packageId:p.id,formula:{method:'servings-per-guest',servingsPerGuest:0.07}}]};
  const actual=packagePOPrefill(plan,sessions.map((name,i)=>({name,pax:100+i})),{recipes:[{name:'Test'}]});
  assert.deepEqual(actual.drinks.map(x=>x.servings),sessions.map((_,i)=>i?8:7));
 }
});
test('missing guide bands interpolate while explicit zero remains authoritative',()=>{
 assert.equal(interpolateGuide({100:4,150:'',200:8},150),6);
 assert.equal(interpolateGuide({100:4,150:0,200:8},150),0);
 assert.equal(interpolateGuide({100:4,200:8},0),0);
});
