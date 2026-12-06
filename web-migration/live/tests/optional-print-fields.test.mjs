import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {draftDesigns} from '../public/menu-saved-draft.mjs';
import {makePreviewHtml} from '../../../scripts/menu-renderer-preview.mjs';
const source=readFileSync(new URL('../../../integrations/menu-studio-original/index.html',import.meta.url),'utf8');
test('optional printed headings and date preserve blank and false choices',()=>{
 assert.deepEqual(draftDesigns({a4:{menuHeading:'',showMenuHeading:false,printEventTitle:''},'half-a4':{showEventDate:false}}),{a4:{showMenuHeading:false,printEventTitle:'',menuHeading:''},'half-a4':{showEventDate:false}});
});
test('generated renderer collapses omitted buffet headings and Table Menu Card date before fitting',()=>{
 const html=makePreviewHtml(source);
 assert.ok(html.includes("!String(d.printEventTitle??state.event.title??'').trim()&&!wedding()"));
 assert.ok(html.includes("String(session.printHeading??session.name??'').trim()"));
 assert.ok(html.includes("String(d.menuHeading??'Menu').trim()"));
 assert.ok(html.includes("d.showEventDate!==false&&String(state.event.date"));
 assert.ok(html.includes("body:not(.raga-clean-print-preview) #po-raga-lab-output"));
});
