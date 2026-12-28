import test from 'node:test';
import assert from 'node:assert/strict';
import {quantityCellState,paintQuantityCell} from '../public/quantity-cell.mjs';
test('Quantity suggestion is the value, not an override; manual zero and matching numbers remain explicit',()=>{
 assert.deepEqual(quantityCellState(12,undefined),{value:12,mode:'suggested'});
 assert.deepEqual(quantityCellState(14,''),{value:14,mode:'suggested'});
 assert.deepEqual(quantityCellState(14,0),{value:0,mode:'manual'});
 assert.deepEqual(quantityCellState(14,14),{value:14,mode:'manual'});
 const i={dataset:{}};paintQuantityCell(i,true);assert.equal(i.dataset.quantityMode,'manual');paintQuantityCell(i,false);assert.equal(i.dataset.quantityMode,'suggested');
});
