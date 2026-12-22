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

import {matrixColumns,matrixFilters,plateBasisKey,quantityFormula} from "../public/cclg-matrix-ui.mjs";
import {evaluateCCLGRule} from "../public/cclg-engine.mjs";
test("Quantity edits use the chosen basis and round-trip across meal sizes",()=>{
 const scope={style:"Buffet",pax:200,tables:20,scale:"guests"};
 assert.deepEqual(matrixColumns(scope).map(c=>c.session),["Breakfast","Lunch","Dinner"]);
 for(const [scale,expected] of [["guests",460],["tables",345],["fixed",230]]){
  const rule=parseMatrixFormula(quantityFormula("230",{...scope,scale}));
  assert.equal(evaluateCCLGRule(rule,200,20),230);
  assert.equal(evaluateCCLGRule(rule,400,30),expected);
 }
 assert.equal(quantityFormula("",scope),"");
 assert.equal(evaluateCCLGRule(parseMatrixFormula(quantityFormula("1",{...scope,pax:333})),333,30),1);
 for(const v of ["-1","0.5","NaN"])assert.throws(()=>quantityFormula(v,scope));
 assert.throws(()=>quantityFormula("3",{...scope,scale:"tables",tables:0}));
 assert.throws(()=>quantityFormula("3",{...scope,pax:0}));
 assert.deepEqual(matrixColumns({...scope,style:"Thali",type:"Copper"}).map(c=>c.style),["Thali:Copper","Thali:Copper"]);
 assert.ok(matrixColumns({...scope,style:"Table service",course:"Starter",period:"other"}).every(c=>c.session!=="Reception"&&c.course==="Starter"));
});

test("Table service filters offer whole meal and every editable course",()=>{
 const select=(id,title,values,value)=>JSON.stringify({id,title,values,value});
 const scope={style:"Table service",period:"main",course:"Main",scale:"guests"};
 const fields=matrixFilters(scope,select);
 for(const course of ["Whole meal","Starter","Main","Dessert"])assert.ok(fields.includes(course));
 assert.ok(!fields.includes("Katoris per Thali"));
 assert.ok(matrixFilters({...scope,style:"Thali",type:"Copper",scale:"plates"},select).includes("Katoris per Thali plate"));
});
test("Quantity edits derive Katori rates from the current Thali plates, without circular plate rules",()=>{
 for(const type of ["Steel","Compartment","EPNS","Copper"]){
  const scope={style:"Thali",pax:200,tables:20,scale:"plates",type};
  const key=cclgRuleKey("Thali:"+type,"Lunch","","KATORI"),plateKey=cclgRuleKey("Thali:"+type,"Lunch","","THALI");
  assert.equal(plateBasisKey(key),plateKey);
  assert.equal(plateBasisKey(plateKey),"");
  const meal={name:"Lunch",pax:200},settings={style:"Buffet",tables:20,thali:true,thaliType:type,qty:{}};
  const rules={[plateKey]:parseMatrixFormula(quantityFormula("220",scope,{key:plateKey}))};
  const plates=cclgQuantity("THALI",meal,settings,rules).quantity;
  assert.equal(plates,220);
  assert.equal(quantityFormula("440",scope,{key,plates}),"PLATES × 2");
  rules[key]=parseMatrixFormula(quantityFormula("440",scope,{key,plates}));
  assert.equal(cclgQuantity("KATORI",meal,settings,cleanCCLGRules(rules)).quantity,440);
  assert.equal(cclgQuantity("KATORI",{...meal,pax:400},settings,cleanCCLGRules(rules)).quantity,880);
  assert.equal(cclgQuantity("KATORI",meal,{...settings,qty:{THALI:225}},cleanCCLGRules(rules)).quantity,450);
  assert.throws(()=>quantityFormula("440",scope,{key,plates:0}),/positive Thali plate quantity/);
 }
 assert.equal(plateBasisKey("Buffet|Lunch||KATORI"),"");
});
