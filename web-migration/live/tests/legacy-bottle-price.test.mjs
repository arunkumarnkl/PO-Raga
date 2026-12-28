import test from 'node:test';
import assert from 'node:assert/strict';
import {indexIngredients,finalOrders} from '../po-engine.mjs';
function order(pack,basis,prices=[],extra={}){
 const original={id:'974',category:'Liqueurs',item:'Example',Source:'Champers','Bottle Size':700,'case size':pack,unit_price:72,price_basis:basis,...extra};
 const masters=indexIngredients([original]);
 const [row]=finalOrders([],{}, {'974':8},masters,{},{},{},prices);
 assert.equal(original['case size'],pack);
 assert.equal(row.quantity,8);
 assert.equal(row.unit,'Bottle');
 assert.equal(row.packFactor,1);
 return row;
}
test('Bottle orders retain the original Pack tariff divisor for master and supplier prices',()=>{
 assert.equal(order(6,'Pack').net,96);
 assert.equal(order(6,'Single').net,576);
 assert.equal(order(1,'Pack').net,576);
 const price={ingredient_id:'974',Source:'Champers',net_price:72,price_basis:'Pack'};
 assert.equal(order(6,'Single',[price]).net,96);
 assert.equal(order(6,'Pack',[{...price,price_basis:'Single',net_price:12}]).net,96);
});
test('A volume or invalid case count cannot create a priced spirit order',()=>{
 for(const pack of [700,0,-1,2.5,'',50]){
  const row=order(pack,'Pack',[],{'Bottle Size':pack===50?50:700});
  assert.equal(row.priceMissing,true);
  assert.equal(row.net,0);
 }
 assert.equal(order(700,'Single',[],{unit_price:12}).net,96);
});