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
