import {renderRichNote} from "./rich-instructions.mjs";
import {menuOriginAllowed} from './menu-staging-origin.mjs';
import {makeRendererPreviewPackage} from './menu-renderer-preview-package.mjs';
// Inline Event Sheet summary is a read-only projection of the current linked draft.
// Never present a superseded draft, missing declarations, or a draft as approved.
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const labels=v=>Array.isArray(v)?v.filter(x=>typeof x==='string'&&x.trim()&&!/^[-–—]+$/.test(x.trim())).map(x=>x.trim()):[];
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
const display=a=>a.length?a.map(esc).join(', '):'⚠';
export const menuAllergenLegend="Declared allergens first · MC = may contain. Blank MC = no entries recorded. ⚠ = missing declaration. Check with the catering team before service.";
const allergenLegend='<p class="ops-allergen-legend">'+esc(menuAllergenLegend)+'</p>';
const allergenLine=d=>'<div class="ops-allergen-line"><span class="ops-menu-declared" title="Declared allergens">'+display(d.declared||[])+'</span>'+(d.may?.length?' · <span class="ops-menu-may" title="May contain">MC: '+display(d.may)+'</span>':'')+'</div>';

export function approvedSummaryLinks(result,revision,eventId,origin){
 if(!menuOriginAllowed(origin)||!result?.locked||result.approvalStatus!=="Final"||result.sourceRevision!==revision||!Number.isSafeInteger(result.revision)||result.revision<1||typeof eventId!=="string"||!/^[a-z0-9][a-z0-9-]{0,63}$/i.test(eventId))return "";
 const base="/api/ops/menu-summary-export/"+encodeURIComponent(eventId)+"/",query="?sheetRevision="+revision+"&amp;menuRevision="+result.revision;
 return '<div class="ops-work-actions"><a class="secondary" target="_blank" rel="noopener noreferrer" href="'+base+'html'+query+'">Print / Save PDF — approved summary</a><a class="secondary" href="'+base+'docx'+query+'">Download Word — approved summary</a></div><p class="ops-work-note">Approved Event Sheet handover only.</p>';
}
// Keep each service/timing combination attached to the correct course. An
// older or imported mixed course may have multiple styles: retain distinct
// headings instead of attributing the first dish's style to all dishes.
export function menuCourseGroups(meal){
 const rank=name=>/canap[eé]/i.test(name)?0:/live station|^station/i.test(name)?1:/starter/i.test(name)?2:/main course|^main$|general \/ buffet/i.test(name)?3:/dessert|sweet course/i.test(name)?4:5;
 const groups=new Map();
 for(const d of meal.dishes||[]){
  const course=d.course||"General / Buffet Items",service=d.service||"",time=d.time||"";
  const key=JSON.stringify([course,service,time]);
  if(!groups.has(key))groups.set(key,{course,service,time,dishes:[],heading:[course,service.toLowerCase()!==course.toLowerCase()?service:"",time!==meal.time?time:""].filter(Boolean).join(" · ")});
  groups.get(key).dishes.push(d);
 }
 return [...groups.values()].sort((a,b)=>rank(a.course)-rank(b.course));
}
export function eventMenuSummaryMarkup(result,revision,eventId="",origin=globalThis.location?.origin,{reference=false,mealInstructions=[],instructionSlots=false,selectedSessions=[]}={}){
 const x=eventMenuSummary(result,revision);
 if(!['draft','preview'].includes(x.state))return '<p class="ops-work-note">'+esc(messages[x.state])+'</p>';
 const locked=result.locked===true;
 const heading=x.state==='preview'?'Current Event Sheet menu · source preview':locked?(result.approvalStatus==='Final'?'Final Event Sheet · menu revision ':'Locked for combined approval · menu revision '):'Current menu · revision ';
 const notice=x.state==='preview'?'DRAFT SOURCE PREVIEW — declarations come from the current matched dish master. Save and review the menu before approval or service.'+(result.olderMenuRevision?' An older saved designer draft has been retained.':''):locked?(result.approvalStatus==='Final'?'Both approvals recorded on this menu snapshot. Verify ingredients and cross-contact before service.':'Menu snapshot locked while approvals are being collected. Not released to Kitchen or printing.'):result.pendingMaterial?'Current menu changes pending approval. Previous approved handover remains unchanged.':'Current menu — printable; service handover approval is separate.';
 let html='<div class="ops-inline-menu-head"><strong>'+heading+(x.state==='preview'?'':x.revision)+'</strong><span>Event Sheet revision '+x.sourceRevision+' · '+x.count+' dishes</span></div><p class="ops-work-note">'+notice+' An empty declaration is not confirmation that a dish is allergen-free.</p>';
 if(reference)return html+referenceMenuColumns(x.meals,{mealInstructions,instructionSlots,selectedSessions})+approvedSummaryLinks(result,revision,eventId,origin);
 html+=allergenLegend;
 for(const m of x.meals){
  html+='<section class="ops-inline-menu-meal"><h4>'+esc(m.name)+' · '+esc(m.service)+(m.time?' · '+esc(m.time):'')+'</h4>';
  for(const group of menuCourseGroups(m))html+='<div class="reference-menu-course"><h5>'+esc(group.heading)+'</h5><div class="ops-inline-menu-grid">'+group.dishes.map(d=>'<article class="ops-inline-menu-dish"><strong>'+esc(d.name)+'</strong><small>'+esc(d.dietary)+'</small>'+allergenLine(d)+'</article>').join('')+'</div></div>';
  html+='<div class="ops-inline-meal-total"><strong>Meal-wise consolidated declarations</strong><span class="ops-menu-declared">Declared: '+display(m.declared)+'</span><span class="ops-menu-may">May contain: '+(m.may?.length?display(m.may):'-')+'</span>'+(m.unrecordedDeclared||m.unrecordedMay?'<small>Review empty declarations: '+m.unrecordedDeclared+' dish(es) declared; '+m.unrecordedMay+' dish(es) may contain.</small>':'')+'</div></section>';
 }
 return html+approvedSummaryLinks(result,revision,eventId,origin);
}

/* Shared screen/print projection. Independent vertical stacks avoid blank
   space caused by a tall neighbouring meal. Keep unknown courses visible. */
export function referenceMealKind(name){
 const n=String(name||"").trim().toLowerCase().replace(/[-\s]+/g," ");
 if(/^breakfast\b/.test(n))return "breakfast";
 if(/^lunch\b/.test(n))return "lunch";
 if(/^(hi tea|high tea|afternoon tea)\b/.test(n))return "hi-tea";
 if(/^(reception|canap[eé]s?)\b/.test(n))return "reception";
 if(/^dinner\b/.test(n))return "dinner";
 return "other";
}
export function referenceMenuColumns(meals,{mealInstructions=[],instructionSlots=false,selectedSessions=[]}={}){
 const norm=v=>String(v||"").trim().toLowerCase();
 const list=Array.isArray(meals)?meals.slice():[];
 const noteFor=name=>(mealInstructions||[]).find(n=>norm(n.session)===norm(name));
 // Selected sessions with no dishes still provide a note slot. They are not
 // represented as confirmed allergen declarations.
 for(const s of selectedSessions||[]){
  if(!s?.name||Number(s.pax)<=0||list.some(m=>norm(m.name)===norm(s.name)))continue;
  list.push({name:s.name,service:s.style||"",dishes:[],declared:[],may:[]});
 }
 const dish=d=>'<div class="reference-menu-dish"><strong>'+esc(d.name)+'</strong><small>'+esc(d.dietary||'')+'</small>'+allergenLine(d)+'</div>';
 const courseGroups=m=>menuCourseGroups(m).map(group=>'<div class="reference-menu-course"><h5>'+esc(group.heading)+'</h5>'+group.dishes.map(dish).join('')+'</div>').join('');
 const cell=m=>{
  const dishes=m.dishes||[],n=noteFor(m.name),kind=referenceMealKind(m.name);
  const totals=dishes.length?'<div class="ops-inline-meal-total"><strong>Meal-wise consolidated declarations</strong><span class="ops-menu-declared">Declared: '+display(m.declared||[])+'</span><span class="ops-menu-may">May contain: '+(m.may?.length?display(m.may):'-')+'</span>'+(m.unrecordedDeclared||m.unrecordedMay?'<small>Review empty declarations: '+(m.unrecordedDeclared||0)+' dish(es) declared; '+(m.unrecordedMay||0)+' dish(es) may contain.</small>':'')+'</div>':'<p class="reference-menu-empty">No dishes recorded in this summary.</p>';
  const notes=instructionSlots?'<div class="reference-meal-note" data-meal-note-slot="'+esc(m.name)+'"></div>':n?.note?.trim()?'<div class="reference-meal-note"><strong>Special Instructions</strong><div class="ops-rich-print">'+renderRichNote(n.note,n.rich)+'</div></div>':'';
  return '<section class="reference-menu-column" data-meal-kind="'+kind+'"><h4>'+esc([m.name,m.time,m.service].filter(Boolean).join(' · '))+'</h4>'+courseGroups(m)+totals+notes+'</section>';
 };
 const rank=["breakfast","lunch","hi-tea","reception","dinner","other"];
 const sorted=list.sort((a,b)=>rank.indexOf(referenceMealKind(a.name))-rank.indexOf(referenceMealKind(b.name)));
 const day=sorted.filter(m=>rank.indexOf(referenceMealKind(m.name))<3),evening=sorted.filter(m=>["reception","dinner"].includes(referenceMealKind(m.name))),other=sorted.filter(m=>referenceMealKind(m.name)==="other");
 const stack=ms=>'<div class="reference-menu-stack">'+ms.map(cell).join('')+'</div>';
 let body="";
 if(sorted.length===1)body=stack(sorted);
 else if(day.length&&evening.length)body='<div class="reference-menu-row" data-menu-columns="2">'+stack(day)+stack(evening)+'</div>';
 else if(day.length>1&&!evening.length){body='<div class="reference-menu-row" data-menu-columns="2">'+stack(day.slice(0,1))+stack(day.slice(1))+'</div>';}
 else if(evening.length>1&&!day.length)body=stack(evening);
 else body=stack([...day,...evening]);
 if(sorted.length!==1&&other.length)body+=stack(other);
 return allergenLegend+'<div class="reference-menu-document">'+body+'</div>';
}

export function publishToProposal(root,release,call,eventId){
 const target=release.proposal;
 if(!target)return;
 root.replaceChildren();
 const button=document.createElement('button'),status=document.createElement('p');
 button.type='button';button.textContent='Release to existing client portal';
 status.textContent='Ready for '+target.client+' · Release this Event Sheet on the existing invitation. No new code is needed.';
 root.append(status,button);
 button.onclick=async()=>{
  if(!confirm('Publish this Event Sheet and the selected sections to '+target.client+' using their current proposal link and code?'))return;
  button.disabled=true;
  try{
   await call('/api/ops/client-review/'+encodeURIComponent(eventId),'POST',{action:'publish-proposal',binding:target.binding,token:release.releaseToken||new URL(release.url).hash.slice(1),confirm:true});
   status.textContent='Released. The client can open Event Sheet using the same link and code until either invitation expires.';
   root.replaceChildren(status);
  }catch(e){status.textContent=e.message||'Could not publish. Refresh and check the invitation.';button.disabled=false}
 };
}
