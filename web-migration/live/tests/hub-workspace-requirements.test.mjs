import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
test('Planning keeps scoped preferences and existing calculation paths',()=>{
 const p=read('../public/planning.mjs');
 assert.match(p,/raga-planning-view\.v2\./);
 assert.match(p,/function planMatches/);
 assert.match(p,/case "planning-today"/);
 assert.match(p,/M\.staffingSuggestions\(state,e\)/);
 assert.match(p,/data-five-move/);
});
test('Mobile, kitchen, finance and layout controls reuse authorised destinations',()=>{
 const nav=read('../public/operations-dashboard.mjs'),ops=read('../public/operations-workspaces.mjs'),layouts=read('../public/table-layouts.mjs'),account=read('../event-accounts-page.mjs');
 assert.match(nav,/\["home","events","operations"\]/);
 assert.match(ops,/if\(!kitchenAllowed\(\)\)throw Error/);
 assert.match(ops,/section=payments/);
 assert.match(ops,/section=invoices/);
 assert.match(account,/form\(fold\('Add payment'\)/);
 assert.match(layouts,/Reset all table layouts/);
});
