import test from 'node:test';
import assert from 'node:assert/strict';
import {tastingCards,eligibleTastingCard} from '../tasting-cards.mjs';
test('supplied Express dishes have unique photos and link master aliases',async()=>{
 const db={prepare:()=>({all:async()=>({results:[{id:'1',name:'Fish Amritsari',data_json:'{"allergens":["Fish"]}'}]})})};
 const card=(await tastingCards(db)).find(c=>c.id==='tasting-express');
 assert.equal(card.dishes.length,20);
 assert.equal(card.dishes.filter(d=>d.photo).length,18);
 assert.equal(new Set(card.dishes.filter(d=>d.photo).map(d=>d.photo)).size,18);
 assert.equal(card.dishes.find(d=>d.photo===4).dishId,'1');
 assert.ok(eligibleTastingCard(card,'Express Tasting'));
});
