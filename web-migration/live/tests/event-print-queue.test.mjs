import test from 'node:test';
import assert from 'node:assert/strict';
import {printQueueCopies,repeatSavedDocument,combinedOperationalPrint} from '../public/menu-linked-library.mjs';
test('only bounded integer print quantities are accepted',()=>{
 for(const value of [1,'1',100,'100'])assert.equal(printQueueCopies(value),Number(value));
 for(const value of ['',0,-1,1.5,101,'abc',NaN,Infinity])assert.throws(()=>printQueueCopies(value));
});
test('copies preserve the full saved document and remove the obsolete print button',()=>{
 const html='<!doctype html><html><head><style>body{color:black}</style></head><body><h1>Full Event Sheet</h1><p>Menu &amp; allergens</p><button id="print-event-sheet">Print / Save PDF</button></body></html>';
 const result=repeatSavedDocument(html,3);
 assert.equal((result.match(/class="print-queue-copy"/g)||[]).length,3);
 assert.equal((result.match(/Menu &amp; allergens/g)||[]).length,3);
 assert.equal((result.match(/break-before:page/g)||[]).length,2);
 assert.doesNotMatch(result,/id="print-event-sheet"/);
 assert.throws(()=>repeatSavedDocument('<html></html>',1));
});

test('combined event, floor and supplier print preserves document order and copy counts',()=>{
 const doc=(title,extra={})=>({title,markup:'<!doctype html><html><body><h1>'+title+'</h1><button id="print-event-sheet">Print</button></body></html>',...extra});
 const entries=[{doc:doc('Event Sheet'),copies:2},{doc:doc('Floor Plan',{seating:true}),copies:1},{doc:doc('Supplier PO',{kind:'supplier'}),copies:3}];
 const result=combinedOperationalPrint(entries);
 assert.equal((result.match(/class="print-queue-copy"/g)||[]).length,6);
 assert.equal((result.match(/<h1>Supplier PO<\/h1>/g)||[]).length,3);
 assert.match(result,/document-event[\s\S]*document-seating[\s\S]*document-supplier/);
 assert.doesNotMatch(result,/id="print-event-sheet"/);
 assert.throws(()=>combinedOperationalPrint([]));
 assert.throws(()=>combinedOperationalPrint([{doc:doc('Event'),copies:100},{doc:doc('PO'),copies:100},{doc:doc('Floor'),copies:1}]));
});
