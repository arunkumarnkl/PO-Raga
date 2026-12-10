import {menuOriginAllowed} from './menu-staging-origin.mjs';
import {makeRendererPreviewPackage} from './menu-renderer-preview-package.mjs';
// Inline Event Sheet summary is a read-only projection of the current linked draft.
// Never present a superseded draft, missing declarations, or a draft as approved.
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const labels=v=>Array.isArray(v)?v.filter(x=>typeof x==='string'&&x.trim()).map(x=>x.trim()):[];
const unique=a=>[...new Map(a.map(x=>[x.toLowerCase(),x])).values()].sort((a,b)=>a.localeCompare(b));
export function eventMenuSummary(result,revision){
 if(!Number.isSafeInteger(revision)||revision<1)return {state:'unsaved'};
 if(result?.ok!==true)return {state:'unavailable'};
 if(result.stale||result.sourceRevision!==revision)return {state:'stale'};
 if(!result.saved)return {state:'empty'};
 const draft=result.saved,s=draft.snapshot;
 if(draft.sourceRevision!==revision)return {state:'stale'};
 const preview=result.sourcePreview===true&&!result.locked&&result.revision===0;
 if(draft.printApproval!==false||!Array.isArray(s?.sessions)||!Array.isArray(s?.items)||!s.items.length||!Number.isSafeInteger(result.revision)||(!preview&&result.revision<1))return {state:'unavailable'};
 const ids=new Set(s.sessions.map(m=>m.id));
 if(s.items.some(i=>!ids.has(i.sessionId)||!Array.isArray(i.allergens)||!Array.isArray(i.mayContain)))return {state:'unavailable'};
 const meals=s.sessions.map(m=>{
  const dishes=s.items.filter(i=>i.sessionId===m.id).map(i=>{
   const course=i.menuCourse||'Other',name=course==='Live Station'&&m.liveStations?(m.liveStations.find(st=>st.id===(i.ragaLiveStationId||m.liveStations[0]?.id))?.name||course):course.startsWith('station:')?(m.stations?.find(st=>'station:'+st.id===course)?.name||course):course==='Other'?'General / Buffet Items':course;
   const service=m.serviceMode==='Plated Service'?(['Canapé','Live Station'].includes(course)?course:m.courseServices?.[course]||'Plated Service'):m.serviceMode;
   return {name:i.name,course:name,service,time:m.courseTimes?.[course]||m.time||'',declared:unique(labels(i.allergens)),may:unique(labels(i.mayContain)),dietary:i.dietaryType==='vegan'?'Vegan (VG)':i.dietaryType==='vegetarian'?'Vegetarian (V)':'Not specified'};
  });
  return {name:m.name,time:m.time||'',service:m.serviceMode,dishes,declared:unique(dishes.flatMap(d=>d.declared)),may:unique(dishes.flatMap(d=>d.may)),unrecordedDeclared:dishes.filter(d=>!d.declared.length).length,unrecordedMay:dishes.filter(d=>!d.may.length).length};
 }).filter(m=>m.dishes.length);
 return {state:preview?'preview':'draft',revision:result.revision,sourceRevision:revision,count:s.items.length,meals};
}
// Source-only previews are never sent to the approval or service-print APIs.
export async function resolveEventMenuSummary(call,id,revision,saved,{allowSourcePreview=false}={}){
 if(eventMenuSummary(saved,revision).state==='draft')return saved;
 if(!allowSourcePreview||saved?.locked||saved?.ok!==true||saved.sourceRevision!==revision||(!saved.stale&&saved.saved))return saved;
 const handoff=await call('/api/ops/menu/designer-handoff?eventId='+encodeURIComponent(id)+'&format=designer-draft');
 if(handoff?.source?.revision!==revision)throw Error('Event Sheet revision changed. Reload the summary.');
 const draft=makeRendererPreviewPackage(handoff);
 if(!draft.snapshot.items.length)return saved;
 return {ok:true,sourceRevision:revision,revision:0,saved:draft,sourcePreview:true,stale:false,olderMenuRevision:saved.stale?saved.revision:0};
}
const messages={unsaved:'Save the Event Sheet first.',empty:'No linked Pro menu has been saved for this Event Sheet revision. Open Menu Entry and save the draft.',stale:'The saved Pro menu belongs to an older Event Sheet revision. Review and save the current menu before using its allergen summary.',unavailable:'Menu summary unavailable. Review the saved menu and its declarations.'};
const display=a=>a.length?a.map(esc).join(', '):'No entries recorded — verify';
export function approvedSummaryLinks(result,revision,eventId,origin){
 if(!menuOriginAllowed(origin)||!result?.locked||result.approvalStatus!=="Final"||result.sourceRevision!==revision||!Number.isSafeInteger(result.revision)||result.revision<1||typeof eventId!=="string"||!/^[a-z0-9][a-z0-9-]{0,63}$/i.test(eventId))return "";
 const base="/api/ops/menu-summary-export/"+encodeURIComponent(eventId)+"/",query="?sheetRevision="+revision+"&amp;menuRevision="+result.revision;
 return '<div class="ops-work-actions"><a class="secondary" target="_blank" rel="noopener noreferrer" href="'+base+'html'+query+'">Print / Save PDF — approved summary</a><a class="secondary" href="'+base+'docx'+query+'">Download Word — approved summary</a></div><p class="ops-work-note">Approved Event Sheet handover only.</p>';
}
export function eventMenuSummaryMarkup(result,revision,eventId="",origin=globalThis.location?.origin,{reference=false}={}){
 const x=eventMenuSummary(result,revision);
 if(!['draft','preview'].includes(x.state))return '<p class="ops-work-note">'+esc(messages[x.state])+'</p>';
 const locked=result.locked===true;
 const heading=x.state==='preview'?'Current Event Sheet menu · source preview':locked?(result.approvalStatus==='Final'?'Final Event Sheet · menu revision ':'Locked for combined approval · menu revision '):'Current menu · revision ';
 const notice=x.state==='preview'?'DRAFT SOURCE PREVIEW — declarations come from the current matched dish master. Save and review the menu before approval or service.'+(result.olderMenuRevision?' An older saved designer draft has been retained.':''):locked?(result.approvalStatus==='Final'?'Both approvals recorded on this menu snapshot. Verify ingredients and cross-contact before service.':'Menu snapshot locked while approvals are being collected. Not released to Kitchen or printing.'):result.pendingMaterial?'Current menu changes pending approval. Previous approved handover remains unchanged.':'Current menu — printable; service handover approval is separate.';
 let html='<div class="ops-inline-menu-head"><strong>'+heading+(x.state==='preview'?'':x.revision)+'</strong><span>Event Sheet revision '+x.sourceRevision+' · '+x.count+' dishes</span></div><p class="ops-work-note">'+notice+' An empty declaration is not confirmation that a dish is allergen-free.</p>';
 if(reference)return html+referenceMenuColumns(x.meals)+approvedSummaryLinks(result,revision,eventId,origin);
 for(const m of x.meals){
  html+='<section class="ops-inline-menu-meal"><h4>'+esc(m.name)+' · '+esc(m.service)+(m.time?' · '+esc(m.time):'')+'</h4><div class="ops-inline-menu-grid">';
  for(const d of m.dishes)html+='<article class="ops-inline-menu-dish"><strong>'+esc(d.name)+'</strong><small>'+esc([d.course,d.service,d.time].filter(Boolean).join(' · '))+'</small><span>'+esc(d.dietary)+'</span><span class="ops-menu-declared">Declared: '+display(d.declared)+'</span><span class="ops-menu-may">May contain: '+display(d.may)+'</span></article>';
  html+='</div><div class="ops-inline-meal-total"><strong>Meal-wise consolidated declarations</strong><span class="ops-menu-declared">Declared: '+display(m.declared)+'</span><span class="ops-menu-may">May contain: '+display(m.may)+'</span>'+(m.unrecordedDeclared||m.unrecordedMay?'<small>Review empty declarations: '+m.unrecordedDeclared+' dish(es) declared; '+m.unrecordedMay+' dish(es) may contain.</small>':'')+'</div></section>';
 }
 return html+approvedSummaryLinks(result,revision,eventId,origin);
}

/* Shared Event Sheet print/screen projection. Group only recognised meal/course
   names; all other meals and courses remain visible in their own rows. */
export function referenceMenuColumns(meals){
 const norm=v=>String(v||"").trim().toLowerCase();
 const dish=d=>'<div class="reference-menu-dish"><strong>'+esc(d.name)+'</strong><small>'+esc([d.service,d.time,d.dietary].filter(Boolean).join(' · '))+'</small><span class="ops-menu-declared">Declared: '+display(d.declared)+'</span><span class="ops-menu-may">May contain: '+display(d.may)+'</span></div>';
 const courseGroups=items=>{const groups=new Map();for(const d of items){if(!groups.has(d.course))groups.set(d.course,[]);groups.get(d.course).push(d);}return [...groups].map(([name,ds])=>'<h5>'+esc(name)+'</h5>'+ds.map(dish).join('')).join('');};
 const cell=(title,body)=>'<div class="reference-menu-column"><h4>'+esc(title)+'</h4>'+body+'</div>';
 const row=(columns,n)=>columns.length?'<div class="reference-menu-row" data-menu-columns="'+Math.min(n,columns.length)+'">'+columns.join('')+'</div>':'';
 const mealLabel=m=>[m.name,m.time,m.service].filter(Boolean).join(' · ');
 const day=meals.filter(m=>['breakfast','lunch'].includes(norm(m.name))).sort((a,b)=>norm(a.name)==='breakfast'?-1:norm(b.name)==='breakfast'?1:0);
 const evening=meals.filter(m=>['reception','dinner','canapés','canapes'].includes(norm(m.name)));
 const other=meals.filter(m=>!day.includes(m)&&!evening.includes(m));
 const bucket=d=>/canap[eé]|live station|^station/i.test(d.course)?0:/dessert|sweet course/i.test(d.course)?2:/main course|^main$|general \/ buffet/i.test(d.course)?1:3;
 const categories=['Canapés / Live stations','Main course','Dessert','Other courses'];
 const columns=categories.map((name,i)=>{const body=evening.map(m=>{const ds=m.dishes.filter(d=>{const k=bucket(d);return k===3&&/^(reception|canap[eé]s)$/i.test(m.name)?0===i:k===i;});return ds.length?'<h5 class="reference-meal-label">'+esc(mealLabel(m))+'</h5>'+courseGroups(ds):'';}).join('');return body?cell(name,body):'';});
 const totals=meals.map(m=>'<div class="ops-inline-meal-total"><strong>'+esc(m.name)+' · Meal-wise consolidated declarations</strong><span class="ops-menu-declared">Declared: '+display(m.declared)+'</span><span class="ops-menu-may">May contain: '+display(m.may)+'</span>'+(m.unrecordedDeclared||m.unrecordedMay?'<small>Review empty declarations: '+m.unrecordedDeclared+' dish(es) declared; '+m.unrecordedMay+' dish(es) may contain.</small>':'')+'</div>').join('');
 return '<div class="reference-menu-document">'+row(day.map(m=>cell(mealLabel(m),courseGroups(m.dishes))),2)+row(columns.slice(0,3).filter(Boolean),3)+row(columns.slice(3).filter(Boolean),1)+other.map(m=>row([cell(mealLabel(m),courseGroups(m.dishes))],1)).join('')+totals+'</div>';
}
