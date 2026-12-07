import test from 'node:test';
import assert from 'node:assert/strict';
import {buildDesignerDraft} from '../menu-designer-draft.mjs';
import {validateRendererPreviewPackage} from '../public/menu-renderer-preview-package.mjs';
import {normalizeSavedDraft} from '../public/menu-saved-draft.mjs';
const event=()=>({event:{id:'ev1',no:'1',title:'Test Event',date:'2026-12-07',venue:'Venue',sessions:[{name:'Dinner',pax:200,style:'Plated'}]},source:{saved:true,revision:3,status:'Draft'},menu:{menus:[{session:'Dinner',course:'Starter',servingType:'Plated',time:'19:00',dishes:[]}]}});
test('empty saved Event Sheet can start the builder without granting print approval',()=>{
 const r=buildDesignerDraft(event(),[]);
 assert.equal(r.readyForDesignerDraft,false);
 assert.equal(r.printApproval,false);
 assert.equal(r.snapshot,null);
 assert.equal(r.initialSnapshot.sessions[0].time,'19:00');
 const p={format:'po-raga-renderer-preview-v1',sourceRevision:3,printApproval:false,snapshot:r.initialSnapshot,designs:{}};
 assert.throws(()=>validateRendererPreviewPackage(p));
 assert.equal(validateRendererPreviewPackage(p,{allowEmpty:true}).snapshot.items.length,0);
 assert.throws(()=>normalizeSavedDraft(p),/Invalid or empty menu snapshot/);
 assert.equal(normalizeSavedDraft(p,{allowEmpty:true}).snapshot.items.length,0);
 assert.throws(()=>normalizeSavedDraft({...p,designs:undefined},{allowEmpty:true}),/Invalid design settings/);
});
test('initial builder cannot bypass a real unmapped dish or unsaved or final sheet',()=>{
 const f=event();f.menu.menus[0].dishes=['Unmapped dish'];
 assert.equal(buildDesignerDraft(f,[]).initialSnapshot,undefined);
 for(const source of [{saved:false,revision:0,status:'Draft'},{saved:true,revision:3,status:'Final'}]){
  const x=event();x.source=source;assert.equal(buildDesignerDraft(x,[]).initialSnapshot,undefined);
 }
});
