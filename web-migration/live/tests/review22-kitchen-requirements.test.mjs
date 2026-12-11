import test from 'node:test';import assert from 'node:assert/strict';import {cleanKitchenRequirements} from '../review22-kitchen-requirements.mjs';import {kitchenLinkedUnitRows} from '../weekly-planning.mjs';
const catalogue=[{zone:'BLUE',id:'blue-1',name:'Water',unit:'Case'},{zone:'YELLOW',id:'y-1',name:'Tray',unit:'Each'}],event={hall:'Main',sessions:[{name:'Lunch',hall:'Main'}]};
test('Kitchen requirement uses canonical zone, item and unit; custom stays event-local',()=>{const rows=cleanKitchenRequirements([{zone:'BLUE',itemId:'blue-1',name:'Changed',unit:'Each',qty:3,session:'Lunch'},{zone:'YELLOW',itemId:'',name:'Special tray',unit:'Each',qty:2}],catalogue,event);assert.equal(rows[0].name,'Water');assert.equal(rows[0].unit,'Case');assert.equal(rows[1].itemId,'');});
test('reject duplicate, cross-zone, unknown sessions, and nonpositive quantities',()=>{const row={zone:'YELLOW',itemId:'y-1',qty:1};for(const input of [[row,row],[{...row,zone:'BLUE'}],[{...row,session:'Unknown'}],[{...row,qty:0}],[{...row,itemId:'',name:'Tray',unit:'Each'}]])assert.throws(()=>cleanKitchenRequirements(input,catalogue,event));});

test('linked PO view is read-only source allocation, excludes garnish/direct supplier and manual extras',()=>{
 const ev={id:'event',planId:'plan',date:'2026-12-01',sessions:[{name:'Lunch',hall:'Main'}],bookings:{},extras:[{itemId:'extra',qty:50}],ccgUnit:[],cclg:{finalised:true,lines:{C1:{sku:'1'}},deliveries:[{id:'C1',source:'Warehouse / Unit',name:'Dinner plate',hall:'Main',pack:1,order:20},{id:'C2',source:'Supplier A',name:'Supplier plate',hall:'Main',pack:1,order:20}]}};
 const line=(id,name,category,toUnit)=>({productId:id,item:{id,name,category,unit:'each',pack:1},factor:1,qty:5,source:toUnit?'Unit':'Supplier',toUnit,halls:[{hall:'Main',qty:5}]});
 const rows=kitchenLinkedUnitRows(ev,[line('water','Water','Water',true),line('mint','Mint','Garnishes',true),line('supplier','Supplier water','Water',false)]);
 assert.equal(rows.length,2);assert.deepEqual(rows.map(x=>[x.source,x.qty]).sort(),[['CCLG PO',20],['Drinks PO',5]]);assert.equal(rows.find(x=>x.source==='CCLG PO').zone,'BLUE');assert.equal(ev.extras.length,1);
});
test('custom garnish label is rejected',()=>assert.throws(()=>cleanKitchenRequirements([{zone:'BLUE',itemId:'',name:'Cocktail garnish',unit:'Each',qty:1}],catalogue,event),/Garnishes/));

test('garnish exclusion covers singular and plural names and catalogue categories',()=>{
 for(const zone of ['BLUE','YELLOW'])for(const name of ['Cocktail garnish','Cocktail garnishes','GARNISH','Fruit Garnishes'])assert.throws(()=>cleanKitchenRequirements([{zone,itemId:'',name,unit:'Each',qty:1}],catalogue,event),/Garnishes/);
 for(const category of ['Garnish','Garnishes'])assert.throws(()=>cleanKitchenRequirements([{zone:'BLUE',itemId:'mint',qty:1}],[...catalogue,{zone:'BLUE',id:'mint',name:'Mint',unit:'Each',category}],event),/Garnishes/);
});

 test('Unmapped Office items remain review-only, without an invented warehouse route',()=>{
 const row={zone:'REVIEW',itemId:'',name:'Special equipment',unit:'Each',qty:2,session:'',hall:'Main'};
 assert.deepEqual(cleanKitchenRequirements([row],catalogue,event),[row]);
 assert.throws(()=>cleanKitchenRequirements([{...row,itemId:'blue-1'}],catalogue,event));
 assert.throws(()=>cleanKitchenRequirements([{...row,name:'Water'}],catalogue,event));
 });
