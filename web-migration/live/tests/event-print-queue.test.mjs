import test from 'node:test';
import assert from 'node:assert/strict';
import {printQueueCopies,repeatSavedDocument} from '../public/menu-linked-library.mjs';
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
