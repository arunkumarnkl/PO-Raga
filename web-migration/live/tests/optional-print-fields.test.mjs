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
 assert.ok(html.includes("d.showEventDate!==false&&String(d.printDate??state.event.date"));
 assert.ok(html.includes("d.showEventVenue!==false&&String(d.printVenue??state.event.venue"));
 assert.ok(html.includes('data-print-copy="printDate"'));
 assert.ok(html.includes('data-print-copy="printVenue"'));
 assert.ok(html.includes("body:not(.raga-clean-print-preview) #po-raga-lab-output"));
});

test('venue and date overrides accept only bounded print-only settings',()=>{
 const clean=draftDesigns({'half-a4':{printVenue:'Addington Palace',printDate:'7 December 2026',showEventVenue:false,printVenueFont:'font-serif',printDateColor:'#123456',printDateSize:14,printDateAlign:'center',venue:'Do not change',date:'2027-01-01'}})['half-a4'];
 assert.deepEqual(clean,{printVenue:'Addington Palace',printDate:'7 December 2026',showEventVenue:false,printVenueFont:'font-serif',printDateColor:'#123456',printDateSize:14,printDateAlign:'center'});
 assert.deepEqual(draftDesigns({'half-a4':{printVenue:'<script>',printDate:'x'.repeat(181),printDateSize:100,printDateColor:'red'}}),{'half-a4':{}});
});
