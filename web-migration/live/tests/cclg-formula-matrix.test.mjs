import test from "node:test";
import assert from "node:assert/strict";
import {parseMatrixFormula,matrixFormulaText,cleanCCLGRules,cclgQuantity,cclgRuleKey} from "../public/cclg-engine.mjs";
test("formula matrix supports percentages, division, offsets and minimums",()=>{
 assert.deepEqual(parseMatrixFormula("PAX+15%"),{base:"guests",factor:1.15,min:0});
 assert.deepEqual(parseMatrixFormula("TBL+5; min 30"),{base:"tables",factor:1,min:30,offset:5});
 assert.equal(parseMatrixFormula("TBL/3").factor,1/3);
 assert.equal(parseMatrixFormula(""),null);
 assert.throws(()=>parseMatrixFormula("eval(1)"));
 assert.throws(()=>parseMatrixFormula("PAX/0"));
 assert.throws(()=>parseMatrixFormula("PAX; min -1"));
 const rule={base:"tables",factor:0.5,min:5,offset:2};
 assert.deepEqual(parseMatrixFormula(matrixFormulaText(rule)),rule);
});
test("legacy dinner rules and course overrides remain available",()=>{
 const session={name:"Dinner",pax:200};
 assert.equal(cclgQuantity("C103",session,{style:"Buffet",tables:20}).quantity,230);
 const key=cclgRuleKey("Table service","Dinner","Main","C103");
 const overrides=cleanCCLGRules({[key]:parseMatrixFormula("PAX+20%")});
 assert.equal(cclgQuantity("C103",session,{style:"Table service",tables:20},overrides,"Main").quantity,240);
});
test("typed Thali overrides preserve the Katori dependency and other types",()=>{
 const session={name:"Lunch",pax:200},settings={style:"Buffet",thali:true,thaliType:"Compartment",tables:20,qty:{}};
 const rules=cleanCCLGRules({[cclgRuleKey("Thali:Compartment","Lunch","","THALI")]:parseMatrixFormula("PAX+10%"),[cclgRuleKey("Thali:Compartment","Lunch","","KATORI")]:parseMatrixFormula("PLATES*2")});
 assert.equal(cclgQuantity("THALI",session,settings,rules).quantity,220);
 assert.equal(cclgQuantity("KATORI",session,settings,rules).quantity,440);
 assert.equal(cclgQuantity("KATORI",session,{...settings,qty:{THALI:225}},rules).quantity,450);
 assert.equal(cclgQuantity("THALI",session,{...settings,thaliType:"Steel"},rules).quantity,210);
 assert.throws(()=>cleanCCLGRules({[cclgRuleKey("Buffet","Lunch","","THALI")]:parseMatrixFormula("PLATES*2")}));
});
