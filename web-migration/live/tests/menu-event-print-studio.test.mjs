import test from 'node:test';
import assert from 'node:assert/strict';
import {loadPrintEvent,printPresentationDraft,launchEventPrint,launchEventMenuCreation} from '../public/menu-linked-library.mjs';
import {makeRendererPreviewPackage} from '../public/menu-renderer-preview-package.mjs';
const snapshot={format:'ragasaan-event-v2',name:'Test event',sessions:[{id:'lunch',name:'Lunch',time:'12:00',serviceMode:'Buffet'}],items:[{id:'dish1',name:'Paneer Tikka',sessionId:'lunch',menuCourse:'Other',dietaryType:'vegetarian',allergens:['Milk'],mayContain:['Mustard']}]};
const handoff={readyForDesignerDraft:true,printApproval:false,issues:[],source:{saved:true,revision:21},snapshot};
const base={...makeRendererPreviewPackage(handoff),designs:{a4:{titleFontSize:18}}};
const saved={ok:true,sourceRevision:21,revision:2,saved:base,stale:false};
test('Dedicated print studio restores current saved menu without another handoff or manual menu entry',async()=>{const calls=[];const r=await loadPrintEvent(async p=>{calls.push(p);return saved;},'e1');assert.equal(calls.length,1);assert.equal(r.base.snapshot.items[0].name,'Paneer Tikka');assert.equal(r.base.designs.a4.titleFontSize,18);});
test('Fresh event reads the saved Event Sheet; unmatched dish and stale drafts cannot bypass review',async()=>{const fresh={...saved,saved:null,revision:0};assert.equal((await loadPrintEvent(async p=>p.includes('designer-handoff')?handoff:fresh,'e1')).base.snapshot.items[0].name,'Paneer Tikka');await assert.rejects(loadPrintEvent(async p=>p.includes('designer-handoff')?{...handoff,readyForDesignerDraft:false,issues:[{code:'UNMATCHED_DISH',session:'Lunch',dish:'se'}]}:fresh,'e1'),/No matching master dish.*se/);await assert.rejects(loadPrintEvent(async()=>({...saved,stale:true}),'e1'),/earlier Event Sheet/);});
test('Presentation save retains exact dish, dietary and allergy records and meal timing',()=>{const altered=structuredClone(base);altered.snapshot.items[0].name='Changed dish';altered.snapshot.items[0].allergens=[];altered.snapshot.items[0].dietaryType='vegan';altered.snapshot.sessions[0].time='22:00';altered.snapshot.items[0].draftPrintFormats=['a4','a8-grid'];altered.snapshot.items[0].draftTagCopies={'a8-grid':3};altered.designs.a4.titleFontSize=24;const r=printPresentationDraft(base,altered);assert.equal(r.snapshot.items[0].name,'Paneer Tikka');assert.deepEqual(r.snapshot.items[0].allergens,['Milk']);assert.equal(r.snapshot.items[0].dietaryType,'vegetarian');assert.equal(r.snapshot.sessions[0].time,'12:00');assert.equal(r.snapshot.items[0].draftTagCopies['a8-grid'],3);assert.equal(r.designs.a4.titleFontSize,24);});
test('Reject changed dish identity, invalid copies and mismatched revision',()=>{let r=structuredClone(base);r.snapshot.items[0].id='different';assert.throws(()=>printPresentationDraft(base,r),/Menu changed/);r=structuredClone(base);r.snapshot.items[0].draftPrintFormats=['a8-grid'];r.snapshot.items[0].draftTagCopies={'a8-grid':5};assert.throws(()=>printPresentationDraft(base,r),/Invalid draft tag copies/);assert.throws(()=>printPresentationDraft(base,{...base,sourceRevision:22}),/Menu changed/);});
test('Draft opens in print-only styling mode and saves against the exact source and draft revisions',async()=>{const calls=[];const call=async(p,m,b)=>{calls.push([p,m,b]);return m==='POST'?{ok:true,revision:3,sourceRevision:21}:saved;};await launchEventPrint({call,id:'e1',w:{},open:async(load,w,save,opts)=>{assert.equal(opts.printStudio,true);const r=await load();assert.equal(r.draftRevision,2);assert.equal(r.printStudio,true);const changed=structuredClone(base);changed.designs.a4.titleFontSize=20;assert.equal((await save(changed,2)).revision,3);await assert.rejects(save(changed,2),/changed/);}});assert.equal(calls.at(-1)[2].expectedRevision,2);assert.equal(calls.at(-1)[2].sourceRevision,21);});
test('Locked incomplete approvals cannot be edited; final approval is immutable and uses the original proof endpoint',async()=>{await assert.rejects(loadPrintEvent(async()=>({...saved,locked:true,approvalStatus:'Under approval'}),'e1'),/locked/);const locked={...saved,locked:true,approvalStatus:'Final'};const final={sheetRevision:21,menuRevision:2,printReviewOnly:true};await launchEventPrint({id:'e1',w:{},call:async p=>p.includes('/print-review')?final:locked,open:async(load,w,save,opts)=>{assert.equal(save,null);assert.equal(opts.printReviewOnly,true);assert.equal(opts.printStudio,true);assert.equal(await load(),final);}});});
test('Opening must stop when the selection or saved revision changes',async()=>{await assert.rejects(launchEventPrint({call:async()=>saved,id:'e1',w:{},active:()=>false}),/selection changed/);let n=0;await assert.rejects(launchEventPrint({id:'e1',w:{},call:async()=>++n===1?saved:{...saved,revision:3},open:load=>load()}),/Saved menu changed/);});

import {readFileSync} from 'node:fs';
test('Dedicated permission-gated top-level navigation and dedicated creation and styling remain separate from Event Sheet',()=>{const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');const html=read('../public/index.html'),app=read('../public/app.mjs'),dash=read('../public/operations-dashboard.mjs'),ops=read('../public/operations-workspaces.mjs'),bridge=read('../../../scripts/menu-renderer-lab-bridge.mjs');assert.match(html,/data-ops-target="open-event-print-studio"/);assert.match(html,/id="ops-event-print-workspace" hidden/);assert.match(app,/showTool\("ops-event-print-workspace"\)/);assert.match(dash,/if\(module==="printStudio"\)return linkedMenuAccess/);const library=read('../public/menu-linked-library.mjs');assert.match(library,/menuBuildOnly:true/);assert.doesNotMatch(ops,/openIntegratedRenderer/);assert.match(library,/Menu Creation/);assert.match(library,/Independent menus/);assert.match(bridge,/if\(printStudio\)\{/);assert.match(bridge,/workSelect\('style'\)/);assert.match(bridge,/workBuild\.hidden=printStudio;/);assert.match(bridge,/workSummary\.hidden=printStudio\|\|menuBuildOnly;/);assert.match(bridge,/workStyle.hidden=workPrint.hidden=menuBuildOnly/);});


test('Print Studio excludes summary and Event Sheet uses read-only markup without a renderer',()=>{const bridge=readFileSync(new URL('../../../scripts/menu-renderer-lab-bridge.mjs',import.meta.url),'utf8');const ws=readFileSync(new URL('../public/operations-workspaces.mjs',import.meta.url),'utf8');const direct=readFileSync(new URL('../public/menu-renderer-direct.mjs',import.meta.url),'utf8');assert.match(bridge,/summaryOption\.remove\(\)/);assert.match(bridge,/querySelector\('option\[value="summary"\]'\)\?\.remove\(\)/);assert.match(ws,/region\.innerHTML=eventMenuSummaryMarkup\(display,revision,id\)/);assert.doesNotMatch(ws,/mount:native,summaryOnly:true/);assert.doesNotMatch(ws,/Menu & Label Print Studio/);assert.match(direct,/options\.summaryOnly===true\)\&\&save!==null/);});

test('Dedicated creation saves valid menu changes with exact revisions and synchronises itinerary',async()=>{
 const writes=[];let latest=structuredClone(saved);
 const call=async(p,m,b)=>{
  if(m==='POST'){writes.push(b);latest={...latest,revision:latest.revision+1,sourceRevision:latest.sourceRevision+1,saved:{...b.draft,sourceRevision:latest.sourceRevision+1}};return {ok:true,revision:latest.revision,sourceRevision:latest.sourceRevision,itinerarySynced:true};}
  return p.includes('designer-handoff')?handoff:latest;
 };
 await launchEventMenuCreation({call,id:'e1',w:{},open:async(load,w,save,opts)=>{
  assert.equal(opts.menuBuildOnly,true);const draft=await load();
  assert.equal(draft.liveSave,true);assert.equal(draft.draftRevision,2);
  const input=structuredClone(draft.savedDraft);input.snapshot.sessions[0].time='12:30';
  const first=await save(input,2);assert.equal(first.sourceRevision,22);
  await assert.rejects(save(input,2),/Menu changed/);
  const next={...input,sourceRevision:22};await save(next,3);
 }});
 assert.equal(writes.length,2);assert.deepEqual(writes.map(x=>[x.sourceRevision,x.expectedRevision,x.syncItinerary]),[[21,2,true],[22,3,true]]);
});
test('Dedicated creation never opens a locked event or silently replaces a stale menu',async()=>{
 let opened=0;
 await assert.rejects(launchEventMenuCreation({call:async()=>({...saved,locked:true}),id:'e1',w:{},open:()=>{opened++;}}),/editable Event Sheet/);
 const stale={...saved,sourceRevision:22,stale:true,saved:null,previousDraft:base};
 const call=async p=>p.includes('designer-handoff')?{...handoff,source:{saved:true,revision:22}}:stale;
 assert.equal(await launchEventMenuCreation({call,id:'e1',w:{confirm:()=>false},open:()=>{opened++;}}),false);
 assert.equal(opened,0);
});
