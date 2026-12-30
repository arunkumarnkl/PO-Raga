import test from 'node:test';
import assert from 'node:assert/strict';
import {tastingCards,eligibleTastingCard} from '../tasting-cards.mjs';
test('tasting cards link only unambiguous master dishes',async()=>{
 const db={prepare:()=>({all:async()=>({results:[
  {id:'1',name:'Khandvi',data_json:'{"allergens":["Milk"]}'},
  {id:'2',name:'Paneer Roll',data_json:'{}'},
  {id:'3',name:'Paneer Roll',data_json:'{}'}
 ]})})};
 const cards=await tastingCards(db);
 assert.equal(cards.length,3);
 const k=cards.find(c=>c.id==='tasting-gujrati').dishes.find(d=>d.name==='Khandvi');
 assert.equal(k.dishId,'1');assert.deepEqual(k.allergens,['Milk']);
 assert.equal(cards[0].dishes.find(d=>d.name==='Paneer Roll').dishId,null);
});
test('cards follow session cuisine',async()=>{
 const cards=await tastingCards({prepare:()=>({all:async()=>({results:[]})})});
 const p=cards.find(c=>c.id==='tasting-punjabi'),e=cards.find(c=>c.id==='tasting-express');
 assert.ok(eligibleTastingCard(p,'Punjabi'));
 assert.ok(!eligibleTastingCard(p,'Gujrati'));
 assert.ok(eligibleTastingCard(p,'Multi cuisine'));
 assert.ok(eligibleTastingCard(e,'Express Tasting'));
});
