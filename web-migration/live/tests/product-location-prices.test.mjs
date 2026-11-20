import test from "node:test";
import assert from "node:assert/strict";
import {numberProductRows} from "../warehouse-items.mjs";
import {consolidate} from "../scripts/champers-prices.mjs";
import {finalOrders} from "../po-engine.mjs";
test("Numeric SKUs group categories and persist after sorting and inserting",()=>{
 const headers=["category","id","sku"],rows=[["Water",2],["Wine",3],["Water",1]];
 numberProductRows(headers,rows);
 assert.deepEqual(rows.map(r=>r[2]),["100002","110001","100001"]);
 rows.reverse();rows.unshift(["Juice",4]);
 numberProductRows(headers,rows);
 assert.deepEqual(rows.map(r=>r[2]),["120001","100001","110001","100002"]);
});
test("Champers uses the highest comparable drink price across purchase sources",()=>{
 const ih=["id","category","item","Source","unit_price","price_basis","case size"];
 const ph=["Source","ingredient_id","net_price","price_basis","updated_at"];
 const data=consolidate([ih,[10,"Wine","Wine","Supplier",24,"Pack",12],[22,"Glasses","Glass","Unit",2,"Single",1]],
  [ph,["Majestics",10,3,"Single",""],["Unit",10,1,"Single",""],["Unit",22,5,"Single",""]],
  [["id","vendor_name"],[3,"Champers"]]);
 const p=data.prices.at(-1);
 assert.deepEqual(p.slice(0,4),["Champers","10",3,"Single"]);assert.equal(p.at(-1),"3");
 assert.equal(data.prices[1][1],22);
 const master=Object.fromEntries(ih.map((key,i)=>[key,data.ingredients[1][i]]));
 const prices=[Object.fromEntries(data.prices[0].map((key,i)=>[key,p[i]]))];
 for(const [source,expected] of [["Unit",3],["Supplier",36],["Majestics",36]]){
  const [row]=finalOrders([],{"10":1},{},{10:master},{},{"10":source},{},prices);
  assert.equal(row.net,expected);
 }
});
