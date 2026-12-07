import test from 'node:test';
import assert from 'node:assert/strict';
import {externalSupplier,equipmentSupplierDocuments,drinksSupplierDocument,readSupplierDocuments} from '../public/event-supplier-print.mjs';
const delivery=(source,name='Test item')=>({source,name,id:'sample',hall:'Main Hall',qty:6,order:1,pack:6});
const order={id:'example-order',status:'Draft',revision:4};
const info={revision:4,supplierSources:['Supplier'],blueZoneSources:['Unit'],defaultVendorIds:{Supplier:'1'},vendors:[{id:'1',name:'Test Hire Ltd'}],deliveryDate:'2026-12-20',deliveryTime:'09:30',deliveryAddress:'123 Sample Road',deliveryContact:'Example Contact'};
const preview={revision:4,poNumber:'PO-1',eventName:'Sample event',eventDate:'2026-12-20',venue:'Test Venue',locations:['Hall A','Hall B'],items:[{category:'Water',item:'Example water',locationQuantities:[1,2],unit:'Case'}]};
test('internal routes and unassigned suppliers do not enter central Print Studio',()=>{
 for(const s of ['Unit','Warehouse / Unit','Warehouse-ALC','Raga-Unit','Ragasaan Unit','Venue provided','Supplier','Not assigned',''])assert.equal(externalSupplier(s),false,s);
 assert.equal(externalSupplier('Test Hire Ltd'),true);
});
test('four equipment PO types reuse saved supplier renderer without mixing routes',()=>{
 const event={id:'example',date:'2026-12-20',no:'E1'};
 for(const kind of ['cclg','linen','furniture','ice'])event[kind]={finalised:true,deliveries:[delivery('Test Hire Ltd','External item'),delivery('Warehouse / Unit','Internal item'),delivery('Venue provided','Venue item'),delivery('Second Hire Ltd','Other supplier item')]};
 const docs=equipmentSupplierDocuments(event,{name:'Venue'});
 assert.equal(docs.length,8);
 for(const d of docs){assert.doesNotMatch(d.markup,/Internal item|Venue item/);assert.equal(d.word,false);assert.match(d.markup,/PURCHASE ORDER/);}
 const first=docs.find(d=>d.title==='CCLG PO — Test Hire Ltd');
 assert.match(first.markup,/External item/);assert.doesNotMatch(first.markup,/Other supplier item/);
});
test('Drinks keeps saved hall quantities and official Word endpoint',()=>{
 const doc=drinksSupplierDocument(order,info,'Supplier',preview);
 assert.match(doc.markup,/Hall A/);assert.match(doc.markup,/2 Case/);assert.equal(doc.word.path,'/api/po/orders/example-order/docx');assert.equal(doc.word.fields.expectedRevision,4);
 assert.throws(()=>drinksSupplierDocument(order,info,'Unit',preview));
 assert.throws(()=>drinksSupplierDocument(order,info,'Supplier',{...preview,revision:3}));
 assert.equal(drinksSupplierDocument(order,{...info,deliveryTime:''},'Supplier',preview).word,false);
});
test('stale Drinks order stays out of supplier queue without disabling other PO types',async()=>{
 const call=async path=>{assert.equal(path,'/api/planning/event/e1');return {event:{id:'e1',date:'2026-12-20',linen:{deliveries:[delivery('Test Hire Ltd')]}},venue:{name:'Venue'},order:{...order,stale:true}};};
 const result=await readSupplierDocuments(call,'e1');assert.equal(result.docs.length,1);assert.match(result.notes[0],/Planning inputs changed/);
});
