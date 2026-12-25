import {makeRendererPreviewPackage,allowedDraftFormats} from './menu-renderer-preview-package.mjs';
import {openIntegratedRenderer} from './menu-renderer-direct.mjs';
import {normalizeSavedDraft,FORMATS,AI_ART_FORMATS,validFramePng} from './menu-saved-draft.mjs';
import {menuOriginAllowed} from './menu-staging-origin.mjs';
import {basicMenuAccess} from './menu-basic-workspace.mjs';
import {eventSheetPrintDocument,seatingPrintDocument} from './event-seating-ui.mjs';
import {resolveEventMenuSummary} from './menu-event-summary.mjs';
import {installDocumentToolbar} from './document-export.mjs';
import {readSupplierDocuments} from './event-supplier-print.mjs';
export function printQueueCopies(value){const n=Number(value);if(!Number.isInteger(n)||n<1||n>100)throw Error('Enter a whole print quantity from 1 to 100.');return n;}
export function repeatSavedDocument(markup,count){
 const n=printQueueCopies(count),match=markup.match(/<body>([\s\S]*)<\/body>/i);if(!match)throw Error('Invalid saved document layout.');
 const body=match[1].replace(/<button id="print-(?:event-sheet|seating)">[^<]*<\/button>/g,'');
 return markup.replace(match[0],()=>'<body>'+Array.from({length:n},(_,i)=>'<div class="print-queue-copy"'+(i?' style="break-before:page"':'')+'>'+body+'</div>').join('')+'</body>');
}
export function combinedOperationalPrint(entries){
 if(!entries.length)throw Error('Select at least one event or supplier document.');
 const total=entries.reduce((n,x)=>n+printQueueCopies(x.copies),0);
 if(total>200)throw Error('Select up to 200 document copies per batch.');
 const parts=[];
 for(const {doc,copies} of entries){
  const markup=repeatSavedDocument(doc.markup,copies),match=markup.match(/<body>([\s\S]*)<\/body>/i);
  if(!match)throw Error('Saved document body unavailable.');
  const type=doc.kind==='supplier'?'document-supplier':doc.seating?'document-seating':'document-event';
  parts.push('<div class="print-batch-document '+type+'">'+match[1]+'</div>');
 }
 return '<!doctype html><html lang="en"><meta charset="utf-8"><title>Ragasaan event print batch</title><style>body{font:11px Arial,sans-serif}</style><body>'+parts.join('')+'</body></html>';
}
async function readQueueDocuments(call,id,includeSuppliers=false){
 const saved=await call('/api/ops/event-sheet/'+encodeURIComponent(id));
 if(!saved.source||!saved.sheet?.revision||!saved.event)throw Error('Saved Event Sheet with Planner or Admin access required.');
 const sheet=saved.sheet,revision=sheet.revision;
 if(!sheet.menuReview&&sheet.status!=='Final'){
  try{const menu=await call('/api/ops/menu/saved-draft?eventId='+encodeURIComponent(id));sheet.menuReview=await resolveEventMenuSummary(call,id,revision,menu,{allowSourcePreview:!sheet.plannerApproved&&!sheet.clientApproved});}catch{/* Existing renderer gives explicit unavailable allergen warning. */}
 }
 const docs=[{id:'event',title:'Full Event Sheet',markup:eventSheetPrintDocument('planner',saved.event,sheet),seating:false}];
 const tables=sheet.data?.seating||[],fixtures=sheet.data?.floorFixtures||[];
 if(tables.length||fixtures.length)docs.push({id:'floor',title:'Floor Plan',markup:seatingPrintDocument('floor',tables,saved.event,sheet),seating:true});
 let supplierNotes=[];
 if(includeSuppliers){try{const suppliers=await readSupplierDocuments(call,id);docs.push(...suppliers.docs);supplierNotes=suppliers.notes;}catch(e){supplierNotes=[e.message];}}
 return {revision,docs,supplierNotes};
}
export const linkedMenuAccess=(profile,can,origin)=>menuOriginAllowed(origin)&&!!profile&&can(profile,'eventSheets','edit')&&(profile.role==='Admin'||profile.policyRole==='Admin'||profile.policyRole==='Planner'||profile.planningRole==='Planner'||profile.planningRole==='OPM');
export function filterMenuEvents(events,query){const q=String(query||'').trim().toLowerCase();return events.filter(e=>[e.no,e.title,e.venue,e.date,e.planner].join(' ').toLowerCase().includes(q));}
const handoff=id=>'/api/ops/menu/designer-handoff?eventId='+encodeURIComponent(id)+'&format=designer-draft';
const savedPath=id=>'/api/ops/menu/saved-draft?eventId='+encodeURIComponent(id)+'&working=1';
// The library displays the actual saved designer draft when it belongs to the
// current Event Sheet revision. A stale draft is never presented as current.
export function linkedMenuSummary({fresh,saved}){
 const useSaved=!saved.stale&&!!saved.saved?.snapshot;
 const snapshot=useSaved?saved.saved.snapshot:fresh.snapshot;
 return {label:useSaved?'Saved designer draft · revision '+saved.revision:saved.stale?'Current Event Sheet menu · older designer draft retained until explicitly replaced':'Current Event Sheet menu · not yet saved in designer',meals:snapshot.sessions.map(meal=>({name:meal.name,count:snapshot.items.filter(item=>item.sessionId===meal.id).length}))};
}
export async function reviewLinkedMenu(call,id,includeCatalog=false){
 const [result,saved]=await Promise.all([
  call(handoff(id)+(includeCatalog?"&catalog=1":"")),
  call(savedPath(id))
 ]);
 const fresh=makeRendererPreviewPackage(result);
 if(saved.sourceRevision!==fresh.sourceRevision)throw Error('Event Sheet changed during review. Refresh and retry.');
 return {fresh,saved,catalog:result.catalog};
}
export async function launchLinkedMenu({call,id,review,open=openIntegratedRenderer,w=window}){
 const revision=review.fresh.sourceRevision,path=savedPath(id);
 return open(async()=>{
  const {fresh,saved,catalog}=await reviewLinkedMenu(call,id,true);
  if(fresh.sourceRevision!==revision||saved.revision!==review.saved.revision)throw Error('Menu or Event Sheet changed. Review the event again.');
  if(saved.stale&&!w.confirm('The existing saved designer draft belongs to an older Event Sheet revision. Open the current Event Sheet? Saving will replace that older draft.'))throw Error('Older draft preserved. Opening cancelled.');
  return {...fresh,draftRevision:saved.revision,savedDraft:saved.saved,catalog};
 },w,async(draft,expectedRevision)=>{
  if(draft?.sourceRevision!==revision||!Number.isSafeInteger(expectedRevision)||expectedRevision<0)throw Error('Invalid draft revision');
  const result=await call(path,'POST',{sourceRevision:revision,expectedRevision,draft});
  if(!result?.ok)throw Error(result?.error||'Draft save failed');
  return result;
 },{returnLabel:'Return to Menu Studio'});
}
export function mountLinkedMenuLibrary({call,$,getProfile,can,w=window}){
 const d=w.document,container=$('menu-workspace');
 const node=(tag,txt)=>{const el=d.createElement(tag);if(txt!==undefined)el.textContent=txt;return el;};
 const section=node('section');section.className='ops-work-panel';section.hidden=true;
 const heading=node('h3','Linked event menus');const hint=node('p','Select an assigned Planning event. Review its saved Event Sheet and open or restore a linked designer draft. Printing and client approval are not enabled.');hint.className='po-hint';
 const search=node('input');search.type='search';search.placeholder='Search event, venue, date or planner';search.setAttribute('aria-label','Search linked events');
 const select=node('select');select.setAttribute('aria-label','Select linked event');
 const reload=node('button','Refresh events'),reviewBtn=node('button','Review selected menu'),openBtn=node('button','Open linked designer');
 for(const b of [reload,reviewBtn,openBtn])b.type='button';openBtn.disabled=true;
 const controls=node('div');controls.className='ops-work-actions';controls.append(search,select,reload,reviewBtn,openBtn);
 const status=node('p');status.setAttribute('role','status');const detail=node('div');
 section.append(heading,hint,controls,status,detail);container.querySelector('.ops-menu-original-entry')?.before(section);
 let events=[],review=null,epoch=0;
 const clear=()=>{epoch++;review=null;openBtn.disabled=true;reviewBtn.disabled=!select.value;detail.replaceChildren();status.textContent='Select an event and review its saved menu.';};
 const options=()=>{const id=select.value;select.replaceChildren();for(const e of filterMenuEvents(events,search.value)){const opt=node('option',[e.no,e.date,e.venue,e.title].filter(Boolean).join(' · '));opt.value=e.id;select.append(opt);}if([...select.options].some(o=>o.value===id))select.value=id;reviewBtn.disabled=!select.value;clear();};
 async function refresh(){
  const token=++epoch;section.hidden=!linkedMenuAccess(getProfile(),can,w.location.origin);if(section.hidden)return;
  review=null;openBtn.disabled=true;reviewBtn.disabled=true;detail.replaceChildren();status.textContent='Loading assigned events…';
  try{const result=await call('/api/ops/events');if(token!==epoch)return;events=result.events||[];options();if(!events.length)status.textContent='No assigned events available.';}catch(e){if(token===epoch)status.textContent=e.message||'Cannot load linked events.';}
 }
 async function check(){
  clear();const token=epoch,id=select.value;if(!id)return;reviewBtn.disabled=true;status.textContent='Checking saved Event Sheet and linked draft…';
  try{const r=await reviewLinkedMenu(call,id);if(token!==epoch)return;review=r;const {fresh,saved}=r;status.textContent='Event Sheet revision '+fresh.sourceRevision+' · '+(saved.stale?'Older draft — review before replacing':saved.saved?'Saved draft revision '+saved.revision:'New draft');
   const info=linkedMenuSummary(r);detail.append(node('p',info.label));
   const list=node('ul');for(const meal of info.meals){list.append(node('li',meal.name+' · '+meal.count+' '+(meal.count===1?'dish':'dishes')));}detail.append(list);openBtn.disabled=false;
  }catch(e){if(token===epoch)status.textContent=(e.message||'Menu review failed')+' — check the saved Event Sheet for dish or course issues.';}
  finally{if(token===epoch)reviewBtn.disabled=!select.value;}
 }
 search.addEventListener('input',options);select.addEventListener('change',clear);reload.addEventListener('click',refresh);reviewBtn.addEventListener('click',check);
 openBtn.addEventListener('click',async()=>{if(!review)return;const id=select.value,r=review;openBtn.disabled=true;try{await launchLinkedMenu({call,id,review:r,w});status.textContent='Designer opened. Review again after returning to update the saved draft status.';}catch(e){status.textContent=e.message||'Unable to open designer.';}finally{review=null;openBtn.disabled=true;}});
 return {refresh};
}

// Dedicated Event Print Studio. Reuse the same authorised event APIs and
// original renderer. No separate event/menu database or approval bypass.
export async function loadPrintEvent(call,id){
 const saved=await call(savedPath(id)+'&presentation=1');
 if(!saved?.ok||!Number.isSafeInteger(saved.sourceRevision)||saved.sourceRevision<1||!Number.isSafeInteger(saved.revision)||saved.revision<0)throw Error('Save the Event Sheet before opening Print Studio.');
 if(saved.locked){
  if(saved.approvalStatus!=='Final'||saved.revision<1)throw Error('Menu is locked while approvals are pending. Complete both approvals, or reopen the draft in Event Sheet.');
  return {locked:true,revision:saved.sourceRevision,menuRevision:saved.revision};
 }
 if(saved.stale)throw Error('The saved menu belongs to an earlier Event Sheet revision. Open Pro Menu Studio and review/save the current menu first.');
 let base=saved.saved;
 if(!base){
  const result=await call(handoff(id));
  if(result?.source?.revision!==saved.sourceRevision)throw Error('Event Sheet changed. Select the event again.');
  if(result.readyForDesignerDraft!==true||result.issues?.length){
   const issues=(result.issues||[]).map(x=>[x.code==='UNMATCHED_DISH'?'No matching master dish':x.code,x.session,x.course,x.dish].filter(Boolean).join(' / '));
   throw Error(result.initialSnapshot?'No saved menu dishes yet. Add and save dishes in Event Sheet → Menu Entry, then reopen Menu Studio.':'Saved menu requires review: '+issues.join('; '));
  }
  base={...makeRendererPreviewPackage(result),designs:{}};
 }
 return {locked:false,revision:saved.sourceRevision,menuRevision:saved.revision,base:normalizeSavedDraft(base),workingPrintReady:saved.workingPrintReady===true,approvalStatus:saved.approvalStatus,hostWelcomeNote:saved.hostWelcomeNote||"",presentation:saved.presentation||{}};
}
// The dedicated print workspace may alter only presentation fields and print
// assignments. Original dishes, meal timings, and declarations come from the
// canonical saved snapshot, even if the isolated frame submits other fields.
export function printPresentationDraft(base,input){
 const original=normalizeSavedDraft(base);
 if(input?.sourceRevision!==original.sourceRevision||!Array.isArray(input?.snapshot?.items)||input.snapshot.items.length!==original.snapshot.items.length)throw Error('Menu changed; reopen Print Studio.');
 // Within-course order may change; all substantive data still comes from the canonical record.
 const remaining=original.snapshot.items.map((item,i)=>({item,i}));
 const items=input.snapshot.items.map((other,i)=>{
  const slot=original.snapshot.items[i];
  if(other?.sessionId!==slot.sessionId||other.menuCourse!==slot.menuCourse)throw Error('Menu changed; reopen Print Studio.');
  const idx=remaining.findIndex(({item})=>item.id===other.id&&item.sessionId===other.sessionId&&item.menuCourse===other.menuCourse);
  if(idx<0)throw Error('Menu changed; reopen Print Studio.');
  const [{item}]=remaining.splice(idx,1);
  const plan=Object.hasOwn(other,'draftPrintFormats')?{draftPrintFormats:other.draftPrintFormats,draftTagCopies:other.draftTagCopies||{}}:{};
  return {...item,...plan,...(Object.hasOwn(other,'printText')?{printText:other.printText}:{})};
 });
 const sessions=original.snapshot.sessions.map(meal=>{const edit=input.snapshot.sessions?.find(x=>x.id===meal.id);return typeof edit?.printHeading==='string'?{...meal,printHeading:edit.printHeading}:meal;});
 return normalizeSavedDraft({sourceRevision:original.sourceRevision,snapshot:{...original.snapshot,sessions,items},designs:input.designs});
}
// Image bytes travel only through the authorised parent and isolated preview.
const logoPath=id=>'/api/ops/menu/event-logo?eventId='+encodeURIComponent(id);
export async function loadLogoImages(call,id,draft){
 const ref=Object.values(draft?.designs||{}).find(d=>d.coupleLogoRef)?.coupleLogoRef;
 if(!ref)return {};
 const r=await call(logoPath(id)+'&ref='+encodeURIComponent(ref));
 if(!r?.ok||r.ref!==ref||typeof r.image!=='string'||!r.image.startsWith('data:image/png;base64,'))throw Error('Saved event logo unavailable. Reopen after checking file storage.');
 return {logoImages:{[ref]:r.image}};
}
export async function saveLogoChange(call,id,base,input,draft,revision,expectedRevision){
 // Ignore untrusted reference edits; an existing reference or a freshly uploaded
 // immutable object is the only source of a persistent event logo.
 const old=Object.values(base.designs||{}).find(d=>d.coupleLogoRef)?.coupleLogoRef||'';
 let ref=old;
 if(input.logoChange?.action==='replace'){
  const r=await call(logoPath(id),'POST',{sourceRevision:revision,expectedRevision,image:input.logoChange.image});
  if(!r?.ok||!/^[a-f0-9]{64}$/.test(r.ref||''))throw Error('Logo upload failed. The original saved design is unchanged.');ref=r.ref;
 }else if(input.logoChange?.action==='remove')ref='';
 for(const d of Object.values(draft.designs))delete d.coupleLogoRef;
 if(ref||old||input.logoChange){for(const f of FORMATS){const d=draft.designs[f]||={};d.coupleLogoRef=ref;}}
 return draft;
}
const artPath=id=>'/api/ops/menu/event-artwork?eventId='+encodeURIComponent(id);
export async function loadArtworkImages(call,id,draft){
 const refs=new Set(Object.values(draft?.designs||{}).map(d=>d.aiBorderRef).filter(Boolean));const artworkImages={};
 await Promise.all([...refs].map(async ref=>{const r=await call(artPath(id)+'&ref='+encodeURIComponent(ref));if(!r?.ok||r.ref!==ref||!r.image||!validFramePng(r.image))throw Error('Saved AI frame unavailable. Check private storage.');artworkImages[ref]=r.image;}));
 return refs.size?{artworkImages}:{};
}
export async function saveArtworkChanges(call,id,base,draft,sourceRevision,expectedRevision){
 for(const f of AI_ART_FORMATS){const d=draft.designs[f];if(!d)continue;const old=base.designs?.[f]?.aiBorderRef;
  if(d.aiBorderRef){if(d.aiBorderRef!==old)throw Error('Invalid saved AI artwork reference.');delete d.aiBorderImage;continue;}
  if(d.aiBorderImage){const result=await call(artPath(id),'POST',{sourceRevision,expectedRevision,image:d.aiBorderImage});if(!result?.ok||!/^[a-f0-9]{64}$/.test(result.ref||''))throw Error('AI artwork upload failed.');d.aiBorderRef=result.ref;delete d.aiBorderImage;}
  else if(d.aiBorderImage===''){delete d.aiBorderRef;}
  else if(old)d.aiBorderRef=old;
 }
 return draft;
}
export async function launchEventPrint({call,id,open=openIntegratedRenderer,w=window,mount,active=()=>true,initialFormat='',initialCopies=1,workspaceMode='',inlinePrint=false}){
 const printSelection=FORMATS.includes(initialFormat)?{initialPrintFormat:initialFormat,initialPrintCopies:printQueueCopies(initialCopies)}:{};
 let current=await loadPrintEvent(call,id);
 if(!active())throw Error('Event selection changed.');
 const revision=current.revision,menuRevision=current.menuRevision;
 const assertCurrent=next=>{if(!active()||next.revision!==revision||next.menuRevision!==menuRevision||next.locked!==current.locked)throw Error('Saved menu changed. Select the event again.');};
 if(current.locked&&workspaceMode==='style')throw Error('This approved menu is locked. Open Print Studio to print the approved snapshot. Use the existing amendment workflow to make changes.');
 if(current.locked)return open(async()=>{
  assertCurrent(await loadPrintEvent(call,id));
  const r=await call('/api/ops/menu-summary-export/'+encodeURIComponent(id)+'/print-review?sheetRevision='+revision+'&menuRevision='+menuRevision);
  if(!active()||r?.sheetRevision!==revision||r?.menuRevision!==menuRevision||r?.printReviewOnly!==true)throw Error('Approved menu changed. Select the event again.');
  const [logos,art]=await Promise.all([loadLogoImages(call,id,r.savedDraft),loadArtworkImages(call,id,r.savedDraft)]);
  if(!active())throw Error('Event selection changed.');
  return Object.keys(logos).length||Object.keys(art).length||Object.keys(printSelection).length?{...r,...logos,...art,...printSelection}:r;
 },w,null,{mount,printReviewOnly:true,printStudio:true,inlinePrint,workspaceMode});
 let expected=menuRevision;
 return open(async()=>{
  const next=await loadPrintEvent(call,id);assertCurrent(next);current=next;
  const [logos,art]=await Promise.all([loadLogoImages(call,id,current.base),loadArtworkImages(call,id,current.base)]);
  if(!active())throw Error('Event selection changed.');
  return {...current.base,savedDraft:current.base,draftRevision:expected,printStudio:true,workingPrintReady:current.workingPrintReady,approvalStatus:current.approvalStatus,hostWelcomeNote:current.hostWelcomeNote,presentation:current.presentation,...logos,...art,...printSelection};
 },w,workspaceMode==='print'?null:async(input,expectedRevision)=>{
  if(!active()||expectedRevision!==expected)throw Error('Saved menu changed. Select the event again.');
  const draft=await saveLogoChange(call,id,current.base,input,printPresentationDraft(current.base,input),revision,expectedRevision);
  if(w.location?.origin!=='http://127.0.0.1:8787')await saveArtworkChanges(call,id,current.base,draft,revision,expectedRevision);
  const result=await call(savedPath(id),'POST',{sourceRevision:revision,expectedRevision,draft});
  if(!result?.ok||result.sourceRevision!==revision||result.revision!==expected+1)throw Error(result?.error||'Print design save failed.');
  current.base=draft;expected=result.revision;return {...result,coupleLogoRef:Object.values(draft.designs).find(d=>d.coupleLogoRef)?.coupleLogoRef||'',artworkRefs:Object.fromEntries(AI_ART_FORMATS.map(f=>[f,draft.designs[f]?.aiBorderRef||'']))};
 },{mount,printStudio:true,workspaceMode,inlinePrint,generateArtwork:workspaceMode==='print'?null:async(prompt,format,expectedRevision)=>{
  if(!active()||expectedRevision!==expected||!AI_ART_FORMATS.includes(format))throw Error('Saved menu changed. Reopen Print Studio.');
  const latest=await loadPrintEvent(call,id);if(latest.locked||latest.revision!==revision||latest.menuRevision!==expected)throw Error('Saved menu changed. Reopen Print Studio.');
  const result=await call('/api/ops/menu/ai-artwork?eventId='+encodeURIComponent(id),'POST',{prompt,format,sourceRevision:revision,expectedRevision});
  if(!result?.ok||typeof result.image!=='string'||!result.image.startsWith('data:image/jpeg;base64,')||result.image.length>3500030)throw Error('AI artwork unavailable.');return result.image;
 }});
}
// One Studio for presentation and printing, with no duplicate dish builder.
export function mountEventPrintStudio({call,$,getProfile,can,w=window,designOnly=true}){
 const d=w.document,host=$('ops-menu-design-workspace'),tempPath='/api/ops/menu/temporary';
 const el=(tag,label)=>{const n=d.createElement(tag);if(label!==undefined)n.textContent=label;return n;};
 const button=label=>{const b=el('button',label);b.type='button';return b;};

 const source=el('select');source.setAttribute('aria-label','Menu source');
 const search=el('input');search.type='search';search.placeholder='Search event or saved menu';search.setAttribute('aria-label','Search saved menus');
 const select=el('select');select.setAttribute('aria-label','Select saved menu');
 const reload=button('Refresh'),print=button('Beverage menu');
 print.className='secondary';
 const bar=el('div');bar.className='ops-work-actions ops-studio-picker';bar.append(source,search,select,reload,print);
 const status=el('p');status.setAttribute('role','status');const mount=el('div');mount.dataset.opsPrintEditor='';
 host.append(bar,status,mount);
 const tools=el('details'),panel=el('div');
 tools.className='studio-more';tools.append(el('summary','More ▾'),panel);bar.append(tools);
 const master=$('ops-menu-master-open'),archive=$('ops-menu-status')?.closest('details');
 if(master)panel.append(master);
 if(archive){archive.querySelector('summary').textContent='Historical menus';panel.append(archive);}
 tools.addEventListener('keydown',e=>{if(e.key==='Escape')tools.open=false;});
 tools.addEventListener('focusout',()=>w.setTimeout(()=>{if(!tools.contains(d.activeElement))tools.open=false;},0));
 let currentId='',currentSource='',currentSearch='';
 function switchMenu(){
  if(!close()){select.value=currentId;source.value=currentSource;search.value=currentSearch;return false;}
  currentId='';epoch++;return true;
 }

 let events=[],temporary=[],epoch=0,busy=false,owner=null;
 const eventAccess=()=>linkedMenuAccess(getProfile(),can,w.location.origin);
 const tempAccess=()=>basicMenuAccess(getProfile(),can,w.location.origin);
 const active=()=>!!getProfile()&&getProfile()===owner&&!host.hidden&&!host.closest('#menu-workspace')?.hidden&&(source.value==='temporary'?tempAccess():eventAccess());
 const option=(value,label)=>{const o=el('option',label);o.value=value;return o;};
 function close(){const closer=mount.querySelector('[data-ops-close-editor]');if(closer){if(closer.disabled)return false;closer.click();}return !mount.firstElementChild;}
 function options(id=select.value){
  const q=search.value.trim().toLowerCase();
  const rows=source.value==='temporary'?temporary.filter(x=>String(x.title||'').toLowerCase().includes(q)).map(x=>[x.id,x.title+' · r'+x.revision]):filterMenuEvents(events,q).map(e=>[e.id,[e.no,e.date,e.venue,e.title].filter(Boolean).join(' · ')]);
  select.replaceChildren(option('','Choose saved menu…'),...rows.map(([key,label])=>option(key,label)));if(rows.some(x=>x[0]===id))select.value=id;
  print.disabled=busy||!select.value;print.hidden=true;reload.disabled=busy;
  if(!busy&&source.value==='event'&&select.value){
   const selected=select.value,token=epoch;
   Promise.resolve().then(()=>call('/api/drinks-packages/event/'+encodeURIComponent(selected))).then(data=>{
    if(token===epoch&&active()&&select.value===selected&&source.value==='event')print.hidden=!data?.approved?.scopes?.some(x=>x.type==='alcohol');
   }).catch(()=>{ /* Package access remains separate from food printing. */ });
  }
 }
 async function launch(workspaceMode='combined'){
  if(busy||!active()||!select.value||!close())return;
  const id=select.value,kind=source.value,token=++epoch;currentId=id;currentSource=kind;currentSearch=search.value;busy=true;options(id);for(const n of [source,search,select])n.disabled=true;
  const allowed=()=>active()&&epoch===token&&source.value===kind&&select.value===id;
  status.textContent='Loading saved menu…';
  try{
   if(kind==='event'){
    await launchEventPrint({call,id,w,mount,active:allowed,workspaceMode});
   }else{
    const path=tempPath+'?id='+encodeURIComponent(id),current=await call(path);if(!allowed())return;let expected=current.revision,base=normalizeSavedDraft(current.draft);
    await openIntegratedRenderer(async()=>{const fresh=await call(path);if(!allowed()||fresh.revision!==expected)throw Error('Basic menu changed. Reopen it.');base=normalizeSavedDraft(fresh.draft);return {...base,savedDraft:base,draftRevision:expected,temporaryMenu:true};},w,workspaceMode==='print'?null:async(input,revision)=>{
     if(!allowed()||revision!==expected)throw Error('Basic menu revision changed.');
     if(input.logoChange)throw Error('Temporary logo persistence is not enabled.');
     const draft=printPresentationDraft(base,input),result=await call(path,'POST',{expectedRevision:expected,draft});
     if(!result?.ok||result.revision!==expected+1)throw Error('Basic design save failed.');
     base=draft;expected=result.revision;status.textContent='Basic design saved · revision '+expected;return result;
    },{mount,printStudio:true,temporaryMenu:true,workspaceMode});
   }
   if(allowed())status.textContent='';
  }catch(e){if(allowed())status.textContent=e.message;}
  finally{busy=false;for(const n of [source,search,select])n.disabled=false;options(id);}
 }
 async function refresh(requestedId='',requestedTemporaryId=''){
  if(busy||!close())return;owner=getProfile();const token=++epoch;
  events=[];temporary=[];search.value='';const kinds=[];if(eventAccess())kinds.push(option('event','Event Sheet menus'));if(tempAccess())kinds.push(option('temporary','Basic menus'));source.replaceChildren(...kinds);
  if(requestedTemporaryId&&tempAccess())source.value='temporary';options('');if(!active())return;
  status.textContent='Loading saved menus…';
  try{
   const result=await Promise.allSettled([eventAccess()?call('/api/ops/events'):Promise.resolve({events:[]}),tempAccess()?call(tempPath):Promise.resolve({menus:[]})]);
   if(token!==epoch||!active())return;
   if(result[0].status==='fulfilled')events=result[0].value.events||[];
   if(result[1].status==='fulfilled')temporary=result[1].value.menus||[];
   const id=source.value==='temporary'?requestedTemporaryId:requestedId;options(id);
   const error=result[source.value==='temporary'?1:0];status.textContent=error.status==='rejected'?error.reason.message:id&&!select.value?'Requested menu unavailable or not assigned.':'Select a saved menu for design and printing.';
   if(select.value)await launch();else if(!id&&error.status==='fulfilled')firstMenu();
  }catch(e){if(token===epoch&&active())status.textContent=e.message;}
 }
 source.onchange=()=>{if(switchMenu()){search.value='';options('');firstMenu();}};
 function firstMenu(){
  if(select.options.length>1){select.selectedIndex=1;void launch();}
  else status.textContent='No saved menus available.';
 }
 search.oninput=()=>{if(switchMenu()){options('');status.textContent=select.options.length>1?'':'No matching menus.';}};
 search.onkeydown=e=>{if(e.key==='Enter'&&!busy&&select.options.length>1){e.preventDefault();firstMenu();}};
 select.onchange=()=>{if(switchMenu()){options();if(select.value)void launch();}};
 reload.onclick=()=>refresh(source.value==='event'?select.value:'',source.value==='temporary'?select.value:'');
 print.onclick=async()=>{
  const id=select.value;
  try{
   const result=await call('/api/drinks-packages/event/'+encodeURIComponent(id));
   if(!active()||select.value!==id)return;
   showBeverageMenu(d,result,call);
  }catch(e){status.textContent=e.message;}
 };
 return {open:refresh,close};
}

// Only approved package items belong on guest-facing bar stationery.
export function beveragePrintPlan(plan){
 const scope=plan?.scopes?.find(s=>s.type==='alcohol');
 if(!scope)throw Error('Select and approve an alcohol package in the Event Sheet first.');
 const mode=plan.selection?.alcohol?.recipeService;
 const categories=['Cocktails','Mocktails','Sparkling wine','Beer','Wine','Spirits','Liqueurs & shots'];
 const groups=categories.map(()=>new Set());
 for(const item of plan.items||[]){
  if(item.packageId!==scope.packageId)continue;
  const g=item.groupId,label=String(item.label||item.productName||'').trim();
  if(!label)continue;
  const sparkling=/sparkling|champagne|prosecco|cava|crémant|franciacorta/i.test(label+' '+item.category);
  const i=g==='cocktails'?0:g==='mocktails'?1:
   (g==='sparkling'||sparkling&&/^(welcome|wine-)/.test(g))?2:
   g==='beer'?3:/^wine-(red|white|rose)$/.test(g)?4:
   /^(shots(-\d+)?|shooters|liqueurs?)$/.test(g)||g==='spirits'&&/liqueur/i.test(item.category)?6:
   g==='spirits'?5:-1;
  if(i>=0)groups[i].add(label);
 }
 for(const r of plan.customRecipes||[])if(['Cocktail','Mocktail'].includes(r.type)&&r.name)groups[r.type==='Cocktail'?0:1].add(r.name);
 const tags=groups.slice(0,2).flatMap((rows,i)=>[...rows].flatMap(label=>Array(2).fill({label,kind:categories[i]})));
 if(tags.length&&!['whole-day','reception'].includes(mode))throw Error('Choose Whole day or Reception only in Bev Select, then save and approve the alcohol package.');
 const sections=groups.flatMap((rows,i)=>rows.size&&(i>=2||mode==='whole-day')?[{name:categories[i],items:[...rows],note:i===6?'Available for two hours after dinner only':''}]:[]);
 if(!sections.length&&!tags.length)throw Error('No printable drinks in this approved package.');
 const reception=mode==='reception'?groups.slice(0,2).flatMap((rows,i)=>rows.size?[{name:categories[i],items:[...rows]}]:[]):[];
 return {sections,reception,tags};
}
export function showBeverageMenu(d,result,call){
 const plan=beveragePrintPlan(result.approved),dialog=d.createElement('dialog'),frame=d.createElement('iframe');
 dialog.style.cssText='width:min(960px,96vw);padding:14px;border:1px solid #bf9b54;border-radius:12px;background:#faf8f1';
 const toolbar=d.createElement('div');toolbar.style.cssText='display:flex;flex-wrap:wrap;align-items:center;gap:10px;padding-bottom:12px';
 const status=d.createElement('span');status.setAttribute('role','status');
 frame.title='Approved drinks print preview';frame.style.cssText='display:block;width:100%;height:70vh;border:0';
 dialog.append(toolbar,status,frame);d.body.append(dialog);dialog.onclose=()=>dialog.remove();dialog.showModal();
 const doc=frame.contentDocument;
 function node(tag,text,parent){const n=doc.createElement(tag);n.textContent=text;parent.append(n);return n;}
 const drinksCSS=`@page{size:A4 portrait;margin:0}*{box-sizing:border-box}body{margin:0;background:#edeae4;text-align:center;color:#312b24;font:14pt Georgia}
 section{background:white;margin:8px auto;width:210mm;height:296mm;padding:15mm;break-after:page;outline:1pt solid #b69653;outline-offset:-9mm}
 section:last-child{break-after:auto}h1{font:32pt Georgia;margin:8mm auto}h2{font:small-caps 18pt Georgia;color:#876526;margin:7mm auto 2mm}p{margin:2mm;overflow-wrap:anywhere}
 small{letter-spacing:3px;color:#846020}.fold{outline:0;display:grid;grid-template-columns:repeat(2,85mm);grid-auto-rows:60mm;gap:4mm;padding:20mm 18mm}
 article{border:1px dashed #aaa;display:grid;grid-template-rows:1fr 1fr}article div{display:grid;align-content:center;border:1px solid #b69653;margin:2mm;overflow-wrap:anywhere;font-size:15pt}
 article div:first-child{transform:rotate(180deg)}article small{font:9pt Arial;letter-spacing:1px;margin-bottom:2mm}
 @media print{body{background:white}section{margin:0}}`;
 // Use the preview document's own stylesheet and leave the host CSP unchanged.
 const sheet=new doc.defaultView.CSSStyleSheet();
 sheet.replaceSync(drinksCSS);
 doc.adoptedStyleSheets=[sheet];
 let ready=false;
 function render(view){
  ready=false;doc.body.replaceChildren();status.textContent='';
  let page;
  if(view==='fold')plan.tags.forEach(({kind,label},i)=>{
   if(i%8===0){page=node('section','',doc.body);page.className='fold';}
   const tag=node('article','',page);
   for(let side=0;side<2;side++){const face=node('div','',tag);node('small',kind,face);face.append(label);}
  });
  else{
   const start=()=>{page=node('section','',doc.body);node('small','RAGASAAN',page);node('h1',view==='reception'?'Reception Drinks':'Drinks Menu',page);};start();
   for(const {name,items,note} of plan[view]){
    const block=node('div','',page);node('h2',name,block);if(note)node('em',note,block);node('p',items.join('   ·   '),block);
    if(block.getBoundingClientRect().bottom>page.getBoundingClientRect().bottom-54&&page.children.length>3){start();page.append(block);}
   }
  }
  if(result.sample)for(const sheet of doc.querySelectorAll('section')){sheet.style.position='relative';const mark=node('small','EVENT 3 · SAMPLE ONLY',sheet);mark.style.cssText='position:absolute;top:3mm;left:0;width:100%;font:8pt Arial;color:#933';}
  ready=doc.querySelector('section')?.clientHeight>1100&&![...doc.querySelectorAll('section,article,article div')].some(n=>n.scrollHeight>n.clientHeight+1||n.scrollWidth>n.clientWidth+1);
  if(!ready)status.textContent='Text exceeds the printable area. Review the selected drinks before printing.';
 }
 function action(label,fn){const b=d.createElement('button');b.type='button';b.textContent=label;b.onclick=fn;toolbar.append(b);}
 if(plan.sections.length)action('A4 drinks menu',()=>render('sections'));
 if(plan.reception.length)action('Reception A4',()=>render('reception'));
 if(plan.tags.length)action('Fold labels · '+plan.tags.length,()=>render('fold'));
 action('Print / Save PDF',async()=>{
  if(!ready)return;
  try{
   const fresh=await call('/api/drinks-packages/event/'+encodeURIComponent(result.event.id));
   if(JSON.stringify(beveragePrintPlan(fresh.approved))!==JSON.stringify(plan))throw Error('The approved package changed. Reopen the beverage menu.');
   if(dialog.open&&ready)frame.contentWindow.print();
  }catch(e){status.textContent=e.message;}
 });
 action('Close',()=>dialog.close());render(plan.sections.length?'sections':'reception');
}

export function eventThreeSample(e){
 if(e?.id!=='62e635a0-27ec-4410-879d-b458f17ccde4'||String(e.no)!=='3'||e.date!=='2030-02-05'||e.title!=='QA TEST 2412 · Proposal workflow · DO NOT BOOK')throw Error('Sample event only');
 const sessions=[{id:'lunch',name:'Lunch',serviceMode:'Buffet'},{id:'live',name:'Live Station',serviceMode:'Live Station'},{id:'dinner',name:'Dinner',serviceMode:'Plated Service'}];
 const items=[];
 function add(sessionId,name,allergens,formats,menuCourse='Other',dietaryType='vegetarian'){
  items.push({id:'sample'+items.length,sessionId,name,menuCourse,category:'Sample',allergens,mayContain:[],dietaryType,draftPrintFormats:formats,draftTagCopies:Object.fromEntries(formats.filter(f=>f.endsWith('-grid')).map(f=>[f,2]))});
 }
 const buffet=['a4','foldtags-grid','a6-grid','a8-grid'];
 add('lunch','Char Grilled Broccoli, Asparagus and Carrots with Lemon Gravy and Toasted Sesame Seeds',['Sesame'],buffet);
 add('lunch','Paneer Tikka',['Milk'],buffet);
 add('lunch','Vegetable Biryani',['Milk'],buffet);
 add('lunch','Pistachio Kulfi',['Milk','Nuts'],buffet);
 add('live','Masala Dosa',['Mustard'],['a4-live'],'Live Station');
 add('live','Coconut Chutney',['Mustard'],['a4-live'],'Live Station');
 add('dinner','Dahi Puri',['Gluten','Milk'],['half-a4'],'Starter');
 add('dinner','Paneer Makhani',['Milk','Nuts'],['half-a4'],'Main Course');
 add('dinner','Gulab Jamun',['Milk','Gluten'],['half-a4'],'Dessert');
 for(const [name,a] of [['Mini Samosa',['Gluten']],['Chilli Paneer',['Milk']],['Sesame Toast',['Sesame','Gluten']]])add('lunch',name,a,['canape-grid']);
 const title='Event 3 · Sample Menu';
 const savedDraft={format:'po-raga-renderer-preview-v1',printApproval:false,sourceRevision:1,snapshot:{format:'ragasaan-event-v2',title,name:title,venue:'Addington Palace',date:e.date,sessions,items},designs:{}};
 const packageId='sample-only';
 const plan={scopes:[{type:'alcohol',packageId}],selection:{alcohol:{recipeService:'reception'}},items:Object.entries({cocktails:'Passion Fruit Martini',mocktails:'Mango & Mint Cooler',sparkling:'Prosecco',beer:'Kingfisher','wine-red':'Merlot','wine-white':'Sauvignon Blanc',spirits:'London Dry Gin',shots:'Limoncello'}).map(([groupId,label])=>({groupId,label,packageId}))};
 return {savedDraft,plan};
}
export async function openEventThreeSample(e){
 const {savedDraft,plan}=eventThreeSample(e);
 const d=document,box=d.createElement('dialog'),mount=d.createElement('div'),note=d.createElement('strong');
 box.style.cssText='width:98vw;max-width:98vw;height:97vh;max-height:97vh;padding:8px;border:1px solid #b69653';
 note.textContent='Event 3 · Test only · Sample dishes and drinks · No booking changes ';
 box.append(note);
 const action=(title,fn)=>{const b=d.createElement('button');b.type='button';b.textContent=title;b.onclick=fn;box.append(b);};
 action('Sample beverage menu',()=>showBeverageMenu(d,{event:e,approved:plan,sample:true},async()=>({approved:plan})));
 action('Close sample',()=>box.close());box.append(mount);box.onclose=()=>box.remove();d.body.append(box);box.showModal();
 try{await openIntegratedRenderer(async()=>({savedDraft,draftRevision:1,workingPrintReady:false}),window,null,{mount,printStudio:true,workspaceMode:'combined'});}
 catch(err){box.close();throw err;}
}
