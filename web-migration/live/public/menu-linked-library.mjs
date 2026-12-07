import {makeRendererPreviewPackage,validateRendererPreviewPackage,allowedDraftFormats} from './menu-renderer-preview-package.mjs';
import {openIntegratedRenderer} from './menu-renderer-direct.mjs';
import {normalizeSavedDraft,recoverMenuDraft,FORMATS,AI_ART_FORMATS,validFramePng} from './menu-saved-draft.mjs';
import {menuOriginAllowed} from './menu-staging-origin.mjs';
import {BASIC_FORMATS,basicCourses,basicPreview} from './menu-basic-workspace.mjs';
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
 const saved=await call(savedPath(id));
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
   throw Error('Correct the saved Event Sheet menu before printing. '+issues.join('; '));
  }
  base={...makeRendererPreviewPackage(result),designs:{}};
 }
 return {locked:false,revision:saved.sourceRevision,menuRevision:saved.revision,base:normalizeSavedDraft(base),workingPrintReady:saved.workingPrintReady===true,approvalStatus:saved.approvalStatus,hostWelcomeNote:saved.hostWelcomeNote||""};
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
export async function launchEventPrint({call,id,open=openIntegratedRenderer,w=window,mount,active=()=>true,initialFormat='',initialCopies=1,workspaceMode=''}){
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
 },w,null,{mount,printReviewOnly:true,printStudio:true});
 let expected=menuRevision;
 return open(async()=>{
  const next=await loadPrintEvent(call,id);assertCurrent(next);current=next;
  const [logos,art]=await Promise.all([loadLogoImages(call,id,current.base),loadArtworkImages(call,id,current.base)]);
  if(!active())throw Error('Event selection changed.');
  return {...current.base,savedDraft:current.base,draftRevision:expected,printStudio:true,workingPrintReady:current.workingPrintReady,approvalStatus:current.approvalStatus,hostWelcomeNote:current.hostWelcomeNote,...logos,...art,...printSelection};
 },w,workspaceMode==='print'?null:async(input,expectedRevision)=>{
  if(!active()||expectedRevision!==expected)throw Error('Saved menu changed. Select the event again.');
  const draft=await saveLogoChange(call,id,current.base,input,printPresentationDraft(current.base,input),revision,expectedRevision);
  if(w.location?.origin!=='http://127.0.0.1:8787')await saveArtworkChanges(call,id,current.base,draft,revision,expectedRevision);
  const result=await call(savedPath(id),'POST',{sourceRevision:revision,expectedRevision,draft});
  if(!result?.ok||result.sourceRevision!==revision||result.revision!==expected+1)throw Error(result?.error||'Print design save failed.');
  current.base=draft;expected=result.revision;return {...result,coupleLogoRef:Object.values(draft.designs).find(d=>d.coupleLogoRef)?.coupleLogoRef||'',artworkRefs:Object.fromEntries(AI_ART_FORMATS.map(f=>[f,draft.designs[f]?.aiBorderRef||'']))};
 },{mount,printStudio:true,workspaceMode,generateArtwork:workspaceMode==='print'?null:async(prompt,format,expectedRevision)=>{
  if(!active()||expectedRevision!==expected||!AI_ART_FORMATS.includes(format))throw Error('Saved menu changed. Reopen Print Studio.');
  const latest=await loadPrintEvent(call,id);if(latest.locked||latest.revision!==revision||latest.menuRevision!==expected)throw Error('Saved menu changed. Reopen Print Studio.');
  const result=await call('/api/ops/menu/ai-artwork?eventId='+encodeURIComponent(id),'POST',{prompt,format,sourceRevision:revision,expectedRevision});
  if(!result?.ok||typeof result.image!=='string'||!result.image.startsWith('data:image/jpeg;base64,')||result.image.length>3500030)throw Error('AI artwork unavailable.');return result.image;
 }});
}
// Dedicated event menu creation retains the existing revision-guarded API.
export async function launchEventMenuCreation({call,id,w=window,mount,active=()=>true,open=openIntegratedRenderer}){
 const path=savedPath(id),saved=await call(path+'&recover=1');
 let revision=saved.sourceRevision,expected=saved.revision;
 if(!active()||!Number.isSafeInteger(revision)||revision<1||!Number.isSafeInteger(expected)||expected<0||saved.locked)throw Error('Save or reopen an editable Event Sheet first.');
 const recovered=recoverMenuDraft(saved,revision);
 const result=await call(handoff(id)+'&catalog=1');
 if(!active()||result.source?.revision!==revision)throw Error('Event Sheet changed. Select the event again.');
 const empty=!recovered&&expected===0&&result.initialSnapshot&&result.source?.saved&&result.source.status==='Draft'&&result.printApproval===false;
 if(!recovered&&!empty&&result.readyForDesignerDraft!==true)throw Error('Menu source requires review: '+(result.issues||[]).map(x=>[x.code,x.session,x.course,x.dish].filter(Boolean).join(' / ')).join('; '));
 const base=recovered||(empty?validateRendererPreviewPackage({format:'po-raga-renderer-preview-v1',printApproval:false,sourceRevision:revision,snapshot:result.initialSnapshot},{allowEmpty:true}):makeRendererPreviewPackage(result));
 if(saved.stale&&!w.confirm('Review the older saved menu against the current Event Sheet before saving. Open review copy?'))return false;
 const warning=saved.stale?'Older draft reopened for review. Confirm mapping before saving.':saved.pendingMaterial?'Current changes do not replace the approved service snapshot.':'';
 const assets=await Promise.all([loadLogoImages(call,id,base),loadArtworkImages(call,id,base)]);
 if(!active())throw Error('Event selection changed.');
 return open(async()=>{const latest=await call(path+'&recover=1');if(!active()||latest.sourceRevision!==revision||latest.revision!==expected||latest.locked)throw Error('Saved menu changed. Reopen the event.');return {...base,savedDraft:recovered,draftRevision:expected,catalog:result.catalog||{items:[]},recoveryWarning:warning,initialEmptyDraft:!!empty,...assets[0],...assets[1],liveSave:!saved.stale};},w,async(input,expectedRevision)=>{
  if(!active()||expectedRevision!==expected||input?.sourceRevision!==revision)throw Error('Menu changed. Reopen the event.');
  const draft=normalizeSavedDraft(input);
  const response=await call(path,'POST',{sourceRevision:revision,expectedRevision,draft,syncItinerary:true});
  if(!response?.ok||response.revision!==expected+1||!Number.isSafeInteger(response.sourceRevision)||response.sourceRevision<revision)throw Error('Menu save failed or revision changed.');
  expected=response.revision;revision=response.sourceRevision;return response;
 },{mount,menuBuildOnly:true,returnLabel:'Return to Menu Studio'});
}
export function mountEventPrintStudio({call,$,getProfile,can,w=window,designOnly=false}){
 const d=w.document,host=$(designOnly?'ops-menu-design-workspace':'ops-event-print-workspace');
 const el=(tag,label)=>{const n=d.createElement(tag);if(label!==undefined)n.textContent=label;return n;};
 const heading=el('h2',designOnly?'Event-linked menu':'Select event & documents'),hint=el('p',designOnly?'Choose an event. Create its menu, then style the saved design.':'Choose an event, select documents and quantities, and preview or print.');hint.className='po-hint';
 const search=el('input');search.type='search';search.placeholder='Search event no, date or venue';search.setAttribute('aria-label','Search events');
 const select=el('select');select.setAttribute('aria-label',designOnly?'Select event for Menu Studio':'Select event for Print Studio');
 const reload=el('button','Refresh events'),open=el('button','Menu Creation'),repair=el('button','Styling & Graphics');for(const b of [reload,open,repair])b.type='button';
 const bar=el('div');bar.className='ops-work-actions';bar.append(search,select,reload);if(designOnly)bar.append(open,repair);
 const status=el('p');status.setAttribute('role','status');const mount=el('div');mount.dataset.opsPrintEditor='';
 const queue=el('section');queue.className='ops-work-panel';queue.hidden=true;
 const queueLayout=el('div');queueLayout.className='event-print-queue-layout';
 const queueList=el('div'),previewPane=el('div');queueList.className='event-print-queue-list';previewPane.className='event-print-queue-preview';
 const previewTitle=el('h3','Document preview'),preview=el('iframe');preview.title='Saved event document preview';preview.setAttribute('sandbox','');preview.className='event-print-preview-frame';
 previewPane.append(previewTitle,preview);queueLayout.append(queueList,previewPane);
 const queueStatus=el('p');queueStatus.setAttribute('role','status');const actions=el('div');actions.className='ops-work-actions';
 const batch=el('button','Print selected / Save PDF');batch.type='button';batch.disabled=true;const nextMenu=el('button','Next menu preview');nextMenu.type='button';nextMenu.hidden=true;const cancelBatch=el('button','Clear batch');cancelBatch.type='button';cancelBatch.hidden=true;actions.append(batch,nextMenu,cancelBatch,queueStatus);
 queue.append(queueLayout,actions);
 let queueEpoch=0,queueRevision=0,queueId='',queueRows=[],menuBatch=[],batchRunning=false;
 function clearMenuBatch(){menuBatch=[];nextMenu.hidden=cancelBatch.hidden=true;}
 function updateMenuBatch(){nextMenu.hidden=!menuBatch.length;cancelBatch.hidden=!menuBatch.length;nextMenu.textContent=menuBatch.length?'Open next: '+menuBatch[0].doc.title+' ('+menuBatch.length+' remaining)':'Open next menu format';}
 function clearQueue(){clearMenuBatch();queueEpoch++;queueRevision=0;queueId='';queueRows=[];queue.hidden=true;queueList.replaceChildren();preview.removeAttribute('srcdoc');batch.disabled=true;}
 function updateQueue(){batch.disabled=batchRunning||!queueRows.some(r=>r.checked.checked);queueStatus.textContent=queueRows.filter(r=>r.checked.checked).length+' documents selected';}
 function showDocument(doc){if(!close())return;preview.hidden=false;previewTitle.textContent=doc.title;const source=w.location.origin+'/event-document-print.css';const cls=doc.kind==='supplier'?'document-supplier':doc.seating?'document-seating':'document-event';preview.srcdoc=doc.markup.replace(/<style>[\s\S]*?<\/style>/gi,'').replace(/<link rel="stylesheet" href="\/event-document-print\.css">/gi,'').replace('<body>','<link rel="stylesheet" href="'+source+'"><body class="'+cls+'">').replace(/<button id="print-(?:event-sheet|seating)">[^<]*<\/button>/g,'');}
 async function loadQueue(){
  clearQueue();const id=select.value,token=queueEpoch;if(!id||!active()||designOnly)return;
  try{const data=await readQueueDocuments(call,id,can(getProfile(),'orders')&&can(getProfile(),'word'));if(!active()||token!==queueEpoch||select.value!==id)return;
   queueId=id;queueRevision=data.revision;queue.hidden=false;queueList.append(el('h3','Event documents'));
   const head=el('div','Select document · Copies');head.className='event-print-queue-heading';queueList.append(head);
   let supplierHeading=false;
   for(const doc of data.docs){if(doc.kind==='supplier'&&!supplierHeading){queueList.append(el('h3','Supplier Purchase Orders'));supplierHeading=true;}const row=el('div');row.className='event-print-queue-row';const checked=el('input');checked.type='checkbox';checked.setAttribute('aria-label','Select '+doc.title);const label=el('button',doc.title);label.type='button';label.className='secondary';const qty=el('input');qty.type='number';qty.min='1';qty.max='100';qty.step='1';qty.value='1';qty.setAttribute('aria-label',doc.title+' print quantity');row.append(checked,label,qty);queueList.append(row);queueRows.push({doc,checked,qty});checked.onchange=updateQueue;label.onclick=()=>showDocument(doc);}
   if(!data.docs.some(x=>x.id==='floor'))queueList.append(el('small','Floor Plan — no saved layout.'));
   if(can(getProfile(),'orders')&&can(getProfile(),'word')){if(!supplierHeading)queueList.append(el('h3','Supplier Purchase Orders'),el('small','No available saved external supplier POs.'));for(const note of data.supplierNotes||[])queueList.append(el('small',note));}
   showDocument(data.docs[0]);updateQueue();
   const menus=el('section');menus.className='event-print-menu-list';menus.append(el('h3','Menu Cards & Labels'));queueList.append(menus);
   try{
    const current=await loadPrintEvent(call,id);
    let formatIds=[];
    if(current.locked){const review=await call('/api/ops/menu-summary-export/'+encodeURIComponent(id)+'/print-review?sheetRevision='+current.revision+'&menuRevision='+current.menuRevision);formatIds=(review.manifest?.formats||[]).filter(f=>f.dishes>0).map(f=>f.id);}
    else{const snapshot=current.base.snapshot;formatIds=FORMATS.filter(f=>snapshot.items.some(item=>{const meal=snapshot.sessions.find(s=>s.id===item.sessionId);return meal&&allowedDraftFormats(meal,item.menuCourse).includes(f)&&(!Array.isArray(item.draftPrintFormats)||item.draftPrintFormats.includes(f));}));}
    if(!active()||token!==queueEpoch||select.value!==id)return;
    const labels={'half-a4':'Table Menu Card','a4':'A4 Menu','a4-live':'Live Station A4','a6-grid':'A6 Tags','a8-grid':'A8 Tags','foldtags-grid':'Fold Tags','canape-grid':'Canapé Labels'};
    for(const format of ['half-a4','a4','a4-live','a6-grid','a8-grid','foldtags-grid','canape-grid'].filter(f=>formatIds.includes(f))){
     const row=el('div');row.className='event-print-queue-row';const checked=el('input');checked.type='checkbox';checked.setAttribute('aria-label','Select '+labels[format]);const b=el('button',labels[format]);b.type='button';b.className='secondary';const qty=el('input');qty.type='number';qty.min='1';qty.max='100';qty.step='1';qty.value='1';qty.setAttribute('aria-label',labels[format]+' print quantity');row.append(checked,b,qty);menus.append(row);queueRows.push({doc:{id:'menu:'+format,title:labels[format],kind:'menu',format,revision:current.revision,menuRevision:current.menuRevision,locked:current.locked},checked,qty});checked.onchange=updateQueue;
     b.onclick=()=>{try{const n=printQueueCopies(qty.value);void launch(format,n);}catch(e){queueStatus.textContent=e.message;}};
    }
    if(!formatIds.length)menus.append(el('small','No printable formats assigned.'));
    else menus.append(el('small','Select formats for the batch, or click a name to open its preview. Menu formats use separate print dialogs to preserve paper and tray settings.'));updateQueue();
   }catch(e){if(token===queueEpoch&&active())menus.append(el('small',e.message));}
  }catch(e){if(token===queueEpoch&&active()){queue.hidden=false;queueList.append(el('p',e.message));queueStatus.textContent='Save or review the Event Sheet before printing.';}}
 }
 cancelBatch.onclick=()=>{clearMenuBatch();queueStatus.textContent='Remaining menu batch cleared.';};
 nextMenu.onclick=async()=>{
  if(batchRunning||!active()||queueId!==select.value||!menuBatch.length||!close())return;
  const item=menuBatch[0],id=queueId,token=queueEpoch;batchRunning=true;nextMenu.disabled=true;updateQueue();
  try{const current=await loadPrintEvent(call,id);if(!active()||token!==queueEpoch||queueId!==id||current.revision!==item.doc.revision||current.menuRevision!==item.doc.menuRevision||current.locked!==item.doc.locked)throw Error('Saved menu changed. Refresh the event and prepare the batch again.');
   const opened=await launch(item.doc.format,item.copies);
   if(opened&&token===queueEpoch){menuBatch.shift();updateMenuBatch();queueStatus.textContent=menuBatch.length?'Preview opened. Print or save PDF, close the preview, then open the next menu format.':'Last menu preview opened. Complete printing in the native dialog.';}
  }catch(e){clearMenuBatch();queueStatus.textContent=e.message;}finally{batchRunning=false;nextMenu.disabled=false;if(token===queueEpoch)updateQueue();}
 };
 batch.onclick=async()=>{
  if(batchRunning||!active()||queueId!==select.value||!close())return;
  const chosen=queueRows.filter(r=>r.checked.checked);if(!chosen.length)return;
  const token=queueEpoch,id=queueId,revision=queueRevision;let popup=null;
  try{
   const entries=chosen.map(r=>({doc:r.doc,copies:printQueueCopies(r.qty.value)}));
   const operational=entries.filter(r=>r.doc.kind!=='menu'),menus=entries.filter(r=>r.doc.kind==='menu');
   if(operational.length){popup=w.open('','_blank');if(!popup)throw Error('Allow pop-ups to open the combined document preview.');popup.opener=null;}
   clearMenuBatch();batchRunning=true;updateQueue();
   const fresh=await readQueueDocuments(call,id,can(getProfile(),'orders')&&can(getProfile(),'word'));
   if(!active()||token!==queueEpoch||select.value!==id||fresh.revision!==revision)throw Error('Event selection or saved revision changed. Reload before printing.');
   for(const item of operational){const doc=fresh.docs.find(x=>x.id===item.doc.id);if(!doc||doc.markup!==item.doc.markup||JSON.stringify(doc.word)!==JSON.stringify(item.doc.word))throw Error('Selected document changed. Reload before printing.');}
   if(menus.length){const current=await loadPrintEvent(call,id);if(!active()||token!==queueEpoch||menus.some(x=>current.revision!==x.doc.revision||current.menuRevision!==x.doc.menuRevision||current.locked!==x.doc.locked))throw Error('Saved menu changed. Refresh the event and prepare the batch again.');}
   if(popup){
    if(operational.length===1){const {doc,copies}=operational[0];installDocumentToolbar(popup,repeatSavedDocument(doc.markup,copies),{seating:doc.seating,supplier:doc.kind==='supplier',word:doc.kind!=='supplier',downloadWord:doc.word&&doc.kind==='supplier'?async()=>{const profile=getProfile();if(!active()||!can(profile,'word')||!can(profile,'orders'))throw Error('Sign in with purchase order access again.');const response=await w.fetch(doc.word.path,{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json','X-CSRF-Token':profile?.csrf||''},body:JSON.stringify(doc.word.fields)});if(!response.ok||!String(response.headers.get('Content-Type')).includes('wordprocessingml.document'))throw Error('Supplier Word export unavailable. Review the saved order.');const blob=await response.blob();const filename=/filename="([^"]+\.docx)"/.exec(response.headers.get('Content-Disposition')||'')?.[1]||doc.title+'.docx';return {blob,filename};}:null});}
    else installDocumentToolbar(popup,combinedOperationalPrint(operational),{word:false,logo:false});
   }
   menuBatch=menus;updateMenuBatch();queueStatus.textContent=(operational.length?'Event/PO print preview prepared. Print or save PDF there. ':'')+(menus.length?'Use Open next to review and print each selected menu format.':'');
  }catch(e){popup?.close();clearMenuBatch();queueStatus.textContent=e.message;}finally{batchRunning=false;if(token===queueEpoch)batch.disabled=!queueRows.some(r=>r.checked.checked);}
 };

 const temporary=el('details');temporary.append(el('summary','Independent menus · no Planning event'));
 const temporaryList=el('select'),tempTitle=el('input'),tempFormat=el('select'),tempSearch=el('input'),tempDish=el('select'),tempCourse=el('select'),tempStatus=el('p');
 tempTitle.placeholder='Menu title';tempTitle.maxLength=180;tempTitle.setAttribute('aria-label','Temporary menu title');temporaryList.setAttribute('aria-label','Saved temporary menus');tempSearch.placeholder='Find first dish';tempSearch.type='search';tempDish.setAttribute('aria-label','First menu dish');tempCourse.setAttribute('aria-label','Course');tempFormat.setAttribute('aria-label','Service format');
 for(const [id,label] of BASIC_FORMATS){const o=el('option',label);o.value=id;tempFormat.append(o);}
 const tempLoad=el('button','Refresh temporary menus'),tempNew=el('button','Create menu'),tempEdit=el('button','Edit menu & allergens'),tempPrint=el('button','Style & print');for(const b of [tempLoad,tempNew,tempEdit,tempPrint])b.type='button';
 const tempControls=el('div');tempControls.className='ops-work-actions';tempControls.append(temporaryList,tempLoad,tempEdit,tempPrint);
 const tempFields=el('div');tempFields.className='ops-work-fields';tempFields.append(tempTitle,tempFormat,tempCourse,tempSearch,tempDish,tempNew);
 temporary.append(tempControls,tempFields,tempStatus);
 const linked=el('section');linked.append(heading,hint,bar,status);const modes=el('nav');modes.className='ops-work-actions';const linkedTab=el('button','Event-linked menus'),independentTab=el('button','Independent menus');for(const b of [linkedTab,independentTab])b.type='button';modes.append(linkedTab,independentTab);
 if(designOnly)host.append(modes,linked,temporary,mount);else{host.append(linked,queue);previewPane.append(mount);}
 function setMode(independent){if(!close())return false;epoch++;linked.hidden=independent;temporary.hidden=!independent;temporary.open=independent;linkedTab.setAttribute('aria-pressed',String(!independent));independentTab.setAttribute('aria-pressed',String(independent));return true;}
 linkedTab.onclick=()=>setMode(false);independentTab.onclick=()=>{if(setMode(true))void tempRefresh();};
 const tempPath='/api/ops/menu/temporary';
 let tempCatalog=null,tempBusy=false;
 function tempCourses(){tempCourse.replaceChildren(...basicCourses(tempFormat.value).map(c=>{const o=el('option',c);o.value=c;return o;}));}
 function tempDishes(){const q=tempSearch.value.trim().toLowerCase();tempDish.replaceChildren(...(tempCatalog?.items||[]).filter(x=>[x.name,x.category,x.subcategory].join(' ').toLowerCase().includes(q)).slice(0,80).map(x=>{const o=el('option',x.name+' · '+x.category);o.value=x.id;return o;}));}
 async function tempRefresh(){
  if(!active()||tempBusy)return;tempBusy=true;try{
   const [list,catalog]=await Promise.all([call(tempPath),call('/api/ops/menu/basic-catalog')]);if(!active())return;
   tempCatalog=catalog;const selected=temporaryList.value;temporaryList.replaceChildren(el('option','Choose saved menu…'));temporaryList.options[0].value='';
   for(const r of list.menus||[]){const o=el('option',r.title+' · r'+r.revision);o.value=r.id;temporaryList.append(o);}temporaryList.value=selected;tempCourses();tempDishes();tempStatus.textContent='Private temporary drafts. No event, approval or warehouse record is created.';
  }catch(e){if(active())tempStatus.textContent=e.message;}finally{tempBusy=false;}
 }
 async function tempOpen(print){
  if(tempBusy||!active()||!temporaryList.value||!close())return;
  const id=temporaryList.value,token=++epoch;tempBusy=true;
  const allowed=()=>active()&&token===epoch&&temporaryList.value===id;
  const path=tempPath+'?id='+encodeURIComponent(id);
  try{
   let current=await call(path);if(!allowed())return;let expected=current.revision;
   await openIntegratedRenderer(async()=>{const fresh=await call(path);if(!allowed()||fresh.revision!==expected)throw Error('Temporary menu changed. Reopen it.');current=fresh;return {...fresh.draft,savedDraft:fresh.draft,draftRevision:expected,temporaryMenu:true,catalog:tempCatalog||{items:[]}};},w,async(input,revision)=>{
    if(!allowed()||revision!==expected)throw Error('Temporary menu revision changed.');
    if(input.logoChange)throw Error('Temporary logo persistence is not enabled.');
    const draft=normalizeSavedDraft(input);
    const result=await call(path,'POST',{expectedRevision:expected,draft});expected=result.revision;tempStatus.textContent='Temporary menu saved · revision '+expected;return result;
   },{mount,printStudio:print,temporaryMenu:true});
  }catch(e){if(active())tempStatus.textContent=e.message;}finally{tempBusy=false;}
 }
 tempFormat.onchange=tempCourses;tempSearch.oninput=tempDishes;tempLoad.onclick=tempRefresh;
 temporary.ontoggle=()=>{if(temporary.open&&!tempCatalog)void tempRefresh();};
 tempNew.onclick=async()=>{if(tempBusy||!active()||!close())return;if(!tempTitle.value.trim()||!tempDish.value){tempStatus.textContent='Enter a title and select the first declared dish.';return;}
  tempBusy=true;try{const draft=basicPreview(tempCatalog.items,[{id:tempDish.value,course:tempCourse.value}],tempFormat.value,{title:tempTitle.value.trim()});const result=await call(tempPath,'POST',{expectedRevision:0,draft});tempBusy=false;await tempRefresh();if(!active())return;temporaryList.value=result.id;await tempOpen(false);}catch(e){if(active())tempStatus.textContent=e.message;}finally{tempBusy=false;}
 };
 tempEdit.onclick=()=>tempOpen(false);tempPrint.onclick=()=>tempOpen(true);
 let events=[],epoch=0,busy=false;
 const active=()=>linkedMenuAccess(getProfile(),can,w.location.origin)&&!host.hidden&&!host.closest('#menu-workspace')?.hidden;
 function close(){const closer=mount.querySelector('[data-ops-close-editor]');if(closer){if(closer.disabled)return false;closer.click();if(mount.firstElementChild)return false;}return true;}
 function options(){const id=select.value;select.replaceChildren(el('option','Choose event…'));select.options[0].value='';for(const e of filterMenuEvents(events,search.value)){const opt=el('option',[e.no,e.date,e.venue,e.title].filter(Boolean).join(' · '));opt.value=e.id;select.append(opt);}select.value=[...select.options].some(o=>o.value===id)?id:'';open.disabled=repair.disabled=!select.value;}
 async function refresh(requestedId=''){if(!close())return;if(designOnly)setMode(false);clearQueue();tempCatalog=null;temporaryList.replaceChildren();tempDish.replaceChildren();temporary.open=false;tempTitle.value='';tempSearch.value='';const token=++epoch;events=[];search.value='';options();status.textContent='Loading assigned events…';if(!active())return;try{const r=await call('/api/ops/events');if(token!==epoch||!active())return;events=r.events||[];options();if(typeof requestedId==='string'&&requestedId){if(!events.some(e=>e.id===requestedId))throw Error('Requested event unavailable or not assigned.');select.value=requestedId;mount.dataset.eventId=requestedId;open.disabled=false;status.textContent=designOnly?'Select Menu Creation or Styling & Graphics.':'Select a document to print.';if(designOnly)await launch('',1,true);else await loadQueue();}else status.textContent=events.length?(designOnly?'Select an event to edit its design.':'Select an event to view its saved documents.'):'No assigned events found.';}catch(e){if(token===epoch)status.textContent=e.message;}}
 async function launch(initialFormat='',initialCopies=1,creation=false){if(busy||!active()||!select.value||!close())return;const id=select.value,token=++epoch;busy=true;for(const n of [search,select,reload,open,repair,linkedTab,independentTab])n.disabled=true;status.textContent=designOnly?'Loading menu…':'Loading document preview…';try{const current=()=>active()&&epoch===token&&select.value===id;if(designOnly&&creation)await launchEventMenuCreation({call,id,w,mount,active:current});else await launchEventPrint({call,id,w,mount,initialFormat,initialCopies,workspaceMode:designOnly?'style':'print',active:current});if(epoch===token){status.textContent=designOnly?'Menu loaded. Approved service snapshots remain unchanged.':'Saved document preview loaded.';return true;}}catch(e){if(epoch===token)status.textContent=e.message;}finally{busy=false;for(const n of [search,select,reload,linkedTab,independentTab])n.disabled=false;open.disabled=repair.disabled=!select.value;}}
 search.addEventListener('input',()=>{if(!close()){search.value='';return;}epoch++;options();clearQueue();});select.addEventListener('change',()=>{if(!close()){select.value=mount.dataset.eventId||'';return;}mount.dataset.eventId=select.value;open.disabled=repair.disabled=!select.value;if(select.value){if(designOnly)void launch('',1,true);else void loadQueue();}else clearQueue();});reload.addEventListener('click',()=>refresh(select.value));open.addEventListener('click',()=>{if(designOnly)void launch('',1,true);});repair.addEventListener('click',()=>{if(designOnly)void launch();});
 return {open:refresh,close};
}
