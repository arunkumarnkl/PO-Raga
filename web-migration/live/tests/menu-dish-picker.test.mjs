import test from 'node:test';
import assert from 'node:assert/strict';
import {menuDishOptions} from '../public/operations-workspaces.mjs';
const rows=[{name:'Idly',category:'Breakfast',subcategory:''},{name:'Paneer <Tikka>',category:'Starter',subcategory:'Tandoor'},{name:'  IDLY ',category:'Other'}];
test('picker filters all master names and categories safely',()=>{const x=menuDishOptions(rows,'tandoor');assert.equal(x.total,1);assert.match(x.html,/Paneer &lt;Tikka&gt;/);assert.doesNotMatch(x.html,/Idly/);});
test('duplicate normalized names remain visible but cannot be selected',()=>{const x=menuDishOptions(rows,'idly');assert.equal(x.total,2);assert.equal((x.html.match(/ disabled/g)||[]).length,2);});
test('empty master reports no matches and large list is bounded',()=>{assert.match(menuDishOptions([]).html,/No matching dishes/);const x=menuDishOptions(Array.from({length:100},(_,i)=>({name:'dish '+i})));assert.equal(x.total,100);assert.equal((x.html.match(/<option/g)||[]).length,81);});
