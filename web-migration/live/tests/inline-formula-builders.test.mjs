import test from 'node:test';
import assert from 'node:assert/strict';
import {simpleDrinkFormula} from '../public/admin-ui.mjs';
import {evaluateFormula} from '../po-engine.mjs';
import {matrixFormulaText,parseMatrixFormula} from '../public/cclg-engine.mjs';
test('Drink rule builder keeps guest, table and fixed rates compatible with real evaluator',()=>{
 for(const [base,rate,expected] of [['GST','0.5',100],['TBL','2',40],['fixed','100',100],['GST','0',0]])assert.equal(evaluateFormula(simpleDrinkFormula(base,rate),{GST:200,TBL:20}),expected);
 for(const [base,rate] of [['PACK','2'],['GST',''],['GST','-1'],['GST','0.0000000001']])assert.throws(()=>simpleDrinkFormula(base,rate));
});
test('CCLG builder basis/offset/minimum round trips through existing validated parser',()=>{
 for(const base of ['guests','tables','plates','fixed']){
  const rule={base,factor:base==='fixed'?15:0.75,min:10,...(base==='fixed'?{}:{offset:2})};
  assert.deepEqual(parseMatrixFormula(matrixFormulaText(rule)),rule);
 }
 assert.equal(parseMatrixFormula(''),null);
});
import fs from 'node:fs';
test('Purple packing override reason is inline and incomplete overrides prevent save or print',()=>{
 const src=fs.readFileSync(new URL('../public/operations-workspaces.mjs',import.meta.url),'utf8');
 assert.match(src,/<input data-pack-reason placeholder="Override reason"/);
 assert.match(src,/Complete the Purple pack override reason before saving or printing/);
 assert.doesNotMatch(src,/window\.prompt\("Reason for Purple Zone final pack quantity/);
});
import {batchMealOperations} from '../public/calculation-guide.mjs';
test('Inline batch edits preserve the captured rule identity and reject hybrid/ambiguous rules',()=>{
 const master={rows:[['rule-old']],rowStart:2,revision:9},rows=[{id:'1',category:'Water',item:{ruleIds:['rule-old']}},{id:'2',category:'Water',item:{ruleIds:[]}}];
 const ops=batchMealOperations(master,rows,'Dinner','GST*0.5');
 assert.deepEqual(ops[0],{operation:'patch',index:2,changes:{formula:'GST*0.5',quantity_basis:'Individual'}});
 assert.equal(ops[1].values.meal,'Dinner');assert.equal(ops[1].values.ingredient_id,'2');
 assert.throws(()=>batchMealOperations(master,[{...rows[0],item:{ruleIds:['a','b']}}],'Dinner','GST'));
 assert.throws(()=>batchMealOperations(master,[{...rows[0],item:{hybridMethod:'fixed'}}],'Dinner','GST'));
 assert.throws(()=>batchMealOperations(master,[{...rows[0],item:{ruleIds:['not-present']}}],'Dinner','GST'));
});
