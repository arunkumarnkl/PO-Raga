import test from 'node:test';
import assert from 'node:assert/strict';
import {hubGroups,availableHubLinks} from '../public/raga-hub.mjs';
test('Hub exposes only existing authorised destinations',()=>{
 const allowed=new Set(['proposals','planning','takeaway']);
 const groups=availableHubLinks(hubGroups,k=>allowed.has(k));
 const links=groups.flatMap(([,items])=>items);
 assert.ok(links.some(([n])=>n==='Takeaway orders'));
 assert.ok(links.some(([n])=>n==='Client CRM'));
 assert.ok(!links.some(([n])=>n==='Staffing'));
 assert.deepEqual(availableHubLinks(hubGroups,()=>false),[]);
});
test('Hub has no duplicate labels or unknown destination types',()=>{
 const links=hubGroups.flatMap(([,items])=>items);
 assert.equal(new Set(links.map(([n])=>n)).size,links.length);
 assert.ok(links.every(([,type])=>['sales','module'].includes(type)));
});
