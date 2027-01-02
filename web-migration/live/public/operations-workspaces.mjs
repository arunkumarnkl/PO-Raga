import {mountFollowupCalendar} from "./followup-calendar.mjs";
import {mountEventSelector,eventSearch} from './event-search.mjs';
import {draftRooms,bindHallChanges} from "./session-hall-editor.mjs";
import {firstFloorArrival} from "./cclg-engine.mjs";
import {newVenueRegistrationMarkup,updateNewVenueRegistration,readNewVenueRegistration} from "./venue-profile-ui.mjs";
import {readSheetThali,mountSessionCourseEditors,readCourseSelection,counterServiceKind,validCounterQuantity} from "./session-service.mjs";
import {mountRichNote,renderRichNote} from "./rich-instructions.mjs";
import {arrangementDefaults,mountArrangementEditor} from "./event-arrangements.mjs";
import {manualRecipientReviewControls} from "./whatsapp-contact.mjs";
import {halfHourChoices} from "./staffing-summary.mjs";
import {fieldGuide,saveNotice,errorPopup,focusCorrectionField,loadWorkspaceModule} from "./save-notice.mjs";
import {sectionProgress,combinedProgress} from "./document-navigator.mjs";
import {documentIcon} from "./document-export.mjs";
import {can as staffingPermission} from "./permissions.mjs";
import {combineTaskSummaries,sameSummaryScope,taskMatchesStatus} from "./task-overview-summary.mjs";
function approvalResultMessage(result,fallback){if(result?.status!=="Final")return fallback;const email=result.handover?.email;return "Final Event Sheet approved."+(email?.submitted?" "+email.submitted+" departmental email(s) submitted to Gmail.":"")+(email?.review||email?.reason?" Review departmental email status.":"");}
import {makeRendererPreviewPackage,validateRendererPreviewPackage} from "./menu-renderer-preview-package.mjs";
import {recoverMenuDraft,syncRecoveredCoursePlans} from "./menu-saved-draft.mjs";
import {openIntegratedRenderer} from "./menu-renderer-direct.mjs";
import {designerReviewMarkup} from "./menu-designer-review.mjs";
import {publishToProposal,eventMenuSummary,eventMenuSummaryMarkup,resolveEventMenuSummary} from "./menu-event-summary.mjs";
import {drinksSessionList,hallSetupGroups,barServiceTable,tableDrinksMarkup} from "./event-seating-ui.mjs";
import {eveningArrival,itinerarySpans,combinedRunSheet,runSheetFinish,inferOvernightFinish,integratedItinerary,sortIntegratedItinerary,orderMealSessions,applyItineraryToSnapshot,requiredTimeline,mandatoryTimelineKind,requiredTimelineWarnings,barServiceChoice} from "./run-sheet-model.mjs";
import {STAGING_ORIGIN,validStagingOrigin,PRODUCTION_ORIGIN} from "./menu-staging-origin.mjs";
import {floorAttachmentScopes,floorAttachmentURL,floorMeasurements,isFloorImageName} from "./event-seating.mjs";
import {renderSeatingEditor,readSeating,readFloorFixtures,editSeating,seatingPrintControls,openSeatingPrint,bindFloorEditor,openEventSheetPrint,openFloorReference,mountEventDocumentPreview} from "./event-seating-ui.mjs";
/* Ragasaan integrated Operations workspace. No digital Porter checkboxes. */
import {EVENT_TYPES,eventTypeDescription,suggestEventSheet,REUSABLE_SHEET_SECTIONS,reuseEventSheetSections} from "./event-sheet-templates.mjs";
import {renderYellowDispatch,renderYellowKitchen,yellowPrintMarkup} from "./yellow-ui.mjs";
import {zonePage,compactDispatchEventHeader,dispatchTotal,dispatchGroups,dispatchHeading,dispatchCategoryAdd,dispatchColumns,dispatchName,dispatchWarning,dispatchAlerts,dispatchEventHeader,dispatchHeaderContent} from "./warehouse-guidance.mjs";
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const cash=p=>"£"+(Number(p||0)/100).toLocaleString("en-GB",{minimumFractionDigits:2,maximumFractionDigits:2});
const amount=v=>{const x=String(v||"").trim();if(!/^\d{1,9}(?:\.\d{1,2})?$/.test(x))throw Error("Enter a positive amount, up to two decimal places.");const [a,b=""]=x.split(".");return Number(a)*100+Number((b+"00").slice(0,2));};
const monday=d=>{const x=new Date(d+"T12:00:00Z");if(!Number.isFinite(+x))return "";x.setUTCDate(x.getUTCDate()-((x.getUTCDay()+6)%7));return x.toISOString().slice(0,10);};
const currentDate=()=>new Intl.DateTimeFormat("sv-SE",{timeZone:"Europe/London",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
const relativeKitchenWeek=offset=>{const d=new Date(monday(currentDate())+"T12:00:00Z");d.setUTCDate(d.getUTCDate()+7*offset);return d.toISOString().slice(0,10);};
const th=(s)=>"<th>"+(s?.kind==="dispatch-event"?dispatchHeaderContent(s):esc(s))+"</th>";
const table=(head,rows,cls="")=>{const fixed=/\bops-(?:blue-table|weekly-matrix|kitchen-entry|dispatch-extra-table)\b/.test(cls);return '<div class="ops-work-grid"><table class="'+cls+(fixed?' ops-dispatch-fixed':'')+'">'+(fixed?dispatchColumns(head):"")+'<thead><tr>'+head.map(th).join("")+"</tr></thead><tbody>"+(rows.length?rows.join(""):'<tr><td colspan="'+head.length+'">No records found.</td></tr>')+"</tbody></table></div>";};
const opt=(v,label,selected)=>'<option value="'+esc(v)+'"'+(selected===v?' selected':'')+'>'+esc(label)+'</option>';
// Local feedback stays with the action, even when the global status is off screen.
function clientPortalFeedback(button,message){
 if(!button?.isConnected)return;
 const anchor=button.closest(".ops-work-actions")||button;
 let status=anchor.nextElementSibling;
 if(!status?.hasAttribute("data-ops-portal-feedback")){
  status=button.ownerDocument.createElement("p");status.setAttribute("data-ops-portal-feedback","");status.setAttribute("role","status");status.setAttribute("aria-live","polite");status.className="ops-work-note";anchor.after(status);
 }
 status.textContent=message;
}
const buttons=(items)=>items.map(([id,label,active])=>'<button type="button" data-ops-action="'+id+'" class="'+(active?'primary':'secondary')+'">'+esc(label)+'</button>').join("");
const statusText=(value)=>value==="Final"?"Final approved":value||"Not started";
const itemTotal=(rows,item,pack)=>{const sum=rows.filter(r=>r.itemId===item).reduce((a,r)=>a+(r.quantity??0),0);return pack?.prepareQty==null?sum:pack.prepareQty;};

// Menu picker uses the same name normalization as the read-only designer adapter.
const menuDishKey=v=>String(v??"").trim().replace(/\s+/g," ").toLowerCase();
export function menuDishOptions(rows,query=""){
 const counts=new Map();
 for(const row of rows){const k=menuDishKey(row.name);counts.set(k,(counts.get(k)||0)+1);}
 const q=menuDishKey(query);
 const matches=rows.filter(r=>!q||menuDishKey([r.name,r.category,r.subcategory,r.id].join(" ")).includes(q));
 const shown=matches.slice(0,80);
 return {total:matches.length,html:'<option value="">'+(matches.length?'Choose dish…':'No matching dishes')+'</option>'+shown.map(r=>{
  const ambiguous=counts.get(menuDishKey(r.name))>1;
  return '<option value="'+esc(r.name)+'"'+(ambiguous?' disabled':'')+'>'+esc([r.name,r.category,r.subcategory].filter(Boolean).join(' · ')+(ambiguous?' — duplicate name; review master':''))+'</option>';
 }).join("")};
}

// Convert named controls to legacy planning modes and an unapproved package request.
export function newEventPackageInput(draft,master){
 const {alcoholPackageId,...details}=draft;
 const available=(master?.packages||[]).filter(p=>p.enabled!==false);
 const find=(id,type)=>available.find(p=>p.id===id&&p.type===type);
 const defaults=p=>Object.fromEntries((p.groups||[]).filter(g=>!g.fixed&&g.choices?.some(c=>c.defaultSelected)).map(g=>[g.id,g.choices.filter(c=>c.defaultSelected).map(c=>c.label)]));
 const customAlcohol=alcoholPackageId==="__custom-alcohol",alcohol=alcoholPackageId&&!customAlcohol?find(alcoholPackageId,"alcohol"):null;
 if(alcoholPackageId&&!customAlcohol&&!alcohol)throw Error("Select an available alcohol package.");
 if((alcohol||customAlcohol)&&!details.sessions.some(s=>["Reception","Dinner"].includes(s.name)))throw Error("Add a Reception or Dinner session for the selected alcohol package.");
 if(customAlcohol&&!details.sessions.some(s=>["Reception","Dinner"].includes(s.name)&&Number(s.pax)>0))throw Error("Enter a guest count for Reception or Dinner before configuring Custom Alcohol.");
 if(details.sessions.some(s=>s.pack==="__custom-soft"&&Number(s.pax)<=0))throw Error("Enter a guest count for each session using Custom Soft Drinks.");
 const soft=[];
 details.sessions=details.sessions.map(s=>{
  const id=({"No drinks":"no-drinks","Full":"standard-soft","Table drinks":"table-only"})[s.pack]||s.pack;
  const custom=id==="__custom-soft",p=custom?null:find(id,"soft");
  if(master&&!p&&!custom)throw Error("Select an available soft drinks package for "+s.name+".");
  if(p)soft.push({session:s.name,packageId:p.id,selected:defaults(p)});
  const pack=alcohol&&["Reception","Dinner"].includes(s.name)?"Reception":id==="no-drinks"?"No drinks":id==="table-only"?"Table drinks":p?"Full":"No drinks";
  return {...s,pack};
 });
 return {details,selection:master?{alcohol:alcohol?{packageId:alcohol.id,selected:defaults(alcohol),tableWine:false}:null,soft,special:[]}:null};
}
// Fetch fresh, authorised records; never cache permissions or approvals.
export async function fetchEventWorkspaceReads(call,eventId,creating=false){
 const options=call("/api/ops/event-sheet/create/options").catch(()=>({canCreate:false,venues:[],revision:null}));
 if(creating||!eventId)return {options:await options,sheet:null,dishes:{available:false,items:[]},linked:null,venuePrep:null,extras:[]};
 const id=encodeURIComponent(eventId);
 const [create,sheet,dishes,linked,venuePrep,extras]=await Promise.all([
  options,
  call("/api/ops/event-sheet/"+id),
  call("/api/ops/menu/dishes?eventId="+id).catch(e=>({ok:false,available:false,items:[],message:e.message})),
  call("/api/ops/menu/linked?eventId="+id).catch(e=>({ok:false,linked:false,menus:[],message:e.message})),
  call("/api/ops/venue-prep/"+id),
  call("/api/ops/finance/extras?eventId="+id).catch(error=>{
   if(error?.message!=="EVENT_NOT_FOUND")throw error;
   return {restrictedError:error};
  })
 ]);
 // Only a successful read-only Event Sheet can proceed without finance data.
 if(extras.restrictedError&&sheet?.source!==null)throw extras.restrictedError;
 // Bind edits to the same Planning snapshot as the displayed sheet. The parallel
 // venue/options read can precede creation or fail. Never rebase an edit at save time.
 const revision=sheet?.source?.sharedTiming?.planningRevision;
 return {options:Number.isSafeInteger(revision)?{...create,revision}:create,sheet,dishes,linked,venuePrep,extrasRestricted:!!extras.restrictedError,extras:extras.extras||[],extraCatalog:extras.catalog||[],customCategories:extras.customCategories||{},extraRelease:extras.release||null};
}

const blueQty=q=>q==null?"—":String(q);
const blueUnit=r=>r.unit==="case"?"Case of "+r.pack:r.unit==="crate"?"Crate of "+r.pack:r.unit==="each"?"Each":r.unit;
const blueEvents=(data,id="")=>(data?.events||[]).filter(e=>(!id||e.id===id)&&(data?.rows||[]).some(r=>Number(r.events?.[e.id]?.qty)>0));
const blueHalls=line=>(line?.halls||[]).map(h=>esc(h.hall)+" · "+esc(blueQty(h.qty))).join(" / ");
const blueNote=s=>'<p class="ops-work-note">'+esc(s)+'</p>';
const blueEdit=(data,row,e,line)=>{
 if(row.financeExtra||row.officeRequirement||line?.officeQty||!e||!data.canEdit||(!data.catalog?.some(r=>r.id===row.id)&&line?.sourceQty==null))return '<strong>'+esc(blueQty(line?.qty))+'</strong>';
 return '<input class="ops-qty-input ops-blue-qty" type="number" min="0" max="1000000" step="1" inputmode="numeric" placeholder="—" data-blue-qty="'+esc(row.id)+'" data-blue-event="'+esc(e.id)+'" value="'+esc(line?.qty??"")+'" aria-label="'+esc(row.name+" "+(e.no||e.id)+" final packing quantity")+'">'+
 (line?.manual||line?.staleOverride?'<button class="ops-dispatch-reset'+(line.staleOverride?' ops-dispatch-icon-danger':'')+'" type="button" data-ops-action="blue-reset-quantity" data-blue-item="'+esc(row.id)+'" data-blue-event="'+esc(e.id)+'" title="Source: '+esc(blueQty(line.sourceQty))+' · '+(line.staleOverride?"Review edit":"Manual")+' · Reset to source quantity" aria-label="Reset '+esc(row.name)+' to source quantity">↺</button>':"");
};
export function blueDispatchMarkup(data,view="event",id="",category="",page=0,allocatedOnly=false){
 if(!data?.ok)return '<section class="ops-work-panel">'+blueNote("Blue Zone allocations unavailable. Refresh to retry.")+'</section>';
 const scope=(data.events||[]).filter(e=>view!=="event"||e.id===id);
 const grid=zonePage(scope,page,true),group=view==="event"?scope:grid.shown;
 const merged=new Map((data.catalog||[]).map(r=>[r.id,r]));
 for(const r of data.rows||[])merged.set(r.id??r.name,r);
 const all=[...merged.values()];
 const hasQty=r=>group.some(e=>Number(r.events?.[e.id]?.qty)>0);
 const hasReview=r=>group.some(e=>r.events?.[e.id]?.manual||r.events?.[e.id]?.staleOverride);
 const rows=all.filter(r=>!allocatedOnly||hasQty(r)||hasReview(r));
 const positive=rows.filter(hasQty).length;
 let out='<section class="ops-work-panel ops-blue-dispatch"><div class="ops-work-panel-head"><h3>Warehouse allocations</h3><span>'+positive+' allocated / '+rows.length+' items</span></div>'+
 blueNote("Edit packing quantities here. Reset restores PO demand.")+
 '<div class="ops-work-actions">'+buttons([["blue-filter:all","All warehouse products",!allocatedOnly],["blue-filter:allocated","Allocated items only",allocatedOnly]])+'</div>';
 out+=dispatchAlerts("Finance extra review required",scope.flatMap(e=>(e.financeWarnings||[]).map(w=>(e.no||e.id)+" · "+w.name+" · "+w.status)),"danger");
 out+=dispatchAlerts("Additional requirements review",scope.flatMap(e=>(e.officeWarnings||[]).map(w=>(e.no||e.id)+" · "+w.name+" · "+w.status)),"danger");
 const outdated=scope.filter(e=>["Needs review","Needs reprint"].includes(e.dispatch)||e.drinksPOStatus==="Needs review"||e.staleOverrides);
 out+=dispatchAlerts("Warehouse dispatch review required",outdated.map(e=>(e.no||e.id)+" · "+e.venue+" — "+(e.dispatch==="Needs reprint"?"Needs reprint: replace the previous packing sheet.":e.drinksPOStatus==="Needs review"?"Planning inputs changed: review and save the linked Drinks PO.":"Needs review: confirm the revised quantities with ✓ before printing.")),"danger");
 for(const e of scope.filter(e=>e.staleOverrides))out+='<div class="ops-dispatch-compact-alert" role="alert">'+dispatchWarning((e.no||e.id)+" · "+e.staleOverrides+" manual packing adjustment(s) became outdated after a source change. Reset or re-enter the quantities before preparing.","danger")+'<strong>'+esc((e.no||e.id)+" · "+e.staleOverrides+" outdated adjustments")+'</strong>'+(data.canEdit?'<button type="button" data-ops-action="blue-reset-overrides" data-blue-event="'+esc(e.id)+'">Reset all</button>':"")+'</div>';
 if(!group.length)out+=blueNote(view==="event"?"Select an event in this week.":"No events this week.");
 else if(!positive){
  out+=blueNote("No saved warehouse allocations for "+(view==="event"?"the selected event.":"this selection."));
  if(view==="event"){
   const e=group[0],status=e.drinksPOStatus||"Unknown";
   out+=blueNote(status==="Not created"?"Drinks PO not created or not linked. Create or save the event's Drinks PO and assign warehouse quantities.":status==="Needs review"?"Saved Drinks PO inputs have changed. Review and save the PO before dispatch.":status==="Deleted"?"The linked Drinks PO was deleted.":status==="Unknown"?"No current allocation returned. Review the saved PO and its routing.":"Drinks PO: "+status+". Check whether items are supplier-routed or assigned to Yellow Zone.");
  }
 }
 if(!all.length)out+=blueNote("No Blue Zone warehouse products configured. Review Product availability for Raga-Unit.");
 const heads=view==="event"?["Product name","Unit","Hall allocation","Packing Qty","Stock picked","Still due in"]:["Product name","Unit",...group.map(dispatchEventHeader),...grid.empty,"Page Qty"];
 const body=[];
 for(const [cat,matching] of dispatchGroups(rows)){
  body.push(dispatchHeading(cat,heads.length,data.canEdit&&group.length?dispatchCategoryAdd(cat):""));
  for(const r of matching){
   const lead='<td>'+dispatchName(r.name)+'</td><td>'+esc(blueUnit(r))+'</td>';
   if(view==="event"){
    const l=r.events?.[group[0]?.id];
    body.push('<tr>'+lead+'<td>'+(blueHalls(l)||"—")+'</td><td class="num">'+blueEdit(data,r,group[0],l)+'</td><td class="num">'+esc(l&&r.stockTracked&&l.topupKnown!==false?blueQty(l.picked):"—")+'</td><td>'+(!l||!r.stockTracked?"—":l.topupKnown===false?dispatchWarning("Stock not counted"):esc(blueQty(l.topup))+(l.topup>0?dispatchWarning(blueQty(l.topup)+" due"):""))+'</td></tr>');
   }else{
    const cells=group.map(e=>{const l=r.events?.[e.id];return '<td class="num">'+blueEdit(data,r,e,l)+(l&&r.stockTracked&&(l.topupKnown===false||l.topup>0)?dispatchWarning(l.topupKnown===false?"Stock not counted":blueQty(l.topup)+" due"):"")+'</td>';}).join("");
    body.push('<tr>'+lead+cells+grid.blankCells+'<td class="num"><strong>'+esc(dispatchTotal(group.map(e=>r.events?.[e.id]?.qty))??"—")+'</strong></td></tr>');
   }
  }
 }
 out+=blueNote("Dispatch status: "+group.map(e=>(e.no||e.id)+" · "+e.dispatch).join(" | "))+table(heads,body,"ops-blue-table"+(view==="weekly"?" ops-unit-weekly":""));
 if(view!=="event")out+=grid.nav;
 return out+'</section>';
}
export function blueDispatchPrint(data,id=""){
 if(!data?.ok)throw Error("Load Blue Zone allocations before printing.");
 if((data.events||[]).some(e=>(!id||e.id===id)&&e.financeWarnings?.length))throw Error("Review changed or outstanding Finance additions before printing.");
 if((data.events||[]).some(e=>(!id||e.id===id)&&e.officeWarnings?.length))throw Error("Review unmapped additional requirements before printing.");
 if((data.events||[]).some(e=>(!id||e.id===id)&&e.staleOverrides))throw Error("Review outdated manual packing adjustments before printing.");
 const events=blueEvents(data,id);
 if(!events.length)throw Error("No Blue Zone items to print.");
 if(events.some(e=>!["Prepared","Printed"].includes(e.dispatch)))throw Error("Prepare the affected Unit sheets before printing.");
 let html="";
 for(let i=0;i<events.length;i+=6){
  const group=events.slice(i,i+6),rows=dispatchGroups(data.rows.filter(r=>group.some(e=>Number(r.events?.[e.id]?.qty)>0))).flatMap(([,items])=>items);
  for(let j=0;j<rows.length;j+=18){
   const heads=["Product name","Unit",...group.map(dispatchEventHeader)];
   const body=dispatchGroups(rows.slice(j,j+18)).flatMap(([cat,items])=>[dispatchHeading(cat,heads.length),...items.map(r=>'<tr><td class="ops-print-name">'+esc(r.name)+'</td><td class="ops-print-unit">'+esc(blueUnit(r))+'</td>'+group.map(e=>{const l=r.events?.[e.id];return '<td class="num">'+(l?'<strong>'+esc(blueQty(l.qty))+'</strong> <span class="ops-porter-square" aria-label="Manual check"></span>'+(l.halls?.length?'<small class="ops-blue-detail">'+blueHalls(l)+'</small>':"")+(r.stockTracked&&(l.topupKnown===false||l.topup>0)?'<small class="ops-blue-detail">'+esc(l.topupKnown===false?"Stock not counted":blueQty(l.topup)+" due")+'</small>':""):"")+'</td>';}).join("")+'</tr>')]);
   html+='<section class="ops-a3-page ops-blue-print"><header><strong>Ragasaan · Ops UNIT Prep — Blue Zone</strong><span>Week '+esc(data.week)+' · Final packing quantities</span></header><div class="ops-a3-meta">'+group.map(e=>'<div>'+esc(compactDispatchEventHeader(e))+' · '+esc(e.venue)+'</div>').join("")+'</div>'+table(heads,body,"ops-a3-table")+'<footer><span>Packing list prepared by: ___________________</span><span>Porter manual check</span></footer></section>';
  }
 }
 return html;
}

export function mountOperationsWorkspaces({call,say,$,navigate,showWorkspace=()=>{},getProfile,onEventContext,openEventTask,canEventTask=()=>false}){
 const state={mode:"dispatch",zone:"GREEN",view:"event",department:"",week:monday(currentDate()),events:[],catalog:[],
  eventId:"",detail:null,sheet:null,venuePrep:null,extras:[],finance:null,financeTab:"overview",financePeriodMode:"plan",financePlanId:"",financeMonth:"",financePeriods:null,ledger:[],contract:null,routeRules:[],routeOptions:{products:[],venues:[]},page:0,dishCatalog:[],linkedMenu:null,menuLookupStatus:"",creatingEvent:false,createOptions:null,createDraft:null,
  eventQueue:false,queueEvents:[],queueCanCreate:false,queuePeriod:"week",queueDate:currentDate(),queueFilter:"all",queueSearch:"",queuePage:0,copySources:[],copySource:null,copySearch:"",lastPlanningSync:"",duplicateMessage:"",yellowWeek:null,yellowEvent:null,kitchenYellow:false,kitchenStaffingWeek:false,kitchenStaffingAll:false,kitchenStaffingExpanded:"",kitchenStaffingData:null,kitchenVan:false,kitchenMise:false,yellowCategory:"",yellowFilter:"all",zoneGuidance:null,zoneSettingDepartment:""};
 let busy=false,eventLoadEpoch=0,blueEpoch=0,blueBusy=false,timingClean=null;
 const unitZone=()=>state.mode==="dispatch"&&state.zone==="BLUE";
 const host=()=>$("ops-"+(state.mode==="dispatch"?(unitZone()?"dispatch":"kitchen"):state.mode)+"-workspace");
 const revealHost=()=>showWorkspace(host()?.id);
 const kitchenAllowed=()=>!$("open-ops-kitchen")?.hidden;
 const dispatchAllowed=()=>!$("open-stock")?.hidden;
 const blueAllowed=()=>(getProfile()?.generalManager||getProfile()?.role==="Admin")&&!$("open-stock")?.hidden;
 const miseActive=()=>state.mode==="kitchen"&&state.kitchenMise||state.mode==="dispatch"&&!unitZone();
 const kitchenTiles=items=>items.map(([id,label,icon,description,selected])=>'<button type="button" class="ops-kitchen-tile ops-module" data-ops-action="'+id+'" aria-pressed="'+String(selected)+'"><span class="ops-module-icon" aria-hidden="true">'+icon+'</span><strong>'+esc(label)+'</strong><span>'+esc(description)+'</span></button>').join("");
 const tastingTabAllowed=()=>kitchenAllowed()&&getProfile()?.kitchenTastings===true;
 const kitchenNav=()=>'<nav class="ops-kitchen-nav ops-kitchen-dashboard" aria-label="Kitchen sections">'+kitchenTiles([...(kitchenAllowed()?[["kitchen-today","Today","▦","Today's requirements",state.mode==="kitchen"&&state.kitchenSummary==="today"],["kitchen-exceptions","Exceptions","!","Unconfirmed sheets",state.mode==="kitchen"&&state.kitchenSummary==="exceptions"]]:[]),...(kitchenAllowed()||dispatchAllowed()?[["kitchen-mise","Mise en Place","▦","Purple · Green · Yellow",miseActive()]]:[]),...(kitchenAllowed()?[["kitchen-overview","Menu","▤","Event food menus",state.mode==="kitchen"&&!state.kitchenStaffingWeek&&!state.kitchenVan&&!state.kitchenMise&&!state.kitchenTastings]]:[]),...(tastingTabAllowed()?[["kitchen-tastings","Tasting calendar","▦","View & print",state.mode==="kitchen"&&state.kitchenTastings]]:[]),...(kitchenAllowed()&&staffingPermission(getProfile(),"kitchenStaffing")?[["kitchen-staffing-week","Staffing","♟","Chefs & porters",state.mode==="kitchen"&&state.kitchenStaffingWeek],["kitchen-van","Van Schedule","▰","Transport planning",state.mode==="kitchen"&&state.kitchenVan]]:[])])+'</nav>';
 const miseNav=()=>'<nav class="ops-work-actions ops-mise-zone-nav" aria-label="Mise en Place zones">'+buttons([...(kitchenAllowed()?[["kitchen-mise","All zones",state.mode==="kitchen"&&state.kitchenMise]]:[]),...(dispatchAllowed()?[["kitchen-dispatch:PURPLE","Purple Zone",state.mode==="dispatch"&&state.zone==="PURPLE"],["kitchen-dispatch:GREEN","Green Zone",state.mode==="dispatch"&&state.zone==="GREEN"],["kitchen-dispatch:YELLOW","Yellow Zone",state.mode==="dispatch"&&state.zone==="YELLOW"]]:[])])+'</nav>';
 let bluePoll=null,bluePollBusy=false;
 function blueDiff(previous,next){
  const cells=new Map(),fresh=new Map();for(const r of previous?.rows||[])for(const [id,v] of Object.entries(r.events||{}))cells.set(JSON.stringify([r.id,id]),JSON.stringify([v.qty,v.sourceQty,v.halls,v.sourceHalls]));
  for(const r of next?.rows||[])for(const [id,v] of Object.entries(r.events||{}))fresh.set(JSON.stringify([r.id,id]),JSON.stringify([v.qty,v.sourceQty,v.halls,v.sourceHalls]));
  return new Set([...new Set([...cells.keys(),...fresh.keys()])].filter(k=>cells.get(k)!==fresh.get(k)));
 }
 function acceptBlue(data){
  if(state.blueData?.week===data.week){const changed=blueDiff(state.blueData,data);state.blueChanged||=new Set();for(const k of changed)state.blueChanged.add(k);}else state.blueChanged=new Set();
  const revised=data.events?.filter(e=>e.dispatch==="Needs reprint"&&state.blueData?.week===data.week&&state.blueData.events?.some(p=>p.id===e.id&&p.dispatch!=="Needs reprint"));
  if(revised?.length)try{
   const ctx=new AudioContext(),tone=ctx.createOscillator(),gain=ctx.createGain();gain.gain.value=.06;
   tone.connect(gain);gain.connect(ctx.destination);tone.start();tone.stop(ctx.currentTime+.25);tone.onended=()=>ctx.close();
  }catch{}
  state.blueData=data;
 }
 async function readBlueWeek(week){
  const path="/api/ops/blue-zone?week="+encodeURIComponent(week),profile=getProfile();
  try{return await call(path);}catch(e){
   if(!/\b503\b/.test(e.message))throw e;
   await new Promise(resolve=>setTimeout(resolve,1100+Math.random()*650));
   if(profile!==getProfile()||state.week!==week||state.mode!=="dispatch"||state.zone!=="BLUE")throw e;
   return call(path);
  }
 }
 function scheduleBluePoll(){
  clearInterval(bluePoll);
  if(state.mode!=="dispatch"||state.zone!=="BLUE"||state.view==="settings")return;
  bluePoll=setInterval(async()=>{
   const root=host(),week=state.week,profile=getProfile(),prior=state.blueData;
   if(!root||root.hidden||document.hidden||busy||blueBusy||bluePollBusy||!prior||root.querySelector('input:focus,select:focus,textarea:focus'))return;
   bluePollBusy=true;
   try{
    const data=await readBlueWeek(week);
    if(root===host()&&!root.hidden&&profile===getProfile()&&state.mode==="dispatch"&&state.zone==="BLUE"&&state.week===week&&state.blueData===prior&&!blueBusy&&!busy&&!root.querySelector('input:focus,select:focus,textarea:focus')&&data.reviewKey!==prior.reviewKey){
     acceptBlue(data);render();
    }
   }catch{/* Keep last allocation; explicit refresh reports errors. */}finally{bluePollBusy=false;}
  },5000);
 }
 const event=()=>state.events.find(e=>e.id===state.eventId);
 const items=()=>state.catalog.filter(i=>i.zone===state.zone);
 const sections=()=>[...new Set(items().map(i=>i.department))];
 const eventsThisWeek=()=>state.events.filter(e=>monday(e.date||"")===state.week);
 const tools=(weekly=true)=>'<div class="ops-work-tools">'+(weekly?'<label>Week starting <input type="date" data-ops-week value="'+esc(state.week)+'"></label>':'')+
  '<label>Event <select data-ops-event>'+opt("","Select event…",state.eventId)+state.events.map(e=>opt(e.id,(e.no||e.id)+" · "+(e.date||"")+" · "+e.venue,state.eventId)).join("")+'</select></label></div>';
 const eventBanner=()=>{const e=event();return e?'<div class="ops-work-event"><strong>'+esc(e.no||e.id)+' · '+esc(e.venue)+'</strong><span>'+esc(e.date)+' · Co-Ordinator: '+esc(e.planner||"Not assigned")+'</span><span>'+e.sessions.map(s=>esc(s.name)+": "+Number(s.pax||0)).join(" | ")+'</span><small>Event Sheet: '+esc(statusText(e.sheetStatus))+'</small></div>':'<p class="notice">Select an event from Weekly Planning.</p>';};
 const notes=message=>'<p class="ops-work-note" role="status">'+esc(message)+'</p>';
 // Route known, current Event Sheet correction errors via the existing
 // permission-checked ribbon. Unknown/network errors retain the normal popup.
 function routeEventCorrection(e){
  const root=host(),message=String(e?.message||e||"");
  if(state.mode!=="event"||state.eventQueue||!root||root.hidden||state.sheet?.sheet?.status==="Final")return false;
  const routes=[
   [/Approve the accepted drinks quote/,"drinks",'[data-dp-approve]'],
   [/DRINKS_CLASSIFICATION_REQUIRED|Review & classify the saved drinks selection/,"drinks",'[data-dp-review-pricing]'],
   [/OPERATIONAL_TIMINGS_REQUIRED/,"itinerary",'[data-required-timing-warning] .raga-field-start'],
   [/MEAL_SERVICE_REQUIRED/,"details",'[data-session-service-warnings] .raga-field-start'],
   [/SAVE_SEATING_BEFORE_APPROVAL|Save seating changes before/,"floor",'[aria-label="Create / Edit Plan"]'],
   [/PRO_MENU_REVIEW_REQUIRED/,"menu",'[data-ops-pro-tab="menu"]'],
   [/CLIENT_REVIEW_STALE|EVENT_REVIEW_EXPIRED/,"client-portal",'[data-ops-pro-tab="client-portal"]']
  ];
  const route=routes.find(([match])=>match.test(message));if(!route)return false;
  const [,tab,selector]=route,nav=root.querySelector('[data-ops-pro-tab="'+tab+'"]');
  if(!nav||nav.disabled)return false;
  nav.click();if(state.eventSectionView!==tab)return false;
  const target=root.querySelector(selector)||nav;
  if(target.classList.contains("raga-field-start")&&!target.parentElement.hidden){target.click();return true;}
  else if(!focusCorrectionField(target,message))return false;
  // Place the full reason next to the relevant control without hiding the original warning links.
  const section=target.closest("[data-doc-section],[data-event-floor-only]")||root.querySelector('[data-doc-section="'+tab+'"]');
  if(!section||section.hasAttribute("data-event-inactive"))return false;
  section.querySelector("[data-event-correction-note]")?.remove();
  const note=document.createElement("p");note.dataset.eventCorrectionNote="";note.className="ops-timing-warning";note.setAttribute("role","status");note.textContent=message;section.prepend(note);
  return true;
 }
 const showError=e=>{
  if(String(e?.message||e).includes("DRINKS_APPROVAL_REQUIRED"))e=Error("Approve the accepted drinks quote in Drinks Packages before approving the Event Sheet. Then return to the client receipt.");
  if(!routeEventCorrection(e))errorPopup(e,host()?.querySelector("[data-ops-status]"));};

 function weeklyTakeaway(){
  const key=crypto.randomUUID();
  queueMicrotask(()=>document.getElementById(key)?.dispatchEvent(new CustomEvent("takeaway-week",{bubbles:true,detail:{week:state.week,zone:["PURPLE","GREEN"].includes(state.zone)&&state.mode==="dispatch"?state.zone:""}})));
  return '<div id="'+key+'"></div>';
 }
 async function loadEvents(){
  const x=await call("/api/ops/events");state.events=x.events||[];
  if(!state.events.some(e=>e.id===state.eventId))state.eventId=eventsThisWeek()[0]?.id||state.events[0]?.id||"";
 }
 async function loadCatalog(){if(state.catalog.length)return;const x=await call("/api/ops/kitchen/catalog");state.catalog=x.items||[];state.kitchenCatalogueEditable=x.canManage===true;state.canAddEventItem=x.canAddEventItem===true;}
 async function loadKitchen(){
  if(!state.eventId){state.zoneReview=null;return state.detail=null;}
  const id=state.eventId,zone=state.zone;state.zoneReview=null;
  state.detail=await call("/api/ops/kitchen/event/"+encodeURIComponent(id));
  if(["GREEN","PURPLE"].includes(zone))state.zoneReview=await call("/api/ops/kitchen/zone-review/"+encodeURIComponent(id)+"?zone="+zone).catch(()=>null);
 }

 async function loadCopySources(query=""){
  const q=String(query||"").slice(0,100);
  const id=state.eventId,profile=getProfile(),epoch=eventLoadEpoch;
  const result=await call("/api/ops/event-sheet/copy-sources?q="+encodeURIComponent(q)+
   "&exclude="+encodeURIComponent(id));
  if(id!==state.eventId||profile!==getProfile()||epoch!==eventLoadEpoch)return false;
  state.copySources=result.sources||[];state.copySearch=q;return true;
 }
 const venuePicker=(name,selected="",optional=false)=>{
  const rows=state.createOptions?.venues||[];
  return '<select name="'+name+'" aria-label="Saved venue" '+(optional?"":"required")+'>'+
    opt("",optional?"Choose existing venue or enter a new one":"Choose venue",selected)+
    rows.map(v=>opt(v.id,v.name+" · "+(v.shortCode||v.id),selected)).join("")+'</select>';
 };
 const readNewEventForm=(form,{keepBlankSessions=false}={})=>{
  const value=n=>form.elements.namedItem(n)?.value||"";
  const sessions=[...form.querySelectorAll("[data-create-session-row]")].map(row=>({
   name:row.querySelector('[name="newSessionName"]').value.trim(),
   pax:Number(row.querySelector('[name="newSessionPax"]').value||0),
   hall:row.querySelector('[name="newSessionHall"]').value.trim(),
   pack:row.querySelector('[name="newSessionPack"]').value
  }));
  if(!keepBlankSessions&&sessions.some(x=>!x.name&&(x.pax>0||x.hall)))throw Error("Enter the meal/session name before saving its guest count or hall.");
  const namedSessions=keepBlankSessions?sessions:sessions.filter(x=>x.name);
  const alcoholPackageId=[...form.querySelectorAll('[name="newAlcoholPackage"]')].find(n=>n.value&&["reception","dinner"].includes(n.closest("tr")?.querySelector('[name="newSessionName"]')?.value.trim().toLowerCase()))?.value||"";
  return {title:value("newTitle"),date:value("newDate"),eventType:value("newEventType"),
   venueId:value("newVenueId"),venueName:value("newVenueName"),newVenue:readNewVenueRegistration(form),hall:value("newHall"),
   alcoholPackageId,sessions:namedSessions};
 };
 function newEventSheet(){
  const d=state.createDraft||{date:currentDate(),title:"",eventType:"",venueId:"",venueName:"",
   hall:"",arrivalTime:"",sessions:[{name:"Dinner",pax:0,hall:"",pack:"No drinks"}]};
  if(!state.createOptions?.canCreate)return header("New Event Sheet","Access required")+
   '<p class="notice warning">Your role needs permission to add a Planning event. Contact an administrator.</p>';
  const packages=(state.createPackageMaster?.packages||[]).filter(p=>p.enabled!==false),soft=packages.filter(p=>p.type==="soft"),alcohol=packages.filter(p=>p.type==="alcohol");
   const rows=(d.sessions||[]).map((x,i)=>'<tr data-create-session-row="'+i+'">'+
   '<td data-label="Meal / Session"><input name="newSessionName" list="ops-create-session-options" maxlength="48" value="'+esc(x.name||"")+'" placeholder="Dinner / Reception / custom" aria-label="Meal session name"></td>'+
   '<td data-label="No. of PAX"><input name="newSessionPax" type="number" min="0" max="100000" step="1" value="'+esc(x.pax??0)+'" aria-label="Number of guests"></td>'+
   '<td data-label="Hall"><input name="newSessionHall" maxlength="65" placeholder="Hall / room" value="'+esc(x.hall||"")+'"></td>'+
   '<td class="ops-create-beverage-cell" data-label="Beverage package"><label>Soft drinks<select name="newSessionPack" aria-label="Soft drinks package">'+(soft.length?soft.map(p=>opt(p.id,p.name,({"No drinks":"no-drinks","Full":"standard-soft","Table drinks":"table-only"})[x.pack]||x.pack||"no-drinks")).join(""):opt("No drinks","No Drinks","No drinks"))+((state.createPackageMaster?.customSoftBases?.length)?opt("__custom-soft","Custom Soft Drinks",x.pack):"")+'</select></label>'+
   '<label>Alcohol<select name="newAlcoholPackage" aria-label="Alcohol package · '+esc(x.name||"session")+'"'+(["reception","dinner"].includes(String(x.name||"").toLowerCase())?"":" disabled")+'>'+opt("","No alcohol package",d.alcoholPackageId||"")+alcohol.map(p=>opt(p.id,p.name,d.alcoholPackageId)).join("")+((state.createPackageMaster?.customAlcoholBases?.length)?opt("__custom-alcohol","Custom Alcohol",d.alcoholPackageId):"")+'</select></label></td>'+ 
   '<td><button type="button" data-ops-action="remove-create-session" data-index="'+i+'" aria-label="Remove session">×</button></td></tr>');
  return header("New Event Sheet","Create directly without importing a Planning Sheet · Auto-synchronised with Weekly Planning")+
   '<div class="ops-work-actions">'+buttons([["cancel-new-event","Back to Event Sheet",false]])+'</div>'+
   '<section class="ops-work-panel"><p class="ops-work-note">This creates one new Planning event with the same ID throughout PO-Raga. No Drinks/CCLG orders or staffing bookings are created automatically.</p>'+
   '<form data-ops-form="new-event">'+
   '<div class="ops-work-fields"><label>Event type<select name="newEventType">'+
   opt("","Choose event type",d.eventType)+EVENT_TYPES.map(v=>opt(v,v,d.eventType)).join("")+'</select></label>'+
   '<label>Event date<input type="date" name="newDate" value="'+esc(d.date)+'" required></label>'+
   '<label>Event title / reference<input name="newTitle" maxlength="100" value="'+esc(d.title)+'" placeholder="Client / function name"></label>'+
   '<label>Existing venue'+venuePicker("newVenueId",d.venueId,true)+'</label>'+
   '<label>Or enter a new venue<input name="newVenueName" maxlength="150" value="'+esc(d.venueName)+'" placeholder="Venue not in master"></label>'+
   '<label>Default hall<input name="newHall" maxlength="65" value="'+esc(d.hall)+'"></label>'+
   '</div>'+
   newVenueRegistrationMarkup({fields:state.createOptions.venueFields||[],hireTypes:state.createOptions.hireTypes||[],facilityStates:state.createOptions.facilityStates||[],canRegister:state.createOptions.canRegisterVenue===true},d.newVenue||{})+
   '<h4>Meal / Session &amp; Guests</h4>'+
   (!state.createPackageMaster?'<p class="ops-work-note">Drinks package master is unavailable or your role cannot select packages. You can create the event without drinks and review packages later.</p>':'<p class="ops-work-note">Choose soft drinks and alcohol together in the Beverage package column for each meal row. Reception and Dinner share one alcohol package under the existing package rules. Selections are saved as a draft. Custom packages are configured in Bar & Drinks Service after creating the event. They remain unapproved until reviewed.</p>')+
   '<datalist id="ops-create-session-options">'+["Breakfast","Lunch","Reception","Dinner","Hi Tea","Late Night Snack","Canapés"].map(v=>'<option value="'+esc(v)+'">').join("")+'</datalist>'+
   table(["Meal / Session","No. of PAX","Hall","Beverage package",""],rows,"ops-event-line-table ops-create-packages")+
   '<div class="ops-work-actions">'+buttons([["add-create-session","+ Add meal / session",false]])+'</div>'+
   '<div class="ops-work-actions">'+buttons([["check-new-duplicates","Check for duplicate events",false]])+
   '<button type="submit" class="primary">Create Event Sheet &amp; Sync to Planning</button></div>'+
   '<p class="ops-work-note" role="status" data-ops-duplicate-result>'+esc(state.duplicateMessage||"")+'</p></form>'+
   '<p class="ops-work-note">Before creation, the app checks other events at this venue/date and overlapping meal sessions. Potential duplicates need an explicit review and confirmation.</p></section>';
 }
 async function loadSheet(){
  if(!state.eventId)return state.sheet=null;
  const drinksLoadedEventId=state.eventId;
  if(state.floorEvent!==drinksLoadedEventId){state.floorEvent=drinksLoadedEventId;state.floorScope={};state.eventSectionView="overview";}
  state.sheet=await call("/api/ops/event-sheet/"+encodeURIComponent(drinksLoadedEventId));
  state.savedDrinksInfo=state.sheet?.sheet?.data?.eventInfo?structuredClone(state.sheet.sheet.data.eventInfo):null;
  state.savedDrinksEventId=drinksLoadedEventId;
  state.floorScope={scope:state.floorScope?.scope||"",selected:"",undo:[],redo:[]};state.savedSeating=structuredClone(state.sheet?.sheet?.data?.seating||[]);state.savedFloorFixtures=structuredClone(state.sheet?.sheet?.data?.floorFixtures||[]);state.savedFloorAttachments=structuredClone(state.sheet?.sheet?.data?.floorAttachments||[]);
 }
 async function loadExtras(){
  state.extraRelease=null;if(!state.eventId)return state.extras=[];
  const x=await call("/api/ops/finance/extras?eventId="+encodeURIComponent(state.eventId));state.extras=x.extras||[];state.extraCatalog=x.catalog||[];state.customCategories=x.customCategories||{};state.extraRelease=x.release||null;
 }
 function financeScope(){return state.financePeriodMode==="month"?{month:state.financeMonth}:{planId:state.financePlanId};}
 function financeRange(){const scope=financeScope();if(scope.month){const d=new Date(scope.month+"-01T12:00:00Z");d.setUTCMonth(d.getUTCMonth()+1,0);return {start:scope.month+"-01",end:d.toISOString().slice(0,10)};}return state.financePeriods?.plans.find(p=>p.id===scope.planId)||{};}
 function financeEvents(){const scope=financeScope(),range=financeRange();return (state.financePeriods?.events||[]).filter(e=>scope.month?e.date>=range.start&&e.date<=range.end:e.planId===scope.planId);}
 async function loadFinance(){
  const [x,periods]=await Promise.all([call("/api/ops/finance/overview"),call("/api/ops/finance/periods")]);state.finance=x.events||[];state.financeRecent=x.recent||[];state.financeDue=x.due||[];state.financePeriods=periods;
  state.financeSchedule=null;if(state.financeTab==="overview")try{state.financeSchedule=await call("/api/ops/finance/schedule");}catch{}
  if(!periods.plans.some(p=>p.id===state.financePlanId))state.financePlanId=periods.events.find(e=>e.id===state.eventId)?.planId||periods.plans.find(p=>p.start<=currentDate()&&p.end>=currentDate())?.id||periods.plans[0]?.id||"";
  state.financeMonth||=currentDate().slice(0,7);
  if(!financeEvents().some(e=>e.id===state.eventId))state.eventId=financeEvents()[0]?.id||"";
  await loadExtras();
  state.drinksPayments=null;state.drinksDiscounts=null;
  if(state.eventId&&state.financeTab==="event"){const id=encodeURIComponent(state.eventId);const [d,discounts]=await Promise.all([call("/api/ops/finance/drinks-payments?eventId="+id),call("/api/ops/finance/drinks-discounts?eventId="+id)]);state.drinksPayments=d;state.drinksDiscounts=discounts;}
  state.ledger=[];state.contract=null;
  if(state.eventId&&state.financeTab==="archive"){const l=await call("/api/ops/finance/ledger?eventId="+encodeURIComponent(state.eventId));state.ledger=l.entries||[];state.contract=l.contract;}
 }
 async function loadRouting(){
  const [rules,master]=await Promise.all([call("/api/ops/routing"),call("/api/ops/routing/options")]);
  state.routeRules=rules.rules||[];
  state.routeOptions={products:master.products||[],venues:master.venues||[],suppliers:master.suppliers||[]};
 }
 // Search filters are deliberately local and preserve the exact master ID as
 // each select's value; labels are only for humans and never used as PO IDs.
 const routingLabel=(kind,item)=>kind==="product"
  ?item.name+" ("+(item.kind==="CCLG"?"CCLG":item.category||"Product")+")"
  :item.name+" · ID "+item.id;
 const routingPicker=(kind,title,name,optional=false)=>{
  const rows=kind==="product"?state.routeOptions.products:state.routeOptions.venues;
  const edit=state.routeRules.find(x=>x.id===state.routeEdit),selected=edit?(kind==="product"?edit.product_sku:edit.venue_id):"";
  const initial=rows.slice(0,65);const existing=rows.find(x=>x.id===selected);if(existing&&!initial.includes(existing))initial.unshift(existing);
  const first=initial.map(x=>opt(x.id,routingLabel(kind,x),selected)).join("");
  return '<label class="ops-route-picker">'+title+
   '<input type="search" autocomplete="off" data-ops-route-filter="'+kind+'" placeholder="Search '+(kind==="product"?"product name":"venue name or ID")+'" aria-label="Search '+title+'">'+
   '<select name="'+name+'" '+(optional?"":"required")+' aria-label="'+title+'">'+
   opt("",optional?"All venues":"Choose product",selected)+first+
   '</select><small data-ops-route-count="'+kind+'">'+(rows.length?"Showing first "+Math.min(rows.length,65)+" of "+rows.length+" · Search to narrow":"No saved "+(kind==="product"?"products or CCLG items":"venues")+" found")+'</small></label>';
 };
 function filterRoutingOptions(kind,query){
  const root=host(),select=root?.querySelector('[name="'+(kind==="product"?"productSku":"venueId")+'"]');
  if(!select)return;
  const all=kind==="product"?state.routeOptions.products:state.routeOptions.venues;
  const term=String(query||"").trim().toLocaleLowerCase("en-GB");
  const matches=term?all.filter(x=>(routingLabel(kind,x)+" "+(x.category||"")).toLocaleLowerCase("en-GB").includes(term)):all;
  const chosen=select.value;
  const fragment=document.createDocumentFragment(),first=document.createElement("option");
  first.value="";first.textContent=kind==="venue"?"All venues":"Choose product";fragment.append(first);
  for(const x of matches.slice(0,65)){
   const option=document.createElement("option");option.value=x.id;option.textContent=routingLabel(kind,x);fragment.append(option);
  }
  select.replaceChildren(fragment);
  select.value=matches.slice(0,65).some(x=>x.id===chosen)?chosen:"";
  const count=root.querySelector('[data-ops-route-count="'+kind+'"]');
  if(count)count.textContent=matches.length?"Showing "+Math.min(matches.length,65)+" of "+matches.length+(matches.length>65?" · Refine search":"")+" matching records":"No matching saved records";
 }
 async function refresh(){
  if(state.mode==="kitchen"&&(state.kitchenVan||state.kitchenMise)){render();return;}
  if(state.mode==="kitchen"&&state.kitchenStaffingWeek)return loadKitchenStaffingWeek();
  if(state.mode==="event"&&state.eventQueue)return loadEventQueue();
  if(state.mode==="dispatch"){
   if(state.zone==="BLUE"&&state.view!=="settings"){
    const epoch=++blueEpoch,week=state.week,profile=getProfile(),root=host();
    if(root)root.innerHTML='<p class="notice" role="status">Loading Blue Zone PO allocations…</p>';
    try{
     const data=await readBlueWeek(week);
     if(epoch!==blueEpoch||state.zone!=="BLUE"||state.mode!=="dispatch"||state.week!==week||getProfile()!==profile||root.hidden)return;
     acceptBlue(data);
     if(!data.events?.some(e=>e.id===state.eventId))state.eventId=data.events?.[0]?.id||"";
     render();
    }catch(e){if(epoch===blueEpoch&&state.zone==="BLUE"&&state.mode==="dispatch"&&state.week===week&&getProfile()===profile&&!root.hidden){state.blueData=null;render();showError(e);}}
    return;
   }

   if(state.zone==="YELLOW"){
    const week=state.week,profile=getProfile(),data=await call("/api/ops/yellow/week?week="+encodeURIComponent(week));
    if(state.mode!=="dispatch"||state.zone!=="YELLOW"||state.week!==week||getProfile()!==profile)return;
    state.yellowWeek=data;
    if(!data.events?.some(e=>e.id===state.eventId))state.eventId=data.events?.[0]?.id||"";
    const id=state.eventId;
    state.yellowEvent=null;
    if(id){
     const detail=await call("/api/ops/yellow/event/"+encodeURIComponent(id));
     if(state.mode!=="dispatch"||state.zone!=="YELLOW"||state.week!==week||state.eventId!==id||getProfile()!==profile)return;
     state.yellowEvent=detail;
    }
   }
   else if(state.zone!=="BLUE"){await loadCatalog();await loadKitchen();}
  }
  if(state.mode==="kitchen"){
   if(state.kitchenSummary==="exceptions"){
    state.kitchenExceptions=null;
    try{state.kitchenExceptions=await call("/api/ops/kitchen/exceptions");}catch{}
   }
   if(kitchenAllowed())await loadSheet();
  }
  if(state.mode==="event"){
   const epoch=++eventLoadEpoch,id=state.eventId,profile=getProfile(),root=host(),creating=state.creatingEvent;
   const active=()=>epoch===eventLoadEpoch&&state.mode==="event"&&state.eventId===id&&getProfile()===profile&&state.creatingEvent===creating&&root===host()&&!root.hidden;
   state.menuApprovalReview=null;
   if(root)root.innerHTML='<p class="notice" role="status">Loading Event Sheet…</p>';
   let data;
   try{data=await fetchEventWorkspaceReads(call,id,creating);}
   catch(e){if(active()){root.innerHTML='<p class="notice warning" role="alert">'+esc(e.message)+'</p>';throw e;}return;}
   if(!active())return;
   state.createOptions=data.options;
   if(creating||!id){const master=await call("/api/drinks-packages").catch(()=>null);if(!active())return;state.createPackageMaster=master?.canSelect?master:null;}
   if(!creating){
    if(state.floorEvent!==id){state.floorEvent=id;state.floorScope={};state.floorStudioOpen=false;state.eventSectionView="overview";state.menuPane="editor";}
    state.sheet=data.sheet;
    state.savedDrinksInfo=state.sheet?.sheet?.data?.eventInfo?structuredClone(state.sheet.sheet.data.eventInfo):null;
    state.savedDrinksEventId=id;
    state.savedSeating=structuredClone(state.sheet?.sheet?.data?.seating||[]);state.savedFloorFixtures=structuredClone(state.sheet?.sheet?.data?.floorFixtures||[]);state.savedFloorAttachments=structuredClone(state.sheet?.sheet?.data?.floorAttachments||[]);
    state.dishCatalog=data.dishes.items||[];
    state.linkedMenu=data.linked;
    state.menuLookupStatus=id&&!data.dishes.available?"Menu Studio dish master unavailable in this database. Course names can still be entered manually.":"";
    state.venuePrep=data.venuePrep;
    state.extrasRestricted=data.extrasRestricted;state.extras=data.extras;state.extraCatalog=data.extraCatalog||[];state.customCategories=data.customCategories||{};state.extraRelease=data.extraRelease||null;
    state.eventFinance=null;state.ledger=[];state.contract=null;
    if(id&&canEventTask("finance",event())){
     try{const l=await call("/api/ops/finance/ledger?eventId="+encodeURIComponent(id));if(!active())return;state.ledger=l.entries||[];state.contract=l.contract||null;state.eventFinance={id,ok:true};}
     catch(e){if(!active())return;state.eventFinance={id,ok:false};}
    }
    state.copySources=[];state.copySource=null;state.copySearch="";
    if(id&&state.sheet?.source&&state.sheet.sheet?.status!=="Final"){try{await loadCopySources();}catch{/* Search remains available if suggestions cannot load. */}}
    if(!active())return;
   }
   render();
   const timingForm=host()?.querySelector('[data-ops-form="event"]');
   timingClean=null;
   if(!creating&&timingForm&&state.sheet?.sheet?.revision){try{timingClean={id,profile,epoch,sheet:JSON.stringify(state.sheet),form:JSON.stringify(readEventForm(timingForm))};}catch{}}
   return;
  }
  if(state.mode==="finance")await loadFinance();
  if(state.mode==="routing")await loadRouting();
  render();
 }
 const header=(title,sub)=>'<header class="ops-work-header"><div><h2>'+esc(title)+'</h2><p>'+esc(sub)+'</p></div><div class="ops-work-actions">'+buttons([["refresh","Refresh",false]])+'</div></header><div class="ops-work-live" data-ops-status aria-live="polite"></div>';
 function printedQuantityComparison(zone,selected){
  if(!selected)return "";
  const changes=selected[zone==="Blue"?"blueQuantityChanges":"yellowQuantityChanges"],at=selected[zone==="Blue"?"bluePrintedAt":"yellowPrintedAt"],status=selected[zone==="Blue"?"dispatch":"yellowDispatch"];
  if(!Array.isArray(changes))return status==="Needs reprint"?notes("Previous printed quantities were not recorded. Review the current "+zone+" list; a quantity comparison will be available after confirming the next print."):"";
  if(!changes.length)return status==="Needs reprint"?notes("Quantities unchanged; review other changes to the printed "+zone+" document."):"";
  const rows=changes.map(x=>"<tr><td>"+esc(x.name)+"</td><td>"+esc(x.printed+" "+(x.printedUnit||x.unit))+"</td><td>"+esc(x.current+" "+x.unit)+"</td><td>"+esc(x.change===null?"Unit changed":(x.change>0?"+":"")+x.change)+"</td></tr>");
  return '<section class="ops-work-panel"><details open><summary><strong>'+esc(zone+" Zone · "+changes.length+" quantity change(s)")+"</strong></summary>"+(at?'<small>Last confirmed print: '+esc(new Date(at*1000).toLocaleString("en-GB",{timeZone:"Europe/London"}))+"</small>":"")+table(["Item","Printed","Current","Change"],rows)+"</details></section>";
 }
 function dispatch(){
  const count=items().length;
  let out='<div class="ops-work-live" data-ops-status aria-live="polite"></div>'+(unitZone()?"":kitchenNav()+miseNav()+weeklyTakeaway())+tools()+eventBanner();
  out+='<div class="ops-work-actions ops-zone-tools">'+buttons([["refresh","Refresh",false]])+'</div>';
  if(state.eventId)out+='<section class="ops-work-panel" data-finance-warehouse-review></section>';
  if(state.zone==="YELLOW"){
   if(state.kitchenYellow)return out+'<div class="ops-work-actions">'+buttons([["yellow-kitchen-back","Back to Yellow Zone list",false]])+'</div>'+renderYellowKitchen({data:state.yellowEvent,event:event()});
   const stock=state.yellowWeek?.inventoryAlerts||[],unknown=state.yellowWeek?.financeInventoryUnmatched||[];
   out+=dispatchAlerts("Equipment inventory shortages",stock.map(r=>r.name+" · "+r.required+" pcs required / "+r.available+" available / "+r.shortage+" short"));
   out+=dispatchAlerts("Finance additions — stock review",unknown.map(r=>r.name+" · "+r.reason));
   const officeUnknown=state.yellowWeek?.officeInventoryUnmatched||[];
   out+=dispatchAlerts("Office additions — stock review",officeUnknown.map(r=>r.name+" · "+r.reason));
   out+='<div class="ops-work-actions">'+buttons([
    ["view:event","Event-wise",state.view==="event"],
    ["view:weekly","Weekly matrix",state.view==="weekly"],
    ["yellow-open-kitchen","Edit Yellow quantities / handover",false],
    ["yellow-prepare","Save preparation",false],["yellow-print","Print selected event A3",false]])+'</div>';
   const selected=state.yellowWeek?.events?.find(e=>e.id===state.eventId);
   if(selected)out+='<div class="ops-work-note" role="status"><strong>Dispatch: '+esc(selected.yellowDispatch||"To prepare")+'</strong></div>'+(selected.yellowBlocked?dispatchAlerts("Dispatch blocked",["Review outstanding Finance or Office additions before preparing or printing."],"danger"):"");
   out+='<details class="ops-work-panel"><summary>Additional items · '+esc(event()?.no||state.eventId||"Select event")+'</summary><div data-kitchen-requirements data-zone-filter="YELLOW"></div></details>';
   out+=printedQuantityComparison("Yellow",selected);
   return out+renderYellowDispatch({data:state.yellowWeek,view:state.view,
    filter:state.yellowFilter,page:state.page,eventId:state.eventId,eventDetail:state.yellowEvent,mealSessions:event()?.sessions||[]});
  }
  if(state.zone==="BLUE"){
   out+='<div class="ops-work-actions">'+buttons([["view:event","Event-wise",state.view==="event"],["view:weekly","Weekly matrix",state.view==="weekly"],["blue-prepare","Save selected event",false],["blue-print-event","Print selected event A3",false]])+'</div>';
   out+='<details class="ops-work-panel"><summary>Additional items · '+esc(event()?.no||state.eventId||"Select event")+'</summary><div data-kitchen-requirements data-zone-filter="BLUE"></div></details>';
   out+=printedQuantityComparison("Blue",state.blueData?.events?.find(e=>e.id===state.eventId));
   return out+blueDispatchMarkup(state.blueData,state.view,state.eventId,"",state.page,!!state.blueAllocatedOnly)+'<section class="ops-work-panel" data-legacy-unit-prep></section>';
  }
  out+='<div class="ops-work-actions">'+buttons([["view:event","Event-wise input",state.view==="event"],["view:weekly","Weekly matrix",state.view==="weekly"],["zone-save","Save selected event",false],["print-a3","Print selected event A3",false]])+'<strong class="ops-status-code">'+esc(state.zoneReview?.status||"N")+'</strong></div>';
  if(state.zoneReview?.needsReprint)out+=dispatchAlerts("Needs reprint",["Preparation quantities changed since the last print."],"danger");
  out+=dispatchAlerts("Preparation review required",[...(state.zoneReview?.missing||[]),...(state.zoneReview?.conflict||[])],"danger");
  out+='<div class="ops-work-tools"><span>'+count+" "+(state.zone==="GREEN"?"food-prep":"kitchen equipment")+' items · All manual quantities</span></div>';
  const rows=items(),grouped=dispatchGroups(rows,"department");
  const data=state.detail||{quantities:[],sections:[],packs:[]};
  const addShared=(department,width)=>{
   if(!state.canAddEventItem&&!state.kitchenCatalogueEditable)return '<tr hidden data-kitchen-department="'+esc(department)+'"><td colspan="'+width+'"></td></tr>';
   const targets=state.view==="weekly"?zonePage(eventsThisWeek(),state.page).shown:[event()].filter(Boolean);
   return '<tr data-kitchen-department="'+esc(department)+'"><td colspan="'+width+'"><details><summary>+ Add item · '+esc(department)+'</summary><div class="ops-work-actions"><label>Item <input data-kitchen-item-name maxlength="160"></label><label>Unit <input data-kitchen-item-unit maxlength="32" value="Each"></label>'+
    (state.canAddEventItem&&targets.length?'<label>Event <select data-temp-event>'+targets.map(e=>opt(e.id,(e.no||e.id)+" · "+e.date+" · "+(e.venue||e.title||""),state.eventId)).join("")+'</select></label><label>Qty <input type="number" min="1" max="1000000" value="1" data-temp-qty></label><button type="button" data-ops-action="temporary-create">Add to event only</button>':"")+
    (state.kitchenCatalogueEditable===true?'<button type="button" data-ops-action="kitchen-item-create">Add permanently to catalogue</button>':"")+'</div></details></td></tr>';
  };
  if(state.view==="weekly"){
   const grid=zonePage(eventsThisWeek(),state.page),es=grid.shown,headers=["Kitchen ID","Item name","Unit",...es.map(dispatchEventHeader),...grid.empty];
   const body=grouped.flatMap(([department,matching])=>[dispatchHeading(department,headers.length),addShared(department,headers.length),...matching.map(item=>'<tr><td>'+esc(item.id)+'</td><td>'+dispatchName(item.name)+'</td><td>'+esc(item.unit)+'</td>'+es.map(e=>'<td data-ops-total="'+esc(e.id)+'|'+esc(item.id)+'">Loading…</td>').join("")+grid.blankCells+'</tr>')]);
   out+=table(headers,body,"ops-weekly-matrix")+grid.nav;
   return out+'<section data-finance-zone-week></section>'+notes("Only combined quantities appear in the weekly matrix. Porters tick blank squares on the printed A3 sheet.");
  }
  if(!state.eventId||!event())return out;
  const ss=event().sessions||[],manage=state.kitchenCatalogueEditable===true;
  const itemField=(field,value)=>'<input data-kitchen-item-'+field+' aria-label="Item '+field+'" maxlength="'+(field==="name"?160:32)+'" value="'+esc(value)+'">';
  const headings=["ID","Kitchen item","Unit",...ss.map(s=>s.name),"Combined Qty",...(state.zone==="PURPLE"?["Pack Override"]:[]),"Details"];
  const body=grouped.flatMap(([department,matching])=>{
   const review=data.sections.find(s=>s.zone===state.zone&&s.department===department);
   const pending=review?.required==null?"Department not assessed":review.required===1&&state.zoneReview?.status==="N"?"Save event after review":"";
   const controls='<div class="ops-work-actions" data-dispatch-department="'+esc(department)+'">'+buttons([["section-required","Mark section required",review?.required===1],["section-not-required","Not required",review?.required===0]])+(pending?dispatchWarning(pending):'')+'</div>';
   return [dispatchHeading(department,headings.length,controls),addShared(department,headings.length),...(data.temporaryItems||[]).filter(i=>i.zone===state.zone&&i.department===department).map(i=>temporaryRow(i,[],headings.length)),...matching.map(item=>{
   const pack=data.packs.find(p=>p.itemId===item.id);
   const qtys=ss.map(s=>data.quantities.find(r=>r.itemId===item.id&&r.session===s.name));
   const sum=itemTotal(data.quantities,item.id,pack);
   const missing=pack?.required===1&&!qtys.some(x=>x?.quantity!==null&&x?.quantity!==undefined);
   const custom=manage&&item.id.startsWith("KCU-");
   return '<tr'+(missing?' class="ops-work-missing"':'')+' data-kitchen-department="'+esc(item.department)+'"><td><small>'+esc(item.id)+'</small></td><td>'+(custom?itemField("name",item.name):dispatchName(item.name))+'</td><td>'+(custom?itemField("unit",item.unit):esc(item.unit))+'</td>'+
    ss.map((s,i)=>'<td><input class="ops-qty-input" inputmode="numeric" type="number" min="0" max="1000000" placeholder="—" data-ops-qty="'+esc(item.id)+'" data-ops-session="'+esc(s.name)+'" value="'+esc(qtys[i]?.quantity??"")+'" aria-label="'+esc(item.name+" "+s.name+" quantity")+'"></td>').join("")+
    '<td class="num"><strong>'+esc(qtys.every(q=>q?.quantity==null)&&pack?.prepareQty==null?"—":sum)+'</strong></td>'+
    (state.zone==="PURPLE"?'<td><input class="ops-qty-input" type="number" min="0" data-ops-override="'+esc(item.id)+'" placeholder="Auto" value="'+esc(pack?.prepareQty??"")+'" aria-label="'+esc(item.name+" final pack quantity")+'"><input data-pack-reason placeholder="Override reason" maxlength="250" aria-label="Override reason" value="'+esc(pack?.reason||"")+'"></td>':"")+

    '<td>'+(missing?dispatchWarning("Missing quantity"):pack?.prepareQty!=null?'<small title="'+esc(pack.reason)+'">Override</small>':'')+(custom?'<button type="button" data-ops-action="kitchen-item-update:'+esc(item.id)+'" title="Save item details">✓</button><button type="button" data-ops-action="kitchen-item-archive:'+esc(item.id)+'" title="Archive unused item">−</button>':'')+'</td></tr>';
   })];
  });
  if(manage&&!grouped.length&&sections().length)body.push(dispatchHeading("Add shared custom item",headings.length),'<tr><td><select data-kitchen-item-department aria-label="Department">'+sections().map(v=>opt(v,v,"")).join("")+'</select></td><td>'+itemField("name","")+'</td><td>'+itemField("unit","Each")+'</td><td colspan="'+(headings.length-4)+'">Shared catalogue; changes may require reprinting prepared lists.</td><td><button type="button" data-ops-action="kitchen-item-create" title="Add shared item">+</button></td></tr>');
  out+='<section class="ops-work-panel"><div class="ops-work-panel-head"><h3>'+esc(state.zone==="GREEN"?"Food Preparation":"Kitchen Equipment")+'</h3></div>'+
   table(headings,body,"ops-kitchen-entry")+
   ((data.financeDispatch?.[state.zone]?.allocations||[]).length?'<h3>Finance additions</h3>'+table(["Item","Unit","Hall","Combined qty"],data.financeDispatch[state.zone].allocations.map(r=>'<tr><td>'+esc(r.name)+'</td><td>'+esc(r.unit)+'</td><td>'+esc(r.hall)+'</td><td>'+esc(r.quantity)+'</td></tr>')):"")+
   notes("Review each category. Blank = not entered; zero = explicitly none. Existing required-item and conflicting-quantity checks remain in force. Purple Zone pack overrides require a reason.")+'</section>';
  return out;
 }
 function temporaryRow(item,events,width){
  const qty=!state.canAddEventItem?esc(item.quantity):'<input type="number" min="0" max="1000000" data-temp-qty value="'+esc(item.quantity)+'" aria-label="'+esc(item.name)+' event quantity"><button type="button" data-ops-action="temporary-update" title="Save quantity" aria-label="Save '+esc(item.name)+' quantity">✓</button>';
  return '<tr data-temp-id="'+esc(item.id)+'" data-temp-owner="'+esc(item.eventId)+'" data-temp-previous="'+esc(item.quantity)+'"><td>Event only</td><td>'+dispatchName(item.name)+'</td><td>'+esc(item.unit)+'</td>'+(events.length?events.map(e=>'<td>'+(e.id===item.eventId?qty:'')+'</td>').join("")+'<td></td>'.repeat(8-events.length):'<td colspan="'+(width-3)+'">'+qty+'</td>')+'</tr>';
 }
 async function fillWeek(){
  const grid=zonePage(eventsThisWeek(),state.page),es=grid.shown,root=host(),profile=getProfile(),layout=root?.firstElementChild;
  const zone=state.zone;
  const all=await Promise.all(es.map(e=>call("/api/ops/kitchen/event/"+encodeURIComponent(e.id)).catch(()=>({quantities:[],packs:[],unavailable:true}))));
  if(!root||root.hidden||root!==host()||root.firstElementChild!==layout||profile!==getProfile())return;
  if(state.zone!==zone)return;
  const extraWeek=root.querySelector("[data-finance-zone-week]");
  if(extraWeek){
   const rows=new Map();
   all.forEach((d,i)=>{for(const a of d.financeDispatch?.[zone]?.allocations||[]){const r=rows.get(a.id)||{name:a.name,unit:a.unit,values:{}};r.values[es[i].id]=a;rows.set(a.id,r);}});
   const warnings=all.flatMap((d,i)=>d.unavailable?[compactDispatchEventHeader(es[i])+" · quantities unavailable"]:(d.financeDispatch?.[zone]?.warnings||[]).map(w=>compactDispatchEventHeader(es[i])+" · "+w.name+" · "+w.status));
   extraWeek.innerHTML=(rows.size?'<h3>Finance additions</h3>'+table(["Item","Unit",...es.map(dispatchEventHeader),...grid.empty,"Page qty"],[...rows.values()].map(r=>'<tr><td>'+dispatchName(r.name)+'</td><td>'+esc(r.unit)+'</td>'+es.map(e=>'<td>'+esc(r.values[e.id]?.quantity??"—")+(r.values[e.id]?'<small> · '+esc(r.values[e.id].hall)+'</small>':"")+'</td>').join("")+grid.blankCells+'<td>'+esc(Object.values(r.values).reduce((n,a)=>n+a.quantity,0))+'</td></tr>'),"ops-dispatch-extra-table"):"")+dispatchAlerts("Finance allocation review",warnings,"danger");
  }
  const anchors=new Map([...root.querySelectorAll(".ops-weekly-matrix tr[data-kitchen-department]")].map(tr=>[tr.dataset.kitchenDepartment,tr]));
  for(const d of all)for(const i of d.temporaryItems||[])if(i.zone===zone)anchors.get(i.department)?.insertAdjacentHTML("afterend",temporaryRow(i,es,11));
  const departmentItems=items();
  const cells=new Map([...root.querySelectorAll("[data-ops-total]")].map(el=>[el.dataset.opsTotal,el]));
  for(let k=0;k<es.length;k++){
   const packs=new Map((all[k].packs||[]).map(p=>[p.itemId,p])),quantities=new Map();
   for(const q of all[k].quantities||[]){if(!quantities.has(q.itemId))quantities.set(q.itemId,[]);quantities.get(q.itemId).push(q);}
   for(const item of departmentItems){
    const cell=cells.get(es[k].id+"|"+item.id);if(!cell)continue;
    const pack=packs.get(item.id),x=quantities.get(item.id)||[];
    if(all[k].unavailable){cell.innerHTML=dispatchWarning("Quantities unavailable","danger");continue;}
     cell.textContent=x.every(q=>q.quantity==null)&&pack?.prepareQty==null?"—":String(itemTotal(x,item.id,pack));
   }
  }
 }
 async function printA3(){
  const es=eventsThisWeek().filter(e=>e.id===state.eventId),catalog=state.catalog.filter(i=>i.zone===state.zone);
  if(state.zone==="BLUE")throw Error("Use the Blue Zone print controls.");
  if(!es.length)throw Error("No events in the selected week.");
  const id=state.eventId,zone=state.zone,profile=getProfile(),root=host(),path="/api/ops/kitchen/zone-review/"+encodeURIComponent(id)+"?zone="+zone;
  const review=await call(path);if(!["Y","PE"].includes(review.status))throw Error("Save the current event preparation before printing.");
  const chunks=[];for(let n=0;n<es.length;n+=6)chunks.push(es.slice(n,n+6));
  const data=new Map();
  for(const e of es)data.set(e.id,await call("/api/ops/kitchen/event/"+encodeURIComponent(e.id)));
  catalog.push(...(data.get(id)?.temporaryItems||[]).filter(i=>i.zone===zone));
  let markup="";
  for(const department of [...new Set(catalog.map(i=>i.department))]){
   const rows=catalog.filter(i=>i.department===department&&es.some(e=>{
    const d=data.get(e.id);return itemTotal(d.quantities||[],i.id,d.packs?.find(p=>p.itemId===i.id))>0;
   }));
   for(let offset=0;offset<rows.length;offset+=35){
    const part=rows.slice(offset,offset+35);
    for(const group of chunks){
     const heads=["Product name","Unit",...group.map(dispatchEventHeader)];
     const body=[dispatchHeading(department,heads.length),...part.map(item=>{
      const cells=group.map(e=>{
       const d=data.get(e.id),r=(d.quantities||[]).filter(q=>q.itemId===item.id),pack=d.packs?.find(p=>p.itemId===item.id);
       const total=r.every(q=>q.quantity==null)&&pack?.prepareQty==null?"":itemTotal(r,item.id,pack);
       return '<td class="num ops-print-qty"><strong>'+esc(total)+'</strong> <span class="ops-porter-square" aria-label="Manual check"></span></td>';
      }).join("");
      return '<tr><td class="ops-print-name">'+esc(item.name)+'</td><td class="ops-print-unit">'+esc(item.unit)+'</td>'+cells+'</tr>';
     })];
     markup+='<section class="ops-a3-page"><header><strong>Ragasaan · '+esc(state.zone==="GREEN"?"Green Zone — Food Preparation":"Purple Zone — Kitchen Equipment")+'</strong><span>Week '+esc(state.week)+' · '+esc(department)+'</span></header>'+
      '<div class="ops-a3-meta">'+group.map(e=>'<div><strong>'+esc(e.no||e.id)+'</strong> · '+esc(e.date)+' · '+esc(e.venue)+' · '+e.sessions.map(s=>esc(s.name)+' '+s.pax).join(" / ")+'</div>').join("")+'</div>'+
      table(heads,body,"ops-a3-table")+'<footer><span>Packing list prepared by: ___________________ &nbsp; Signed: __________</span><span>C = Porter manual check · Do not tick in app</span></footer></section>';
    }
   }
  }
  const extraRows=(data.get(id)?.financeDispatch?.[zone]?.allocations||[]).filter(r=>Number(r.quantity)>0);
  if(!markup&&!extraRows.length)throw Error("No positive packing quantities to print.");
  for(let offset=0;offset<extraRows.length;offset+=30){const part=extraRows.slice(offset,offset+30);markup+='<section class="ops-a3-page"><header><strong>Ragasaan · '+esc(zone)+' Zone — Finance additions</strong><span>'+esc(es[0].date)+' · '+esc(es[0].venue)+'</span></header>'+table(["Product name","Unit","Hall","Packing qty"],part.map(r=>'<tr><td>'+esc(r.name)+'</td><td>'+esc(r.unit)+'</td><td>'+esc(r.hall)+'</td><td class="num"><strong>'+esc(r.quantity)+'</strong> <span class="ops-porter-square" aria-label="Manual check"></span></td></tr>'),"ops-a3-table")+'<footer>Packing list prepared by: ___________________</footer></section>';}
  const latest=await call(path);if(latest.fingerprint!==review.fingerprint||!["Y","PE"].includes(latest.status)||state.eventId!==id||state.zone!==zone||profile!==getProfile()||root!==host()||root.hidden)throw Error("Packing data changed. Refresh and review before printing.");
  const printRoot=root.querySelector(".ops-print-root");printRoot.innerHTML=markup;
  window.print();
  if(window.confirm("Confirm that the selected event packing sheet was printed or saved as PDF?")){await call(path,"POST",{action:"printed",fingerprint:review.fingerprint});dispatchUpdates?.postMessage("warehouse-requirements-saved");if(state.eventId===id&&state.zone===zone&&profile===getProfile()&&root===host()){await loadKitchen();render();}}
 }
 const staffingDirty=()=>!!host()?.querySelector("[data-department-staffing]")?.hasUnsavedStaffing?.();
 async function loadKitchenStaffingWeek(){
  const epoch=++eventLoadEpoch,week=state.kitchenStaffingAll?"all":state.week,profile=getProfile(),root=host();
  const active=()=>epoch===eventLoadEpoch&&state.mode==="kitchen"&&state.kitchenStaffingWeek&&(state.kitchenStaffingAll?"all":state.week)===week&&getProfile()===profile&&root===host()&&!root.hidden;
  root.innerHTML='<p role="status">Loading weekly Kitchen Staffing…</p>';
  try{const data=await call("/api/ops/kitchen/staffing-week?week="+encodeURIComponent(week));if(!active())return;state.kitchenStaffingData=data;if(!data.events.some(e=>e.id===state.kitchenStaffingExpanded))state.kitchenStaffingExpanded="";render();}
  catch(e){if(active()){state.kitchenStaffingData=null;render();showError(e);}}
 }
 function kitchenStaffingWeekMarkup(){
  const rows=state.kitchenStaffingData?.events||[],expanded=state.kitchenStaffingExpanded;
  const total=key=>rows.reduce((n,r)=>n+Number(r[key]||0),0);
  return header("Kitchen Dept · Staffing","Event allocations · Single / Double shifts")+kitchenNav()+
   '<div class="ops-work-tools">'+buttons([["kitchen-staff-period:all","All events",state.kitchenStaffingAll],...[[ -1,"Last week"],[0,"Current week"],[1,"Next week"]].map(([n,label])=>["kitchen-staff-period:"+n,label,!state.kitchenStaffingAll&&state.week===relativeKitchenWeek(n)])])+'<label>Week starting <input type="date" data-ops-week value="'+esc(state.week)+'"></label></div>'+
   '<div class="ops-work-panel"><div class="ops-work-actions"><strong>'+rows.length+' events</strong><span>Chefs: '+total("chefs")+'</span><span>Porters: '+total("porters")+'</span><span>Single: '+total("single")+'</span><span>Double: '+total("double")+'</span>'+(total("legacyHourly")?'<span>Legacy hourly: '+total("legacyHourly")+'</span>':"")+'</div>'+
   (rows.length?rows.map(e=>'<section class="ops-kitchen-staff-event"><button type="button" class="secondary ops-kitchen-staff-expand" data-ops-action="kitchen-staffing-expand" data-event-id="'+esc(e.id)+'" aria-expanded="'+(expanded===e.id)+'"><span>'+esc(e.date)+'</span><strong>'+esc(e.venue)+' · '+esc(e.title)+'</strong><span>Chefs '+e.chefs+' · Porters '+e.porters+'</span><span>'+esc(e.status)+'</span><span aria-hidden="true">'+(expanded===e.id?"−":"+")+'</span></button>'+
    (expanded===e.id?'<div class="ops-kitchen-staff-body"><button type="button" data-sheet-preview="'+esc(e.id)+'">Event Sheet preview</button><p>'+esc(e.sessions.map(s=>s.name+": "+s.pax).join(" · "))+'</p><div data-department-staffing="kitchen" data-staffing-event="'+esc(e.id)+'"></div></div>':"")+'</section>').join(""):'<p>No accessible events in this week.</p>')+'</div>';
 }
 function kitchen(){
  if(state.kitchenSummary&&kitchenAllowed()){
   const exceptions=state.kitchenSummary==="exceptions",today=currentDate(),end=relativeKitchenWeek(2);
   if(exceptions){
    const data=state.kitchenExceptions;
    return header("Kitchen · Exceptions","Stock and handover checks · this week and next")+kitchenNav()+
     '<section class="ops-work-panel">'+(!data?'<p class="ops-warning">Exception checks unavailable. Refresh to retry.</p>':
      (data.incomplete?'<p class="ops-warning">Stock checks exceed the review limit. Review weekly stock directly.</p>':"")+
      (data.rows.length?table(["Type","Item","Event","Details"],data.rows.map(r=>'<tr><td>'+esc(r.kind==="stock"?"Shared stock shortage":"Event Sheet")+'</td><td>'+esc(r.label)+'</td><td>'+esc(r.no||r.eventIds?.map(id=>state.events.find(e=>e.id===id)?.no||id).join(", ")||"")+'</td><td>'+(r.kind==="stock"?esc(r.shortage+" short · "+r.available+" available"):'<button type="button" data-ops-action="kitchen-summary-event" data-event-id="'+esc(r.eventId)+'">Open requirements</button>')+'</td></tr>')):'<p>No recorded exceptions found in the available checks.</p>'))+'</section>';
   }
   const rows=state.events.filter(e=>exceptions?e.date>=monday(today)&&e.date<end&&e.sheetStatus!=="Final":e.date===today);
   return header(exceptions?"Kitchen · Exceptions":"Kitchen · Today",exceptions?"Unconfirmed sheets this week and next":"Today's authorised requirements")+kitchenNav()+
    '<section class="ops-work-panel">'+(rows.length?rows.map(e=>'<article class="ops-work-event"><strong>'+esc(e.no||e.id)+' · '+esc(e.venue||"Venue to confirm")+'</strong><span>'+esc(e.date)+' · '+esc(statusText(e.sheetStatus))+'</span><button type="button" data-ops-action="kitchen-summary-event" data-event-id="'+esc(e.id)+'">Open requirements</button></article>').join(""):'<p>No matching authorised events.</p>')+'</section>';
  }
  if(state.kitchenTastings&&tastingTabAllowed())return header("Kitchen Dept · Tasting calendar","View and print · London time")+kitchenNav()+'<iframe class="kitchen-tasting-frame" title="Tasting calendar" src="/api/tastings/kitchen"></iframe>';
  if(state.kitchenMise)return header("Kitchen Dept · Mise en Place","Weekly preparation · Purple / Green / Yellow")+kitchenNav()+miseNav()+weeklyTakeaway()+tools()+'<div data-mise-en-place></div>';
  if(state.kitchenVan)return header("Kitchen Dept · Van Schedule","Weekly preparation and transport")+kitchenNav()+'<div class="ops-work-tools"><label>Week starting <input type="date" data-ops-week value="'+esc(state.week)+'"></label></div><div data-van-schedule></div>';
  if(state.kitchenStaffingWeek)return kitchenStaffingWeekMarkup();
  const e=event(),sheet=state.sheet?.sheet,menus=sheet?.data?.menus||[];
  let out=header("Kitchen Dept · Menu","Confirmed food menus & allergens")+kitchenNav()+tools(false)+weeklyTakeaway()+eventBanner();
  if(!e)return out;
  if(sheet?.status==="Final"){
   const dishRows=Array.isArray(menus)?menus.map(m=>'<tr><td>'+esc(m.session||"")+'</td><td>'+esc(m.course||"")+'</td><td>'+esc(m.time||"")+'</td><td>'+esc(m.servingType||"")+'</td><td>'+esc(Array.isArray(m.dishes)?m.dishes.join(", "):m.dishes||"")+'</td></tr>'):[];
   const approved=sheet.menuReview?.locked===true&&sheet.menuReview?.approvalStatus==="Final"&&eventMenuSummary(sheet.menuReview,sheet.revision).state==="draft";
   out+='<section class="ops-work-panel"><h3>Confirmed Food Menu &amp; Allergens</h3>'+
    (approved?eventMenuSummaryMarkup(sheet.menuReview,sheet.revision,state.eventId):table(["Session","Course","Time","Serving","Dishes"],dishRows)+'<p class="ops-warning">Legacy event: approved allergen snapshot unavailable. The source course list is not an allergen declaration. Verify against the approved Menu Studio record before service.</p>')+
    (sheet.data?.specialRequests?'<h4>Unallocated special instructions</h4><p class="ops-kitchen-special-requests">'+esc(sheet.data.specialRequests)+'</p>':'')+(sheet.data?.mealInstructions||[]).filter(n=>n.note).map(n=>'<h4>'+esc(n.session)+' · Special instructions</h4><p class="ops-kitchen-special-requests">'+renderRichNote(n.note,n.rich)+'</p>').join('')+'</section>';
   out+=seatingPrintControls(sheet.data?.seating||[],sheet.status);
  }else{
   out+='<section class="ops-work-panel"><p class="ops-warning">Final Client + Co-Ordinator Event Sheet approval is required before Kitchen receives the confirmed menu.'+($("open-ops-event-sheet")&&!$("open-ops-event-sheet").hidden?' <button type="button" data-ops-action="review-sheet-approval">Review approval ›</button>':'')+'</p>';
   if(Array.isArray(menus)&&menus.length)out+='<h3>Event Sheet selections · planning only</h3>'+table(["Session","Course","Serving","Dishes"],menus.map(m=>'<tr>'+[m.session,m.course,m.servingType,Array.isArray(m.dishes)?m.dishes.join(", "):m.dishes].map(v=>'<td>'+esc(v||"")+'</td>').join("")+'</tr>'));
   out+='</section>';
  }
  out+='<section class="ops-work-panel" data-current-allergen-controls data-allergen-department="Kitchen"></section>';
  return out;
 }

 // Interactive logistics sections use the existing revisioned Event Sheet.
 // Saved Planning records are reference data, never silently rewritten.

 function eventMasterEditor(e,data){
  const source=state.sheet?.source||{},details=data.eventInfo||{};
  const sessions=orderMealSessions(Array.isArray(details.sessions)?details.sessions:(source.sessions||e.sessions||[]),data.itinerary||[]);
  const catalogue=source.serviceCatalogue||[];
  const rows=sessions.map((x,i)=>'<tr data-event-session-row="'+i+'">'+
   '<td><input name="eventSessionName" list="ops-event-session-master" maxlength="48" value="'+esc(x.name||"")+'" placeholder="Session name" aria-label="Meal/session name"></td>'+
   '<td><input name="eventSessionPax" type="number" min="0" max="100000" step="1" value="'+esc(x.pax??0)+'" aria-label="Guest quantity"><details><summary>PAX split</summary><label>Children included<input name="eventChildren" type="number" min="0" max="100000" value="'+esc(x.children??"")+'"></label><label>Drinks PAX<input name="eventDrinksPax" type="number" min="0" max="100000" value="'+esc(x.drinksPax??"")+'"></label></details></td>'+
   '<td><select name="eventSessionStyle" aria-label="Service Type" aria-required="true">'+opt("","Choose service",x.style||"")+catalogue.map(c=>opt(c.id,c.label,x.style||"")).join("")+(x.style&&!catalogue.some(c=>c.id===x.style)?opt(x.style,x.style+" · review",x.style):"")+'</select><div hidden data-thali="'+esc(JSON.stringify(x.thali||{}))+'"></div></td>'+
   '<td><input type="hidden" name="eventSessionCourses" value="'+esc(JSON.stringify(x.courseSelection||[]))+'"><button type="button" data-course-select aria-label="Course Select">✎</button></td>'+
   '<td><input name="eventSessionHall" maxlength="65" value="'+esc(x.hall||"")+'" placeholder="Hall / room" aria-label="Session hall"></td>'+
   '<td><input type="number" name="mealCounters" min="1" max="1000" step="1" aria-label="Number of counters for '+esc(x.name)+'" '+(counterServiceKind(x.style,x.courseSelection)?'required value="'+esc(x.counters??1)+'"':'disabled value=""')+'></td>'+
   '<td><select name="eventSessionPack">'+["No drinks","Full","Table drinks","Reception"].map(v=>opt(v,({"No drinks":"No Drinks","Full":"Standard Soft","Table drinks":"Table Only","Reception":"Alcohol tier review required"})[v],x.pack||"No drinks")).join("")+'</select></td>'+

   '<td><button type="button" data-ops-action="remove-event-session" data-index="'+i+'" aria-label="Remove meal session">×</button></td></tr>');
  const savedVenue=details.venueId??e.venueId??"";
  const options=state.createOptions?.venues||[];
  const extra=!options.some(v=>v.id===savedVenue)&&savedVenue?opt(savedVenue,e.venue+" · current",savedVenue):"";
  const masterDate=details.date??e.date??"";
  return '<section class="ops-work-panel ops-event-master"><details open><summary>Editable Event Information &amp; Meal Guest Counts</summary>'+
   '<p class="ops-work-note" data-event-help>Any changes to date, venue, meal sessions or guest numbers must be synchronised to Weekly Planning. Linked Drinks / CCLG POs will be flagged for review; existing orders are never overwritten.</p>'+
   '<div class="ops-work-fields"><label>Event date<input type="date" name="eventDate" value="'+esc(masterDate)+'" required></label>'+
   '<input type="hidden" name="eventNumber" value="'+esc(details.eventNo??e.no??"")+'">'+
   '<label>Event title<input name="eventTitle" maxlength="100" value="'+esc(details.title??e.title??"")+'"></label>'+
   '<label>Venue'+venuePicker("eventVenueId",savedVenue,true).replace("</select>",extra+"</select>")+'</label>'+
   '<label>Or new venue name<input name="eventVenueName" maxlength="150" value="'+esc(details.venueName||"")+'" placeholder="If not listed, choose no saved venue"></label>'+
   '<label>Default hall / room<input name="eventDefaultHall" maxlength="65" value="'+esc(details.hall??e.hall??"")+'"></label>'+
   '<label>Contact on the day<input name="eventDayName" maxlength="80" value="'+esc(details.dayName??source.dayName??"")+'"></label>'+
   '<label>Contact telephone<input name="eventDayPhone" maxlength="35" value="'+esc(details.dayPhone??source.dayPhone??"")+'"></label></div>'+
   '<div class="ops-event-contact-group"><h4>Venue Contact</h4><div class="ops-work-fields"><label>Contact name<input name="eventVenueContactName" maxlength="80" value="'+esc(details.venueContactName??source.venueContactName??"")+'"></label>'+
   '<label>Phone number<input type="tel" name="eventVenueContactPhone" maxlength="35" value="'+esc(details.venueContactPhone??source.venueContactPhone??"")+'"></label></div></div>'+
   '<div class="ops-event-contact-group"><h4>Client Contact</h4><div class="ops-work-fields"><label>Contact name<input name="eventClientContactName" maxlength="80" value="'+esc(details.clientContactName??source.clientContactName??"")+'"></label>'+
   '<label>Phone number<input type="tel" name="eventClientContactPhone" maxlength="35" value="'+esc(details.clientContactPhone??source.clientContactPhone??"")+'"></label><label>Email<input type="email" name="eventClientContactEmail" maxlength="240" value="'+esc(details.clientContactEmail||"")+'"></label></div></div>'+
   '<datalist id="ops-event-session-master">'+["Breakfast","Lunch","Reception","Dinner","Hi Tea","Late Night Snack","Canapés","Main Course"].map(v=>'<option value="'+esc(v)+'">').join("")+'</datalist>'+
   '<p class="ops-timing-warning" data-session-service-warnings role="status" hidden></p>'+table(["Session","PAX","Service Type","Course Select","Hall","Counters","Drinks Package",""],rows,"ops-event-line-table ops-meal-session-table")+
   '<div class="ops-work-actions">'+buttons([["add-event-session","+ Add meal / session",false]])+'</div>'+
   '<p class="ops-work-note" data-event-help>PAX is editable for each meal separately. Repeated guests across meals must not be added together as one unique guest total.</p>'+
   '</details></section>';
 }
 function readEventMasterForm(form,{keepBlankSessions=false}={}){
  const value=n=>form.elements.namedItem(n)?.value||"";
  const sessions=[...form.querySelectorAll("[data-event-session-row]")].map(tr=>{
   const style=tr.querySelector('[name="eventSessionStyle"]')?.value||"",eligible=counterServiceKind(style,readCourseSelection(tr));
   const field=tr.querySelector('[name="mealCounters"]'),count=Number(field.value);
   if(eligible&&!validCounterQuantity(count)&&!keepBlankSessions)throw Error("Enter a whole counter quantity between 1 and 1000.");
   return {
   name:tr.querySelector('[name="eventSessionName"]').value.trim(),
   pax:Number(tr.querySelector('[name="eventSessionPax"]').value||0),
   ...Object.fromEntries([['children','eventChildren'],['drinksPax','eventDrinksPax']].flatMap(([key,name])=>{const value=tr.querySelector('[name="'+name+'"]')?.value;return value?[[key,Number(value)]]:[]})),
   hall:tr.querySelector('[name="eventSessionHall"]').value.trim(),
   ...(eligible&&validCounterQuantity(count)?{counters:count}:{}),
   ...readSheetThali(tr,keepBlankSessions),pack:tr.querySelector('[name="eventSessionPack"]').value,style,courseSelection:readCourseSelection(tr)
  };});
  if(!keepBlankSessions&&sessions.some(x=>!x.name&&(x.pax>0||x.hall)))throw Error("Enter the meal/session name before saving its guest count or hall.");
  const namedSessions=keepBlankSessions?sessions:sessions.filter(x=>x.name);
  return {date:value("eventDate"),title:value("eventTitle"),eventNo:value("eventNumber"),
   venueId:value("eventVenueId"),venueName:value("eventVenueName"),hall:value("eventDefaultHall"),
   dayName:value("eventDayName"),dayPhone:value("eventDayPhone"),venueContactName:value("eventVenueContactName"),venueContactPhone:value("eventVenueContactPhone"),clientContactName:value("eventClientContactName"),clientContactPhone:value("eventClientContactPhone"),clientContactEmail:value("eventClientContactEmail"),sessions:namedSessions};
 }
 // Existing setup fields remain in the saved row for calculation and historical
 // compatibility. The new instruction text is the presentation override.
 function hallInstructionText(x){
  if(typeof x.setupText==="string")return x.setupText;
  return [x.activity&&"Activity: "+x.activity,x.tables!==undefined&&x.tables!==null&&x.tables!==""?"Tables: "+x.tables:"",x.layout&&"Layout: "+x.layout,x.seating&&"Seating: "+x.seating,x.equipment&&"Equipment: "+x.equipment,x.notes].filter(Boolean).join("\n");
 }
 function hallInstructionRow(x){
  const hidden=(name,value)=>'<input type="hidden" name="'+name+'" value="'+esc(value??"")+'">';
  const label=x.session||"General / activity";
  const legacy=[["hallSession",x.session],["hallName",x.hall],["hallActivity",x.activity],["hallTables",x.tables],["hallLayout",x.layout],["hallSeating",x.seating],["hallEquipment",x.equipment],["hallNotes",x.notes],["hallOriginalStage",x.stage]].map(([k,v])=>hidden(k,v)).join("");
  return '<div class="ops-hall-note-row" data-hall-row="'+esc(x.index)+'" data-hall-fixed="'+(x.fixed?"yes":"no")+'"><div class="ops-hall-note-meal">'+esc(label)+'</div><div class="ops-hall-note-entry">'+legacy+'<textarea name="hallSetupText" aria-label="Hall setup '+esc(label)+'" maxlength="4000" rows="1" data-rich-note="'+esc(JSON.stringify(x.setupRich||null))+'">'+esc(hallInstructionText(x))+'</textarea>'+(x.fixed?'<div data-table-drinks-session="'+esc(x.session)+'">'+(x.tableDrinksMarkup||'')+'</div>':'')+'</div><button type="button" data-ops-action="hall-instruction-remove" aria-label="'+(x.fixed?"Clear":"Remove")+' setup instructions" title="'+(x.fixed?"Clear instructions; retain session":"Remove setup row")+'">×</button></div>';
 }
 function hallInstructionGroup(hall,entries){
  return '<section class="ops-hall-instruction-group" data-hall-location="'+esc(hall)+'"><h5>'+esc(hall)+'<span class="ops-hall-actions"><button type="button" data-ops-action="hall-instruction-add" aria-label="Add setup row" title="Add setup row">+</button><button type="button" data-ops-action="hall-location-remove" aria-label="Remove optional location" title="Remove optional location">×</button></span></h5>'+entries.map(hallInstructionRow).join("")+'</section>';
 }
 function eventSheetLogistics(e,data,source={}){
  const origin=(data.eventInfo?.sessions??(source.sessions?.length?source.sessions:e.sessions||[])).map(s=>({...s,hall:s.hall||(data.eventInfo?.hall??e.hall??"")}));
  const optionList=(values,selected)=>[...new Set([selected,...values].filter(Boolean))].map(x=>opt(x,x,selected)).join("");
  const rowsOr=(key,fallback)=>Array.isArray(data[key])?data[key]:fallback;
  const suggested=suggestEventSheet(data.eventType||e.eventType||"Other",origin,"",e.hall||"");
  const itinerary=requiredTimeline(rowsOr("itinerary",suggested.itinerary),origin,{locked:state.sheet?.sheet?.status==="Final"||state.sheet?.sheet?.plannerApproved||state.sheet?.sheet?.clientApproved,menus:data.menus||[],shared:source.sharedTiming,packages:data.approvedDrinksPackages||[],clearanceRequired:(data.supplierPlan||[]).some(s=>s.collection),barChoices:source.barChoices||data.barChoices||{}});
  const halls=rowsOr("hallSetup",[]);
  const suppliers=rowsOr("supplierPlan",[]);
  const types=["Drinks","CCLG","Linen","Furniture","Ice","Staffing","Food","Production","Transport","DJ","Decor","Musician","Magician","Entertainment","Photographer","Videographer","Florist","Lighting / AV","Cake","Other"];
  const statuses=["Not booked","To confirm","Enquiry sent","Booked","Confirmed","Delivered","Completed","Cancelled"];
  // Keep a link for each session, with one editor per shared bar interval.
  const barLeaders=new Map();
  for(const row of itinerary.filter(r=>mandatoryTimelineKind(r)==="bar")){
   const key=JSON.stringify([String(row.hall||"").trim().toLowerCase(),row.start||"",row.end||""]);
   const first=barLeaders.get(key);
   if(first&&first.session!==row.session&&!row.notes&&!row.team){row.hidden=true;row.barLeader=first.timingLink;}
   else if(!first){row.hidden=false;barLeaders.set(key,row);}
  }
  const itineraryRows=itinerary.map((x,i)=>{const fixed=mandatoryTimelineKind(x),needsEnd=["meal","bar","clearance"].includes(fixed),needsStart=!!fixed&&fixed!=="clearance";return '<tr data-itinerary-row="'+i+'" data-timing-link="'+esc(x.timingLink||"")+'" data-timing-hidden="'+(x.hidden===true?"yes":"no")+'" data-required-timing="'+esc(fixed)+'"'+(x.barLeader?' hidden data-bar-leader="'+esc(x.barLeader)+'"':'')+'>'+
   '<td><input name="itinStart" type="time" aria-label="Itinerary start time"'+(needsStart?' aria-required="true"':'')+' value="'+esc(x.start||"")+'"></td><td>'+
   '<div class="ops-itin-end"><input name="itinEnd" type="time" aria-label="Itinerary end time"'+(needsEnd?' aria-required="true"':'')+' value="'+esc(x.end||"")+'"><span data-itin-next'+(inferOvernightFinish(x.start,x.end)?'':' hidden')+'>+1 day</span></div></td>'+
   '<td><input name="itinActivity" list="ops-itinerary-options" maxlength="180" aria-label="Activity" value="'+esc(x.activity||"")+'"'+(fixed||x.timingLink?' readonly':'')+'><input type="hidden" name="itinSession" value="'+esc(x.session||"")+'"></td>'+
   '<td><input name="itinHall" list="ops-event-hall-list" maxlength="100" aria-label="Activity hall" value="'+esc(x.hall||"")+'"'+(x.timingLink?' readonly':'')+'></td>'+
   '<td><input name="itinTeam" list="ops-itinerary-teams" maxlength="80" aria-label="Responsible team" value="'+esc(x.team||"")+'"></td>'+
   '<td><input name="itinNotes" maxlength="500" aria-label="Itinerary instructions" value="'+esc(x.notes==="Suggested · confirm timing and scope"?"":x.notes||"")+'"></td>'+
   '<td>'+(fixed?'<span class="ops-timing-lock" title="Mandatory timeline entry" aria-label="Mandatory timeline entry">◆</span>':'<button type="button" data-ops-action="'+(x.timingLink?'toggle-itinerary':'remove-itinerary')+'" data-index="'+i+'" aria-label="'+(x.timingLink?'Toggle linked activity visibility':'Remove itinerary row')+'">'+(x.timingLink?(x.hidden?'◉':'⊘'):'×')+'</button>')+'</td></tr>';});
  // Both the editable and printed Bar table use the same hall grouping.
  const groups=hallSetupGroups(origin,halls,data.eventInfo?.hall||e.hall||"");

  const hallMarkup='<section class="ops-hall-note-table"><h4>Setup Instructions</h4>'+[...groups].map(([hall,entries])=>hallInstructionGroup(hall,entries.map(x=>({...x,fixed:origin.some(m=>m.name===x.session&&m.hall===x.hall)&&entries.find(r=>r.session===x.session)===x,tableDrinksMarkup:tableDrinksMarkup(data.approvedDrinksPackages,x.session)})))).join("")+'</section>';
  const timing=source.sharedTiming;
  const barControls=(x,meal,primary)=>{
   if(!primary||!meal||Number(meal.pax)<=0)return "";
   const required=barServiceChoice(meal.name,source.barChoices||data.barChoices||{},itinerary,timing);
   return '<label>Staffed bar<select data-shared-timing data-schedule-bar="'+esc(meal.name)+'" data-schedule-bar-required data-previous-bar-choice="'+esc(required)+'">'+opt("no","Not required",required)+opt("yes","Required",required)+'</select></label>';
  };
  const barMarkup='<div class="ops-work-grid ops-bar-service-grid">'+barServiceTable(origin,groups,{editable:true,itinerary,packageCell:(x,meal,primary)=>primary?'<div data-bar-package-control></div><div data-approved-drinks-session="'+esc(meal.name)+'">'+drinksSessionList([meal],data.approvedDrinksPackages,{itemsOnly:true})+'</div>':"",instructionCell:(x,meal,primary)=>barControls(x,meal,primary)+'<textarea name="hallStage" class="ops-bar-note" placeholder="Service instructions" aria-label="Bar setup '+esc(x.session||"General / activity")+'" maxlength="140" rows="2" data-rich-note="'+esc(JSON.stringify(x.stageRich||null))+'">'+esc(x.stage||"")+'</textarea>',editor:'<div data-event-package-picker></div>'})+'</div>'+
   '<p class="ops-work-note">Bar opening, closing and final last orders are edited in the Itinerary.</p>'+ 
   (source.staffLogistics?'<details class="ops-work-note"><summary>Approved drinks staffing &amp; logistics charges</summary>'+source.staffLogistics.lines.map(l=>'<p>'+esc(l.label)+' · '+esc(l.scope)+' · '+l.quantity+' × £'+(l.ratePence/100).toFixed(2)+' = £'+(l.grossPence/100).toFixed(2)+' incl. VAT</p>').join("")+'<small>'+esc(source.staffLogistics.settings.sessionNote)+'</small></details>':"")+((source.iceReview?.halls||[]).length?'<p class="notice warning" role="status"><strong>'+esc(source.iceReview.label)+'</strong> · '+esc(source.iceReview.halls.map(h=>(h.hall||"Unassigned hall")+": "+h.status).join(" | "))+'. Use the existing Ice PO for manual cubed/crushed bag quantities and supplier assignment. Co-Ordinator reviews additional charges under Finance extras; no automatic charge.</p>':'');

  const linkedBookings=(source.bookings||[]).filter(x=>x.status!=="Not required"||x.supplier);
  const bookingList=[...linkedBookings,...((source.drinkSupplier||source.drinkOrder)&&!linkedBookings.some(x=>/^drinks( po)?$/i.test(x.type))?[{type:"Drinks PO",supplier:source.drinkSupplier,status:source.drinkOrder}]:[])];
  const bookingRows=bookingList.map(x=>'<tr class="reference-linked-supplier"><td>'+esc(x.type)+'</td><td>'+esc(x.supplier||"Not assigned")+'</td><td>'+esc(x.status||"Not set")+'</td><td colspan="5">Linked Planning / PO allocation · edit in originating module</td></tr>');
  const directory=Array.isArray(source.supplierDirectory)?source.supplierDirectory:[];
  const supplierRows=suppliers.map((x,i)=>'<tr data-supplier-row="'+i+'">'+
   '<td><select name="supplierKind" aria-label="Supplier category">'+opt("","Choose category",x.kind||"")+optionList(types,x.kind||"")+'</select></td>'+
   '<td><select name="supplierId" aria-label="Choose supplier from master">'+opt("",!x.kind?"Choose category first":"Choose supplier",x.supplierId||"")+opt("__one_time__","+ One-time supplier",!x.supplierId&&x.supplier?"__one_time__":x.supplierId||"")+(x.supplierId&&!directory.some(v=>v.id===x.supplierId&&v.categories?.includes(x.kind))?opt(x.supplierId,(x.supplier||"Saved supplier")+" (existing allocation — review category)",x.supplierId):"")+directory.filter(v=>v.categories?.includes(x.kind)).map(v=>opt(v.id,v.name,x.supplierId||"")).join("")+'</select><input name="supplierName" maxlength="160" placeholder="One-time supplier name" aria-label="One-time supplier name" value="'+esc(x.supplier||"")+'"'+(!x.supplierId&&x.supplier?"":" hidden")+'></td>'+
   '<td><select name="supplierStatus">'+optionList(statuses,x.status||"To confirm")+'</select></td>'+
   '<td><select name="supplierArrival" aria-label="Supplier delivery time">'+halfHourChoices(x.arrival).map(([v,t])=>opt(v,t,x.arrival||"")).join("")+'</select></td>'+
   '<td><select name="supplierCollection" aria-label="Supplier collection time">'+halfHourChoices(x.collection).map(([v,t])=>opt(v,t,x.collection||"")).join("")+'</select></td>'+
   '<td class="ops-event-contact-cell"><input name="supplierContact" maxlength="160" value="'+esc(x.contact||"")+'" placeholder="Contact name" aria-label="Supplier contact"><input name="supplierPhone" maxlength="50" value="'+esc(x.phone||"")+'" placeholder="Telephone" aria-label="Supplier phone"><input name="supplierEmail" maxlength="180" value="'+esc(x.email||"")+'" placeholder="Email" aria-label="Supplier email"></td>'+
   '<td><input name="supplierNotes" maxlength="400" value="'+esc(x.notes||"")+'" aria-label="Supplier notes"></td>'+
   '<td><button type="button" data-ops-action="remove-supplier" data-index="'+i+'" aria-label="Remove supplier entry">×</button></td></tr>');
  const staffing=source.staffing;
  const staffCell=value=>'<td>'+esc(value==null?"":value)+'</td>';
  const staffSummary=staffing?'<div data-event-staffing-summary class="raga-event-staff-summary">'+
   '<div class="raga-staff-names">'+(staffing.planner?'<div><strong>Co-Ordinator</strong><span>'+esc(staffing.planner)+'</span></div>':"")+
   (staffing.managers||[]).map((name,i)=>'<div><strong>Event Manager '+(i+1)+'</strong><span>'+esc(name)+'</span></div>').join("")+'</div>'+
   (staffing.drinksLogistics?'<p class="ops-work-note">Approved drinks staffing · '+staffing.drinksLogistics.sessions.map(s=>esc(s.name)+': '+s.bar+' bar staff, '+s.mix+' mixologists, '+s.wineWaiters+' wine waiters').join(' / ')+'. Review shift assignments in Staffing.</p>':"")+
   table(["Role","Required","Shift staff","Opening","Closing","Break (min)"],(staffing.rows||[]).map(r=>'<tr>'+staffCell(r.role)+staffCell(r.required)+staffCell(r.count)+staffCell(r.suggestedTiming?"":r.start)+staffCell(r.suggestedTiming?"":r.end)+staffCell(r.breakMinutes)+'</tr>'),"raga-event-staff-table")+'</div>':'<div data-event-staffing-summary></div>';
  const hallsKnown=[...new Set([data.eventInfo?.hall??e.hall,...origin.map(s=>s.hall)].filter(Boolean))];
  const notice=source.timingReview;
  const alertRows=(notice?.alerts||[]).map(x=>'<tr><td>'+esc(x.session+" · "+x.kind)+'</td><td>'+esc(x.start+" – "+x.end+(x.endDay===1?" (+1 day)":""))+'</td><td>'+esc(x.sheetRevision)+'</td><td><button type="button" data-ops-action="record-timing-review" data-alert-id="'+esc(x.id)+'">Record review note</button></td></tr>');
  const timingNotices=alertRows.length?'<section data-timing-notices><h4>Timing changes — operational review</h4><p class="ops-work-note">Review affected staffing, orders and dispatch before reissue. Recording a note does not approve, reissue or release a document.</p>'+table(["Changed session","Confirmed time","Revision","Review"],alertRows)+(notice.more?'<p>More outstanding records are available after reviewing the newest entries.</p>':'')+'</section>':"";
  return '<section class="ops-work-panel ops-event-logistics"><details open><summary>Event Overview &amp; Itinerary / Run Sheet</summary>'+
   '<p class="ops-work-note" data-event-help>Event dates, guest counts and meal sessions come from Weekly Planning; changes to the run sheet are stored in this Event Sheet revision.</p>'+
   timingNotices+
   '<p class="ops-work-note"><strong>Contact on the day:</strong> '+esc([source.dayName,source.dayPhone].filter(Boolean).join(" · ")||"Not set")+'</p>'+
   '<datalist id="ops-event-hall-list">'+hallsKnown.map(x=>'<option value="'+esc(x)+'"></option>').join("")+'</datalist>'+
   '<p data-required-timing-warning class="ops-timing-warning" role="status" hidden></p>'+
   '<datalist id="ops-itinerary-teams">'+optionList(["Operations","Kitchen","Floor","Bar","Venue","Supplier","Client","Other",...itinerary.map(r=>r.team)],"")+'</datalist><datalist id="ops-itinerary-options"><option value="Evening arrival"></option></datalist>'+table(["Open / Start","Close / End","Activity","Hall","Ownership","Instructions","Action"],itineraryRows,"ops-event-line-table ops-itinerary-table")+
   '<div class="ops-work-actions">'+buttons([["add-itinerary","+ Add itinerary entry",false],...(eveningArrival(origin,itinerary)?[["add-itinerary-evening","+ Evening arrival",false]]:[])])+'<label class="ops-show-hidden"><input type="checkbox" data-show-hidden-itinerary> Show hidden linked activities</label></div></details></section>'+
   '<section class="ops-work-panel ops-event-logistics"><details open><summary>Hall Setup &amp; Venue Instructions</summary>'+
   '<p class="ops-work-note" data-event-help>Meal headings and hall details come from Planning. Edit drinks packages and bar service instructions in the Bar &amp; Drinks Service table.</p>'+
   '<div class="ops-work-fields"><label class="ops-work-full">Seating and table layout instructions<textarea name="seatingNotes" rows="2" maxlength="1800">'+esc(data.seatingNotes||"")+'</textarea></label></div>'+
   '<datalist id="ops-setup-activities">'+[...new Set(itinerary.map(x=>x.activity).filter(Boolean))].map(x=>'<option value="'+esc(x)+'"></option>').join("")+'</datalist>'+
   hallMarkup+
   '<div class="ops-work-actions">'+'<button type="button" class="secondary" data-ops-action="hall-location-add">+ Add location</button>'+'<button type="button" data-ops-action="print-event-sheet:hall-setup"'+(state.sheet?.sheet?.revision?'':' disabled')+'>Print Hall Setup (A4)</button></div>'+
   '<label class="ops-work-full">Venue setup / access / restrictions<textarea name="venueNotes" maxlength="1800" rows="2">'+esc(data.venueNotes||"")+'</textarea></label>'+
   '</details></section>'+
   '<section class="ops-work-panel ops-event-logistics"><details open><summary>Suppliers, Bookings &amp; Delivery Plan</summary>'+
   '<p class="ops-work-note" data-event-help>Choose the supplier category, then select a supplier. Choose + One-time supplier for event-only details. Registered suppliers populate contact details from the master. Coordination entries do not change linked purchase orders or bookings.</p>'+
   '<datalist id="ops-event-supplier-list">'+(source.suppliers||[]).map(x=>'<option value="'+esc(x)+'"></option>').join("")+'</datalist>'+
   table(["Type","Supplier","Status","Delivery","Collection","Contact","Instructions",""],[...bookingRows,...supplierRows],"ops-event-line-table ops-event-supplier-table")+
   '<div class="ops-work-actions">'+buttons([["add-supplier","+ Add supplier / delivery",false]])+'</div>'+
   '<label class="ops-work-full">Supplier handover notes<textarea name="supplierNotes" maxlength="1800" rows="2">'+esc(data.supplierNotes||"")+'</textarea></label></details></section>'+
   '<section class="ops-work-panel ops-event-logistics"><details open><summary>Packages, Staffing &amp; Department Handover</summary>'+
   '<p class="ops-work-note" data-event-help>Guest counts, drink packages and staffing status are already held in Planning. Editing the notes below does not change the linked Drinks/CCLG POs or staffing calculations.</p>'+
   barMarkup+

   '<div class="ops-work-actions"><button type="button" data-ops-action="print-event-sheet:drinks-package"'+(state.sheet?.sheet?.revision?'':' disabled')+'>Print Drinks Package (A4)</button></div>'+
   staffSummary+
   '<div class="ops-work-fields"><label class="ops-work-full">Packages / service notes<textarea name="packageNotes" rows="1" maxlength="1800">'+esc(data.packageNotes||"")+'</textarea></label></div>'+
   '<p class="ops-work-note" data-event-help>Preliminary Operations may see only Event Overview and Run Sheet; full staffing and supplier handover requires final Client + Co-Ordinator approval.</p></details></section>';
 }
 function readEventSheetLogistics(form,omitHallRow=null){
  const value=(row,name)=>row.querySelector('[name="'+name+'"]')?.value||"";
  const field=name=>form.elements.namedItem(name)?.value||"";
  const itinerary=[...form.querySelectorAll("[data-itinerary-row]")].map(tr=>({
   start:value(tr,"itinStart"),end:value(tr,"itinEnd"),...(inferOvernightFinish(value(tr,"itinStart"),value(tr,"itinEnd"))?{endDay:1}:{}),activity:value(tr,"itinActivity"),session:value(tr,"itinSession"),
   hall:value(tr,"itinHall"),team:value(tr,"itinTeam"),notes:value(tr,"itinNotes"),...(tr.dataset.timingLink?{timingLink:tr.dataset.timingLink,hidden:tr.dataset.timingHidden==="yes"}:{})
  })).filter(x=>x.activity||x.start||x.end||x.notes);
  const hallSetup=[...form.querySelectorAll("[data-hall-row]")].filter(tr=>tr!==omitHallRow).map(tr=>({
   session:value(tr,"hallSession"),activity:value(tr,"hallActivity"),hall:value(tr,"hallName"),tables:value(tr,"hallTables")===""?"":Number(value(tr,"hallTables")),
   layout:value(tr,"hallLayout"),seating:value(tr,"hallSeating"),stage:(()=>{const bar=[...form.querySelectorAll("[data-bar-row]")].find(r=>r.dataset.barRow===tr.dataset.hallRow);return bar?value(bar,"hallStage"):value(tr,"hallOriginalStage");})(),
   equipment:value(tr,"hallEquipment"),notes:value(tr,"hallNotes"),setupText:value(tr,"hallSetupText"),...(tr.querySelector('[name="hallSetupText"]')?.richNote?{setupRich:tr.querySelector('[name="hallSetupText"]').richNote}:{}),...((()=>{const bar=[...form.querySelectorAll("[data-bar-row]")].find(r=>r.dataset.barRow===tr.dataset.hallRow);return bar?.querySelector('[name="hallStage"]')?.richNote||null;})()?{stageRich:[...form.querySelectorAll("[data-bar-row]")].find(r=>r.dataset.barRow===tr.dataset.hallRow).querySelector('[name="hallStage"]').richNote}:{})
  })).filter(x=>x.session||x.activity||x.hall||x.notes||x.equipment||x.stage||x.seating||x.layout||x.tables!=="");
  const supplierPlan=[...form.querySelectorAll("[data-supplier-row]")].map(tr=>({
   kind:value(tr,"supplierKind"),supplier:value(tr,"supplierName"),supplierId:value(tr,"supplierId")==="__one_time__"?"":value(tr,"supplierId"),status:value(tr,"supplierStatus"),
   arrival:value(tr,"supplierArrival"),collection:value(tr,"supplierCollection"),
   contact:value(tr,"supplierContact"),phone:value(tr,"supplierPhone"),email:value(tr,"supplierEmail"),notes:value(tr,"supplierNotes")
  })).filter(x=>x.supplier||x.notes);
  return {itinerary,hallSetup,supplierPlan,floorPlanRef:field("floorPlanRef"),seatingPlanRef:field("seatingPlanRef"),
   seatingNotes:field("seatingNotes"),venueNotes:field("venueNotes"),supplierNotes:field("supplierNotes"),
   packageNotes:field("packageNotes"),staffingBriefing:state.sheet?.sheet?.data?.staffingBriefing||"",staffingNotes:state.sheet?.sheet?.data?.staffingNotes||""};
 }


 function reusePastEventSheet(){
  const sources=state.copySources||[],selected=state.copySource;
  const choices=sources.map(x=>opt(x.eventId,
   (x.venueProfile?[x.sameVenue?"Recommended venue":"Other venue",x.venue||"Venue not recorded",x.eventType||"Other",(x.mealNames||[]).join(" / "),x.recordCount+" past event(s)",x.matchReasons?.join(", ")]:[x.date,x.title||x.eventNo,x.venue,x.eventType||"Other",x.matchReasons?.join(", ")]).filter(Boolean).join(" · "),state.copySource?.source?.eventId||"")).join("");
  const details=selected?.data||{};
  const counts=[
   ["itinerary",(details.itinerary||[]).length],["hallSetup",(details.hallSetup||[]).length],
   ["menus",(details.menus||[]).length],["supplierPlan",(details.supplierPlan||[]).length]
  ];
  const preview=selected?'<div class="ops-work-subpanel"><strong>Preview: '+
   esc([selected.source?.date,selected.source?.eventNo,selected.source?.title].filter(Boolean).join(" · "))+'</strong>'+
   '<p class="ops-work-note">Only reusable structures are available. Guest counts, client names, venue assignments, booking confirmations, supplier contacts, approvals, tasting details, exact times and purchasing quantities cannot be copied.</p>'+
   '<p>'+counts.map(([key,n])=>esc(key+": "+n)).join(" · ")+'</p>'+
   '<div class="ops-event-reuse-checks">'+(selected.sections||REUSABLE_SHEET_SECTIONS).map(x=>
    '<label><input type="checkbox" data-ops-reuse-section="'+esc(x.key)+'" '+(["itinerary","hallSetup"].includes(x.key)?"checked":"")+'>'+esc(x.label)+'</label>').join("")+'</div>'+
   '<div class="ops-work-actions">'+buttons([["apply-past-sheet","Use selected sections as draft",false]])+'</div></div>':"";
  return '<section class="ops-work-panel ops-event-reuse" data-event-reuse-top>'+
   '<div class="ops-reuse-head"><strong>Reuse / Duplicate a Past Event Sheet · Venue templates</strong><details class="ops-heading-help ops-reuse-help"><summary aria-label="Venue template guidance" title="Venue template guidance">?</summary><div class="ops-heading-help-body">Venue profiles are generated from previous events across Co-Ordinators. Review the suggested setup, itinerary and menu structure before copying. Private client details and confirmed quantities are not copied.</div></details>'+
   '<div class="ops-work-actions">'+buttons([["find-past-sheets","Find past sheets",false],["preview-past-sheet","Preview selected",false]])+'</div></div>'+
   '<div class="ops-reuse-inline"><label>Search previous sheets<input type="search" data-ops-copy-search placeholder="Date, venue, event number, event type" value="'+esc(state.copySearch||"")+'"></label>'+
   '<label>Suggested venue profile<select data-ops-copy-select aria-label="Choose past Event Sheet">'+opt("","Select a past event…","")+choices+'</select></label></div>'+
   preview+'</section>';
 }
 function stashEventForm(){
  const form=host()?.querySelector('[data-ops-form="event"]');
  if(!form)return;
  if(!state.sheet)state.sheet={sheet:null,source:{}};
  if(!state.sheet.sheet)state.sheet.sheet={revision:0,status:"Draft",data:{}};
  state.sheet.sheet.data={...state.sheet.sheet.data,...readEventForm(form)};
 }
 function amendmentTimingPreviewMarkup(draft){
  const preview=draft.timingPreview;if(!preview)return "";
  const interval=x=>[x.start||"—",x.end||"—"].join(" – ")+(x.endDay===1?" (+1 day)":"");
  const rows=preview.changes.map(c=>'<tr><td>'+esc(c.session+" · "+c.kind)+'</td><td>'+esc(interval(c.before))+'</td><td>'+esc(interval(c.after))+'</td><td>Awaiting operational synchronisation</td></tr>');
  const problems=preview.blockers.map(b=>'<p class="ops-work-note">'+esc((b.row?"Row "+b.row+": ":"")+b.reason.replaceAll("_"," ").toLowerCase())+'</p>').join("");
  return '<div><h4>Saved proposal · Timing reconciliation</h4><p class="ops-work-note">Preview only. Planning, existing staff shifts and issued orders are not changed.</p>'+(rows.length?table(["Session","Approved","Proposed","Status"],rows):'<p>No mapped timing changes.</p>')+problems+'</div>';
 }
 function amendmentApprovalMarkup(draft){
  const a=draft.approvals||{};
  return '<p class="ops-work-note">Co-Ordinator: '+(a.planner?"Recorded":"Pending")+' · Client acceptance: '+(a.client?"Recorded":"Pending")+(a.bothRecorded?' · Both recorded; release validation pending.':'')+'</p><div class="ops-work-actions">'+
   '<button type="button" data-ops-action="approve-amendment-planner"'+(!draft.revision||a.planner?' disabled':'')+'>Co-Ordinator: approve saved proposal</button>'+
   '<button type="button" data-ops-action="approve-amendment-client"'+(!draft.revision||a.client?' disabled':'')+'>Record verified client acceptance</button>'+(a.bothRecorded?'<button type="button" data-ops-action="retry-amendment-release">Retry release validation</button>':'')+'</div>';
 }
 function readAmendmentEditor(panel){
  return {reason:panel.querySelector("[data-amend-reason]").value.trim(),runSheet:panel.querySelector("[data-amend-notes]").value,itinerary:[...panel.querySelectorAll("[data-amendment-row]")].map(row=>({...Object.fromEntries([...row.querySelectorAll("[data-amend-field]")].map(n=>[n.dataset.amendField,n.value])),...(row.querySelector("[data-amend-next]").checked?{endDay:1}:{})}))};
 }
 function amendmentMatches(draft,edited){
  const fields=["start","end","activity","session","hall","team","notes","endDay"];
  return draft.reason===edited.reason&&draft.runSheet===edited.runSheet&&draft.itinerary.length===edited.itinerary.length&&draft.itinerary.every((r,i)=>fields.every(k=>(r[k]??"")===(edited.itinerary[i][k]??"")));
 }
 function eventQueueView(){
  const start=state.queuePeriod==="month"?state.queueDate.slice(0,7)+"-01":monday(state.queueDate),end=new Date(start+"T12:00:00Z");
  if(state.queuePeriod==="month")end.setUTCMonth(end.getUTCMonth()+1);else end.setUTCDate(end.getUTCDate()+7);
  const until=end.toISOString().slice(0,10),events=state.queueEvents.filter(e=>e.date>=start&&e.date<until);
  const q=state.queueSearch.toLowerCase(),status=e=>e.sheetStatus==="Not started"?"new":e.sheetStatus==="Final approved"?"final":e.sheetStatus==="Draft"?"draft":"approval";
  const filters=[["all","All events"],["new","Ready to start"],["draft","In planning"],["approval","Awaiting approval"],["final","Final approved"]];
  const hits=q&&new Set(eventSearch(null,events)(q).map(r=>r.key));
  const filtered=events.filter(e=>(state.queueFilter==="all"||status(e)===state.queueFilter)&&(!q||hits.has(e.id)));
  const pages=Math.max(1,Math.ceil(filtered.length/30));state.queuePage=Math.max(0,Math.min(state.queuePage,pages-1));
  const title=e=>[e.reference,e.title||e.eventType||e.venue||"Event"].filter(Boolean).join(" · ");
  const action=(id,label,eventId)=>'<button type="button" data-ops-action="'+esc(id)+'" data-event-id="'+esc(eventId)+'">'+esc(label)+'</button>';
  const alerts=events.flatMap(e=>(e.staffing?.notices||[]).map(n=>({e,n}))).sort((a,b)=>({review:0,pending:1,activity:2}[a.n.kind]??3)-({review:0,pending:1,activity:2}[b.n.kind]??3)||a.e.date.localeCompare(b.e.date));
  return header("Event Sheets","Available and allotted events · select an event to begin or continue planning")+
   '<div class="ops-work-tools"><label>View<select data-event-queue-period>'+opt("week","Weekly",state.queuePeriod)+opt("month","Monthly",state.queuePeriod)+'</select></label><label>Period date<input type="date" data-event-queue-date value="'+esc(state.queueDate)+'"></label><label>Search<input type="search" data-event-queue-search value="'+esc(state.queueSearch)+'" placeholder="Ref, venue, date, bride, groom or Co-Ordinator"></label>'+(state.queueCanCreate?action("queue-create","New Event Sheet",""):"")+(getProfile()?.proposalAccess?'<a class="secondary" target="_blank" rel="noopener" href="/api/sales">Sales &amp; proposals ↗</a>':"")+(!document.getElementById("open-basic-menu")?.hidden?action("basic-menu","Basic Menu",""):"")+'</div>'+
   '<div class="ops-work-actions">'+filters.map(([key,label])=>'<button type="button" data-ops-action="queue-filter:'+key+'" aria-pressed="'+(state.queueFilter===key)+'">'+esc(label)+' ('+events.filter(e=>key==="all"||status(e)===key).length+')</button>').join("")+'</div>'+
   '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,340px),1fr));gap:12px;align-items:start"><section class="ops-work-panel"><h3>Available Event Sheets</h3><p class="ops-work-note">'+filtered.length+' matching events</p>'+
   (filtered.slice(state.queuePage*30,(state.queuePage+1)*30).map(e=>'<article style="display:grid;grid-template-columns:1fr auto;align-items:center;gap:8px;padding:10px 0;border-bottom:1px solid var(--line,#d4d4d4)"><div><small>'+esc(e.date)+'</small><h4 style="margin:4px 0">'+esc(title(e))+'</h4><div>'+esc(e.venue)+'</div><small>Co-Ordinator: '+esc(e.planner||"Unassigned")+'</small><div>'+esc(e.sessions.map(s=>s.name+" · "+s.pax).join(" / "))+'</div><strong>'+esc(e.sheetStatus)+'</strong>'+(e.staffing?' · Staffing: '+esc(e.staffing.status):"")+'</div><div class="ops-work-actions">'+(e.canEdit?action("queue-open",e.revision?"Open Event Sheet":"Start Event Sheet",e.id):'<small>Read-only summary</small>')+'</div></article>').join("")||'<p class="ops-work-note">No allotted or permitted events match this period. Choose a different week or month.</p>')+
   '<div class="ops-work-actions"><button type="button" data-ops-action="queue-page:prev"'+(state.queuePage===0?' disabled':'')+'>Previous</button><small>Page '+(state.queuePage+1)+' of '+pages+'</small><button type="button" data-ops-action="queue-page:next"'+(state.queuePage+1>=pages?' disabled':'')+'>Next</button></div></section>'+
   (events.some(e=>e.staffing)?'<section class="ops-work-panel"><h3>Staffing alerts &amp; activity</h3><p class="ops-work-note" role="status">'+alerts.filter(x=>x.n.kind!=="activity").length+' require attention · '+alerts.filter(x=>x.n.kind==="activity").length+' staffing status updates</p>'+
    (alerts.slice(0,30).map(({e,n})=>'<article style="padding:10px 0;border-bottom:1px solid var(--line,#d4d4d4)"><strong>'+esc(n.label)+(n.count?' ('+n.count+')':'')+'</strong><div>'+esc(title(e))+' · '+esc(e.date)+'</div>'+(n.recordedAt?'<small>Recorded '+esc(new Date(Number(n.recordedAt)*1000).toLocaleString("en-GB",{timeZone:"Europe/London"}))+'</small>':'')+(canEventTask("staffing",e)?'<div>'+action("queue-staffing","Open Staffing Planner",e.id)+'</div>':'')+(n.kind==="review"&&e.canEdit?'<div>'+action("queue-open","Review Event Sheet",e.id)+'</div>':'')+'</article>').join("")||'<p>No staffing alerts or activity for this period.</p>')+(alerts.length>30?'<p>Showing first 30 records; narrow the period to review the remainder.</p>':'')+'</section>':'')+'</div>';
 }
 async function loadEventQueue(){
  const epoch=++eventLoadEpoch,profile=getProfile(),root=host();
  state.queueEvents=[];state.queueCanCreate=false;
  if(root)root.innerHTML='<p class="notice" role="status">Loading available Event Sheets…</p>';
  const data=await call("/api/ops/event-queue");
  if(epoch!==eventLoadEpoch||profile!==getProfile()||state.mode!=="event"||!state.eventQueue||root!==host()||root.hidden)return;
  state.queueEvents=data.events||[];state.queueCanCreate=data.canCreate===true;render();
 }
 function tastingSummaryHtml(r,legacy,esc){
  const when=s=>s?new Date(s+'Z').toLocaleString('en-GB',{day:'numeric',month:'short',year:'numeric',hour:'numeric',minute:'2-digit',hour12:true,timeZone:'UTC'}):'';
  const booked=[when(r.slot),r.cuisine,r.table?'Table '+r.table:''].filter(Boolean).join(' · ');
  const requested=[r.manualTime!==undefined?r.requested.slice(0,10)+' · '+(r.manualTime||'Time to confirm'):when(r.requested),r.requestedCuisine,r.reason].filter(Boolean).join(' · ');
  const prior=[legacy.status,legacy.date,legacy.time,legacy.clientNotes].filter(Boolean);
  const mismatch=legacy.date&&(legacy.date!==(r.slot||r.requested)?.slice(0,10)||legacy.time&&legacy.time!==(r.slot||r.requested)?.slice(11));
  return '<div style="padding:12px 14px;margin:8px 0;border:1px solid #bb963f;border-radius:7px;background:#fffaf0;color:#422e0d"><strong>'+esc(r.status)+'</strong>'+
   (booked?'　'+esc(booked):'')+(requested?'<div>'+esc(r.slot?'Change '+r.decision.toLowerCase():'Requested')+' · '+esc(requested)+'</div>':'')+
   [['selected','Selected dishes'],['changes','Agreed changes'],['pending','Still to decide']].map(([k,label])=>r.decisions?.[k]?'<div style="white-space:pre-wrap;overflow-wrap:anywhere"><b>'+label+'</b>　'+esc(r.decisions[k])+'</div>':'').join('')+
   (r.canUpdate?'<button type="button" data-tasting-result>'+ (r.doneAt?'Edit selections':'Record outcome')+'</button>':'')+'</div>'+
   (legacy.date||legacy.clientNotes||legacy.status&&legacy.status!=='Not booked'?'<details><summary>Manual history'+(mismatch?' · Check unmatched date':'')+'</summary>'+esc(prior.join(' · '))+'</details>':'');
 }
 async function syncTastingPanel(root){
  const box=root?.querySelector('[data-live-tasting]'),id=state.eventId,profile=getProfile();
  if(!id||!box||root.hidden)return;
  const key='e:'+id,seq=box.sequence=(box.sequence||0)+1;
  const active=()=>box.isConnected&&seq===box.sequence&&state.eventId===id&&profile===getProfile();
  let r;
  try{r=await call('/api/tastings','POST',{op:'eventSummary',key});}
  catch{r={status:'Sync unavailable'};}
  if(!active())return;
  box.dataset.status=r.status;
  box.innerHTML=tastingSummaryHtml(r,state.sheet?.sheet?.data?.tasting||{},esc);
  const tab=root.querySelector('[data-ops-pro-tab="tasting"]'),badge=tab?.querySelector('[data-document-progress]');
  if(badge){badge.textContent=r.status;tab.title='Tasting · '+r.status;tab.setAttribute('aria-label',tab.title);}
  const button=box.querySelector('[data-tasting-result]');
  if(!button)return;
  button.onclick=()=>{
   const modal=document.createElement('dialog');
   modal.style.cssText='width:min(460px,90vw);border:1px solid #bd963d;border-radius:12px;padding:24px';
   modal.innerHTML='<h3>Tasting outcome &amp; menu selections</h3>'+[['selected','Selected dishes'],['changes','Agreed changes'],['pending','Still to decide']].map(([k,label])=>'<label>'+label+'<textarea style="width:100%" name="'+k+'" maxlength="'+(k==='selected'?2000:1500)+'" rows="3">'+esc(r.decisions[k]||'')+'</textarea></label>').join('')+'<p role="alert"></p><button type="button">Save selections</button> '+(r.doneAt?'':'<button type="button" data-done>Mark done</button> ')+'<button type="button" data-close>Close</button>';
   document.body.append(modal);modal.onclose=()=>modal.remove();modal.showModal();
   modal.onclick=async e=>{
    const b=e.target.closest('button');if(!b)return;
    if(b.hasAttribute('data-close'))return modal.close();
    b.disabled=true;
    try{
     await call('/api/tastings','POST',{op:'outcome',key,rev:r.rev,id:r.id,done:b.hasAttribute('data-done'),...Object.fromEntries([...modal.querySelectorAll('textarea')].map(el=>[el.name,el.value]))});
     modal.close();await syncTastingPanel(root);
    }catch(err){modal.querySelector('p').textContent=err.message;b.disabled=false;}
   };
  };
 }
 function eventSheet(){
  if(state.eventQueue)return eventQueueView();
  if(state.creatingEvent||!event())return newEventSheet();
  const e=event(),sheet=state.sheet?.sheet||{revision:0,data:{},status:"Draft",plannerApproved:false,clientApproved:false};
  if(!e)return header("Event Sheet","Co-Ordinator master event information")+tools()+'<section class="ops-work-panel"><p>No planning event is available to select. First create or assign the event in Weekly Planning, then return to Event Sheet.</p></section>';
  const finalSaveAttributes=sheet.status==="Final"?' disabled title="Reopen through the approved revision workflow."':"";
  const d=sheet.data||{},eventType=d.eventType??e.eventType??"",savedMenus=Array.isArray(d.menus)?d.menus:[],menus=savedMenus.length?savedMenus:
   (e.sessions||[]).map(s=>({session:s.name,course:"Single Menu",servingType:s.style||"",time:"",dishes:[]}));
  const tasting=d.tasting||{},client=d.clientMenu||{};
  const sessions=[...new Set([...(e.sessions||[]).map(x=>x.name),...menus.map(x=>x.session).filter(Boolean)])];
  const courses=["Single Menu","Canapés","Starter","Main Course","Dessert","Live Station","Hi Tea","Late Night Snack","Drinks","Other"];
  const styles=["Buffet","Table service","Plated","Passed Canapés","Live Station","Thali","Bowl Food","Multi Stations","Others"];
  const selectOptions=(values,selected)=>[...new Set([selected,...values].filter(Boolean))].map(x=>opt(x,x,selected)).join("");
  const linked=state.linkedMenu,linkedMenus=linked?.linked&&Array.isArray(linked.menus)?linked.menus:[];
  const mealOrder=[...new Set([...sessions,...menus.map(m=>m.session||"")])];
  const selectedMeal=mealOrder.includes(state.menuMealTab?.meal)&&state.menuMealTab?.eventId===e.id?state.menuMealTab.meal:mealOrder[0];
  const menuRows=menus.map((m,i)=>{
   const ready=!!m.session&&!!m.servingType&&/^([01]\d|2[0-3]):[0-5]\d$/.test(m.time||"");
   const picked=Array.isArray(m.dishes)?m.dishes.join("\n"):m.dishes||"";
   return '<details open class="ops-menu-course-card" data-menu-row="'+i+'"><summary><span data-menu-course-title>'+esc(m.course||"New course")+'</span><small data-menu-course-count>'+esc(picked.split(/\r?\n/).filter(Boolean).length)+' dishes</small></summary>'+
    '<div class="ops-menu-course-meta"><label>Meal session *<select name="session" aria-required="true" aria-label="Meal session">'+opt("","Choose meal",m.session||"")+selectOptions(sessions,m.session)+'</select></label>'+
    '<label>Course<select name="course" aria-label="Course">'+selectOptions(courses,m.course||"Single Menu")+'</select></label>'+
    '<label>Meal / course time *<input name="time" type="time" aria-required="true" aria-label="Meal / course time" value="'+esc(m.time||"")+'"></label>'+
    '<label>Serving type *<select name="servingType" aria-required="true" aria-label="Serving style">'+opt("","Choose serving type",m.servingType||"")+selectOptions(styles,m.servingType)+'</select></label></div>'+
    '<p data-menu-required-note role="status" class="ops-work-note">'+(ready?"":"Complete meal session, time and serving type to select dishes.")+'</p>'+
    '<fieldset class="ops-menu-course-items" data-menu-items'+(ready?"":" disabled")+'><legend>Selected dishes</legend><button type="button" data-ops-action="lux-menu">Open Menu Builder</button><textarea name="dishes" rows="3" aria-label="Selected dishes">'+esc(picked)+'</textarea>'+
    '<div class="ops-menu-add-dish"><input type="search" data-ops-dish-filter placeholder="Dish name, ID or category…" aria-label="Search Menu Studio master dishes"><select data-ops-dish-select aria-label="Choose master dish">'+menuDishOptions(state.dishCatalog).html+'</select><button type="button" data-ops-action="add-dish" data-index="'+i+'">Add dish</button><small data-ops-dish-count>'+esc(state.dishCatalog.length?"Showing up to 80 of "+state.dishCatalog.length+" dishes. Type to filter.":"No active master dishes — ask Admin to import the master.")+'</small></div></fieldset>'+
    '<div class="ops-work-actions"><button type="button" data-ops-action="remove-menu" data-index="'+i+'">Remove course</button></div></details>';
  });
  const menuMealMarkup='<div class="ops-event-menu-table ops-menu-meal-layout" data-menu-source-layout><nav class="ops-menu-meal-tabs" aria-label="Meal sessions">'+mealOrder.map(name=>'<button type="button" data-ops-action="menu-meal-tab" data-menu-meal="'+esc(name)+'" aria-pressed="'+String(name===selectedMeal)+'">'+esc(name||"Choose meal")+'</button>').join("")+'</nav>'+mealOrder.map(name=>'<section data-menu-meal-panel="'+esc(name)+'"'+(name===selectedMeal?"":" hidden")+'><h4>'+esc(name||"Unassigned meal")+'</h4>'+menus.map((m,i)=>(m.session||"")===name?menuRows[i]:"").join("")+'<button type="button" data-ops-action="add-menu" data-menu-meal="'+esc(name)+'">+ Add course</button></section>').join("")+'</div>';
  let out='<header class="ops-work-header ops-event-top-header"><div class="ops-event-top-title"><h2>Event Sheet</h2><small>Event ref '+esc(state.sheet?.event?.bookingCode||e.no||'Pending')+'</small>'+(sheet.revision>0?'<small class="ops-version-id">R'+esc(sheet.revision)+' · '+esc(sheet.status)+(Number(sheet.updatedAt)>0?' · '+esc(new Date(Number(sheet.updatedAt)*1000).toLocaleString("en-GB",{timeZone:"Europe/London"})):"")+'</small>':"")+'<details class="ops-heading-help"><summary aria-label="Event Sheet guidance" title="Event Sheet guidance">?</summary><div class="ops-heading-help-body">Planning-linked menus · Client selection review · Food tasting · Print handoff</div></details></div><div class="ops-work-actions" data-event-top-actions>'+(state.sheet?.source&&sheet.revision?'<button type="button" data-ops-action="sheet-history">Version history</button>':'')+'<button type="button" data-ops-action="queue-back">← All Event Sheets</button>'+buttons([["new-event","New Event Sheet",false],["refresh","Refresh",false]])+'</div></header><div class="ops-work-live" data-ops-status aria-live="polite"></div>'+tools()+eventBanner()+
   (state.sheet?.source&&sheet.status!=="Final"?reusePastEventSheet():"")+
   '<section class="ops-work-panel" data-event-print-options><h3>Event Sheet · Print / Save PDF</h3><div class="ops-work-actions">'+
   [["planner","Co-Ordinator"],["client","Client"],["venue","Venue"],["operations","Operations"],["staffing","Staffing"]].map(([kind,label])=>'<button type="button" data-ops-action="print-event-sheet:'+kind+'"'+(sheet.revision>0&&(kind!=="staffing"||sheet.status==="Final"&&sheet.plannerApproved&&sheet.clientApproved)?'':' disabled')+'>'+label+' PDF</button>').join("")+
   '</div><p class="ops-work-note">'+(sheet.revision>0?'Prints the saved revision. Save changes first. Operations preview is limited to overview and run sheet until final approval. Staffing handover requires both approvals.':'Save the Event Sheet to enable its PDF versions.')+'</p></section>';
  if(sheet.revision>0)out+='<section class="ops-work-panel" data-current-allergen-controls></section>'+(state.sheet?.source?'<section class="ops-work-panel" data-menu-change-notification hidden></section>':"");
  const history=state.sheet?.source?.releaseHistory;
  if(history?.releases?.length){
   const releaseRows=history.releases.map(r=>'<tr><td>'+esc(r.revision)+'</td><td>'+esc(r.provenance==="legacy-capture"?"Legacy capture":"At final approval")+'</td><td>'+esc(r.capturedAt?new Date(r.capturedAt*1000).toLocaleString("en-GB",{timeZone:"Europe/London"}):"")+'</td><td><button type="button" data-ops-action="preview-archived-release" data-release-revision="'+esc(r.revision)+'">View saved revision</button> <button type="button" data-ops-action="compare-archived-release" data-release-revision="'+esc(r.revision)+'">Compare to current</button></td></tr>');
   out+='<section class="ops-work-panel"><details><summary>Approved revision history</summary><p class="ops-work-note">Historical copies only — not a new issue or permission to use for service. Legacy capture contains Planning details as captured at migration, not proof of their original state.</p>'+table(["Revision","Capture type","Captured (UK)","Preview"],releaseRows)+(history.more?'<p>Showing latest 100 revisions.</p>':'')+'</details></section>';
  }
  const amend=state.sheet?.source?.amendment;
  if(amend){
   const amendRows=(amend.itinerary||[]).map(x=>'<tr data-amendment-row><td><input data-amend-field="start" type="time" aria-label="Proposed start" value="'+esc(x.start||"")+'"></td><td><input data-amend-field="end" type="time" aria-label="Proposed finish" value="'+esc(x.end||"")+'"><label><input type="checkbox" data-amend-next'+(x.endDay===1?' checked':'')+'> +1 day</label></td><td><input data-amend-field="activity" maxlength="180" aria-label="Activity" value="'+esc(x.activity||"")+'"></td><td>'+esc(x.session||"")+' / '+esc(x.hall||"")+'<input type="hidden" data-amend-field="session" value="'+esc(x.session||"")+'"><input type="hidden" data-amend-field="hall" value="'+esc(x.hall||"")+'"><input type="hidden" data-amend-field="team" value="'+esc(x.team||"")+'"></td><td><input data-amend-field="notes" maxlength="500" aria-label="Activity instructions" value="'+esc(x.notes||"")+'"></td></tr>');
   out+='<section class="ops-work-panel" data-event-amendment><details><summary>Amendment draft — approved revision '+esc(amend.baseRevision)+'</summary><p class="ops-work-note">Current approved service revision remains active. This separate proposal supports existing itinerary rows and run-sheet notes. Record Co-Ordinator approval and verified external client acceptance for the saved proposal. Run-sheet notes and eligible same-day Breakfast/Lunch timings may release automatically after both approvals and dependency checks. Other timing changes remain held. Issued documents are not automatically reissued.</p>'+(amend.stale?'<p>Approved base has changed. This proposal is locked pending reconciliation.</p>':'<label>Reason for proposed change<input data-amend-reason maxlength="500" value="'+esc(amend.reason||"")+'"></label>'+table(["Start","Finish","Activity","Meal / hall","Instructions"],amendRows)+'<label>Proposed run-sheet notes<textarea data-amend-notes maxlength="1800" rows="3">'+esc(amend.runSheet||"")+'</textarea></label><button type="button" data-ops-action="save-event-amendment">Save amendment draft</button><p data-amend-status role="status">'+(amend.revision?'Draft revision '+esc(amend.revision):'Not saved')+'</p><div data-amend-timing-preview>'+amendmentTimingPreviewMarkup(amend)+'</div><div data-amend-approval>'+amendmentApprovalMarkup(amend)+'</div>')+'</details></section>';
  }
  // Venue reuse is rendered beside the Event Sheet heading above.
  const portalSettings=state.sheet?.source?.clientPortalSettings||{revision:0,permissions:{}};
  const portalBranding=portalSettings.branding||{welcome:"",coverRef:"",showCompanyLogo:true};
  const portalModes=[["contact","Client Contact Details","edit"],["guests","Guest Numbers","review"],["itinerary","Event Itinerary","review"],["food","Food Menu","edit"],["drinks","Drinks Packages","edit"],["hallSetup","Hall Setup","review"],["floorPlan","Floor Plan","review"],["dietary","Table-wise Dietary Requirements","edit"],["personalisation","Menu Card Personalisation","edit"],["extras","Additional Charges","review"]];
  if(window.location.origin===PRODUCTION_ORIGIN||(validStagingOrigin(STAGING_ORIGIN)&&window.location.origin===STAGING_ORIGIN))out+='<section class="ops-work-panel"><h3>Client Portal</h3><div class="ops-work-actions">'+buttons([["client-review-preview","Preview portal",false],["client-review-drinks","Share portal",false],["client-review-receipts","Review responses",false]])+'</div><details class="ops-event-more-actions"><summary>Portal branding</summary><div class="ops-work-fields"><label class="ops-work-full">Welcome message<input data-portal-welcome maxlength="300" value="'+esc(portalBranding.welcome||"")+'" placeholder="Welcome to your event portal"></label><label><input type="checkbox" data-portal-company-logo'+(portalBranding.showCompanyLogo!==false?' checked':'')+'> Show company logo</label><label>Cover photograph<input type="file" data-portal-cover accept="image/png,image/jpeg,image/webp"'+(state.sheet?.source?.portalCoverAvailable?'':' disabled')+'></label><label><input type="checkbox" data-portal-remove-cover> Remove saved cover</label><span data-portal-cover-status>'+ (portalBranding.coverRef?'Cover saved':state.sheet?.source?.portalCoverAvailable?'No cover selected':'Cover storage unavailable')+'</span></div><div class="ops-work-actions"><button type="button" data-ops-action="client-review-save-branding"'+(state.sheet?.source?.canEditPortalSettings?'':' disabled')+'>Save branding</button></div></details><details class="ops-event-more-actions"><summary>Client permissions</summary><div class="ops-work-fields raga-portal-permissions">'+portalModes.map(([key,label,mode])=>'<label>'+esc(label)+'<select data-portal-permission="'+key+'">'+["hidden","view","review",...(mode==="edit"?["edit"]:[])].map(m=>opt(m,m==="edit"?"Edit preference (planner review)":m==="review"?"Request review":m==="view"?"View only":"Hidden",portalSettings.permissions[key]||mode)).join("")+'</select></label>').join("")+'</div><div class="ops-work-actions"><button type="button" data-ops-action="client-review-save-permissions"'+(state.sheet?.source?.canEditPortalSettings?'':' disabled')+'>Save permissions</button></div><small>Permissions saved for this event. Existing links retain their permissions; revoke them to withdraw prior access.</small></details><details class="ops-event-more-actions"><summary>More options</summary><div class="ops-work-actions">'+buttons([["client-review-create","Review link only",false],["client-review-select","Menu selection only",false],["client-review-revoke","Revoke links",false]])+'</div></details><div data-ops-client-review-result role="status" aria-live="polite"></div></section>';

  out+='<section class="ops-work-panel" data-event-main-form><h3>Event Details</h3><p class="ops-work-note">Select the event type to load relevant draft itinerary and hall arrangements. Suggested activities are not confirmed bookings or timings.</p><form data-ops-form="event">'+
   '<div class="ops-work-fields"><label>Event type<select name="eventType" required aria-label="Choose event type">'+opt("","Choose event type",eventType)+EVENT_TYPES.map(t=>opt(t,t,eventType)).join("")+'</select></label>'+
   '<div class="ops-event-template-controls"'+(d.eventType?' hidden':'')+'><strong data-ops-event-type-desc>'+esc(eventType?eventTypeDescription(eventType):"Select an event type to receive suggested activities")+'</strong>'+
   '<button type="button" data-ops-action="apply-event-template" class="secondary">Apply suggested itinerary &amp; hall setup</button>'+
   '<small>Only itinerary and hall setup rows are replaced. Saved POs, suppliers and staffing are unaffected.</small></div></div>'+
   '<div class="ops-work-fields" data-ops-couple-fields'+(["Wedding","Sangeet","Engagement"].includes(eventType)?"":' hidden')+'><label>Bride name<input name="brideName" maxlength="90" value="'+esc(d.brideName??e.brideName??"")+'"></label>'+
   '<label>Groom name<input name="groomName" maxlength="90" value="'+esc(d.groomName??e.groomName??"")+'"></label></div>'+
   '<div class="ops-work-fields"><label class="ops-work-full">Menu Card Note<textarea name="welcomeNote" rows="2" maxlength="1800">'+esc(d.welcomeNote||"")+'</textarea></label>'+
   '<input type="hidden" name="logoUrl" value="'+esc(d.logoUrl||"")+'">'+
   '<label>General run sheet / timing notes<textarea name="runSheet" rows="2">'+esc(d.runSheet||"")+'</textarea></label></div>'+
   '<input type="hidden" name="printWording" value="'+esc(d.printWording||"")+'">'+
   eventMasterEditor(e,d)+
   eventSheetLogistics(e,d,state.sheet?.source||{})+
   '<section class="ops-work-panel" data-event-floor-only hidden><h3>Floor Plan — separate document</h3><input type="hidden" name="floorPlanRef" value="'+esc(d.floorPlanRef||"")+'"><input type="hidden" name="seatingPlanRef" value="'+esc(d.seatingPlanRef||"")+'">'+
   (state.sheet?.source&&sheet.status!=="Final"?renderSeatingEditor({...e,...d.eventInfo},d.seating||[],d.floorFixtures||[]):"")+
   (state.sheet?.source&&sheet.status!=="Final"?'<button type="submit" class="primary">Save Floor Plan (Event Sheet revision)</button>':"")+'</section>'+
   '<details class="ops-menu-source" hidden><summary>Initial Event Sheet menu source / repair</summary><h4>Meal / Course Setup</h4><p>Use only to repair the source handoff when Menu Entry cannot open. Meal sessions are taken from Weekly Planning. Choose the course and serving style from the dropdowns. Search the Dish Master or type dish names.</p>'+
   (state.menuLookupStatus?'<p class="ops-work-note">'+esc(state.menuLookupStatus)+'</p>':"")+
   '<datalist id="ops-menu-dishes">'+state.dishCatalog.map(x=>'<option value="'+esc(x.name)+'">'+esc([x.category,x.subcategory].filter(Boolean).join(" · "))+'</option>').join("")+'</datalist>'+
   menuMealMarkup+
   '<div class="ops-work-actions">'+(mealOrder.length?"":buttons([["add-menu","Add course",false]]))+'<button type="submit" class="secondary" data-ops-menu-save="yes"'+finalSaveAttributes+'>Save menu draft</button></div></details><div data-ops-menu-review><div data-ops-designer-review role="status" aria-live="polite"></div><section class="ops-work-subpanel"><h4>Menu &amp; Allergen Summary</h4><div data-ops-inline-menu-summary role="status" aria-live="polite"></div></section></div>'+
   '<section class="ops-work-subpanel"><h4>Client menu selection / confirmation</h4>'+
   '<p class="ops-work-note">A legacy client menu-card link is not automatically authenticated by this app. Only explicitly mapped approved Menu Studio records can be proposed for draft import; their approval does not prove client acceptance.</p>'+
   '<p class="ops-work-source">'+esc(linked?.message||"No confirmed Menu Studio link for this Planning event.")+'</p>'+
   (linkedMenus.length?'<div class="ops-work-actions">'+buttons([["import-linked-menu","Import linked menu as draft ("+linkedMenus.length+" courses)",false]])+'</div>':"")+
   '<div class="ops-work-fields">'+
   '<label>Client menu-card / approval reference<input name="clientMenuReference" maxlength="300" placeholder="Link ID, email reference or dated approval" value="'+esc(client.reference||"")+'"></label>'+
   '<label class="ops-work-full">Client-selected dishes / change requests<textarea name="clientMenuNotes" rows="2">'+esc(client.notes||"")+'</textarea></label></div></section>'+
   '<section class="ops-work-subpanel ops-tasting-compact" data-tasting-panel><h4>Tasting outcome &amp; menu selections</h4><a target="_blank" rel="noopener" href="/api/tastings?key='+encodeURIComponent('e:'+e.id)+'">Open tasting calendar</a> '+
   '<div data-live-tasting aria-live="polite">Checking calendar…</div><div class="ops-tasting-grid">'+
   '<label>Tasting venue / location<input name="tastingVenue" maxlength="180" value="'+esc(tasting.venue||"")+'"></label>'+
   '<label>Follow-up date<input type="date" name="tastingFollowupDate" value="'+esc(tasting.followupDate||"")+'"></label>'+
   '<label>Finalised menu date<input type="date" name="tastingFinalisedDate" value="'+esc(tasting.finalisedDate||"")+'"></label>'+
   '<label class="ops-work-full">Co-Ordinator follow-up / actions<textarea name="tastingFollowupNote" rows="2">'+esc(tasting.followupNote||"")+'</textarea></label></div></section>'+
   '<label class="ops-work-full">Special Chef / dietary instructions<textarea name="specialRequests" rows="2">'+esc(d.specialRequests||"")+'</textarea></label>'+
   '<div class="ops-work-actions"><button type="submit" class="primary" data-ops-sync="yes"'+finalSaveAttributes+'>Sync &amp; Save</button></div>'+(sheet.status==="Final"?'<p class="ops-work-note" role="status">Final Event Sheet — reopen through the approved revision workflow to make changes.</p>':'')+'</form>'+
   '<p class="ops-work-note"><span data-saved-sheet-version>Version R'+esc(sheet.revision)+' · '+esc(sheet.status)+(Number(sheet.updatedAt)>0?' · Last modified: '+esc(new Date(Number(sheet.updatedAt)*1000).toLocaleString('en-GB',{timeZone:'Europe/London'})):'')+
   '</span>. Changing meal details creates a new material revision. Calendar bookings and menu decisions sync separately. Client acceptance must be evidenced separately.</p></section>';
  out+=seatingPrintControls(state.savedSeating||[],sheet.status,state.savedFloorFixtures||[]);
  const canVerifyClient=!!state.sheet?.source&&!!sheet.revision;
  out+='<section class="ops-work-panel"><h3>Event Sheet approval / department handover</h3>'+
   '<p>Co-Ordinator and Client must both approve the same material revision. Finance may review individually accepted extras earlier.</p>'+
   '<div class="ops-work-actions"><span>Co-Ordinator: <strong>'+esc(sheet.plannerApproved?"Approved":"Pending")+'</strong></span>'+
   '<span>Client: <strong>'+esc(sheet.clientApproved?"Verified acceptance":"Pending")+'</strong></span></div>'+
   (sheet.status==="Final"?'<p class="ops-work-note">Final revision locked; controlled amendment needed for future changes.</p>':
   '<form data-ops-form="planner-approve"><button type="submit" class="secondary">Co-Ordinator: Approve Current Revision</button></form>'+
   (canVerifyClient?'<form data-ops-form="client-approve" class="ops-work-fields"><label>Client written acceptance evidence (reference / date)<input required maxlength="500" name="evidence" placeholder="Signed approval or dated email reference"></label><button type="submit">Verify Client Acceptance</button></form>':''))+'</section>';
  if(state.venuePrep?.fullHire){
   const v=state.venuePrep,lines=v.sheet? v.sheet.data?.lines||[]:v.calculated||[],editable=v.canEdit===true;
   out+='<section class="ops-work-panel" data-venue-prep-panel><h3>Venue Mis-en-place Sheet — Full Hire</h3>'+
    '<p>Only venue-provided items. Calculated from shared CCLG requirements; manual adjustments are saved separately.</p>'+
    '<form data-ops-form="venue-prep">'+table(["Equipment","Meal breakdown","Hall","Venue prepare Qty","Instruction","Actions"],lines.map((row,i)=>venuePrepRow(row,i,editable)),"ops-venue-prep-table")+
    '<div class="ops-work-actions">'+(editable?'<button type="button" data-ops-action="venue-prep-add">+ Add item</button><button type="button" data-ops-action="venue-prep-recalculate">Recalculate</button><button type="submit">Save draft</button>':"")+
    (v.sheet&&editable?'<button type="button" data-ops-action="venue-prep-print">Print / PDF draft</button><a href="/api/ops/venue-prep/'+encodeURIComponent(state.eventId)+'?format=docx&amp;revision='+v.sheet.revision+'" download>Word draft</a>':"")+(v.canIssue&&editable?'<button type="button" data-ops-action="venue-prep-email">Preview email</button>':"")+'</div><div data-venue-prep-mail-review aria-live="polite"></div>'+
    '<div class="ops-work-fields"><label>Venue Operations email<input type="email" maxlength="180" name="recipient" value="'+esc(v.sheet?.recipient||"")+'" '+(editable?"":"disabled")+'></label>'+
    '<label>Review status<select name="status" '+(editable?"":"disabled")+'>'+opt("Draft","Draft",v.sheet?.status||"Draft")+opt("Reviewed","Reviewed",v.sheet?.status||"Draft")+'</select></label></div></form>'+
    '<p class="ops-work-note">Word / PDF previews are drafts. Email issue requires the current final client and planner approvals and a reviewed venue revision. Save the reviewed venue sheet after final approval.</p></section>';
  }
  out+=extraChargePanel();
  return out;
 }
 function venuePrepRow(row,i,editable=true){
  const disabled=editable?"":" disabled",meta=JSON.stringify({itemId:row.itemId||"",category:row.category||"",variant:row.variant||"",meals:row.meals||{}});
  return '<tr data-venue-line="'+i+'" data-venue-meta="'+esc(meta)+'">'+
   '<td><input required name="item" aria-label="Equipment" maxlength="180" value="'+esc(row.item||"")+'"'+disabled+'></td>'+
   '<td>'+esc(Object.entries(row.meals||{}).map(([k,n])=>k+": "+n).join(" · ")||"—")+'</td>'+
   '<td><input name="hall" aria-label="Hall" maxlength="100" value="'+esc(row.hall||"")+'"'+disabled+'></td>'+
   '<td><input required name="quantity" aria-label="Venue quantity" type="number" min="0" max="1000000" step="1" value="'+esc(row.quantity??0)+'"'+disabled+'></td>'+
   '<td><input name="note" aria-label="Instruction" maxlength="500" value="'+esc(row.note||"")+'"'+disabled+'></td>'+
   '<td>'+(editable?'<button type="button" data-ops-action="venue-prep-delete" aria-label="Remove item">×</button>':"")+'</td></tr>';
 }
 function readVenuePrepRows(form){
  return [...form.querySelectorAll("[data-venue-line]")].map(tr=>({...JSON.parse(tr.dataset.venueMeta||"{}"),
   item:tr.querySelector('[name="item"]').value,hall:tr.querySelector('[name="hall"]').value,
   quantity:Number(tr.querySelector('[name="quantity"]').value),note:tr.querySelector('[name="note"]').value}));
 }
 const extraCategories=["Guests","Food","Drinks","Package Upgrade","Staff","Butler","Mixologist","CCLG","Linen","Furniture","Ice","Equipment","Parking","Hotel","Other"];
 const extraCategoryLabel=t=>t==="Guests"?"Additional Guests":t;
 function guestExtraControl(x){
  if(!x||x.category!=="Guests")return "";
  if(x.guestApplication)return '<small>Applied · '+esc(x.guestApplication.changes.map(s=>s.session+" "+s.before+" → "+s.after).join(" · "))+'</small>';
  if(x.client_status!=="Accepted"||x.units!==1)return "";
  const sheet=state.sheet?.sheet,sessions=state.sheet?.source?.sessions||[];
  if(!sheet||sheet.status!=="Draft"||sheet.plannerApproved||sheet.clientApproved)return '<small>Reopen or save Event Sheet to apply</small>';
  if(!sessions.length)return '<small>No meal sessions available</small>';
  return '<details class="raga-guest-allocation"><summary>Apply to meals</summary>'+sessions.map(s=>'<label><input type="checkbox" data-guest-meal value="'+esc(s.name)+'"> '+esc(s.name+" · "+s.pax+" → "+(Number(s.pax)+x.quantity))+'</label>').join("")+
   '<button type="button" data-ops-action="apply-guest-extra">Apply guests</button></details>';
 }
 function extraRow(x=null,category="Other"){
  const existing=!!x,editable=!existing||!x.drinks_managed&&x.client_status!=="Accepted"&&x.billing_status==="Unbilled";
  const rowId=existing?x.id:"new-"+crypto.randomUUID();
  const unit=existing?x.units:1;
  const v=x||{category,description:category==="Guests"?"Additional Guests":"",quantity:1,unit_cost_pence:0,unit_sale_pence:0,vat_basis_points:2000,note:"",client_status:"Draft",billing_status:"Unbilled"};
  const label=existing&&!editable?' data-extra-locked="yes"':'';
  const fields=editable?[
   '<select aria-label="Category" name="category">'+extraCategories.filter(t=>!x?.iceChargeManaged||t==="Ice").map(t=>opt(t,extraCategoryLabel(t),v.category)).join("")+'</select>',
   '<input aria-label="Addition or upgrade" name="description" required maxlength="180" value="'+esc(v.description)+'">',
   '<input aria-label="Quantity" name="quantity" required type="number" min="1" max="10000" step="1" value="'+v.quantity+'">',
   '<input aria-label="Unit cost excluding VAT" name="cost" required type="number" min="0" step=".01" value="'+(v.unit_cost_pence/100).toFixed(2)+'">',
   '<input aria-label="Unit sale excluding VAT" name="sale" required type="number" min="0" step=".01" value="'+(v.unit_sale_pence/100).toFixed(2)+'">'
  ]:[esc(extraCategoryLabel(v.category)),esc(v.description),String(v.quantity),cash(v.unit_cost_pence),cash(v.unit_sale_pence)];
  return '<tr data-extra-row="'+esc(rowId)+'" data-extra-units="'+unit+'"'+label+'>'+fields.map(t=>'<td>'+t+'</td>').join("")+
   '<td data-extra-total>'+cash(v.quantity*unit*v.unit_sale_pence)+(unit!==1?'<small title="Historical multiplier retained"> · Legacy calculation</small>':"")+'</td>'+
   '<td>'+(editable?'<select aria-label="VAT rate" name="vat">'+[2000,500,0].map(t=>opt(String(t),t/100+"%",String(v.vat_basis_points))).join("")+'</select>':esc(v.vat_basis_points/100+"%"))+'</td>'+
   '<td>'+(editable?'<input aria-label="Notes" name="note" maxlength="1000" value="'+esc(v.note||"")+'">':esc(v.note||""))+'</td>'+
   '<td>'+esc(v.client_status)+'</td><td>'+esc(v.billing_status)+'</td><td>'+(existing?(guestExtraControl(x)+(x.operational_target?'<small>'+esc(x.operational_target+" · "+(x.operational_key||""))+'</small>':"")+(x.drinksApplication?'<small>Linked · '+esc(x.drinksApplication.packageName+" · "+x.drinksApplication.sessions.join(", "))+'</small>':"")):'<button type="button" data-ops-action="remove-extra-row">Remove</button>')+'</td></tr>';
 }
 function extraChargePanel(){
  if(state.extrasRestricted)return '<p role="status">Extra charges are unavailable for this read-only view.</p>';
  const editable=!!state.sheet?.source;
  const header='<header class="ops-event-section-head"><h3>Extra charges / Post-contract extras</h3><div class="ops-section-release-actions">'+(state.extraRelease?.canRelease?'<button type="button" data-ops-action="proposal-beer-kegs">Review proposal beer add-ons</button>':"")+'<span data-extra-release-status>'+esc(state.extraRelease?.status||"Not released")+'</span>'+(state.extraRelease?.canRelease?'<button type="button" data-ops-action="release-extra-charges"'+(state.extraRelease.status==="Released to Finance"?" disabled":"")+'>Complete &amp; Release</button>':"")+'</div></header>';
  if(!editable)return '<section class="ops-work-panel" data-extra-charge-panel>'+header+extrasTable()+'</section>';
  const ice=state.extras.find(x=>x.iceChargeManaged),otherIce=state.extras.some(x=>x.category==="Ice"&&!x.iceChargeManaged&&x.client_status!=="Rejected");
  const icePanel='<details class="ops-work-panel"><summary>Ice · Co-Ordinator charging decision</summary><p>Use Ice PO for bag quantities and routing. Only add a charge where it is outside the agreed package or contract. Quote one fixed charge for unlimited ice including delivery. Bag quantities, ice types, transport and supplier costs remain internal. This finance-only entry creates no extra stock demand.</p>'+(ice?'<p>'+esc(ice.description+" · "+cash(ice.unit_sale_pence)+" ex VAT · "+ice.client_status)+'</p>'+(["Draft","Sent"].includes(ice.client_status)&&ice.billing_status==="Unbilled"?'<form data-ops-form="ice-confirm"><label>Client agreement / authority reference <input name="evidence" required maxlength="500" placeholder="Email, agreed contract or authority reference"></label><button type="submit">Confirm agreed ice charge</button></form>':'<p>Confirmed or historical charge — amendments require Finance review.</p>'):otherIce?'<p>Existing ice extra found. Review it before creating any additional charge.</p>':'<form data-ops-form="ice-charge"><label>Estimated cost ex VAT £ <input name="cost" type="number" min="0" step=".01" required value="0"></label><label>Client charge ex VAT £ <input name="sale" type="number" min=".01" step=".01" required></label><label>VAT <select name="vat">'+[2000,500,0].map(t=>opt(String(t),t/100+"%","2000")).join("")+'</select></label><button type="submit">Save ice charge draft</button></form>')+'</details>';
  return '<section class="ops-work-panel" data-extra-charge-panel>'+header+icePanel+
   '<form data-ops-form="extras-grid">'+table(["Category","Item / upgrade","No. / Qty","Unit cost £","Unit sale £","Total ex VAT","VAT","Notes","Client status","Billing",""],state.extras.map(x=>extraRow(x)),"raga-extras-table")+
   '<div class="ops-work-actions"><button type="button" data-ops-action="add-extra-row">+ Add item</button><button type="button" data-ops-action="add-extra-guests">+ Additional Guests</button><button type="submit" class="primary">Save Extras</button></div><p data-extra-grid-status role="status"></p></form>'+
   '<details class="ops-work-panel"><summary>Add operational extra / item routing</summary>'+
   '<form data-ops-form="extra" class="ops-extra-inline-scroll"><table class="ops-extra-inline-table"><thead><tr><th>Category</th><th>Item filter</th><th>Staff role / item</th><th>Custom category</th><th>Item / upgrade</th><th>Qty</th><th>Units</th><th>Cost £</th><th>Sale £</th><th>VAT</th><th>Notes</th><th></th></tr></thead><tbody><tr>'+
   '<td><select aria-label="Category" name="category">'+["Guests","Food","Drinks","Package Upgrade","Staff","Butler","Mixologist","CCLG","Linen","Furniture","Ice","Equipment","Parking","Hotel","Other"].map(t=>opt(t,t,"Other")).join("")+'</select></td>'+
   '<td><select aria-label="Item filter" name="operationalFilter" data-extra-filter>'+["Finance only","Staffing","Drinks","CCLG","Linen","Furniture","Ice","Warehouse"].map(t=>opt(t,t,"Finance only")).join("")+'</select></td>'+
   '<td><select aria-label="Staff role / item" name="operationalKey" data-extra-item disabled>'+opt("","Select an item","")+'</select></td>'+
   '<td><label data-custom-extra-category hidden><select aria-label="Custom / combined item category" name="customCategory" disabled></select></label></td>'+
   '<td><input aria-label="Item / agreed upgrade" required maxlength="180" name="description" placeholder="Additional waiter, upgraded package, hotel room…"></td>'+
   '<td><input aria-label="Quantity" required name="quantity" type="number" min="1" max="10000" value="1"></td>'+
   '<td><input aria-label="Hours / nights / units" required name="units" type="number" min="1" max="10000" value="1"></td>'+
   '<td><input aria-label="Unit cost (£)" required name="cost" type="number" step=".01" min="0" value="0"></td>'+
   '<td><input aria-label="Unit sale ex VAT (£)" required name="sale" type="number" step=".01" min="0" value="0"></td>'+
   '<td><select aria-label="VAT rate" name="vat">'+opt("2000","20%","2000")+opt("500","5%","2000")+opt("0","0%","2000")+'</select></td>'+
   '<td><input aria-label="Notes" name="note" maxlength="1000"></td><td><button class="primary ops-floor-icon" type="submit" aria-label="Add proposed extra" title="Add proposed extra">+</button></td></tr></tbody></table></form>'+'</details></section>';
 }
 function extrasTable(){
  const r=state.extras.map(x=>'<tr><td>'+esc(extraCategoryLabel(x.category))+'</td><td>'+esc(x.description)+(x.operational_target?' <small>· '+esc(x.operational_target)+(x.operational_key?.startsWith("custom:")?" · custom / combined":"")+'</small>':"")+'</td><td>'+x.quantity+(x.units!==1?' (legacy calculation)':'')+'</td><td>'+cash(x.quantity*x.units*x.unit_cost_pence)+'</td><td>'+cash(x.quantity*x.units*x.unit_sale_pence)+'</td><td>'+esc(x.client_status)+'</td><td>'+esc(x.billing_status)+'</td></tr>');
  return table(["Category","Addition / upgrade","Qty","Cost","Sale ex VAT","Client status","Billing"],r);
 }
 function extraValues(row){
  const f=n=>row.querySelector('[name="'+n+'"]')?.value;
  return {category:f("category"),description:f("description").trim(),quantity:Number(f("quantity")),units:Number(row.dataset.extraUnits),unitCostPence:amount(f("cost")),unitSalePence:amount(f("sale")),vatBasisPoints:Number(f("vat")),note:f("note")||""};
 }
 function extraEdits(form){
  return [...form.querySelectorAll("[data-extra-row]:not([data-extra-locked])")].filter(row=>{
   const old=state.extras.find(x=>x.id===row.dataset.extraRow);if(!old)return true;
   const v=extraValues(row);
   return v.category!==old.category||v.description!==old.description||v.quantity!==old.quantity||v.units!==old.units||v.unitCostPence!==old.unit_cost_pence||v.unitSalePence!==old.unit_sale_pence||v.vatBasisPoints!==old.vat_basis_points||v.note!==(old.note||"");
  });
 }
 function updateExtraRow(row){
  if(!row||row.hasAttribute("data-extra-locked"))return;
  const f=n=>row.querySelector('[name="'+n+'"]');
  if(f("category").value==="Guests"&&!f("description").value.trim())f("description").value="Additional Guests";
  const n=Number(f("quantity").value),p=Number(f("sale").value),u=Number(row.dataset.extraUnits),total=row.querySelector("[data-extra-total]");
  if(total)total.textContent=Number.isSafeInteger(n)&&n>0&&Number.isFinite(p)&&p>=0?cash(Math.round(p*100)*n*u)+(u!==1?" · Legacy calculation":""):"—";
  const panel=row.closest("[data-extra-charge-panel]"),release=panel?.querySelector('[data-ops-action="release-extra-charges"]');
  if(release)release.disabled=true;
  const status=panel?.querySelector("[data-extra-grid-status]");if(status)status.textContent="Unsaved changes";
 }
 function drinksDiscountPanel(){
  const d=state.drinksDiscounts;if(!d?.rows?.length)return "";
  const field=(name,v)=>'<select aria-label="'+esc(name+" type")+'" name="'+name+'Kind">'+[["none","None"],["percent","%"],["fixed","£"]].map(([k,l])=>opt(k,l,v?.kind||"none")).join("")+'</select> <input aria-label="'+esc(name+" amount")+'" name="'+name+'Value" type="number" min="0" step=".01" value="'+((v?.value||0)/100).toFixed(2)+'" style="width:5em">';
  const forms=d.rows.map(r=>'<form class="ops-work-fields" data-ops-form="drinks-discount"><input type="hidden" name="commercialId" value="'+esc(r.id)+'"><strong>'+esc(r.name)+'</strong><label>Package discount '+field("package",r.discount)+'</label>'+(r.wine?'<label>Wine discount '+field("wine",r.wine.discount)+'</label>':'')+'<label>Approval reason<input required name="reason" maxlength="500"></label><button type="submit">Approve discount</button></form>');
  return '<section class="ops-work-panel"><h3>Drinks discounts · Finance / OPM approval</h3><p class="ops-work-note">Approved changes update the commercial charge and preserve acceptance history. A revised provisional quote requires client acceptance.</p>'+forms.join("")+'</section>';
 }
 function drinksReceivablesPanel(){
  const d=state.drinksPayments;if(!d)return "";
  const rows=d.receivables||[],due=rows.filter(x=>x.status==="Confirmed"&&x.syncStatus==="Current"&&x.outstandingPence>0),refunds=d.refunds||[];
  const refundable=(d.payments||[]).filter(p=>rows.some(r=>r.id===p.commercial_id&&r.syncStatus==="Current"&&r.overpaidPence>0)&&p.amount_pence>refunds.filter(r=>r.ledger_id===p.id).reduce((n,r)=>n+r.amount_pence,0));
  let out='<section class="ops-work-panel"><h3>Drinks package payments</h3><p class="ops-work-note">Additional charges including VAT. These receipts are already in the event ledger; do not post them again or add these balances to the ledger balance.</p>'+
   table(["Package","PAX","Net","VAT","Gross","Net received","Refunded","Outstanding","Overpaid","Status"],rows.map(r=>'<tr><td>'+esc(r.packageName)+'</td><td>'+r.pax+'</td><td>'+cash(r.netPence)+'</td><td>'+cash(r.vatPence)+'</td><td>'+cash(r.grossPence)+'</td><td>'+cash(r.paidPence)+'</td><td>'+cash(r.refundedPence)+'</td><td>'+cash(r.outstandingPence)+'</td><td>'+cash(r.overpaidPence)+'</td><td>'+esc(r.paymentStatus)+'</td></tr>'),"raga-extras-table");
  for(const r of rows.filter(x=>x.services?.length))out+='<details><summary>Staffing &amp; logistics · '+esc(r.packageName)+'</summary>'+(r.services||[]).map(l=>'<p>'+esc(l.label)+' · '+esc(l.scope)+' · '+l.quantity+' × '+cash(l.ratePence)+' = '+cash(l.grossPence)+' incl. VAT</p>').join('')+'<small>'+esc(r.serviceNote||"")+'</small></details>';
  for(const p of d.settlements||[]){
   const title=p.settlementScope==="cancel-all"?"Cancel full drinks package":"Apply agreed price reduction";
   const b=p.reconciliation||{hold:"Refresh the payment summary."};
   const figures=b.review?'<small>'+esc(b.billing||"Billing review")+' · Received '+cash(b.review.received)+' · Refunded '+cash(b.review.refunded)+' · Net paid '+cash(b.net)+' · Proposed reduction '+cash(b.reduction)+' · Revised balance '+cash(b.outstanding)+' · Possible overpayment '+cash(b.overpayment)+'</small>':"";
   const linked=b.review?.orderId?'<strong>Linked PO '+esc(b.reference)+' · rev '+b.review.orderRevision+'</strong>':"";
   const documents=b.invoice?'<label><input type="checkbox" name="verifiedCredit" required> Verified invoice '+esc(b.invoice.reference)+' ('+cash(b.invoice.amount_pence)+') and credit '+esc(b.credit.reference)+' ('+cash(b.credit.amount_pence)+') against this package</label>':"";
   const acknowledgements=b.hold?"":(b.dispatches||[]).map((d,i)=>'<label>'+esc(d.label)+'<input name="ack'+i+'" maxlength="250" required placeholder="Supplier cancellation acknowledgement reference"></label>').join("");
   const action=b.hold?'<small>'+esc(b.hold)+'</small>':'<button type="submit">Review &amp; approve</button>';
   out+='<form class="ops-work-fields" data-ops-form="settle-drinks"><input type="hidden" name="requestId" value="'+esc(p.id)+'"><strong>'+title+' · '+cash(p.originalPence)+' → '+cash(p.proposedPence)+'</strong><span>'+esc(p.terms)+'</span>'+figures+linked+documents+acknowledgements+action+'</form>';
  }
  const billable=rows.filter(r=>r.kind==="mixer"&&r.syncStatus==="Current"&&r.billingStatus==="Unbilled");
  for(const r of rows.filter(r=>r.kind==="mixer"&&["Invoiced","Credited"].includes(r.billingStatus)))out+='<p>'+esc(r.packageName)+' · Invoice '+esc(r.invoiceReference)+' · '+cash(r.originalGrossPence)+' · Credited '+cash(r.creditPence)+'</p>';
  if(billable.length)out+='<form data-ops-form="mixer-invoice" class="ops-work-fields"><label>Approved mixer charge<select required name="commercialId">'+billable.map(r=>opt(r.id,r.packageName+" · "+cash(r.grossPence),"")).join("")+'</select></label><label>Invoice reference<input name="reference" required maxlength="120"></label><label>Invoice date<input name="entryDate" required type="date" value="'+currentDate()+'"></label><button type="submit">Record standalone issued invoice</button></form>';
  const creditable=rows.filter(r=>r.kind==="mixer"&&r.syncStatus==="Current"&&r.billingStatus==="Invoiced"&&r.grossPence>0);
  if(creditable.length)out+='<form data-ops-form="mixer-credit" class="ops-work-fields"><label>Issued invoice<select required name="commercialId">'+creditable.map(r=>opt(r.id,r.invoiceReference+" · "+cash(r.grossPence),"")).join("")+'</select></label><label>Credit net (£)<input name="net" required type="number" min="0" step=".01"></label><label>Credit VAT (£)<input name="vat" required type="number" min="0" step=".01"></label><label>Issued credit note reference<input name="reference" required maxlength="120"></label><label>Credit date<input name="entryDate" required type="date" value="'+currentDate()+'"></label><label>Reason<input name="reason" required maxlength="500"></label><label>Approval evidence reference<input name="evidence" required maxlength="500"></label><button type="submit">Record price credit</button></form>';
  if(d.credits?.length)out+=table(["Credit date","Reference","Net","VAT","Gross"],d.credits.map(c=>'<tr><td>'+esc(c.entry_date)+'</td><td>'+esc(c.reference)+'</td><td>'+cash(c.net_pence)+'</td><td>'+cash(c.vat_pence)+'</td><td>'+cash(c.amount_pence)+'</td></tr>'),"raga-extras-table");
  if(due.length)out+='<form data-ops-form="drinks-payment" class="ops-work-fields"><label>Package<select required name="commercialId">'+due.map(r=>opt(r.id,r.packageName+" · "+cash(r.outstandingPence)+" due","")).join("")+'</select></label><label>Amount received (£)<input name="amount" required type="number" step=".01" min=".01"></label><label>Received date<input name="entryDate" required type="date" value="'+currentDate()+'"></label><label>Unique payment reference<input name="reference" required maxlength="120"></label><button type="submit">Record payment</button></form>';
  if(d.payments?.length)out+=table(["Date","Package","Reference","Received"],d.payments.map(p=>'<tr><td>'+esc(p.entry_date)+'</td><td>'+esc(rows.find(r=>r.id===p.commercial_id)?.packageName||"Archived package")+'</td><td>'+esc(p.reference)+'</td><td>'+cash(p.amount_pence)+'</td></tr>'),"raga-extras-table");
  if(refundable.length)out+='<form data-ops-form="drinks-refund" class="ops-work-fields"><label>Original receipt<select name="ledgerId" required>'+refundable.map(p=>opt(p.id,p.reference+" · "+cash(p.amount_pence),"")).join("")+'</select></label><label>Amount actually refunded (£)<input type="number" min=".01" step=".01" name="amount" required></label><label>Refund date<input type="date" name="entryDate" value="'+currentDate()+'" required></label><label>Bank refund reference<input name="reference" maxlength="120" required></label><label>Reason<input name="reason" maxlength="500" required></label><button type="submit">Record completed refund</button></form>';
  if(refunds.length)out+=table(["Date","Reference","Amount refunded","Reason"],refunds.map(r=>'<tr><td>'+esc(r.entry_date)+'</td><td>'+esc(r.reference)+'</td><td>'+cash(r.amount_pence)+'</td><td>'+esc(r.reason)+'</td></tr>'),"raga-extras-table");
  return out+'</section>';
 }
 function finance(){
  const events=financeEvents(),ids=new Set(events.map(e=>e.id)),list=(state.finance||[]).filter(e=>ids.has(e.id)),tab=state.financeTab,profile=getProfile();
  const poAllowed=staffingPermission(profile,"supplierCataloguePrices"),staffAllowed=staffingPermission(profile,"financeStaffing")&&staffingPermission(profile,"planning"),cashAllowed=staffingPermission(profile,"pettyCash");
  const tabs=[["overview","Overview"],["event","Event Finance"],...(poAllowed?[["po","Purchase Orders"]]:[]),...(staffAllowed?[["staff","Staffing"]]:[]),...(cashAllowed?[["cash","Petty Cash"]]:[]),["follow","Follow-ups"],["reports","Reports"],["archive","History"]];
  let out='<div class="ops-work-tools ops-finance-period"><strong>Finance</strong><select aria-label="Finance period type" data-finance-period-mode>'+opt("plan","Operational period",state.financePeriodMode)+opt("month","Monthly",state.financePeriodMode)+'</select>'+
   (state.financePeriodMode==="plan"?'<select data-finance-plan aria-label="Operational planning period">'+(state.financePeriods?.plans||[]).map(p=>opt(p.id,p.start+" – "+p.end,state.financePlanId)).join("")+'</select>':'<input type="month" data-finance-month aria-label="Finance month" value="'+esc(state.financeMonth)+'">')+
   '<select data-ops-event aria-label="Finance event">'+opt("","Choose event",state.eventId)+events.map(e=>opt(e.id,e.date+" · "+e.venue+" · "+e.no,state.eventId)).join("")+'</select>'+buttons([["refresh","↻",false]])+'</div><nav class="ops-work-actions" aria-label="Finance sections">'+buttons(tabs.map(([id,label])=>["finance-tab:"+id,label,tab===id]))+'</nav><div data-ops-status role="status"></div>';
  const total=k=>list.reduce((a,e)=>a+(e[k]||0),0);
  if(tab==="overview"||tab==="event"){
   if(tab==="overview")out+='<div class="ops-finance-kpis">'+[["Outstanding balances",cash(list.reduce((n,e)=>n+Math.max(0,e.outstandingPence||0),0))],["Proposed extras",cash(total("pendingExtrasPence"))],["Accepted extras",cash(total("acceptedExtrasPence"))]].map(([a,b])=>'<div><small>'+esc(a)+'</small><strong>'+esc(b)+'</strong></div>').join("")+'</div>'+(poAllowed?'<section class="ops-work-panel" data-finance-po-summary></section>':'');
   if(tab==="overview"){
    const schedule=state.financeSchedule,scheduled=(schedule?.rows||[]).filter(r=>ids.has(r.eventId));
    out+='<section class="ops-work-panel"><h3>Scheduled payments · next 30 days and overdue</h3>'+
     (!schedule?'<p class="ops-warning">Payment schedule unavailable. Refresh to retry.</p>':scheduled.length?table(["Event","Instalment","Due","Status","Remaining",""],scheduled.map(r=>'<tr><td>'+esc(r.no||r.title||r.eventId)+'</td><td>'+esc(r.name)+'</td><td>'+esc(r.due)+'</td><td>'+esc(r.status)+'</td><td>'+cash(r.remaining)+'</td><td><button type="button" data-ops-action="finance-event" data-event-id="'+esc(r.eventId)+'">Open</button></td></tr>')):'<p>No outstanding scheduled payments in this period.</p>')+'</section>';
    const due=(state.financeDue||[]).filter(r=>ids.has(r.event_id)&&r.due_date>=currentDate());
    const recent=(state.financeRecent||[]).filter(r=>ids.has(r.event_id));
    const eventName=id=>list.find(e=>e.id===id)?.no||id;
    out+='<section class="ops-work-panel"><h3>Upcoming finance tasks</h3>'+(due.length?table(["Event","Task","Due"],due.map(r=>'<tr><td>'+esc(eventName(r.event_id))+'</td><td>'+esc(r.title)+'</td><td>'+esc(r.due_date)+'</td></tr>')):'<p>No scheduled finance tasks in this period.</p>')+'</section>';
    out+='<section class="ops-work-panel"><h3>Recent transactions</h3>'+(recent.length?table(["Event","Date","Type","Reference","Amount"],recent.map(r=>'<tr><td>'+esc(eventName(r.event_id))+'</td><td>'+esc(r.entry_date)+'</td><td>'+esc(r.entry_type)+'</td><td>'+esc(r.reference)+'</td><td>'+cash(r.amount_pence)+'</td></tr>')):'<p>No recent transactions in this period.</p>')+'</section>';
   }
   const rows=list.map(e=>'<tr><td>'+esc(e.no||e.id)+'</td><td>'+esc(e.date)+'</td><td>'+esc(e.venue)+'</td><td>'+esc(e.planner)+'</td><td>'+cash(e.acceptedExtrasPence)+'</td><td>'+cash(e.pendingExtrasPence)+'</td><td><button type="button" data-ops-action="finance-event" data-event-id="'+esc(e.id)+'" title="Open event finance">▤</button></td></tr>');
   out+='<section class="ops-work-panel">'+table(["Event","Date","Venue","Co-Ordinator","Accepted extras","Proposed extras",""],rows)+'</section>';
  if(tab==="overview")out+='<section class="ops-work-panel"><h3>Drinks additional-charge overview · VAT inclusive</h3>'+table(["Event","Provisional","Received","Outstanding","Overpaid"],list.filter(e=>e.drinksProvisionalPence||e.drinksReceivedPence||e.drinksOutstandingPence||e.drinksOverpaidPence).map(e=>'<tr><td>'+esc(e.no||e.id)+'</td><td>'+cash(e.drinksProvisionalPence)+'</td><td>'+cash(e.drinksReceivedPence)+'</td><td>'+cash(e.drinksOutstandingPence)+'</td><td>'+cash(e.drinksOverpaidPence)+'</td></tr>'),"raga-extras-table")+'</section>';
   if(tab==="event"&&event())out+='<section class="ops-work-panel"><h3>Post-contract additions · '+esc(event().no||event().id)+'</h3><p>Co-Ordinator handover: '+esc(state.extraRelease?.status||"Not released")+'</p>'+extrasTable()+'</section>'+eventFinanceDetails()+drinksReceivablesPanel()+drinksDiscountPanel();
  }
  if(tab==="po"&&poAllowed)out+='<section class="ops-work-panel" data-finance-po-report></section>';
  if(tab==="staff"&&staffAllowed)out+='<section class="ops-work-panel" data-finance-labour-week></section>'+(event()?'<section class="ops-work-panel" data-department-staffing="finance"></section>':'');
  if(tab==="cash"&&cashAllowed)out+='<section class="ops-work-panel" data-finance-cash-summary></section>'+(state.financePeriodMode==="month"?'<p>Select an operational planning period to maintain an individual event cashbook.</p>':'<section class="ops-work-panel" data-event-cashbook></section>');
  if(tab==="follow")out+='<section data-finance-followups></section>'+(poAllowed?'<section class="ops-work-panel" data-finance-po-followups></section>':'')+(cashAllowed?'<section class="ops-work-panel" data-finance-cash-followups></section>':'');
  if(tab==="reports")out+=(poAllowed?'<section class="ops-work-panel" data-finance-po-report></section>':'')+(staffAllowed?'<section class="ops-work-panel" data-finance-labour-week></section>':'')+(cashAllowed?'<section class="ops-work-panel" data-finance-cash-summary></section>':'');
  if(tab==="archive"){
   out+='<section class="ops-work-panel"><h3>Historical event ledger · Read only</h3><p>Use the dedicated accounting system for new ledger transactions and contract records.</p>'+table(["Date","Type","Reference","Description","Amount"],state.ledger.map(x=>'<tr><td>'+esc(x.entry_date)+'</td><td>'+esc(x.entry_type)+'</td><td>'+esc(x.reference)+'</td><td>'+esc(x.description)+'</td><td>'+cash(x.amount_pence)+'</td></tr>'))+
   (state.contract?'<p>Historical contract: '+esc(state.contract.reference||"No reference")+' · Sale '+cash(state.contract.original_sale_pence)+' · Cost '+cash(state.contract.original_cost_pence)+'</p>':'')+'</section>';
   if(cashAllowed)out+='<section class="ops-work-panel"><p>Historical central cashbook · read only</p><div data-petty-cash></div></section>';
  }
  return out;
 }
 function syncFinanceExtraOptions(root){
  const select=root?.querySelector('.ops-merged-finance [data-ops-form="approval"] [name="extraId"]');
  if(!select)return;
  const prior=select.value;select.innerHTML=state.extras.filter(x=>!x.drinks_managed).map(x=>opt(x.id,x.description+" · "+x.client_status,prior)).join("");
 }
 function eventFinanceDetails(){
  let out='<section class="ops-work-panel"><h3>Client acceptance</h3><form data-ops-form="approval" class="ops-finance-row-scroll"><table class="ops-finance-inline-table"><thead><tr><th>Extra to review</th><th>Client status</th><th>Written evidence</th><th></th></tr></thead><tbody><tr><td><select aria-label="Extra to review" name="extraId">'+state.extras.filter(x=>!x.drinks_managed).map(x=>opt(x.id,x.description+" · "+x.client_status,"")).join("")+'</select></td>'+
   '<td><select aria-label="Client status" name="clientStatus">'+["Sent","Accepted","Rejected"].map(t=>opt(t,t,"Sent")).join("")+'</select></td>'+
   '<td><input aria-label="Written acceptance / rejection evidence" name="evidence" required placeholder="Email/date or signed agreement reference"></td><td><button type="submit" class="ops-floor-icon" aria-label="Record Client Status" title="Record Client Status">✓</button></td></tr></tbody></table></form></section>';
  return out;
 }
 function routing(){
  let out=header("Smart Routing · Routed Items","Product, venue and hire-type rules")+notes("Rules apply only to required calculated items. More specific venue/hire rules take precedence; priority breaks ties. Existing orders are not rewritten by this editor.");
  const productNames=new Map(state.routeOptions.products.map(x=>[x.id,x.name])),venueNames=new Map(state.routeOptions.venues.map(x=>[x.id,x.name]));
  const edit=state.routeRules.find(x=>x.id===state.routeEdit);
  const inline=()=>'<tr data-route-inline-editor><td>'+routingPicker("product","Product","productSku")+'</td><td>'+
   routingPicker("venue","Venue (optional)","venueId",true)+'</td><td><select name="hireType" aria-label="Hire type">'+
   ["","Full Hire","Dry Hire","Only Linen","Limited Availability",...(edit?.hire_type&&!["Full Hire","Dry Hire","Only Linen","Limited Availability"].includes(edit.hire_type)?[edit.hire_type]:[])].map(t=>opt(t,t||"All hire types",edit?.hire_type||"")).join("")+'</select></td>'+
   '<td><select name="source" required aria-label="Route to">'+[...new Set(["Warehouse","Venue provided",...(state.routeOptions.suppliers||[]).map(n=>"Supplier: "+n),...(edit?.source&&edit.source!=="Warehouse-ALC"?[edit.source]:[])])].map(t=>opt(t,t==="Warehouse"?"Raga-Unit":t,edit?.source==="Warehouse-ALC"?"Warehouse":edit?.source||"Warehouse")).join("")+'</select></td>'+
   '<td><input name="priority" aria-label="Priority" type="number" required min="0" max="10000" value="'+esc(edit?.priority??100)+'"></td>'+
   '<td><select name="enabled" aria-label="Enabled">'+opt("yes","Y",edit&&!edit.enabled?"no":"yes")+opt("no","N",edit&&!edit.enabled?"no":"yes")+'</select></td>'+
   '<td><button type="submit">'+(edit?"Save":"+ Add")+'</button> '+(edit?'<button type="button" data-ops-action="routing-cancel">Cancel</button>':"")+'</td></tr>';
  const rows=state.routeRules.map(x=>x.id===state.routeEdit?inline():
   '<tr><td>'+esc(productNames.get(x.product_sku)||"Product mapping requires review")+'</td>'+
   '<td>'+esc(x.venue_id?venueNames.get(x.venue_id)||x.venue_id:"All venues")+'</td><td>'+esc(x.hire_type||"All")+'</td><td>'+esc(["Warehouse","Warehouse-ALC"].includes(x.source)?"Raga-Unit":x.source)+'</td><td>'+esc(x.priority)+'</td><td>'+(x.enabled?"Y":"N")+'</td>'+
   '<td><button type="button" data-ops-action="routing-edit" data-rule-id="'+esc(x.id)+'">Edit</button> <button type="button" data-ops-action="routing-delete" data-rule-id="'+esc(x.id)+'">Delete</button></td></tr>');
  if(!edit)rows.push(inline());
  out+='<form data-ops-form="routing"><h3>Routed Items</h3>'+table(["Product","Venue","Hire type","Route to","Priority","Enabled","Actions"],rows,"ops-routing-inline-table")+'</form>';
  out+='<p class="ops-work-note">Existing built-in CCLG exceptions remain active: Full Hire Martini/Whisky glasses and Sofitel T5 jugs, trays and ramekins. These defaults are not yet editable saved rules.</p>';
  return out;
 }
 function chronologyMarkup(e,sheet,live=false){
  if(!sheet?.revision&&!live)return '<p>Save the Event Sheet first.</p>';
  const timeline=combinedRunSheet(e,sheet,{live,menuState:live&&sheet.menuReview?.saved?.snapshot?"draft":eventMenuSummary(sheet.menuReview,sheet.revision).state});
  const spans=itinerarySpans(timeline.rows);
  const rows=timeline.rows.map((r,i)=>'<tr>'+(spans[i]?[r.start||"—",runSheetFinish(r)||"—"].map(v=>'<td'+(spans[i]>1?' rowspan="'+spans[i]+'"':'')+'>'+esc(v)+'</td>').join(""):"")+[r.activity,[r.session,r.hall].filter(Boolean).join(" / "),r.source+(r.review?" · Review":"")].map(v=>'<td>'+esc(v)+'</td>').join("")+'</tr>');
  return '<p class="ops-work-note">Live draft timings are shown when edited; save the source to retain changes. Course finish is not assumed.</p>'+table(["Start","Finish","Activity","Meal / hall","Source"],rows)+timeline.warnings.map(w=>'<p class="ops-work-note">'+esc(w)+'</p>').join("");
 }
 let menuSummaryEpoch=0;
 // Move the same live note controls between the summary and the fallback
 // panel; never clone or recreate an editor during async summary refresh.
 function parkMealNotes(root){
  const home=root?.querySelector("[data-meal-instructions]");if(!home)return;
  for(const label of root.querySelectorAll("[data-meal-note-slot] > [data-meal-note-control]"))home.append(label);
  home.hidden=false;
 }
 function placeMealNotes(root){
  const home=root?.querySelector("[data-meal-instructions]"),summary=root?.querySelector(".ops-saved-menu-summary");if(!home)return;
  parkMealNotes(root);
  if(summary&&!summary.hidden){
   for(const slot of summary.querySelectorAll("[data-meal-note-slot]")){
    const label=[...home.querySelectorAll("[data-meal-note-control]")].find(n=>n.dataset.mealNoteControl.trim().toLowerCase()===slot.dataset.mealNoteSlot.trim().toLowerCase());
    if(label)slot.append(label);
   }
  }
  const editor=root.querySelector("[data-ops-pro-editor][data-native-editor-ready]"),editing=editor?.firstElementChild&&summary?.hidden===true;
  let embedded=[];if(editing)try{embedded=JSON.parse(editor.dataset.mealInstructionSessions||"[]");}catch{}
  for(const label of root.querySelectorAll("[data-meal-note-control]")){
   const session=label.dataset.mealNoteControl;
   // Visible cards own these inputs while editing. Keep unmatched and legacy
   // instructions available; a blank legacy note is available in Saved summary.
   label.hidden=!!editing&&(embedded.includes(session)||!session&&!label.querySelector("textarea")?.value);
  }
  home.hidden=![...home.children].some(n=>(n.tagName==="LABEL"||n.hasAttribute("data-meal-note-control"))&&!n.hidden);
 }
 async function refreshInlineMenuSummary(){
  const region=state.mode==="event"?host()?.querySelector("[data-ops-inline-menu-summary]"):null;
  if(!region)return;
  const id=state.eventId,revision=state.sheet?.sheet?.revision||0,epoch=++menuSummaryEpoch;
  const active=()=>epoch===menuSummaryEpoch&&region.isConnected&&state.mode==="event"&&state.eventId===id&&state.sheet?.sheet?.revision===revision;
  state.menuApprovalReview=null;parkMealNotes(host());
  if(!id||!revision){region.innerHTML=eventMenuSummaryMarkup(null,0);return;}
  region.textContent="Loading saved menu and allergen declarations…";
  try{
   // Final Event Sheet and Kitchen must present the same pinned food menu, not a newer working amendment.
   const final=state.sheet.sheet.status==="Final";
   const result=await call("/api/ops/menu/saved-draft?eventId="+encodeURIComponent(id)+(final?"":"&working=1"));
   if(!active())return;
   state.menuApprovalReview={id,revision,result};
   let display=result;
   if(!state.sheet.sheet.plannerApproved&&!state.sheet.sheet.clientApproved&&state.sheet.sheet.status!=="Final"){
    try{display=await resolveEventMenuSummary(call,id,revision,result,{allowSourcePreview:true});}catch{/* Preserve exact saved-draft status. */}
   }
   if(active()){
    parkMealNotes(host());region.innerHTML=eventMenuSummaryMarkup(display,revision,state.eventId,window.location.origin,{reference:true,instructionSlots:true,selectedSessions:state.sheet?.sheet?.data?.eventInfo?.sessions||event()?.sessions||[]});placeMealNotes(host());
    const chronology=host()?.querySelector("[data-ops-chronology]");if(chronology)chronology.innerHTML=chronologyMarkup(event(),{...state.sheet.sheet,menuReview:display});
    if(eventMenuSummary(display,revision).state==="draft"&&!display.locked&&display.saved?.snapshot)syncMenuItinerary(host(),display.saved.snapshot);
    // Saved Summary uses the same revision-linked reference projection as print; no second renderer is mounted.
   }
  }catch(e){if(active())region.textContent="Saved menu summary unavailable. Review the Event Sheet menu and permissions.";}
 }
 function menuApprovalArgs(){
  const current=state.menuApprovalReview;
  if(!current||current.id!==state.eventId||current.revision!==state.sheet?.sheet?.revision)throw Error("Load the saved Menu & Allergen Summary before approval.");
  const r=current.result;
  if(!r?.ok||r.stale||r.sourceRevision!==current.revision)throw Error("Review and save the current Pro menu before approval.");
  if(!r.revision)return {};
  if(!r.saved)throw Error("Saved Pro menu unavailable. Review it before approval.");
  // The existing Event Sheet approval is sufficient; exact menu revision remains mandatory.
  return {expectedMenuRevision:r.revision};
 }
 function installProMenuTab(root){
  const review=root.querySelector('[data-ops-menu-review]'),layout=root.querySelector('.ops-work-layout');
  if(!review||!layout)return;
  const banner=layout.querySelector('.ops-work-event');if(!banner)return;
  // Move (not clone) the existing menu panel. The legacy Event Sheet form retains
  // its source values; the Pro editor owns its own revision-protected draft.
  const nav=document.createElement('nav');nav.className='ops-event-menu-tabs';nav.setAttribute('aria-label','Event Sheet sections');
  const overview=document.createElement('button'),details=document.createElement('button'),menu=document.createElement('button'),allergens=document.createElement('button'),floor=document.createElement('button');
  overview.type=details.type=menu.type=allergens.type=floor.type='button';overview.textContent='Event Overview';details.textContent='Event Sheet details';menu.textContent='Menu Entry';allergens.textContent='Menu & Allergen Summary';floor.textContent='Floor Plan / Dietary Documents';
  overview.dataset.opsProTab='overview';details.dataset.opsProTab='details';menu.dataset.opsProTab='menu';allergens.dataset.opsProTab='summary';floor.dataset.opsProTab='floor';nav.append(details,menu,floor);
  const panel=document.createElement('section');panel.className='ops-event-pro-panel';panel.hidden=true;
  const mount=document.createElement('div');mount.dataset.opsProEditor='';
  const openMenu=document.createElement('button');openMenu.type='button';openMenu.dataset.opsAction='open-local-renderer';openMenu.dataset.opsRevision=String(state.sheet?.sheet?.revision||0);openMenu.textContent='Open Menu Builder';openMenu.hidden=true;
  const menuWarning=document.createElement('p');menuWarning.dataset.menuRecoveryWarning='';menuWarning.setAttribute('role','status');menuWarning.className='ops-work-note';
  review.prepend(openMenu,menuWarning);panel.append(review,mount);
  const summary=review.querySelector('[data-ops-inline-menu-summary]')?.closest('section');
  if(summary){summary.classList.add('ops-work-panel','ops-saved-menu-summary');const approval=layout.querySelector('[data-ops-form="planner-approve"]')?.closest('section');if(approval?.parentElement===layout)layout.insertBefore(summary,approval);else layout.append(summary);}
  // The editor and saved read-only summary are mutually exclusive views.
  const menuViews=document.createElement('div');menuViews.className='ops-work-actions ops-menu-view-switch';
  const entryView=document.createElement('button'),summaryView=document.createElement('button');
  entryView.type=summaryView.type='button';entryView.textContent='Menu entry';summaryView.textContent='Saved summary';menuViews.append(entryView,summaryView);
  const source=root.querySelector('.ops-menu-source');
  const locked=()=>state.sheet?.sheet?.status==='Final'||!state.sheet?.source;
  if(locked()||!state.sheet?.sheet?.revision)state.menuPane='summary';
  const applyMenuPane=()=>{const editing=state.menuPane!=='summary'&&!locked();panel.hidden=!editing;if(summary)summary.hidden=editing;
   if(!editing&&source){source.hidden=true;source.open=false;}
   entryView.disabled=locked()||!state.sheet?.sheet?.revision;entryView.setAttribute('aria-pressed',String(editing));summaryView.setAttribute('aria-pressed',String(!editing));placeMealNotes(root);};
  entryView.onclick=()=>{if(locked())return;state.menuPane='editor';applyMenuPane();activateMenu();};
  summaryView.onclick=()=>{if(mount.firstElementChild){const closer=mount.querySelector('[data-ops-close-editor]');if(!closer||closer.disabled)return;closer.click();if(mount.firstElementChild)return;}state.menuPane='summary';applyMenuPane();void refreshInlineMenuSummary();};
  banner.after(nav,panel);
  const main=layout.querySelector('[data-event-main-form]'),floorContent=main?.querySelector('[data-event-floor-only]'),floorPrintPanel=layout.querySelector('[data-seating-print]');
  let applyTabVisibility=()=>{},rememberSection=()=>{};
  function showSection(which){
   if(!['menu','summary'].includes(which)&&mount.firstElementChild){const closer=mount.querySelector('[data-ops-close-editor]');if(!closer||closer.disabled)return false;closer.click();if(mount.firstElementChild)return false;}
   if(which==='overview')which='details';if(which==='summary')which='menu';
   state.eventSectionView=which;
   rememberSection(which);applyTabVisibility(which);
   const anchor=which==='details'?main?.querySelector('[data-doc-section="information"]'):which==='menu'?panel:which==='floor'?floorContent:nav;
   anchor?.scrollIntoView({block:'start',behavior:'auto'});
   for(const btn of nav.querySelectorAll('[data-ops-pro-tab]'))btn.setAttribute('aria-current',btn.dataset.opsProTab===which?'location':'false');
  }
  overview.addEventListener('click',()=>showSection('overview'));
  details.addEventListener('click',()=>showSection('details'));
  allergens.addEventListener('click',()=>showSection('summary'));
  floor.addEventListener('click',()=>showSection('floor'));
  const activateMenu=()=>{
   if(!mount.isConnected||state.eventSectionView!=='menu'||state.menuPane==='summary'||locked()||!state.sheet?.sheet?.revision||mount.firstElementChild||openMenu.disabled)return;
   openMenu.click();
  };
  menu.addEventListener('click',()=>{if(!locked()&&state.sheet?.sheet?.revision)state.menuPane='editor';showSection('menu');applyMenuPane();activateMenu();});
  const watchMenu=new MutationObserver(()=>{
   if(!mount.firstElementChild){const wasReady=mount.hasAttribute('data-native-editor-ready');mount.removeAttribute('data-native-editor-ready');review.hidden=false;openMenu.hidden=false;if(wasReady&&state.eventSectionView==='menu'&&state.menuPane!=='summary'&&mount.isConnected){state.menuPane='summary';applyMenuPane();void refreshInlineMenuSummary();}}
  });
  watchMenu.observe(mount,{childList:true});
  // The source controls are rendered once inside a hidden recovery panel in the original form.
  // Reuse the same fields and selectors. Never clone inputs or recreate the
  // form when moving between overview and the print-style document.
  const form=main?.querySelector('[data-ops-form="event"]');
  const canonical=v=>String(v||'').trim().replace(/\s+PO$/i,'').toLowerCase();
  const poLink=(type,label)=>{const key=canonical(type),task=key==="drinks"?"drinks-po":key;if(!["drinks-po","cclg","linen","furniture","ice"].includes(task)||!canEventTask(task,event()))return esc(label);return '<button type="button" class="ops-po-status-link" data-ops-action="event-workspace-task:'+task+'" aria-label="'+esc("Open "+type+" PO: "+label)+'">'+esc(label)+'</button>';};
  if(form){
   const makeBox=(id,title,colour,page='details')=>{const box=document.createElement('section');box.className='ops-event-document-section';box.dataset.docSection=id;box.dataset.docPage=page;box.style.setProperty('--doc-ink',colour);const h=document.createElement('h3');h.textContent=title;box.append(h);return box;};
   const field=name=>form.querySelector('[name="'+name+'"]');
   const move=(box,node)=>{if(node&&node!==box)box.append(node);};
   const groups=[...form.querySelectorAll(':scope > .ops-work-fields')];
   const logistics=[...form.querySelectorAll(':scope > .ops-event-logistics')];
   const getLogistics=title=>logistics.find(n=>n.querySelector('summary')?.textContent.includes(title));
   const master=form.querySelector('.ops-event-master'),masterDetails=master?.querySelector('details'),masterFields=masterDetails?.querySelector('.ops-work-fields');
   const info=makeBox('information','01 · Event Details','#24527a'),sessions=makeBox('sessions','02 · Meal / Session & Guests','#24527a'),itinerary=makeBox('itinerary','03 · Itinerary / run sheet','#315e8d'),setup=makeBox('setup','04 · Hall setup & venue instructions','#8a531b'),food=makeBox('food','05 · Food menu & allergen summary','#21634c'),drinks=makeBox('drinks','06 · Bar & Drinks Service','#60438b'),staff=makeBox('staffing','07 · Staffing','#176b70'),suppliers=makeBox('suppliers','08 · Suppliers, entertainment & deliveries','#3d5368');
   const personal=makeBox('personalisation','Menu card & Signage Note','#24527a','overview'),client=makeBox('client','Client menu selection','#21634c','overview'),tastingBox=makeBox('tasting','Tasting outcome & menu selections','#21634c','overview');
   move(info,groups.find(n=>n.querySelector('[name="eventType"]')));move(info,form.querySelector('[data-ops-couple-fields]'));move(info,masterFields);for(const n of [...(masterDetails?.querySelectorAll(":scope > .ops-event-contact-group")||[])])move(info,n);
   // Three equal boxed columns retain the same live form controls and linked allocations.
   const overviewGrid=document.createElement('div');overviewGrid.className='ops-reference-overview';
   const detailsColumn=document.createElement('section');detailsColumn.className='ops-reference-details ops-reference-card';const infoTitle=document.createElement('h4');infoTitle.textContent='Event Information';detailsColumn.append(infoTitle);
   const contacts=document.createElement('section');contacts.className='ops-reference-contacts ops-reference-card';const contactTitle=document.createElement('h4');contactTitle.textContent='Contact Details';contacts.append(contactTitle);
   for(const node of [...info.children]){if(node.matches('.ops-event-contact-group'))contacts.append(node);else if(node.matches('.ops-work-fields'))detailsColumn.append(node);}
   const day=document.createElement('div');day.className='ops-event-contact-group';const dayTitle=document.createElement('h4');dayTitle.textContent='Contact on the day';const dayFields=document.createElement('div');dayFields.className='ops-work-fields';
   for(const name of ['eventDayName','eventDayPhone']){const label=detailsColumn.querySelector('[name="'+name+'"]')?.closest('label');if(label)dayFields.append(label);}
   day.append(dayTitle,dayFields);contacts.append(day);
   const office=document.createElement('aside');office.className='ops-reference-office ops-reference-card';
   const sourceData=state.sheet?.source||{},bookings=sourceData.bookings||[];


   const allocationTypes=[['Drinks',['drinks']],['Bar staff',['bar staff','bar staffing']],['CCLG',['cclg','cutlery crockery','cutlery & crockery']],['Linen',['linen']],['Ice',['ice']],['Furniture',['furniture']]];
   const used=new Set(),allocationRows=allocationTypes.flatMap(([label,aliases])=>{
    const matches=bookings.filter(x=>aliases.includes(canonical(x.type)));matches.forEach(x=>used.add(x));
    if(label==='Drinks'&&!matches.some(x=>x.supplier)&&(sourceData.drinkSupplier||sourceData.drinkOrder))return [{type:label,supplier:sourceData.drinkSupplier||'',status:sourceData.drinkOrder||''}];
    return matches.length?matches.map(x=>({...x,type:label})):[{type:label,supplier:'',status:''}];
   });
   allocationRows.push(...bookings.filter(x=>!used.has(x)&&(x.status!=='Not required'||x.supplier)));
   office.innerHTML='<h4>Office to Arrange</h4>'+table(["Requirement","Allocation"],allocationRows.map(x=>'<tr><td>'+poLink(x.type,x.type)+'</td><td>'+esc(x.supplier||(x.status==="Not required"?"Not required":"Not assigned"))+(x.supplier&&x.status?' <small>· '+poLink(x.type,x.status)+'</small>':'')+'</td></tr>'),"ops-office-allocation-table")+'<p class="ops-work-note">Linked Planning allocations · edit in originating module.</p>';
   const arrange=document.createElement('details');arrange.className='ops-planner-arrange';arrange.open=state.sheet?.sheet?.data?.plannerArrangeHidden!==true;const arrangeTitle=document.createElement('summary');arrangeTitle.textContent='Co-Ordinator to Arrange / notes';const arrangeNote=document.createElement('textarea');arrangeNote.name='plannerArrangeNote';arrangeNote.rows=2;arrangeNote.maxLength=4000;arrangeNote.setAttribute('aria-label','Co-Ordinator to Arrange');arrangeNote.placeholder='Enter office arrangements or additional notes…';arrangeNote.value=state.sheet?.sheet?.data?.plannerArrangeNote||'';arrange.append(arrangeTitle,arrangeNote);const requirementsHeading=document.createElement('h4');requirementsHeading.textContent='Additional Item Requirements';const requirements=document.createElement('div');requirements.dataset.kitchenRequirements='';requirements.dataset.officeRequirements='';const officeExtras=document.createElement('div');officeExtras.className='ops-office-extras';officeExtras.append(requirementsHeading,requirements,arrange);
   office.append(officeExtras);overviewGrid.append(detailsColumn,contacts,office);info.append(overviewGrid);
   if(masterDetails){const table=masterDetails.querySelector('table');const tableWrap=table?.closest('.ops-table-scroll')||table;move(sessions,masterDetails.querySelector('datalist'));move(sessions,tableWrap);move(sessions,masterDetails.querySelector('.ops-work-actions'));for(const n of [...masterDetails.querySelectorAll(':scope > p')])move(sessions,n);master.remove();}
   const notes=field('runSheet')?.closest('label');move(itinerary,notes);const personalGroup=field('welcomeNote')?.closest('.ops-work-fields');move(personal,personalGroup);if(personalGroup){personalGroup.classList.add('ops-note-pair');const welcome=field('welcomeNote')?.closest('label');welcome?.classList.remove('ops-work-full');const signage=document.createElement('label');signage.textContent='Signage Note';const note=document.createElement('textarea');note.name='signageNote';note.rows=2;note.maxLength=4000;note.value=state.sheet?.sheet?.data?.signageNote||'';signage.append(note);personalGroup.append(signage);}move(personal,form.querySelector('.ops-work-advanced'));
   const flatten=(box,node)=>{if(!node)return;const body=node.querySelector('details');for(const child of [...(body?.children||[])])if(child.tagName!=='SUMMARY')move(box,child);node.remove();};
   flatten(itinerary,getLogistics('Event Overview'));flatten(setup,getLogistics('Hall Setup'));flatten(suppliers,getLogistics('Suppliers, Bookings'));
   const packageGroup=getLogistics('Packages, Staffing');
   if(packageGroup){const group=field('packageNotes')?.closest('.ops-work-fields'),packageNote=field('packageNotes')?.closest('label');const summary=packageGroup.querySelector('[data-event-staffing-summary]');move(staff,summary);move(drinks,packageNote);if(group&&!group.children.length)group.remove();flatten(drinks,packageGroup);}
   move(food,form.querySelector('.ops-menu-source'));
   // If the source panel could not be collapsed, retain every remaining field.
   for(const n of [...form.children])if(n.matches('section.ops-work-subpanel')){if(n.hasAttribute('data-tasting-panel')){n.querySelector('h4')?.remove();move(tastingBox,n);}else move(client,n);}
   const legacyNote=field('specialRequests')?.closest('label');if(legacyNote){legacyNote.firstChild.textContent='Unallocated / previous special instructions';}
   const mealNotes=document.createElement('div');mealNotes.className='ops-meal-instructions';mealNotes.dataset.mealInstructions='';const heading=document.createElement('h4');heading.textContent='Meal-wise special instructions';mealNotes.append(heading);
   const existing=state.sheet?.sheet?.data?.mealInstructions||[],names=[...new Set([...(state.sheet?.sheet?.data?.eventInfo?.sessions||event()?.sessions||[]).map(x=>x.name),...existing.map(x=>x.session)].filter(Boolean))];
   if(existing.some(n=>n.note?.includes('Package only · select items in Planning')||n.note?.includes('Pending add-on · '))&&event()?.id){
    const a=document.createElement('a');a.href='/api/sales?planningEvent='+encodeURIComponent(event().id);a.target='_blank';a.rel='noopener';a.textContent='Review menu, drinks & pending add-ons';a.className='screen';mealNotes.append(a)
   }
   for(const name of names){const label=document.createElement('label');label.dataset.mealNoteControl=name;label.textContent=name+' · Special Instructions';const note=document.createElement('textarea');note.name='mealInstruction';note.dataset.instructionSession=name;note.rows=2;note.maxLength=4000;note.value=existing.find(x=>x.session===name)?.note||'';label.append(note);mealNotes.append(label);}
   if(legacyNote){legacyNote.dataset.mealNoteControl="";move(mealNotes,legacyNote);}food.append(mealNotes);
   const save=form.querySelector('[data-ops-sync="yes"]')?.closest('.ops-work-actions');if(save){save.dataset.docPage='both';save.classList.add('ops-event-document-toolbar');}
   const title=document.createElement('div');title.className='ops-event-document-title';title.dataset.docPage='details';title.textContent='RAGASAAN · EVENT SHEET';
   const mainHeading=main.querySelector(':scope > h3');if(mainHeading)mainHeading.hidden=true;const mainNote=main.querySelector(':scope > p');if(mainNote)mainNote.hidden=true;
   form.prepend(title,info,sessions,itinerary,setup,food,drinks,staff,suppliers,personal,client,tastingBox);

   // Any ungrouped source controls are still available in the Details view.
   for(const n of [...form.children])if(!n.dataset.docPage&&!n.hasAttribute('data-event-floor-only'))n.dataset.docPage='details';
   if(save)form.append(save);
  }
  // Fixed sections retain the original form and all delegated save handlers.
  panel.hidden=false;
  main?.classList.remove('ops-event-overview-only','ops-event-document-only','ops-event-floor-only');
  if(summary)summary.hidden=false;
  if(floorContent){
   floorContent.hidden=false;floorContent.classList.add('ops-event-document-section');floorContent.style.setProperty('--doc-ink','#0e7490');
   floorContent.querySelector('h3').textContent='Floor Plan & Dietary Documents';
   const attachments=state.sheet?.sheet?.data?.floorAttachments||[],canAttach=!!state.sheet?.source&&state.sheet?.sheet?.status!=="Final";
   const attached=document.createElement("div");attached.className="ops-floor-attachments";
   attached.innerHTML=attachments.map(a=>{
    const saved=(state.savedFloorAttachments||[]).some(v=>v.id===a.id),measured=floorMeasurements(a.calibration);
    const dimensions=measured?["Width: "+(measured.widthM===null?"Not marked":measured.widthM.toFixed(2)+" m"),"Depth: "+(measured.depthM===null?"Not marked":measured.depthM.toFixed(2)+" m")].join(" · "):"";
    return '<div class="ops-work-actions"><span>'+esc(a.session+" · "+(a.hall||"No hall assigned")+" · "+a.name)+'</span>'+(saved?'<a href="'+esc(floorAttachmentURL(state.eventId,a.id))+'" download>Download</a>'+(isFloorImageName(a.name)?'<button type="button" data-ops-action="floor-attachment-preview" data-attachment-id="'+esc(a.id)+'">View map / measure</button>':'<small>For measurements, export the PDF page as PNG or JPEG.</small>'):'<small>Save Event Sheet before viewing or measuring.</small>')+(dimensions?'<span title="Estimated from Co-Ordinator-confirmed scale">'+esc("Estimated "+dimensions)+'</span>':'')+(canAttach?'<button type="button" data-ops-action="floor-attachment-remove" data-attachment-id="'+esc(a.id)+'">Remove</button>':'')+'</div>';
   }).join("")+(canAttach?'<div class="ops-floor-inline"><label>Meal / hall<select data-floor-attachment-scope>'+floorAttachmentScopes(state.sheet?.event||event()).map(([session,hall])=>'<option value="'+esc(JSON.stringify([session,hall]))+'">'+esc(session+" · "+(hall||"No hall assigned"))+'</option>').join("")+'</select></label><input type="file" accept=".pdf,.png,.jpg,.jpeg" data-floor-attachment-file aria-label="Select floor plan file (PDF, PNG, JPG up to 5 MB)"><button type="button" data-ops-action="floor-attachment-upload" class="ops-floor-icon" aria-label="Attach floor plan file" title="Attach floor plan file">📎</button></div>':'');

   floorContent.append(attached);
   const editor=floorContent.querySelector('[data-seating-editor]'),saveButton=floorContent.querySelector('button[type="submit"]');
   if(editor){
    const dialog=document.createElement('dialog');dialog.className='ops-floor-studio-dialog';dialog.setAttribute('aria-label','Floor Plan Studio');
    const bar=document.createElement('header');const title=document.createElement('strong');title.textContent='Floor Plan Studio · '+(event()?.no||'Event');
    const close=document.createElement('button');close.type='button';close.textContent='Close studio';close.onclick=()=>{state.floorStudioOpen=false;dialog.close();};const printPlan=document.createElement('button');printPlan.type='button';printPlan.textContent='Print Floor Plan (A4)';printPlan.dataset.floorStudioPrint="";printPlan.dataset.opsAction="seating-print-floor";bar.append(title,printPlan,close);
    dialog.append(bar,editor);if(saveButton){saveButton.textContent='Save Floor Plan & Event Sheet draft';saveButton.formNoValidate=true;dialog.append(saveButton);}const studioStatus=document.createElement("p");studioStatus.dataset.floorStudioStatus="";studioStatus.setAttribute("role","status");studioStatus.setAttribute("aria-live","polite");dialog.insertBefore(studioStatus,editor);
    const open=document.createElement('button');open.type='button';open.textContent='✎';open.className='ops-floor-icon';open.title='Create / Edit Plan';open.setAttribute('aria-label','Create / Edit Plan');open.onclick=()=>{state.floorStudioOpen=true;dialog.showModal();};
    dialog.addEventListener('cancel',()=>{state.floorStudioOpen=false;});(attached.querySelector('.ops-floor-inline')||attached).append(open);floorContent.append(dialog);
    if(state.floorStudioOpen)queueMicrotask(()=>{if(dialog.isConnected&&!dialog.open)dialog.showModal();});
   }

  }
  if(form){
   const section=(id)=>form.querySelector('[data-doc-section="'+id+'"]');
   const food=section('food');if(food){food.append(menuViews,panel);if(summary)food.append(summary);if(source)food.append(source);const mealNotes=food.querySelector('[data-meal-instructions]');if(mealNotes)food.append(mealNotes);applyMenuPane();}
   const save=form.querySelector('.ops-event-document-toolbar');
   if(save){const status=document.createElement("span");status.dataset.eventSaveStatus="";status.setAttribute("role","status");status.setAttribute("aria-live","polite");save.prepend(status);const secondary=[...save.querySelectorAll("button")].filter(b=>b.type==="submit"&&!b.dataset.opsSync);if(secondary.length){secondary.forEach(b=>b.remove());}form.addEventListener("invalid",ev=>{status.textContent="Required or invalid field: "+(ev.target.getAttribute("aria-label")||ev.target.name||"Check input")+". Correct it before saving.";},true);}
   const headingFor=(target,caption,colour)=>{if(!target)return;target.classList.add('ops-event-fixed-card');target.style.setProperty('--doc-ink',colour);if(!target.querySelector(':scope > h3')){const h=document.createElement('h3');h.textContent=caption;target.prepend(h);}};
   const action=(target,label,task)=>{if(!target)return;const b=document.createElement('button');b.type='button';b.textContent=label;b.dataset.opsAction='event-workspace-task:'+task;if(canEventTask(task,event())){let actions=target.querySelector(':scope > .ops-event-task-actions');if(!actions){actions=document.createElement('div');actions.className='ops-work-actions ops-event-task-actions';target.append(actions);}actions.append(b);}};
   action(section('drinks'),'Full package planner','packages');action(section('drinks'),'Open Drinks PO','drinks-po');
   action(section('staffing'),'Open Staffing Planner','staffing');
   const extra=(id,title,colour)=>{const n=document.createElement('section');n.dataset.docSection=id;n.className='ops-event-document-section';n.style.setProperty('--doc-ink',colour);const h=document.createElement('h3');h.textContent=title;n.append(h);form.insertBefore(n,save||null);return n;};
   const arrangements=extra('arrangements','Event Arrangements','#92733d'),arrangementHost=document.createElement('div');arrangementHost.dataset.eventArrangements='';arrangements.append(arrangementHost);
   const arrangementTemplates=state.sheet?.source?.arrangementTemplates||[],savedArrangements=state.sheet?.sheet?.data?.arrangements;
   mountArrangementEditor(arrangementHost,Array.isArray(savedArrangements)?savedArrangements:arrangementDefaults(arrangementTemplates),arrangementTemplates,!!state.sheet?.source&&state.sheet?.sheet?.status!=="Final"&&!state.sheet?.sheet?.plannerApproved&&!state.sheet?.sheet?.clientApproved);
   const orders=extra('orders','Purchase Orders','#475569');
   const poSource=state.sheet?.source||{},poTypes=["Drinks","CCLG","Linen","Furniture","Ice"];
   const poRows=poTypes.flatMap(type=>{
    const matches=(poSource.bookings||[]).filter(x=>String(x.type||"").trim().replace(/\s+PO$/i,"").toLowerCase()===type.toLowerCase());
    if(type==="Drinks"&&(poSource.drinkSupplier||poSource.drinkOrder))return [{type,supplier:poSource.drinkSupplier||matches[0]?.supplier,status:poSource.drinkOrder||matches[0]?.status}];
    return matches.length?matches.map(x=>({...x,type})):[{type,supplier:"",status:""}];
   });
   orders.innerHTML='<h3>Purchase Orders</h3>'+table(["Category","Allocated supplier","PO status"],poRows.map(x=>'<tr><td>'+poLink(x.type,x.type)+'</td><td>'+esc(x.supplier||"Not assigned")+'</td><td>'+poLink(x.type,x.status||"Not set")+'</td></tr>'),"ops-po-status-table");
   const readOnlyNote=document.createElement('small');readOnlyNote.className='ops-work-note';readOnlyNote.textContent='Linked Planning allocations · select an available PO to open.';orders.append(readOnlyNote);
   const finance=document.createElement('section');finance.className='ops-event-document-section ops-merged-finance';finance.dataset.docSection='finance';finance.style.setProperty('--doc-ink','#9d4564');
   const financeHeading=document.createElement('h3');financeHeading.textContent='Finance';finance.append(financeHeading);
   const extras=layout.querySelector('[data-extra-charge-panel]');if(extras)finance.append(extras);
   if(canEventTask('finance',event())){
    if(state.eventFinance?.id===state.eventId&&state.eventFinance.ok){const financial=document.createElement('div');financial.className='ops-finance-inline-details';financial.innerHTML=eventFinanceDetails();finance.append(financial);}
    else{const message=document.createElement('p');message.setAttribute('role','status');message.textContent='Finance details unavailable. Use the Finance workspace to retry.';finance.append(message);}
    action(finance,'Open Finance Dashboard','finance');
   }
   layout.append(finance);
   const info=section('information');action(info,'Edit planning event','edit-event');action(info,'Upload Event Sheet','upload-event');action(info,'Move to another plan','move-event');if(!state.sheet?.source)action(info,'Remove event','remove-event');
   const tabTargets=new Map();
   const anchor=(label,target,colour)=>{if(!target)return;const key=target.dataset.docSection||label.toLowerCase().replace(/[^a-z]+/g,'-');const b=document.createElement('button');b.type='button';b.textContent=label;b.dataset.opsProTab=key;b.style.setProperty('--nav-ink',colour);tabTargets.set(key,target);b.onclick=()=>showSection(key);nav.append(b);};
   nav.className='ops-event-fixed-nav';overview.textContent='Event overview';details.textContent='Event details';menu.textContent='Menu & Allergens';allergens.textContent='Menu & allergens';floor.textContent='Floor plan & dietary';
   for(const [label,id,colour] of [['Itinerary','itinerary','#315e8d'],['Hall setup','setup','#8a531b'],['Drinks','drinks','#60438b'],['Staffing','staffing','#176b70'],['Purchase orders','orders','#475569'],['Suppliers','suppliers','#3d5368'],['Event Arrangements','arrangements','#92733d'],['Menu card & Signage Note','personalisation','#24527a'],['Client Menu','client','#21634c'],['Food Tasting','tasting','#21634c']])anchor(label,section(id),colour);
   // Wide sections retain their full width. Smaller sections flow through
   // balanced independent columns rather than sharing fixed-height grid rows.
   // Move existing nodes only; all inputs and handlers stay in the same form.
   const title=form.querySelector('.ops-event-document-title');if(title)form.prepend(title);
   for(const id of ['information','sessions','itinerary','setup','suppliers','food','drinks']){const n=section(id);if(n)form.append(n);}
   const compact=document.createElement('div');compact.className='ops-event-compact-stack';compact.dataset.docPage='details';
   for(const id of ['staffing','personalisation','client','orders']){const n=section(id);if(n)compact.append(n);}
   if(compact.children.length)form.append(compact);
   if(floorContent)form.append(floorContent);
   if(save)form.append(save);
   const printOptions=layout.querySelector('[data-event-print-options]');headingFor(printOptions,'Print / Save PDF','#46458a');if(printOptions){const p=document.createElement('section');p.className='ops-event-document-section';p.dataset.docSection='prints';p.style.setProperty('--doc-ink','#46458a');p.append(printOptions);if(floorPrintPanel){floorPrintPanel.hidden=false;p.append(floorPrintPanel);}layout.append(p);anchor('Event Sheet Documents',p,'#46458a');}
   const approval=layout.querySelector('[data-ops-form="planner-approve"]')?.closest('section')||[...layout.children].find(n=>n.querySelector(':scope > h3')?.textContent==='Event Sheet approval / department handover');
   anchor('Approval / department handover',approval,'#24527a');
   const venuePrep=layout.querySelector('[data-venue-prep-panel]');anchor('Venue Mis-en-place',venuePrep,'#8a531b');
   const collaboration=[...layout.children].find(n=>n.querySelector('[data-ops-client-review-result]'));anchor('Client Portal',collaboration,'#92733d');
   anchor('Finance',finance,'#9d4564');
   const adminTabs=new Set([...tabTargets].filter(([key,target])=>['prints','tasting','client'].includes(key)||target===approval||target===collaboration||target===finance).map(([key])=>key));
   for(const button of nav.querySelectorAll('[data-ops-pro-tab]'))if(adminTabs.has(button.dataset.opsProTab)){button.dataset.eventRibbonOnly='';nav.append(button);}
   const content=document.createElement('div');content.className='ops-event-fixed-content';
   const shell=document.createElement('div');shell.className='ops-event-fixed-shell';const below=[...layout.children].slice([...layout.children].indexOf(nav)+1);
   // Put the main fixed document first; keep other independent forms outside it.
   shell.append(nav,content);layout.append(shell);content.append(main);for(const node of below)if(node!==main&&node!==panel&&node!==summary&&node!==floorPrintPanel&&node!==printOptions&&node.parentElement===layout)content.append(node);
   // Keep one live form. Visibility uses a separate attribute so existing conditional hidden states and values are not changed.
   const reuse=layout.querySelector('[data-event-reuse-top]');if(reuse)banner.before(reuse);
   const overviewOnly=[...layout.children].filter(n=>n===banner||n===reuse||n.classList.contains('ops-work-tools'));
   const sections=[...form.querySelectorAll('[data-doc-section]')];
   const documentPreview=state.sheet?.source?mountEventDocumentPreview({shell,form,readArrival:()=>sheetFloorArrival(state.sheet?.source?.staffing,event()),canRemove:canEventTask("remove-event",event()),previewFraction:state.eventPreviewFraction,onPreviewFraction:ratio=>{state.eventPreviewFraction=ratio;},mode:state.eventPreviewMode||"live",onModeChange:mode=>{state.eventPreviewMode=mode;},readModel:()=>{const saved=state.sheet?.sheet||{},live=saved.status!=="Final"&&!saved.plannerApproved&&!saved.clientApproved?readEventForm(form,null,{keepBlankSessions:true}):null;return {event:{...event(),...state.sheet?.event,officeBookings:state.sheet?.source?.bookings||[]},saved,live,previewDrinks:live?form.querySelector("[data-event-package-picker]")?.readPackagePreview?.():null};}}):null;
   const independent=()=>[...content.children].filter(n=>n!==main&&!n.classList.contains("raga-tiles"));
   const ribbonPanelKeys=new Set([...adminTabs].map(key=>tabTargets.get(key)));const isRibbonPanel=n=>ribbonPanelKeys.has(n)||n.matches('[data-extra-charge-panel]');
   const extraPanels=independent().filter(n=>!isRibbonPanel(n)&&n!==venuePrep);
   if(extraPanels.length){const other=document.createElement('button');other.type='button';other.textContent='Event records';other.dataset.opsProTab='other';other.onclick=()=>showSection('other');nav.append(other);}
   const validTabs=new Set([...nav.querySelectorAll('[data-ops-pro-tab]')].map(b=>b.dataset.opsProTab));
   const groupOf=key=>adminTabs.has(key)||key==='other'?'management':'sheet';
   const preferencesKey='raga.event-ribbon.v1.'+encodeURIComponent(String(getProfile()?.id||getProfile()?.username||''))+'.'+encodeURIComponent(state.eventId);
   let remembered={};try{remembered=JSON.parse(localStorage.getItem(preferencesKey)||'{}')||{};}catch{}
   rememberSection=key=>{const group=groupOf(key);remembered={...remembered,[group]:key,last:key};try{localStorage.setItem(preferencesKey,JSON.stringify(remembered));}catch{}};
   const ribbonSwitch=document.createElement('div');ribbonSwitch.className='ops-ribbon-switch';ribbonSwitch.setAttribute('aria-label','Event navigation group');
   const groupButtons=new Map();for(const [key,label] of [['sheet','Event Sheet'],['management','Event Management']]){const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=()=>{const target=validTabs.has(remembered[key])&&groupOf(remembered[key])===key?remembered[key]:[...validTabs].find(t=>groupOf(t)===key);if(target)nav.querySelector('[data-ops-pro-tab="'+target+'"]')?.click();};ribbonSwitch.append(b);groupButtons.set(key,b);}nav.prepend(ribbonSwitch);
   const pin=document.createElement('button');pin.type='button';pin.className='ops-ribbon-pin';pin.setAttribute('aria-pressed','false');pin.setAttribute('aria-label','Keep Event Sheet sections expanded');pin.innerHTML='☰ <span>Pin sections</span>';nav.prepend(pin);
   state.eventRibbonPinned??=true;
   if(state.eventRibbonPinned)nav.setAttribute('data-ribbon-pinned','');pin.setAttribute('aria-pressed',String(!!state.eventRibbonPinned));
   pin.onclick=()=>{state.eventRibbonPinned=nav.toggleAttribute('data-ribbon-pinned');pin.setAttribute('aria-pressed',String(state.eventRibbonPinned));pin.setAttribute('aria-label',state.eventRibbonPinned?'Auto-hide Event Sheet sections':'Keep Event Sheet sections expanded');pin.querySelector('span').textContent=state.eventRibbonPinned?'Auto-hide':'Pin sections';};
   if(state.eventRibbonPinned){pin.querySelector('span').textContent='Auto-hide';pin.setAttribute('aria-label','Auto-hide Event Sheet sections');}
   nav.addEventListener('click',e=>{if(e.target.closest('[data-ops-pro-tab]')&&!nav.hasAttribute('data-ribbon-pinned'))nav.setAttribute('data-ribbon-dismissed','');if(e.detail>0)e.target.closest('button')?.blur();});nav.addEventListener('pointerleave',()=>nav.removeAttribute('data-ribbon-dismissed'));nav.addEventListener('focusin',e=>{if(e.target.matches(':focus-visible'))nav.removeAttribute('data-ribbon-dismissed');});
   for(const b of nav.querySelectorAll('[data-ops-pro-tab]'))b.dataset.ribbonGroup=groupOf(b.dataset.opsProTab);
   const managementOrder=[['CLIENT MANAGEMENT',['client-portal','tasting','client']],['FINANCE',['finance']],['APPROVAL & DOCUMENTS',['approval-department-handover','prints','other']]];
   for(const [label,keys] of managementOrder){const items=keys.map(key=>nav.querySelector('[data-ops-pro-tab="'+key+'"]')).filter(Boolean);if(!items.length)continue;const heading=document.createElement('div');heading.className='ops-ribbon-group-title';heading.dataset.ribbonGroup='management';heading.textContent=label;nav.append(heading,...items);}
   const eventIcons={
  "sheet": "M6 3h9l4 4v14H5V3h1M14 3v6h5M9 13h6m-6 4h6",
  "management": "M3 7h18v13H3zM9 7V4h6v3M3 12q9 4 18 0M12 12v3",
  "details": "M4 5h16v16H4zM8 3v4m8-4v4M4 10h16M8 14h2m4 0h2m-8 3h2",
  "menu": "M3 4v5q3 5 6 0V4M6 4v17M18 3q-6 3-5 11h5m0-11v18",
  "floor": "M3 3h18v18H3zM3 12h5m4 0h9M12 3v5m1 4v5",
  "itinerary": "M12 3a9 9 0 1 0 .01 0M12 7v5l4 2",
  "setup": "M12 6a6 6 0 1 0 .01 0M10 2h4M10 22h4M2 10v4m20-4v4M4 5l1-1m14 0 1 1M4 19l1 1m14 0 1-1",
  "drinks": "M6 3h12l-1 7a5 5 0 0 1-10 0L6 3M7 8h10m-5 7v6m-4 0h8",
  "staffing": "M9 4a3.5 3.5 0 1 0 .01 0M2 20v-1a7 6 0 0 1 14 0v1M16 5a3 3 0 0 1 0 6m2 3q4 1 4 6",
  "orders": "M4 4h16v17H4zM9 2h6v5H9zM8 12l1 1 2-3m2 2h3m-8 5h8",
  "suppliers": "M2 5h12v12H8m-4 0H2V5m12 4h4l4 5v3h-2m-4 0h-2M6 15a2 2 0 1 0 .01 0M18 15a2 2 0 1 0 .01 0",
  "arrangements": "M12 21V11M12 16Q4 16 3 11q7 0 9 5m0 3q8 0 9-6-7 0-9 6M12 11Q3 8 7 3l3 2 2-3 2 3 3-2q4 5-5 8",
  "personalisation": "M4 20l1-5L17 3l4 4L9 19zM14 6l4 4M13 21h8",
  "client-portal": "M3 4h18v14H3zM8 21h8m-4-3v3M9 11h6m-3-3 3 3-3 3",
  "tasting": "M2 18h20M4 15a8 8 0 0 1 16 0H4M12 7V4m-2 0h4",
  "client": "M12 6Q7 3 2 5v15q5-2 10 1 5-3 10-1V5Q17 3 12 6v15M5 9h4m6 0h4M5 13h4m6 0h4",
  "finance": "M17 6a5 5 0 0 0-9 3v6q0 3-3 4h14M5 12h10",
  "approval-department-handover": "M12 2l9 4v5q0 7-9 11-9-4-9-11V6zM8 12l3 3 5-6",
  "prints": "M6 8V3h12v5M6 17H2V8h20v9h-4M6 14h12v7H6zM17 11h1",
  "other": "M2 5h8l2 3h10v12H2zM2 11h20"
};
   const ribbonIcon=(button,key)=>{
    const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),line=document.createElementNS(ns,'path');
    svg.setAttribute('aria-hidden','true');svg.setAttribute('display','none');svg.setAttribute('width','22');svg.setAttribute('height','22');svg.setAttribute('viewBox','0 0 24 24');
    line.setAttribute('d',eventIcons[key]||eventIcons.sheet);svg.append(line);button.prepend(svg);
   };
   for(const [key,b] of groupButtons){b.title=b.textContent;b.setAttribute('aria-label',b.title);ribbonIcon(b,key);}
   const ribbonCounts={sheet:0,management:0};
   for(const b of nav.querySelectorAll('button[data-ops-pro-tab]')){
    const name=document.createElement('span');name.dataset.ribbonLabel='';name.textContent=b.textContent.trim();
    b.title=name.textContent;b.setAttribute('aria-label',b.title);b.replaceChildren(name);
    b.dataset.step=String(++ribbonCounts[b.dataset.ribbonGroup]).padStart(2,'0');
    ribbonIcon(b,b.dataset.opsProTab);
   }
   function updateRibbonGroup(which){const group=groupOf(which);nav.dataset.ribbonGroupActive=group;for(const [key,b] of groupButtons)b.setAttribute('aria-pressed',String(key===group));for(const node of nav.querySelectorAll('[data-ribbon-group]'))node.hidden=node.dataset.ribbonGroup!==group;}
   const tabForSection=id=>id==='information'||id==='sessions'?'details':id==='food'?'menu':id;
   const setInactive=(node,value)=>node?.toggleAttribute('data-event-inactive',!!value);
   const tiles=document.createElement("div");tiles.className="raga-tiles";main.before(tiles);
   const menuSections=['information','sessions','itinerary','setup','food','drinks','staffing','suppliers'];
   let expanded='';
   for(const id of menuSections){
    const node=section(id);if(!node)continue;
    const tile=document.createElement("button");tile.type='button';tile.dataset.tile=id;
    tile.textContent=node.querySelector('h3')?.textContent||id;
    tile.onclick=()=>{const next=expanded===id?'':id;showSection(tabForSection(id));expanded=next;for(const s of sections)if(menuSections.includes(s.dataset.docSection))setInactive(s,s.dataset.docSection!==next);setInactive(compact,![...compact.children].some(n=>!n.hasAttribute("data-event-inactive")));for(const t of tiles.children)t.setAttribute('aria-expanded',String(t.dataset.tile===next))};
    tiles.append(tile)
   }
   applyTabVisibility=which=>{
    if(!validTabs.has(which))which='details';
    const chosen=tabTargets.get(which);updateRibbonGroup(which);documentPreview?.section(groupOf(which)==='management'?'other':which);
    shell.dataset.documentView='ribbon';
    content.removeAttribute('data-event-inactive');
    for(const node of overviewOnly)setInactive(node,which!=='details');
    for(const node of sections)setInactive(node,tabForSection(node.dataset.docSection)!==which);
    expanded=menuSections.find(k=>tabForSection(k)===which)||'';
    tiles.hidden=!expanded;
    if(expanded){for(const s of sections)if(menuSections.includes(s.dataset.docSection))setInactive(s,s.dataset.docSection!==expanded);for(const t of tiles.children)t.setAttribute('aria-expanded',String(t.dataset.tile===expanded))}
    setInactive(floorContent,which!=='floor');
    setInactive(compact,![...compact.children].some(n=>!n.hasAttribute('data-event-inactive')));
    const hasForm=sections.some(n=>tabForSection(n.dataset.docSection)===which)||which==='floor';
    setInactive(main,!hasForm);
    for(const node of independent())setInactive(node,isRibbonPanel(node)?node!==chosen:which==='other'?node===venuePrep:node!==chosen);
    for(const b of nav.querySelectorAll('[data-ops-pro-tab]'))b.setAttribute('aria-current',b.dataset.opsProTab===which?'location':'false');
    const current=nav.querySelector('[aria-current="location"][data-ops-pro-tab]');
    const activeTitle=current?.querySelector('[data-ribbon-label]')?.textContent?.trim();
    requestAnimationFrame(()=>{if(current?.isConnected&&nav.scrollWidth>nav.clientWidth)nav.scrollLeft=current.offsetLeft-(nav.clientWidth-current.offsetWidth)/2;});
    if(activeTitle&&!root.hidden)document.dispatchEvent(new CustomEvent('ops:event-section-title',{detail:{title:(groupOf(which)==='management'?'Event Management · ':'')+activeTitle}}));
   };
   const requested=state.eventSectionView==='overview'?(validTabs.has(remembered.last)?remembered.last:'details'):state.eventSectionView==='summary'?'menu':state.eventSectionView==='extra-charges-post-contract-extras'?'finance':state.eventSectionView;
   state.eventSectionView=validTabs.has(requested)?requested:'details';
   applyTabVisibility(state.eventSectionView);
   if(state.eventSectionView==='menu')queueMicrotask(()=>{if(mount.isConnected&&state.eventSectionView==='menu'){applyMenuPane();activateMenu();}});
  }
  // Preserve focus for section navigation; do not jump on a background refresh.
  for(const b of nav.querySelectorAll('[data-ops-pro-tab]'))b.style.setProperty('--nav-ink',({overview:'#24527a',details:'#24527a',menu:'#21634c',summary:'#21634c',floor:'#0e7490'})[b.dataset.opsProTab]||'#24527a');

 }
 function installFollowupCalendar(root){
  if(state.mode!=="event"||!state.eventId||state.creatingEvent)return;
  const actions=root.querySelector("[data-event-top-actions]");if(!actions)return;
  const id=state.eventId,button=document.createElement("button"),panel=document.createElement("section");
  button.type="button";button.textContent="Follow-up calendar";button.setAttribute("aria-expanded","false");panel.hidden=true;
  actions.append(button);actions.closest("header").after(panel);
  let dispose;
  button.onclick=()=>{
   if(state.eventId!==id)return;
   panel.hidden=!panel.hidden;button.setAttribute("aria-expanded",String(!panel.hidden));
   dispose?.();if(panel.hidden){panel.replaceChildren();return;}
   dispose=mountFollowupCalendar(panel,async input=>{
    if(state.eventId!==id)throw Error("Selected event changed.");
    return input?call("/api/ops/followup-calendar/"+encodeURIComponent(id),"POST",input):call("/api/ops/followup-calendar/"+encodeURIComponent(id));
   },{eventLabel:event()?.no||event()?.title||id});
  };
 }
 function installTaskOverview(root){
  if(state.mode!=="event"&&state.mode!=="finance"||state.mode==="finance"&&state.financeTab!=="follow")return;
  const mode=state.mode,profile=getProfile(),layout=root.querySelector(".ops-work-layout");if(!layout)return;
  const panel=document.createElement("section"),toggle=document.createElement("button"),body=document.createElement("div");
  panel.className="ops-work-panel";toggle.type="button";toggle.textContent=mode==="finance"?"Finance tasks":"My Tasks / Event task overview";toggle.setAttribute("aria-expanded","false");body.hidden=true;
  const topActions=mode==="event"?layout.querySelector("[data-event-top-actions]"):null;
  if(topActions){panel.classList.add("ops-event-task-expanded");panel.hidden=true;panel.append(body);topActions.prepend(toggle);topActions.closest("header").after(panel);}else if(mode==="finance"){panel.append(body);body.hidden=false;layout.querySelector("[data-finance-followups]")?.append(panel);}else{panel.append(toggle,body);layout.prepend(panel);}
  let page=0,epoch=0,rangeFrom=mode==="finance"?financeRange().start||"":"",rangeTo=mode==="finance"?financeRange().end||"":"",statusFilter="all",preferencesLoaded=false,showAllCategories=false,preferredCategories=null;
  const taskURL=(p,summary=false)=>"/api/ops/tasks?view="+(mode==="finance"?"finance":"planner")+"&page="+p+(rangeFrom?"&from="+encodeURIComponent(rangeFrom):"")+(rangeTo?"&to="+encodeURIComponent(rangeTo):"")+(summary?"&summary=1":"");
  const active=()=>state.mode===mode&&getProfile()===profile&&root===host()&&!root.hidden&&panel.isConnected;
  const element=(tag,value)=>{const n=document.createElement(tag);if(value!==undefined)n.textContent=String(value??"");return n;};
  async function load(){
   const ticket=++epoch;body.replaceChildren(element("p","Loading tasks…"));
   try{
    const data=await call(taskURL(page));
    if(!active()||ticket!==epoch||body.hidden)return;
    const title=element("h3",data.scope==="assigned"?"My allotted event tasks":mode==="finance"?"Finance task overview":"Management event task overview");
    const hint=element("p",data.range.from+" to "+data.range.to+" · Linked completion from saved records. Blank deadlines are not counted as overdue.");
    rangeFrom=data.range.from;rangeTo=data.range.to;
    if(!preferencesLoaded){statusFilter=data.viewPreference?.defaultFilter||"all";preferredCategories=data.viewPreference?.categories??null;preferencesLoaded=true;}
    const filters=element("div"),from=element("input"),to=element("input"),status=element("select"),apply=element("button","Apply filters");
    filters.className="ops-work-fields";from.type=to.type="date";from.value=rangeFrom;to.value=rangeTo;from.setAttribute("aria-label","Event date from");to.setAttribute("aria-label","Event date to");
    for(const [value,label] of [["all","All open"],["overdue","Overdue"],["today","Due today"],["review","Needs review"],["no-deadline","No deadline"]]){const o=element("option",label);o.value=value;status.append(o);}
    status.value=statusFilter;status.setAttribute("aria-label","Task status filter");apply.type="button";
    for(const [label,input] of [["Event date from",from],["Event date to",to],["Task status (current page)",status]]){const l=element("label",label);l.append(input);filters.append(l);}
    apply.onclick=()=>{if(!active())return;if(!from.value||!to.value||from.value>to.value){return;}rangeFrom=from.value;rangeTo=to.value;statusFilter=status.value;page=0;void load();};filters.append(apply);const showAll=element("button","Show all tasks");showAll.type="button";showAll.onclick=()=>{if(active()){statusFilter="all";showAllCategories=true;page=0;void load();}};filters.append(showAll);if(!showAllCategories&&preferredCategories!==null)filters.append(element("p","Preferred categories are applied. Show all tasks clears the display filters."));
    const period=element("div"),aggregate=element("button","Calculate totals across date range");aggregate.type="button";
    if(data.scope==="management"){
     period.append(aggregate,element("p","Period totals cover all matching events, independent of the current-page status filter."));
     aggregate.onclick=async()=>{if(!active()||ticket!==epoch||aggregate.disabled)return;aggregate.disabled=true;const output=element("div");period.append(output);output.textContent="Calculating period totals…";
      try{
       const pages=[],first=await call(taskURL(0,true));if(!active()||ticket!==epoch||!output.isConnected)return;
       pages.push(first.summary);let nextPage=1,last=first;
       while(last.hasMore&&nextPage<25){const next=await call(taskURL(nextPage,true));if(!active()||ticket!==epoch||!output.isConnected)return;if(!sameSummaryScope(first,next,nextPage))throw Error("Planning or deadline settings changed. Refresh and recalculate.");pages.push(next.summary);last=next;nextPage++;}
       const total=combineTaskSummaries(pages),complete=!last.hasMore;
       const name=row=>row.key==="finance"?"Finance team":row.key==="finance-review"?"Finance owner needs review":row.key.startsWith("finance:")?row.ownerName||"Finance owner":row.key==="unassigned"?"Unassigned Co-Ordinator":state.events.find(e=>e.id===row.exampleEventId)?.planner||row.key.slice(8);
       const table=element("table"),head=element("thead"),hr=element("tr"),tbody=element("tbody");head.append(hr);table.append(head,tbody);
       for(const label of ["Owner","Open","Overdue","Due today","Review","No deadline"])hr.append(element("th",label));
       for(const row of total.owners){const tr=element("tr");for(const value of [name(row),row.open,row.overdue,row.dueToday,row.review,row.noDeadline])tr.append(element("td",value));tbody.append(tr);}
       const wrap=element("div");wrap.className="ops-work-grid";wrap.append(table);
       output.replaceChildren(element("strong",(complete?"Period totals":"Partial totals — narrow date range")+" · "+total.counts.open+" open · "+total.counts.overdue+" overdue · "+total.counts.dueToday+" due today"),element("p","Read "+Math.min(first.totalEvents,pages.length*first.pageSize)+" of "+first.totalEvents+" events. Live records may change during calculation."),wrap);
      }catch(e){if(active()&&ticket===epoch&&output.isConnected)output.textContent=e.message;}
      finally{if(active()&&ticket===epoch)aggregate.disabled=false;}
     };
    }
    const reminderPanel=element("div");
    if(data.canConfigureDeadlines){
     const manage=element("button","Task email reminder settings");manage.type="button";reminderPanel.append(manage);
     manage.onclick=async()=>{if(!active()||manage.disabled)return;manage.disabled=true;
      try{
       const targets=await call("/api/ops/task-email-reminders?targets=1");if(!active()||ticket!==epoch||!reminderPanel.isConnected)return;
       const target=element("select"),loadSettings=element("button","Load account settings"),fields=element("div"),message=element("p");target.setAttribute("aria-label","Reminder account");loadSettings.type="button";
       for(const user of targets.users||[]){const o=element("option",user.username);o.value=user.id;target.append(o);}
       const view=mode==="finance"?"finance":"planner";let generation=0;
       target.onchange=()=>{generation++;fields.replaceChildren();message.textContent="Load the selected account.";};
       loadSettings.onclick=async()=>{if(!active()||!fields.isConnected||!target.value)return;const seq=++generation,userId=target.value,endpoint="/api/ops/task-email-reminders?userId="+encodeURIComponent(userId)+"&view="+view;fields.textContent="Loading…";
        try{
         const p=await call(endpoint);if(!active()||seq!==generation||!fields.isConnected)return;
         const controls=element("div"),recipient=element("input"),hour=element("select"),save=element("button","Save reminder settings"),preview=element("button","Preview current counts");
         controls.className="ops-work-fields";recipient.type="email";recipient.value=p.recipient;recipient.maxLength=254;recipient.placeholder="Verified internal mailbox";
         for(let i=5;i<29;i++){const h=i%24,o=element("option",String(h).padStart(2,"0")+":00 UK");o.value=String(h);hour.append(o);}hour.value=String(p.localHour);
         const checkbox=(label,value)=>{const input=element("input"),l=element("label",label);input.type="checkbox";input.checked=value;l.prepend(input);controls.append(l);return input;};
         const enabled=checkbox("Enable daily reminder",p.enabled),weekdays=checkbox("Weekdays only",p.weekdaysOnly),overdue=checkbox("Include overdue",p.includeOverdue),today=checkbox("Include due today",p.includeToday);
         for(const [label,input] of [["Recipient",recipient],["Local send hour",hour]]){const l=element("label",label);l.append(input);controls.append(l);}
         const confirm=checkbox("I have verified that the recipient is the authorised internal mailbox for this account",false);
         const status=element("p",p.scopeChanged?"Account scope changed — review and save again before sending.":"Last run: "+(p.last?p.last.local_date+" · "+p.last.state+(p.last.reason?" · "+p.last.reason:""):"None"));
         save.type=preview.type="button";
         preview.onclick=async()=>{if(!active()||seq!==generation||preview.disabled)return;preview.disabled=true;try{const counts=await call(endpoint+"&preview=1");if(active()&&seq===generation)status.textContent="Preview only · "+(overdue.checked?counts.overdue:0)+" overdue · "+(today.checked?counts.dueToday:0)+" due today · "+counts.range.from+" to "+counts.range.to+". No email sent.";}catch(e){if(active()&&seq===generation)status.textContent=e.message;}finally{if(active()&&seq===generation)preview.disabled=false;}};
         save.onclick=async()=>{if(!active()||seq!==generation||save.disabled)return;if(enabled.checked&&(!recipient.value.trim()||!confirm.checked||!overdue.checked&&!today.checked)){status.textContent="Confirm the internal recipient and choose at least one reminder category.";return;}save.disabled=true;try{await call("/api/ops/task-email-reminders","POST",{userId,view,revision:p.revision,enabled:enabled.checked,recipient:recipient.value,localHour:Number(hour.value),weekdaysOnly:weekdays.checked,includeOverdue:overdue.checked,includeToday:today.checked,confirm:confirm.checked});if(active()&&seq===generation){message.textContent="Saved. Sending requires the separate production opt-in and cron configuration.";loadSettings.click();}}catch(e){if(active()&&seq===generation)status.textContent=e.message+" · Reload before retrying.";}};
         fields.replaceChildren(controls,status,preview,save);
        }catch(e){if(active()&&seq===generation&&fields.isConnected)fields.textContent=e.message;}
       };
       reminderPanel.append(element("p","Account-specific daily reminders · "+(targets.mailEnabled?"Runtime mail switch enabled; scheduled execution depends on deployment configuration.":"Runtime sending disabled." )+" Emails contain counts and a sign-in link only. Preview never sends email."),target,loadSettings,fields,message);
      }catch(e){if(active()&&reminderPanel.isConnected){reminderPanel.append(element("p",e.message));manage.disabled=false;}}
     };
    }
    const preferencePanel=element("div");
    if(data.canConfigureDeadlines){
     const manage=element("button","Role / user task view settings");manage.type="button";preferencePanel.append(manage);
     manage.onclick=async()=>{if(!active()||manage.disabled)return;manage.disabled=true;try{
      const targets=await call("/api/ops/task-view-preferences?targets=1");if(!active()||ticket!==epoch||!preferencePanel.isConnected)return;
      const target=element("select"),read=element("button","Load preference"),fields=element("div"),message=element("p");read.type="button";target.setAttribute("aria-label","Role or account");
      const view=mode==="finance"?"finance":"planner",validRoles=view==="finance"?["Finance","OPM"]:["Planner","GM","OPM"];
      for(const role of targets.roles.filter(r=>validRoles.includes(r))){const option=element("option","Role: "+role);option.value=JSON.stringify(["role",role]);target.append(option);}
      for(const user of targets.users||[]){const option=element("option","User: "+user.username);option.value=JSON.stringify(["user",user.id]);target.append(option);}
      let generation=0;target.onchange=()=>{generation++;fields.replaceChildren();message.textContent="Load the selected preference.";};
      read.onclick=async()=>{if(!active()||!preferencePanel.isConnected||!target.value)return;const seq=++generation,[scope,subject]=JSON.parse(target.value);fields.replaceChildren(element("p","Loading preference…"));
       try{
        const p=await call("/api/ops/task-view-preferences?scope="+encodeURIComponent(scope)+"&subject="+encodeURIComponent(subject)+"&view="+view);if(!active()||seq!==generation||!fields.isConnected)return;
        const filter=element("select"),inherit=element("input"),checks=element("div"),save=element("button","Save preference");save.type="button";filter.setAttribute("aria-label","Default task status");
        for(const [value,label] of [["","Inherit default"],["all","All open"],["overdue","Overdue"],["today","Due today"],["review","Needs review"],["no-deadline","No deadline"]]){const o=element("option",label);o.value=value;filter.append(o);}
        filter.value=p.defaultFilter??"";inherit.type="checkbox";inherit.checked=p.categories===null;
        const inheritLabel=element("label","Inherit categories");inheritLabel.prepend(inherit);
        const entries=[];for(const key of targets.categories[view]){const check=element("input"),label=element("label",key.replaceAll("-"," "));check.type="checkbox";check.checked=p.categories===null||p.categories.includes(key);label.prepend(check);checks.append(label);entries.push({key,check});}
        const sync=()=>{for(const {check} of entries)check.disabled=inherit.checked;};inherit.onchange=sync;sync();
        save.onclick=async()=>{if(!active()||seq!==generation||!fields.isConnected||save.disabled)return;save.disabled=true;try{await call("/api/ops/task-view-preferences","POST",{scope,subject,view,revision:p.revision,defaultFilter:filter.value||null,categories:inherit.checked?null:entries.filter(x=>x.check.checked).map(x=>x.key)});if(active()&&seq===generation){message.textContent="Preference saved. Reopen task overview to apply your own defaults.";read.click();}}catch(e){if(active()&&seq===generation){message.textContent=e.message+" · Reload preference before retrying.";}}};
        fields.replaceChildren(filter,inheritLabel,checks,save);
       }catch(e){if(active()&&seq===generation&&fields.isConnected)fields.textContent=e.message;}
      };
      preferencePanel.append(element("p","Display defaults only. User values override role values; inherit restores the parent default. Show all tasks remains available. No permission or completion changes."),target,read,fields,message);
     }catch(e){if(active()&&preferencePanel.isConnected){preferencePanel.append(element("p",e.message));manage.disabled=false;}}};
    }
    const financeDeadlinePanel=element("div");
    if(mode==="finance"&&data.canConfigureDeadlines){
     const manage=element("button","Finance individual deadline rules");manage.type="button";financeDeadlinePanel.append(manage);
     manage.onclick=async()=>{if(!active()||manage.disabled)return;manage.disabled=true;
      try{
       const targets=await call("/api/ops/finance-custom-deadlines?targets=1");if(!active()||ticket!==epoch||!financeDeadlinePanel.isConnected)return;
       const target=element("select"),loadRules=element("button","Load rules"),fields=element("div"),message=element("p");target.setAttribute("aria-label","Finance deadline owner");loadRules.type="button";
       const team=element("option","Finance team default");team.value=JSON.stringify(["team","Finance"]);target.append(team);
       for(const owner of targets.owners||[]){const o=element("option",owner.username);o.value=JSON.stringify(["user",owner.id]);target.append(o);}
       let generation=0;target.onchange=()=>{generation++;fields.replaceChildren();message.textContent="Load the selected rule.";};
       loadRules.onclick=async()=>{if(!active()||!fields.isConnected)return;const seq=++generation,[scope,subject]=JSON.parse(target.value);fields.textContent="Loading…";
        try{
         const rule=await call("/api/ops/finance-custom-deadlines?scope="+scope+"&subject="+encodeURIComponent(subject));if(!active()||seq!==generation||!fields.isConnected)return;
         const modeInput=element("select"),days=element("input"),save=element("button","Save deadline rule");save.type="button";days.type="number";days.min="0";days.max="365";days.step="1";days.value=String(rule.days??0);days.setAttribute("aria-label","Calendar days after task creation");modeInput.setAttribute("aria-label","Rule");
         for(const [value,label] of [...(scope==="user"?[["inherit","Inherit Finance team default"]]:[]),["none","No deadline"],["relative","Calendar days after task creation"]]){const o=element("option",label);o.value=value;modeInput.append(o);}
         modeInput.value=rule.mode;const sync=()=>{days.disabled=modeInput.value!=="relative";};modeInput.onchange=sync;sync();
         save.onclick=async()=>{if(!active()||seq!==generation||save.disabled)return;const n=modeInput.value==="relative"?Number(days.value):null;if(n!==null&&(!days.value||!Number.isInteger(n)||n<0||n>365)){message.textContent="Enter a whole number from 0 to 365.";return;}save.disabled=true;try{await call("/api/ops/finance-custom-deadlines","POST",{scope,subject,revision:rule.revision,mode:modeInput.value,days:n});if(active()&&seq===generation){message.textContent="Saved. Refresh the task overview to recalculate.";loadRules.click();}}catch(e){if(active()&&seq===generation)message.textContent=e.message+" · Reload before retrying.";}};
         fields.replaceChildren(modeInput,days,save);
        }catch(e){if(active()&&seq===generation&&fields.isConnected)fields.textContent=e.message;}
       };
       financeDeadlinePanel.append(element("p","Only custom tasks explicitly set to inherit use these rules. Fixed or intentionally blank dates are preserved. Automatic Finance extras are separate."),target,loadRules,fields,message);
      }catch(e){if(active()&&financeDeadlinePanel.isConnected){financeDeadlinePanel.append(element("p",e.message));manage.disabled=false;}}
     };
    }
    const ownerDeadlinePanel=element("div");
    if(data.canConfigureDeadlines){
     const manage=element("button","Role / Co-Ordinator deadline rules");manage.type="button";ownerDeadlinePanel.append(manage);
     manage.onclick=async()=>{if(!active()||manage.disabled)return;manage.disabled=true;
      try{
       const targets=await call("/api/ops/task-owner-deadlines?targets=1");if(!active()||ticket!==epoch||!ownerDeadlinePanel.isConnected)return;
       const target=element("select"),read=element("button","Load rules"),fields=element("div"),message=element("p");read.type="button";target.setAttribute("aria-label","Task owner");
       for(const role of targets.roles){const o=element("option","Role: "+role);o.value=JSON.stringify(["role",role]);target.append(o);}
       for(const p of targets.planners||[]){const o=element("option","Co-Ordinator contact: "+p.name);o.value=JSON.stringify(["planner",p.id]);target.append(o);}
       for(const p of targets.financeOwners||[]){const o=element("option","Finance employee: "+p.username);o.value=JSON.stringify(["finance-extra",p.id]);target.append(o);}
       let generation=0;target.onchange=()=>{generation++;fields.replaceChildren();message.textContent="Load rules for the selected owner.";};
       read.onclick=async()=>{if(!active()||!target.value||!fields.isConnected)return;const seq=++generation,[scope,subject]=JSON.parse(target.value);fields.replaceChildren(element("p","Loading rules…"));
        try{
         const p=await call(scope==="finance-extra"?"/api/ops/finance-extra-owner-rules?userId="+encodeURIComponent(subject):"/api/ops/task-owner-deadlines?scope="+encodeURIComponent(scope)+"&subject="+encodeURIComponent(subject));if(!active()||seq!==generation||!fields.isConnected)return;
         const inputs=[],save=element("button","Save owner deadline rules");save.type="button";
         const controls=element("div");controls.className="ops-work-fields";
         for(const key of p.keys){
          const label=element("label",key.replaceAll("-"," ")),basis=element("select"),days=element("input");days.type="number";days.min="0";days.max="365";days.step="1";
          const stored=p.rules[key];
          const options=[["inherit","Inherit"],["none","No deadline"],...(key.startsWith("extra-")?[["submission","Days after recorded submission / acceptance"]]:[["event","Days before event"],...(key==="staffing"?[["week-friday","Friday before operational week"]]:key==="drinks-po"?[["week-monday","Monday of operational week"]]:key==="unit-list"?[["week-tuesday","Tuesday of operational week"]]:[])])];
          for(const [value,caption] of options){const o=element("option",caption);o.value=value;basis.append(o);}
          basis.value=Object.hasOwn(p.rules,key)?stored?.basis||"none":"inherit";days.value=String(stored?.days??0);
          const sync=()=>{days.disabled=!["event","submission"].includes(basis.value);if(basis.value.startsWith("week-"))days.value="0";};basis.onchange=sync;sync();
          label.append(basis,days);controls.append(label);inputs.push({key,basis,days});
         }
         save.onclick=async()=>{if(!active()||seq!==generation||!fields.isConnected||save.disabled)return;
          const rules={};for(const {key,basis,days} of inputs){if(basis.value==="inherit")continue;if(basis.value==="none"){rules[key]=null;continue;}const n=basis.value.startsWith("week-")?0:Number(days.value);if(!days.value||!Number.isInteger(n)||n<0||n>365){message.textContent="Enter a whole number from 0 to 365.";return;}rules[key]={basis:basis.value,days:n};}
          if(!window.confirm("Apply these rules to tasks belonging to the selected owner?"))return;
          save.disabled=true;try{await call(scope==="finance-extra"?"/api/ops/finance-extra-owner-rules":"/api/ops/task-owner-deadlines","POST",scope==="finance-extra"?{userId:subject,revision:p.revision,rules}:{scope,subject,revision:p.revision,rules});if(active()&&seq===generation){message.textContent="Saved. Refresh the task overview to recalculate deadlines.";read.click();}}catch(e){if(active()&&seq===generation)message.textContent=e.message+" · Reload rules before retrying.";}
         };
         fields.replaceChildren(controls,save);
        }catch(e){if(active()&&seq===generation&&fields.isConnected)fields.textContent=e.message;}
       };
       ownerDeadlinePanel.append(element("p","Company rules → task owner role → assigned Co-Ordinator contact → event-specific override. The viewer never changes the deadline. Finance extra deadlines inherit team rules unless overridden by the assigned employee. Legacy extras without recorded source dates require review."),target,read,fields,message);
      }catch(e){if(active()&&ownerDeadlinePanel.isConnected){ownerDeadlinePanel.append(element("p",e.message));manage.disabled=false;}}
     };
    }
    const config=element("div");
    if(data.canConfigureDeadlines){
     const manage=element("button","Configure task deadlines");manage.type="button";config.append(manage);
     manage.onclick=async()=>{if(!active()||manage.disabled)return;manage.disabled=true;try{
      const settings=await call("/api/ops/task-deadlines");if(!active()||ticket!==epoch||!config.isConnected)return;
      const fields=element("div"),status=element("p"),save=element("button","Save deadline rules");save.type="button";
      const labels={"event-sheet":"Create Event Sheet",information:"Event information",sessions:"Meal setup",itinerary:"Itinerary",setup:"Hall setup",food:"Food menu",drinks:"Drinks selection",staffing:"Staffing",suppliers:"Suppliers",instructions:"Instructions",approval:"Final approval","extra-review":"Finance extra review","extra-invoice":"Finance extra invoice","drinks-po":"Drinks PO","cclg-po":"CCLG PO","linen-po":"Linen PO","furniture-po":"Furniture PO","ice-po":"Ice PO","unit-list":"UNIT List","supplier-send":"Supplier order submission","supplier-confirmation":"Supplier confirmation follow-up"};
      const inputs=[];
      for(const [key,rule] of Object.entries(settings.rules)){
       const label=element("label",labels[key]||key),basis=element("select"),days=element("input");days.type="number";days.min="0";days.max="365";days.step="1";days.value=String(rule?.days??0);
       const finance=key.startsWith("extra-");for(const [value,caption] of [["","No deadline"],...(finance?[["submission","Days after submission (awaiting submission source)"]]:[["event","Days before event"],...(key==="staffing"?[["week-friday","Friday before operational week"]]:key==="drinks-po"?[["week-monday","Monday of operational week"]]:key==="unit-list"?[["week-tuesday","Tuesday of operational week"]]:[])])]){const o=element("option",caption);o.value=value;basis.append(o);}
       basis.value=rule?.basis||"";const sync=()=>{days.disabled=!basis.value||basis.value.startsWith("week-");if(basis.value.startsWith("week-"))days.value="0";};basis.onchange=sync;sync();label.append(basis,days);fields.append(label);inputs.push({key,basis,days,sync});
      }
      fields.className="ops-work-fields";status.textContent="Rules apply to current open tasks. Finance deadlines require a recorded submission date; no date is guessed.";
      save.onclick=async()=>{if(!active()||!config.isConnected||save.disabled)return;const rules={};for(const {key,basis,days} of inputs){if(basis.value&&(!days.value||!Number.isInteger(Number(days.value))||Number(days.value)<0||Number(days.value)>365)){status.textContent="Enter a whole number between 0 and 365.";return;}rules[key]=basis.value?{basis:basis.value,days:Number(days.value)}:null;}if(!window.confirm("Apply these deadline rules to all relevant open tasks?"))return;save.disabled=true;for(const {basis,days} of inputs)basis.disabled=days.disabled=true;try{await call("/api/ops/task-deadlines","POST",{revision:settings.revision,rules});if(active()&&config.isConnected)void load();}catch(e){if(active()&&config.isConnected)status.textContent=e.message+" · Refresh before retrying.";}};config.append(fields,status,save);
     }catch(e){if(active()&&config.isConnected)config.append(element("p",e.message));manage.disabled=false;}};
    }
    const customPanel=element("div");
    if(["event","finance"].includes(mode)&&state.eventId&&!state.creatingEvent){
     const manage=element("button",mode==="finance"?"Finance custom tasks for selected event":"Custom tasks for selected event");manage.type="button";customPanel.append(manage);
     const eventId=state.eventId,endpoint="/api/ops/"+(mode==="finance"?"finance-custom-tasks/":"custom-tasks/")+encodeURIComponent(eventId);
     const current=()=>active()&&state.eventId===eventId&&ticket===epoch&&customPanel.isConnected;
     manage.onclick=async()=>{if(!current()||manage.disabled)return;manage.disabled=true;
      try{
       const data=await call(endpoint);if(!current())return;
       const list=element("div"),status=element("p");list.append(element("h3",(mode==="finance"?"Finance custom tasks · ":"Custom tasks · ")+(event()?.no||eventId)),element("p",mode==="finance"?"Finance manual tasks are separate from Co-Ordinator tasks. Completing one does not post an invoice, payment or credit, or change the financial ledger.":"Manual tasks do not change Event Sheet approval, purchase orders or automatic task completion."));
       const write=async(payload,controls)=>{if(!current())return;for(const b of controls)b.disabled=true;try{await call(endpoint,"POST",payload);if(current())void load();}catch(e){if(current())status.textContent=e.message+" · Refresh before retrying.";}};
       function editor(row){
        const section=element("div"),title=element("input"),note=element("input"),due=element("input"),save=element("button",row?"Save changes":"Add task");
        section.className="ops-work-fields";title.maxLength=160;title.placeholder="Task title";title.setAttribute("aria-label","Task title");title.value=row?.title||"";note.maxLength=500;note.placeholder="Optional note";note.setAttribute("aria-label","Task note");note.value=row?.note||"";due.type="date";due.setAttribute("aria-label","Fixed deadline");due.value=row?.due_date||"";save.type="button";if(mode==="finance"&&row?.deadline_mode==="inherit")section.append(element("p","Saving changes here switches to a fixed deadline. Use the owner rule button to restore inheritance."));
        const id=row?.id||crypto.randomUUID();save.onclick=()=>{if(!current()||save.disabled)return;if(!title.value.trim()){status.textContent="Enter a task title.";return;}void write({id,expectedRevision:row?.revision||0,action:row?"edit":"create",title:title.value,note:note.value,dueDate:due.value||null},[title,note,due,save]);};section.append(title,note,due,save);return section;
       }
       if(data.canEdit)list.append(editor(null));
       for(const row of data.tasks||[]){
        const section=element("section");section.append(element("strong",row.title),element("p",row.status+" · "+(mode==="finance"&&row.status==="pending"?(row.effectiveDueDate||"No deadline")+(row.deadline_mode==="inherit"?" (owner rule)":" (fixed)"):(row.due_date||"No deadline"))+(row.note?" · "+row.note:"")));
        if(row.status==="completed")section.append(element("p","Completion evidence: "+row.completion_evidence));
        if(mode==="finance")section.append(element("p","Owner: "+(row.assignmentNeedsReview?"Previous owner unavailable — review":row.assigneeName||"Finance team")));
        if(data.canEdit){
         if(row.status==="pending"){const edit=element("button","Edit task");edit.type="button";edit.onclick=()=>{if(!current()||edit.disabled)return;edit.disabled=true;section.append(editor(row));};section.append(edit);}
         if(mode==="finance"&&row.status==="pending"){
          const change=element("button",row.deadline_mode==="inherit"?"Restore saved fixed deadline":"Use assigned owner deadline rule");change.type="button";
          change.onclick=()=>{if(!current()||change.disabled)return;if(!window.confirm("Change deadline mode? The saved manual date is retained."))return;void write({id:row.id,expectedRevision:row.revision,action:"deadline-mode",mode:row.deadline_mode==="inherit"?"fixed":"inherit"},[change]);};section.append(change);
         }
         if(mode==="finance"&&row.status==="pending"){
          const select=element("select"),assign=element("button","Assign / transfer");select.setAttribute("aria-label","Finance task owner");assign.type="button";
          const team=element("option","Finance team — unassigned");team.value="";select.append(team);
          for(const owner of data.owners||[]){const option=element("option",owner.username);option.value=owner.id;select.append(option);}
          if(row.assignmentNeedsReview){const stale=element("option","Previous owner unavailable — select new owner");stale.value=row.assigneeUserId;stale.disabled=true;select.append(stale);}
          select.value=row.assigneeUserId||"";assign.onclick=()=>{if(!current()||assign.disabled||select.value===row.assigneeUserId)return;void write({id:row.id,expectedRevision:row.revision,action:"assign",assigneeUserId:select.value||null},[select,assign]);};section.append(select,assign);
         }
         const action=row.status==="pending"?"complete":"reopen",evidence=element("input"),button=element("button",action==="complete"?"Complete task":"Reopen task");evidence.maxLength=500;evidence.placeholder=action==="complete"?"Completion evidence":"Reason to reopen";evidence.setAttribute("aria-label",evidence.placeholder);button.type="button";button.onclick=()=>{if(!current()||button.disabled)return;if(!evidence.value.trim()){status.textContent="Enter evidence or a reason.";return;}void write({id:row.id,expectedRevision:row.revision,action,evidence:evidence.value},[button,evidence]);};section.append(evidence,button);
        }
        list.append(section);
       }
       if(!data.tasks?.length)list.append(element("p","No custom tasks yet."));
       customPanel.append(list,status);
      }catch(e){if(current()){customPanel.append(element("p",e.message));manage.disabled=false;}}
     };
    }
    const visitPanel=element("div");
    if(mode==="event"&&state.eventId&&!state.creatingEvent){
     const manage=element("button","Venue visit for selected event");manage.type="button";visitPanel.append(manage);
     const eventId=state.eventId,endpoint="/api/ops/venue-visit/"+encodeURIComponent(eventId);
     const current=()=>active()&&state.eventId===eventId&&ticket===epoch&&visitPanel.isConnected;
     manage.onclick=async()=>{if(!current()||manage.disabled)return;manage.disabled=true;
      try{
       const data=await call(endpoint);if(!current())return;
       const row=data.visit,form=element("div"),status=element("select"),date=element("input"),time=element("input"),note=element("input"),evidence=element("input"),save=element("button","Save venue visit"),message=element("p");
       form.className="ops-work-fields";
       for(const [value,label] of [["not-required","Not required"],["requested","Requested"],["booked","Booked"],["completed","Completed"]]){const o=element("option",label);o.value=value;status.append(o);}
       status.value=row?.status||"not-required";date.type="date";time.type="time";date.value=row?.visit_date||"";time.value=row?.visit_time||"";note.value=row?.note||"";evidence.value=row?.evidence||"";note.maxLength=evidence.maxLength=500;save.type="button";
       const fields=[[status,"Visit status"],[date,"Appointment date"],[time,"Appointment time"],[note,"Notes"],[evidence,"Completion evidence"]];
       for(const [input,label] of fields){const l=element("label",label);l.append(input);form.append(l);}
       const sync=()=>{const scheduled=["booked","completed"].includes(status.value);date.disabled=time.disabled=!data.canEdit||!scheduled;evidence.disabled=!data.canEdit||status.value!=="completed";status.disabled=note.disabled=!data.canEdit;save.disabled=!data.canEdit;};
       status.onchange=sync;sync();
       if(row&&row.venue_id!==data.venueId)message.textContent="The venue has changed since this visit was recorded. Reconfirm the appointment for the current venue before saving.";
       save.onclick=async()=>{if(!current()||save.disabled)return;const scheduled=["booked","completed"].includes(status.value),completed=status.value==="completed";if(scheduled&&!date.value||completed&&!evidence.value.trim()){message.textContent="Enter the appointment date and completion evidence where required.";return;}if(row&&row.venue_id!==data.venueId&&!window.confirm("Confirm this visit record applies to the current venue?"))return;save.disabled=true;for(const [input] of fields)input.disabled=true;
        try{await call(endpoint,"POST",{revision:row?.revision||0,status:status.value,date:scheduled?date.value:null,time:scheduled?time.value:"",note:note.value,evidence:completed?evidence.value:""});if(current())void load();}catch(e){if(current())message.textContent=e.message+" · Refresh before retrying.";}
       };
       if(data.canEdit)form.append(save);
       visitPanel.append(element("p","Venue visit is an internal appointment record. It does not amend the approved Event Sheet."),form,message);
      }catch(e){if(current()){visitPanel.append(element("p",e.message));manage.disabled=false;}}
     };
    }
    const supplierPanel=element("div");
    if(mode==="event"&&state.eventId&&!state.creatingEvent){
     const manage=element("button","Supplier confirmations for selected event");manage.type="button";supplierPanel.append(manage);
     const eventId=state.eventId,endpoint="/api/ops/supplier-confirmation/"+encodeURIComponent(eventId);
     const current=()=>active()&&state.eventId===eventId&&ticket===epoch&&supplierPanel.isConnected;
     manage.onclick=async()=>{if(!current()||manage.disabled)return;manage.disabled=true;
      try{
       const data=await call(endpoint);if(!current())return;
       supplierPanel.append(element("p","Current supplier-specific CCLG, Linen, Furniture and Ice orders. Email submission is not supplier acceptance. Drinks and unresolved supplier routes remain category-level."));
       if(!data.orders?.length)supplierPanel.append(element("p","No current individually resolved supplier orders."));
       for(const row of data.orders||[]){
        const section=element("section"),message=element("p");section.className="ops-work-panel";
        section.append(element("strong",row.kind+" · "+row.supplier),element("p","Email: "+(row.mailState==="submitted"?"Submitted — delivery not verified":row.mailState==="pending-review"?"Submission uncertain — check Sent Items":row.mailState==="ambiguous"?"Ambiguous legacy receipt — review Sent Items":"No matching submission recorded")+" · Confirmation: "+row.status));
        if(row.evidence)section.append(element("p","Recorded evidence: "+row.evidence));
        if(data.canEdit){
         const evidence=element("input"),button=element("button",row.status==="confirmed"?"Revoke confirmation":"Record supplier confirmation");evidence.maxLength=500;evidence.placeholder=row.status==="confirmed"?"Reason for revocation":"Supplier reply reference or confirmation evidence";evidence.setAttribute("aria-label",evidence.placeholder);button.type="button";
         button.onclick=async()=>{if(!current()||button.disabled)return;if(!evidence.value.trim()){message.textContent="Enter evidence or a reason.";return;}button.disabled=evidence.disabled=true;try{await call(endpoint,"POST",{kind:row.kind,supplierKey:row.supplierKey,orderHash:row.orderHash,expectedRevision:row.revision,action:row.status==="confirmed"?"revoke":"confirm",evidence:evidence.value});if(current())void load();}catch(e){if(current())message.textContent=e.message+" · Refresh before retrying.";}};
         section.append(evidence,button,message);
        }
        supplierPanel.append(section);
       }
      }catch(e){if(current()){supplierPanel.append(element("p",e.message));manage.disabled=false;}}
     };
    }
    const grid=element("div");grid.className="ops-work-grid";const t=element("table"),head=element("thead"),hr=element("tr"),tb=element("tbody");head.append(hr);t.append(head,tb);grid.append(t);
    for(const name of ["Event date","Event no.","Owner","Task","Due date","Status","Open"])hr.append(element("th",name));
    for(const task of (data.tasks||[]).filter(t=>taskMatchesStatus(t,statusFilter)&&(showAllCategories||preferredCategories===null||preferredCategories.includes(t.key.split(":")[0])))){const tr=element("tr");for(const value of [task.eventDate,task.eventNo,task.owner==="Finance"?(task.assignmentNeedsReview?"Finance owner needs review":task.assigneeName||"Finance team"):state.events.find(e=>e.id===task.eventId)?.planner||"Unassigned",task.label+(task.appointmentTime?" · "+task.appointmentTime:""),task.dueDate||(task.deadlineSourceMissing?"Source date not recorded":"Not set"),task.status+(task.overdue?" · Overdue":task.dueToday?" · Due today":"")])tr.append(element("td",value));const td=element("td"),btn=element("button","Open event");btn.type="button";btn.onclick=async()=>{if(!active()||btn.disabled)return;if(!window.confirm("Open the saved event record? Any unsaved changes in this workspace will be discarded."))return;await open(mode,task.eventId);};td.append(btn);if(task.canAssignExtra){
 const assign=element("button","Assign Finance owner");assign.type="button";td.append(assign);
 assign.onclick=async()=>{if(!active()||assign.disabled)return;assign.disabled=true;
  const form=element("div"),status=element("p","Loading current owner…");form.append(status);td.append(form);
  const current=()=>active()&&ticket===epoch&&form.isConnected;
  try{
   const endpoint="/api/ops/finance-extra-task/"+encodeURIComponent(task.eventId),result=await call(endpoint);if(!current())return;
   const row=result.tasks.find(r=>r.id===task.extraId);
   if(!row||row.extraRevision!==task.extraRevision||row.taskRevision!==task.extraTaskRevision){status.textContent="Extra changed. Refresh tasks before assigning.";return;}
   const select=element("select"),save=element("button","Save assignment"),cancel=element("button","Cancel");
   select.setAttribute("aria-label","Finance extra owner");save.type=cancel.type="button";
   const team=element("option","Finance team — unassigned");team.value="";select.append(team);
   for(const o of result.owners){const option=element("option",o.username);option.value=o.id;select.append(option);}
   if(row.assignmentNeedsReview){const stale=element("option","Previous owner unavailable");stale.value=row.assigneeUserId;stale.disabled=true;select.append(stale);}
   select.value=row.assigneeUserId||"";cancel.onclick=()=>{if(current()){form.remove();assign.disabled=false;}};
   save.onclick=async()=>{if(!current()||save.disabled)return;save.disabled=select.disabled=cancel.disabled=true;
    try{await call(endpoint,"POST",{id:row.id,expectedRevision:row.taskRevision,extraRevision:row.extraRevision,assigneeUserId:select.value||null});if(current())void load();}
    catch(e){if(current()){status.textContent=e.message+" · Refresh tasks before retrying.";cancel.disabled=false;}}
   };
   status.textContent="Assign or transfer this extra without changing financial records.";form.append(select,save,cancel);
  }catch(e){if(current()){status.textContent=e.message;assign.disabled=false;}}
 };
}if(task.canEditDeadline){const edit=element("button","Deadline");edit.type="button";td.append(edit);edit.onclick=()=>{if(!active()||edit.disabled)return;edit.disabled=true;const current=task.deadlineOverride||{revision:0,mode:"inherit"},form=element("div"),modeSelect=element("select"),dateInput=element("input"),daysInput=element("input"),save=element("button","Save"),cancel=element("button","Cancel"),status=element("p");for(const [value,label] of [["inherit","Company default"],["fixed","Fixed date"],["relative","Days before event"],["none","No deadline"]]){const opt=element("option",label);opt.value=value;modeSelect.append(opt);}modeSelect.setAttribute("aria-label","Deadline mode");modeSelect.value=current.mode;dateInput.type="date";dateInput.setAttribute("aria-label","Fixed deadline date");dateInput.value=current.dueDate||task.dueDate||"";daysInput.type="number";daysInput.min="0";daysInput.max="365";daysInput.step="1";daysInput.setAttribute("aria-label","Days before event");daysInput.value=String(current.daysBefore??0);save.type=cancel.type="button";const sync=()=>{dateInput.hidden=modeSelect.value!=="fixed";daysInput.hidden=modeSelect.value!=="relative";};modeSelect.onchange=sync;sync();cancel.onclick=()=>{form.remove();edit.disabled=false;};save.onclick=async()=>{if(!active()||!form.isConnected||save.disabled)return;const mode=modeSelect.value,dueDate=mode==="fixed"?dateInput.value:null,daysBefore=mode==="relative"?Number(daysInput.value):null;if(mode==="fixed"&&!dueDate||mode==="relative"&&(!daysInput.value||!Number.isInteger(daysBefore)||daysBefore<0||daysBefore>365)){status.textContent="Enter a valid deadline.";return;}save.disabled=cancel.disabled=modeSelect.disabled=dateInput.disabled=daysInput.disabled=true;try{await call("/api/ops/task-deadline-override/"+encodeURIComponent(task.eventId),"POST",{key:task.key,expectedRevision:current.revision,mode,dueDate,daysBefore});if(active()&&form.isConnected)void load();}catch(e){if(active()&&form.isConnected){status.textContent=e.message+" · Refresh before retrying.";cancel.disabled=false;}}};form.append(modeSelect,dateInput,daysInput,save,cancel,status);td.append(form);};}tr.append(td);tb.append(tr);}
    const nav=element("div");nav.className="ops-work-actions";const previous=element("button","Previous"),next=element("button","Next"),refresh=element("button","Refresh");for(const b of [previous,next,refresh])b.type="button";
    previous.disabled=page===0;next.disabled=!data.hasMore;previous.onclick=()=>{if(!previous.disabled&&active()){page--;void load();}};next.onclick=()=>{if(!next.disabled&&active()){page++;void load();}};refresh.onclick=()=>{if(active())void load();};nav.append(previous,element("span","Page "+(page+1)+" · "+data.totalEvents+" events in range"),next,refresh);
    body.replaceChildren(title,hint,filters,period,preferencePanel,ownerDeadlinePanel,financeDeadlinePanel,reminderPanel,element("p",(data.tasks||[]).length+" open task(s) · "+data.overdueOnPage+" overdue on this page."),config,customPanel,visitPanel,supplierPanel,grid,nav);
   }catch(e){if(active()&&ticket===epoch&&!body.hidden)body.replaceChildren(element("p",e.message));}
  }
  toggle.onclick=()=>{if(!active())return;body.hidden=!body.hidden;if(topActions)panel.hidden=body.hidden;toggle.setAttribute("aria-expanded",String(!body.hidden));if(!body.hidden)void load();else{epoch++;body.replaceChildren();}};
  if(mode==="finance")void load();
 }
 function render(){
  const root=host();if(!root)return;
  let html=state.mode==="dispatch"?dispatch():state.mode==="kitchen"?kitchen():state.mode==="event"?eventSheet():state.mode==="finance"?finance():routing();
  if(!root.hidden&&state.mode==="event"&&!state.eventQueue&&!state.creatingEvent&&event())onEventContext?.(event());
  if(state.mode==="dispatch")html+='<div class="ops-print-root" aria-hidden="true"></div>';
  root.innerHTML='<div class="ops-work-layout'+(state.mode==="event"?' ops-event-sheet-layout':'')+'"'+(state.mode==="dispatch"?' data-dispatch-zone="'+esc(state.zone)+'"':'')+'>'+html+'</div>';
  for(const picker of root.querySelectorAll("select[data-ops-event], select[data-temp-event]"))mountEventSelector(picker,state.events);
  if(state.mode==="dispatch"){
   const icons={"refresh":"↻","view:event":"▤","view:weekly":"▦","blue-prepare":"✓","blue-print-event":"⎙","yellow-prepare":"✓","yellow-print":"⎙","zone-save":"✓","print-a3":"⎙","yellow-open-kitchen":"✎"};
   const bar=root.querySelector(".ops-zone-tools");
   for(const b of root.querySelectorAll("button[data-ops-action]")){
    const icon=icons[b.dataset.opsAction];if(!icon||!bar)continue;
    b.title=b.textContent;b.setAttribute("aria-label",b.title);b.textContent=icon;bar.append(b);
   }
   const tools=root.querySelector(".ops-work-tools");if(tools&&bar)tools.append(bar);
  }
  if(["event","kitchen"].includes(state.mode)&&state.eventId&&!state.eventQueue){
   const banner=document.createElement("div");banner.className="ops-blue-warning";banner.setAttribute("role","alert");banner.dataset.dispatchAlert="";banner.hidden=true;
   root.querySelector(".ops-work-layout").prepend(banner);
   if(lastAlert?.profile===getProfile()&&lastAlert.id===state.eventId)paintDispatchAlert(banner,lastAlert.status);
   void checkDispatchAlert();
  }
  const newEventForm=root.querySelector('[data-ops-form="new-event"]');
  if(newEventForm){
   const name=newEventForm.elements.newVenueName,id=newEventForm.elements.newVenueId;
   updateNewVenueRegistration(newEventForm,!!name.value.trim()&&!id.value);
   name.addEventListener("input",()=>{if(name.value.trim())id.value="";updateNewVenueRegistration(newEventForm,!!name.value.trim()&&!id.value);});
  }
  if(state.mode==="dispatch"&&state.zone==="BLUE"){for(const cell of root.querySelectorAll("[data-blue-qty]")){if(state.blueChanged?.has(JSON.stringify([cell.dataset.blueQty,cell.dataset.blueEvent])))cell.closest("td")?.classList.add("ops-allocation-changed");}scheduleBluePoll();}else clearInterval(bluePoll);
  if(state.mode==="kitchen"&&state.kitchenMise){const target=root.querySelector("[data-mise-en-place]"),profile=getProfile(),week=state.week;const active=()=>target?.isConnected&&!root.hidden&&state.mode==="kitchen"&&state.kitchenMise&&state.week===week&&profile===getProfile();void loadWorkspaceModule("./mise-en-place-ui.mjs",()=>import("./mise-en-place-ui.mjs")).then(m=>{if(active())return m.mountMiseEnPlace({host:target,week,call,active});}).catch(e=>{if(active())target.textContent=e.message;});}
  if(state.mode==="kitchen"&&state.kitchenVan){const target=root.querySelector("[data-van-schedule]"),profile=getProfile(),week=state.week;const active=()=>target?.isConnected&&!root.hidden&&state.mode==="kitchen"&&state.kitchenVan&&state.week===week&&profile===getProfile();void loadWorkspaceModule("./van-schedule-ui.mjs",()=>import("./van-schedule-ui.mjs")).then(m=>{if(active())return m.mountVanSchedule({host:target,week,call,active});}).catch(e=>{if(active())target.textContent=e.message;});}
  if(state.mode==="dispatch"&&state.zone==="BLUE"){const target=root.querySelector("[data-legacy-unit-prep]"),profile=getProfile(),week=state.week;const active=()=>target?.isConnected&&!root.hidden&&state.mode==="dispatch"&&state.zone==="BLUE"&&state.week===week&&profile===getProfile();void loadWorkspaceModule("./unit-prep-legacy-ui.mjs",()=>import("./unit-prep-legacy-ui.mjs")).then(m=>{if(active())return m.mountLegacyUnitPrep({host:target,week,call,active});}).catch(e=>{if(active())target.textContent=e.message;});}
  if(state.mode==="event"&&!state.eventQueue){
   installProMenuTab(root);const eventForm=root.querySelector('[data-ops-form="event"]');if(eventForm)mountSessionCourseEditors(eventForm,{catalogue:state.sheet?.source?.serviceCatalogue||[],editable:!!state.sheet?.source&&state.sheet?.sheet?.status!=="Final"&&!state.sheet?.sheet?.plannerApproved&&!state.sheet?.sheet?.clientApproved});installInstructionEditors(root);installSectionActions(root);installCompactEventHelp(root);installDraftAutosave(root);installOperationalSchedule(root);void syncTastingPanel(root);void loadSectionProgress(root);
   const packageHost=root.querySelector("[data-event-package-picker]");
   if(packageHost&&state.eventId){
    const id=state.eventId,profile=getProfile(),sheet=state.sheet?.sheet;
    const active=()=>packageHost.isConnected&&!root.hidden&&root===host()&&state.mode==="event"&&state.eventId===id&&getProfile()===profile;
    void loadWorkspaceModule("./drinks-package-ui.mjs",()=>import("./drinks-package-ui.mjs")).then(m=>{if(active())return m.mountEventPackagePicker({host:packageHost,eventId:id,call,active,requestedCustomType:state.pendingCreateCustom?.id===id?state.pendingCreateCustom.type:"",requestedCustomSession:state.pendingCreateCustom?.id===id?state.pendingCreateCustom.session:"",locked:!!(sheet?.plannerApproved||sheet?.clientApproved||sheet?.status==="Final"),say,onApproved:async()=>{
     const fresh=await call("/api/ops/event-sheet/"+encodeURIComponent(id));if(!active())return;
     // Approval changes Planning packages, not the user's unsaved form fields.
     state.sheet=fresh;refreshSavedRevision(root,fresh.sheet);timingClean=null;
     const d=fresh.sheet?.data||{},sessions=d.eventInfo?.sessions||fresh.source?.sessions||event()?.sessions||[];
     for(const el of root.querySelectorAll("[data-inline-approved-drinks]"))el.innerHTML=drinksSessionList(sessions,d.approvedDrinksPackages);
     for(const el of root.querySelectorAll("[data-approved-drinks-session]"))el.innerHTML=drinksSessionList(sessions.filter(x=>x.name===el.dataset.approvedDrinksSession),d.approvedDrinksPackages,{itemsOnly:true});
     await loadSectionProgress(root);
    }});}).catch(e=>{if(active())packageHost.textContent=e.message;});
   }
   for(const control of root.querySelectorAll('button[data-ops-action^="print-event-sheet:"],button[data-ops-action^="seating-print-"]')){
    const label=control.textContent.trim();
    control.title=label+" — open print, PDF and Word options";control.setAttribute("aria-label",control.title);
    control.classList.add("ops-document-icon");
    control.innerHTML=documentIcon("print");
    if(control.closest("[data-event-print-options],.ops-event-version-toolbar")){
     const name=document.createElement("span");name.textContent=label.replace(/ PDF$/,"");control.append(name);
    }else if(control.closest("[data-seating-print]")||control.closest("[data-floor-print-shortcuts]")){
     const name=document.createElement("span");name.textContent=label.replace(/^Print /,"").replace(/ \(A4\)$/,"");control.append(name);
    }
   }
  }
  const allergenHost=root.querySelector("[data-current-allergen-controls]");
  if(allergenHost&&state.eventId){
   const id=state.eventId,profile=getProfile(),mode=state.mode;
   const department=allergenHost.dataset.allergenDepartment||(profile?.policyRole==="GM"?"Operations":"");
   const active=()=>allergenHost.isConnected&&root===host()&&!root.hidden&&state.mode===mode&&state.eventId===id&&getProfile()===profile;
   void loadWorkspaceModule("./menu-allergen-controls.mjs",()=>import("./menu-allergen-controls.mjs")).then(m=>{if(active())return m.mountCurrentAllergenControls({host:allergenHost,call,eventId:id,department,active});}).catch(()=>{if(active())allergenHost.textContent="Current allergen summary unavailable.";});
  }
  const changeHost=root.querySelector("[data-menu-change-notification]");
  if(changeHost&&state.eventId){const id=state.eventId,profile=getProfile();const active=()=>changeHost.isConnected&&root===host()&&!root.hidden&&state.eventId===id&&getProfile()===profile;void loadWorkspaceModule("./menu-change-controls.mjs",()=>import("./menu-change-controls.mjs")).then(m=>{if(active())return m.mountMenuChangeNotification({host:changeHost,call,eventId:id,active,onChange:()=>refresh()});}).catch(()=>{if(active())changeHost.textContent="Menu approval controls unavailable.";});}
  installTaskOverview(root);
  installFollowupCalendar(root);
  const warehouseExtra=root.querySelector("[data-finance-warehouse-review]");
  if(warehouseExtra&&state.eventId){
   const id=state.eventId,zone=state.zone,profile=getProfile();
   const active=()=>warehouseExtra.isConnected&&!root.hidden&&root===host()&&state.mode==="dispatch"&&state.eventId===id&&state.zone===zone&&getProfile()===profile;
   const path="/api/ops/warehouse/finance-extras?eventId="+encodeURIComponent(id)+"&zone="+encodeURIComponent(zone);
   const renderReview=async()=>{
    const data=await call(path);if(!active())return;
    warehouseExtra.hidden=!data.rows.length;
    warehouseExtra.innerHTML='<h3>Post-contract extras · '+esc(zone)+' review</h3>'+table(["Item","Requested qty","Review qty","Unit","Hall","Status",""],data.rows.map(r=>{
     const saved=r.review||{},enabled=data.editable&&r.status==="Confirmed",cancel=data.editable&&r.status==="Unavailable"&&r.review&&!saved.cancelled;
     return '<tr data-warehouse-finance-id="'+esc(r.extraId)+'"><td>'+esc(r.name)+'</td><td>'+esc(r.quantity)+'</td><td><input name="reviewQty" type="number" min="1" max="1000000" value="'+esc(saved.quantity??r.quantity)+'" '+(enabled?"":"disabled")+'></td><td><input name="reviewUnit" maxlength="32" value="'+esc(saved.unit||r.masterUnit||"")+'" placeholder="Unit" '+(enabled?(r.custom?"":"readonly"):"disabled")+'></td><td><select name="reviewHall" '+(enabled?"":"disabled")+'>'+opt("","Choose hall","")+(data.halls||[]).map(h=>opt(h,h,saved.hall||"")).join("")+'</select></td><td>'+esc(r.reviewStatus)+(saved.changeReason?'<small> · '+esc(saved.changeReason)+'</small>':"")+'</td><td>'+(enabled?'<button type="button" data-review-extra>'+(r.review?'Confirm amendment':'Save review')+'</button>':cancel?'<button type="button" data-review-extra data-cancel-extra>Confirm cancellation</button>':"")+'</td></tr>';
    }))+'<p class="muted">Reviewed additions appear as separate packing rows in the relevant zone. Existing source PO quantities are unchanged.</p>';
    warehouseExtra.onclick=async ev=>{
     const button=ev.target.closest("[data-review-extra]");if(!button||!active())return;
     ev.stopPropagation();const tr=button.closest("tr"),r=data.rows.find(x=>x.extraId===tr.dataset.warehouseFinanceId);
     const cancel=button.hasAttribute("data-cancel-extra");
     const reason=r.review?window.prompt(cancel?"Confirm cancellation reason (check any already picked stock before proceeding)":"Amendment reason"):"";
     if(r.review&&!reason?.trim())return;
     button.disabled=true;
     try{await call("/api/ops/warehouse/finance-extras","POST",{action:cancel?"cancel":"save",reason:reason||"",eventId:id,zone,extraId:r.extraId,sourceRevision:r.revision,expectedRevision:r.review?.reviewRevision||0,quantity:Number(tr.querySelector('[name="reviewQty"]').value),unit:tr.querySelector('[name="reviewUnit"]').value,hall:tr.querySelector('[name="reviewHall"]').value});await refresh();}
     catch(error){if(active()){showError(error);button.disabled=false;}}
    };
   };
   void renderReview().catch(error=>{if(active())warehouseExtra.textContent=error.message;});
  }
  const kitchenItems=root.querySelector("[data-kitchen-requirements]");
  if(kitchenItems?.dataset.zoneFilter){
   const matrix=root.querySelector(kitchenItems.dataset.zoneFilter==="BLUE"?".ops-blue-table":".ops-yellow-table");
   const panel=kitchenItems.closest("details");
   if(matrix?.tBodies[0]&&panel){
    const tr=matrix.tBodies[0].insertRow(0),cell=tr.insertCell();
    cell.colSpan=matrix.tHead.rows[0].cells.length;cell.append(panel);
    panel.hidden=!state.eventId;
    for(const add of matrix.querySelectorAll("[data-dispatch-category-add]")){
     add.disabled=!state.eventId;
     add.addEventListener("click",()=>{
      const category=add.dataset.dispatchCategoryAdd;
      add.closest("tr").after(tr);panel.open=true;
      kitchenItems.dataset.dispatchCategory=category;
      kitchenItems.selectDispatchCategory?.(category);
     });
    }
   }
  }
  if(kitchenItems&&state.eventId){const id=state.eventId,mode=state.mode,profile=getProfile(),active=()=>kitchenItems.isConnected&&!root.hidden&&root===host()&&state.eventId===id&&state.mode===mode&&getProfile()===profile;void loadWorkspaceModule("./kitchen-requirements-ui.mjs",()=>import("./kitchen-requirements-ui.mjs")).then(m=>{if(active())return kitchenItems.hasAttribute("data-office-requirements")?m.mountOfficeRequirements({host:kitchenItems,eventId:id,call,active,readOnly:state.sheet?.sheet?.status==="Final"||!state.sheet?.source}):m.mountKitchenRequirements({host:kitchenItems,eventId:id,call,active,readOnly:!['BLUE','YELLOW'].includes(kitchenItems.dataset.zoneFilter),zoneFilter:kitchenItems.dataset.zoneFilter||"",onSaved:async()=>{if(active()){await refresh();say("Additional items saved. Review the updated packing quantities.",true);}}});}).catch(e=>{if(active())kitchenItems.textContent=e.message;});}
  const quote=root.querySelector("[data-cclg-cost-quote]");
  if(quote&&state.eventId){
   const id=state.eventId,profile=getProfile(),active=()=>quote.isConnected&&!root.hidden&&root===host()&&state.mode==="finance"&&state.eventId===id&&getProfile()===profile;
   void loadWorkspaceModule("./cclg-cost-quote-ui.mjs",()=>import("./cclg-cost-quote-ui.mjs")).then(m=>{if(active())m.mountCclgCostQuote({host:quote,eventId:id,call,active});}).catch(e=>{if(active())quote.textContent=e.message;});
  }
  if(state.mode==="finance"){
   const rateProfile=getProfile(),rateView=()=>root.isConnected&&!root.hidden&&root===host()&&state.mode==="finance"&&getProfile()===rateProfile;
   if(rateProfile?.role==="Admin"||rateProfile?.finance||["Finance","OPM"].includes(rateProfile?.planningRole))void import("./staff-profile-ui.mjs").then(m=>{if(rateView())m.mountRateSettings(root,call,rateView);}).catch(()=>{});
   for(const [selector,flags] of [["[data-finance-po-report]",{}],["[data-finance-po-summary]",{summaryOnly:true}],["[data-finance-po-followups]",{followups:true}]]){
    const node=root.querySelector(selector),profile=getProfile(),scope=financeScope(),active=()=>node?.isConnected&&!root.hidden&&root===host()&&state.mode==="finance"&&getProfile()===profile;
    if(node)void loadWorkspaceModule("./finance-operational-ui.mjs",()=>import("./finance-operational-ui.mjs")).then(m=>{if(active())return m.mountFinancePOReport({host:node,call,active,scope,...flags});}).catch(e=>{if(active())node.textContent=e.message;});
   }
   for(const [selector,followups] of [["[data-finance-cash-summary]",false],["[data-finance-cash-followups]",true]]){
    const node=root.querySelector(selector),profile=getProfile(),scope=financeScope(),active=()=>node?.isConnected&&!root.hidden&&root===host()&&state.mode==="finance"&&getProfile()===profile;
    if(node)void loadWorkspaceModule("./finance-operational-ui.mjs",()=>import("./finance-operational-ui.mjs")).then(m=>{if(active())return m.mountCashbookSummary({host:node,call,active,scope,followups});}).catch(e=>{if(active())node.textContent=e.message;});
   }
   const node=root.querySelector("[data-event-cashbook]"),profile=getProfile(),planId=state.financePlanId,eventId=state.eventId,active=()=>node?.isConnected&&!root.hidden&&root===host()&&state.mode==="finance"&&getProfile()===profile;
   if(node)void loadWorkspaceModule("./finance-operational-ui.mjs",()=>import("./finance-operational-ui.mjs")).then(m=>{if(active())return m.mountEventCashbook({host:node,call,active,planId,eventId});}).catch(e=>{if(active())node.textContent=e.message;});
  }
  const labourWeek=root.querySelector("[data-finance-labour-week]");
  if(labourWeek){
   const profile=getProfile(),week=state.week,active=()=>labourWeek.isConnected&&!root.hidden&&root===host()&&state.mode==="finance"&&state.week===week&&getProfile()===profile;
   void loadWorkspaceModule("./department-staffing-ui.mjs",()=>import("./department-staffing-ui.mjs")).then(m=>{if(active())return m.mountWeeklyFinanceLabour({host:labourWeek,week,scope:financeScope(),call,active});}).catch(e=>{if(active())labourWeek.textContent=e.message;});
  }
  const cashbook=root.querySelector("[data-petty-cash]");
  if(cashbook){
   const profile=getProfile(),active=()=>cashbook.isConnected&&!root.hidden&&root===host()&&state.mode==="finance"&&getProfile()===profile;
   void loadWorkspaceModule("./petty-cash-ui.mjs",()=>import("./petty-cash-ui.mjs")).then(m=>{if(active())m.mountPettyCash({host:cashbook,call,active});}).catch(e=>{if(active())cashbook.textContent=e.message;});
  }
  const department=root.querySelector("[data-department-staffing]");
  if(department&&(department.dataset.staffingEvent||state.eventId)){
   const weekly=!!department.dataset.staffingEvent,id=department.dataset.staffingEvent||state.eventId,mode=department.dataset.departmentStaffing,profile=getProfile();
   const active=()=>department.isConnected&&!root.hidden&&root===host()&&(weekly?state.kitchenStaffingWeek&&state.kitchenStaffingExpanded===id:state.eventId===id)&&state.mode===mode&&getProfile()===profile;
   void loadWorkspaceModule("./department-staffing-ui.mjs",()=>import("./department-staffing-ui.mjs")).then(m=>{if(active())return m.mountDepartmentStaffing({host:department,eventId:id,mode,call,active,onSaved:weekly?async()=>{if(!active())return;const next=await call("/api/ops/kitchen/staffing-week?week="+encodeURIComponent(state.kitchenStaffingAll?"all":state.week));if(!active())return;state.kitchenStaffingData=next;const row=next.events.find(e=>e.id===id),button=department.closest(".ops-kitchen-staff-event")?.querySelector("button");if(row&&button){button.children[2].textContent="Chefs "+row.chefs+" · Porters "+row.porters;button.children[3].textContent=row.status;} }:undefined});}).catch(e=>{if(active())department.textContent=e.message;});
  }
  root.onclick=click;root.onchange=ev=>{
   if(ev.target?.hasAttribute("data-show-hidden-itinerary")){root.querySelector(".ops-itinerary-table")?.classList.toggle("show-hidden-itinerary",ev.target.checked);return;}
   const target=ev.target,row=target?.closest("[data-menu-row]");
   if(row){syncMenuCourseGate(row);if(["session","course","time"].includes(target.name))syncMenuItinerary(root);}
   if(target?.name==="itinStart")delete target.dataset.menuAutoStart;
   const timingRow=target?.closest("[data-itinerary-row],[data-shared-timing-row],[data-amendment-row]");
   if(timingRow?.dataset.requiredTiming==="bar"&&target.type==="time"){
    for(const row of root.querySelectorAll("[data-bar-leader]"))if(row.dataset.barLeader===timingRow.dataset.timingLink){
     for(const name of ["itinStart","itinEnd"])row.querySelector('[name="'+name+'"]').value=timingRow.querySelector('[name="'+name+'"]').value;
     syncOvernightControls(row);
    }
   }
   if(timingRow&&target.type==="time"){syncOvernightControls(timingRow);if(timingRow.hasAttribute("data-itinerary-row")&&!root.querySelector(".ops-itinerary-table")?.contains(document.activeElement))refreshLiveChronology(root);}
   if(target?.name==="eventSessionName"||timingRow?.hasAttribute("data-itinerary-row"))refreshMealOrder(root);
   return change(ev);
  };root.onsubmit=submit;
  if(state.mode==="event"&&!state.eventQueue)void refreshInlineMenuSummary();
  if(state.mode==="event"&&!state.eventQueue)bindFloorEditor(root,state.floorScope||{},value=>{state.floorScope=value;},(state.savedFloorAttachments||[]).filter(a=>(state.sheet?.sheet?.data?.floorAttachments||[]).some(v=>v.id===a.id)),state.eventId);
  root.oninput=ev=>{
   const menuRow=ev.target?.closest("[data-menu-row]");if(menuRow){syncMenuCourseGate(menuRow);if(ev.target.name==="time")syncMenuItinerary(root);}
   const timingRow=ev.target?.closest("[data-itinerary-row],[data-shared-timing-row],[data-amendment-row]");
   if(timingRow&&ev.target.type==="time"){if(ev.target.name==="itinStart")delete ev.target.dataset.menuAutoStart;syncOvernightControls(timingRow);}
   const extraRowElement=ev.target?.closest("[data-extra-row]");if(extraRowElement){if(!ev.target.hasAttribute("data-guest-meal"))updateExtraRow(extraRowElement);return;}
    if(ev.target?.hasAttribute("data-yellow-qty")){updateYellowDraftStatus();return;}
   if(ev.target?.hasAttribute("data-ops-dish-filter")){
    const row=ev.target.closest("[data-menu-row]");
    const select=row?.querySelector("[data-ops-dish-select]"),notice=row?.querySelector("[data-ops-dish-count]");
    const result=menuDishOptions(state.dishCatalog,ev.target.value);
    if(select)select.innerHTML=result.html;
    if(notice)notice.textContent=result.total?"Showing up to 80 of "+result.total+" matching dishes. Duplicate names require master review.":"No matching master dishes.";
    return;
   }
   const kind=ev.target?.dataset?.opsRouteFilter;
   if(kind==="product"||kind==="venue")filterRoutingOptions(kind,ev.target.value);
   if(ev.target?.hasAttribute("data-ops-yellow-search")){
    const q=ev.target.value.trim().toLowerCase();
    for(const tr of root.querySelectorAll("[data-yellow-search-row]"))
     tr.hidden=!!q&&!tr.dataset.yellowSearchRow.includes(q);
   }
  };
  if(state.mode==="dispatch"&&state.view==="weekly"&&state.zone!=="BLUE"&&state.zone!=="YELLOW")fillWeek().catch(showError);
 }
 async function open(mode,requestedEventId=""){
  const epoch=++eventLoadEpoch,profile=getProfile();
  clearInterval(bluePoll);if(state.openProfile!==profile){state.blueData=null;state.blueChanged=new Set();state.openProfile=profile;state.eventId="";}
  state.mode=mode;state.eventQueue=mode==="event"&&!requestedEventId;if(mode==="event")state.creatingEvent=false;if(mode==="kitchen"){state.kitchenSummary="today";state.kitchenTastings=false;state.kitchenYellow=false;state.kitchenStaffingWeek=false;state.kitchenVan=false;state.kitchenMise=false;}
  if(requestedEventId){state.eventId=requestedEventId;if(mode==="finance"){state.financePeriodMode="plan";state.financePlanId="";state.financeTab="event";}}
  if(mode==="dispatch"){state.zone=blueAllowed()?"BLUE":"YELLOW";state.kitchenYellow=false;state.view="weekly";state.page=0;revealHost();}
  const root=host();if(!root)return;
  root.innerHTML='<p class="notice">Loading '+esc(mode)+'…</p>';
  try{
   if(state.eventQueue){await loadEventQueue();return;}
   const x=await call("/api/ops/events");
   if(epoch!==eventLoadEpoch||state.mode!==mode||getProfile()!==profile||root.hidden)return;
   state.events=x.events||[];
   if(!state.events.some(e=>e.id===state.eventId))state.eventId=eventsThisWeek()[0]?.id||state.events[0]?.id||"";
   if(mode==="dispatch"&&event())state.week=monday(event().date);
   if(requestedEventId&&!state.events.some(e=>e.id===requestedEventId))
    throw Error("The requested Event Sheet is unavailable or not assigned to your account.");
   await refresh();
  }catch(e){if(state.mode===mode&&getProfile()===profile&&!root.hidden){showError(e);root.innerHTML='<p class="notice warning">'+esc(e.message)+'</p>';}}
 }
 async function saveBlueQuantity(target,resetAll=false,reset=false){
  if(blueBusy||!state.blueData?.canEdit){render();return;}
  if(target.validity?.badInput){render();showError(Error("Enter a valid whole packing quantity."));return;}
  const shown=state.blueData,eventId=target.dataset.blueEvent,itemId=target.dataset.blueQty||target.dataset.blueItem;
  const e=shown.events.find(x=>x.id===eventId),row=shown.rows.find(x=>x.id===itemId)||shown.catalog.find(x=>x.id===itemId);
  if(!e||(!resetAll&&!row))return;
  const line=row?.events?.[eventId],quantity=reset||resetAll||target.value===""?null:Number(target.value);
  if(quantity===null&&!resetAll&&!line?.manual&&!line?.staleOverride){render();return;}
  if(quantity!==null&&(!Number.isSafeInteger(quantity)||quantity<0||quantity>1000000)){render();showError(Error("Enter a whole packing quantity from 0 to 1,000,000."));return;}
  const halls=[...new Set(line?.allowedHalls||e.halls||[])],splits=[];
  if(quantity>0&&halls.length===1)splits.push({hall:halls[0],qty:quantity});
  else if(quantity>0&&halls.length>1){
   const cell=target.closest("td");
   if(!cell)return;
   let editor=cell.querySelector("[data-split-editor]");
   if(!editor||editor.dataset.splitEditor!==String(quantity)){
    editor?.remove();editor=document.createElement("div");editor.dataset.splitEditor=String(quantity);
    let left=quantity;
    for(const [i,hall] of halls.entries()){
     const label=document.createElement("label"),field=document.createElement("input");
     field.type="number";field.min=0;field.max=quantity;field.required=true;
     const prior=(line?.halls||[]).filter(h=>h.hall===hall).reduce((n,h)=>n+h.qty,0);
     field.value=i===halls.length-1?left:Math.min(prior,left);left-=Number(field.value);
     label.append(hall+" ",field);editor.append(label);
    }
    for(const name of ["Save split","Cancel"]){
     const b=document.createElement("button");b.type="button";b.textContent=name;
     b.onclick=()=>name==="Cancel"?render():saveBlueQuantity(target);editor.append(b);
    }
    cell.append(editor);editor.querySelector("input").focus();return;
   }
   blueBusy=true;
   let remaining=quantity;
   try{for(let i=0;i<halls.length;i++){
    const hall=halls[i];
    const input=editor.querySelectorAll("input")[i].value;
    if(!input.trim()||!Number.isSafeInteger(Number(input))||Number(input)<0||Number(input)>remaining){showError(Error("Check the hall split against the packing quantity."));return;}
    const qty=Number(input);remaining-=qty;if(qty)splits.push({hall,qty});
   }
   if(remaining){showError(Error("Hall quantities must add up to the packing quantity."));return;}
   }finally{blueBusy=false;}
  }
  const week=state.week,root=host(),profile=getProfile();blueBusy=true;target.disabled=true;
  try{
   await call("/api/ops/blue-zone?week="+encodeURIComponent(week),"POST",{action:resetAll?"reset-overrides":"set-quantity",eventId,itemId,quantity,halls:splits,reviewKey:shown.reviewKey});
   if(state.mode==="dispatch"&&state.zone==="BLUE"&&state.week===week&&root===host()&&!root.hidden&&profile===getProfile()){await refresh();say("Quantity saved. Prepare the revised dispatch before printing.",true);}
  }catch(error){if(state.mode==="dispatch"&&state.zone==="BLUE"&&state.week===week&&root===host()&&!root.hidden&&profile===getProfile()){await refresh();showError(error);}}
  finally{blueBusy=false;target.disabled=false;}
 }
 async function change(ev){
  const t=ev.target;
  if(state.mode==="finance"&&t.matches("[data-finance-period-mode],[data-finance-plan],[data-finance-month]")){if(t.matches("[data-finance-period-mode]"))state.financePeriodMode=t.value;if(t.matches("[data-finance-plan]"))state.financePlanId=t.value;if(t.matches("[data-finance-month]"))state.financeMonth=t.value||currentDate().slice(0,7);try{await refresh();}catch(e){showError(e);}return;}
  if(t.matches('[name="newVenueId"],[name="newVenueName"],[data-new-venue-mode]')){
   const form=t.closest('[data-ops-form="new-event"]');if(form){const id=form.elements.newVenueId,name=form.elements.newVenueName;
    if(t===id&&id.value)name.value="";if(t===name&&name.value.trim())id.value="";
    updateNewVenueRegistration(form,!!name.value.trim()&&!id.value);
   }return;
  }
  if(t.matches('[name="newAlcoholPackage"],[name="newSessionName"]')){
   const form=t.closest('[data-ops-form="new-event"]');if(!form)return;
   const controls=[...form.querySelectorAll('[name="newAlcoholPackage"]')];
   const shared=t.name==="newAlcoholPackage"?t.value:(controls.find(n=>!n.disabled&&n.value)?.value||"");
   for(const n of controls){const name=n.closest("tr").querySelector('[name="newSessionName"]').value.trim().toLowerCase();n.disabled=!["reception","dinner"].includes(name);n.value=n.disabled?"":shared;}
   return;
  }
  if(t.matches("[data-extra-filter]")){
   const pick=t.form.elements.operationalKey,custom=t.form.elements.customCategory;
   pick.disabled=t.value==="Finance only";pick.required=!pick.disabled;
   custom.disabled=true;custom.required=false;custom.closest("label").hidden=true;
   const items=(state.extraCatalog||[]).filter(x=>x.target===t.value);
   pick.innerHTML=opt("","Select an item","")+[...new Set(items.map(x=>x.group))].map(group=>'<optgroup label="'+esc(group)+'">'+items.filter(x=>x.group===group).map(x=>opt(x.key,x.name+" · "+x.unit,"")).join("")+'</optgroup>').join("")+((state.customCategories?.[t.value]||[]).length?opt("__custom","Custom / combined item",""):"");
   return;
  }
  if(t.matches("[data-extra-item]")){
   const custom=t.form.elements.customCategory,target=t.form.elements.operationalFilter.value,selected=t.value==="__custom";
   custom.disabled=!selected;custom.required=selected;custom.closest("label").hidden=!selected;
   custom.innerHTML=opt("","Choose item category","")+(state.customCategories?.[target]||[]).map(v=>opt(v,v,"")).join("");
   const item=(state.extraCatalog||[]).find(x=>x.key===t.value);
   if(item)t.form.elements.description.value=item.name;
   if(item?.beerKeg){
    t.form.elements.cost.value=(item.unitCostPence/100).toFixed(2);
    t.form.elements.sale.value=(item.unitSalePence/100).toFixed(2);
    t.form.elements.units.value="1";
    t.form.elements.note.value="Draught Beer Keg Package · SKU "+item.sku+" · Minimum purchase 3 kegs · Prices exclude applicable VAT.";
   }
   if(item||selected)t.form.elements.category.value=({Staffing:"Staff",Warehouse:"Equipment"})[target]||target;
   return;
  }
  if(t.matches("[data-blue-qty]")){await saveBlueQuantity(t);return;}
  if(t.matches('[name="supplierKind"]')){
   const row=t.closest("[data-supplier-row]");if(!row)return;
   const pick=row.querySelector('[name="supplierId"]'),eligible=(state.sheet?.source?.supplierDirectory||[]).filter(v=>v.categories?.includes(t.value)),previous=pick.value,kept=eligible.some(v=>v.id===previous);
   const manual=previous==="__one_time__";
   pick.innerHTML=opt("",!t.value?"Choose category first":"Choose supplier","")+opt("__one_time__","+ One-time supplier",manual?previous:"")+eligible.map(v=>opt(v.id,v.name,kept?previous:"")).join("");
   if(previous&&!kept&&!manual){for(const field of ["supplierName","supplierContact","supplierPhone","supplierEmail"])row.querySelector('[name="'+field+'"]').value="";}
   row.querySelector('[name="supplierName"]').hidden=!manual;
   return;
  }
  if(t.matches('[name="supplierId"]')){
   const row=t.closest("[data-supplier-row]"),v=state.sheet?.source?.supplierDirectory?.find(x=>x.id===t.value&&x.categories?.includes(row?.querySelector('[name="supplierKind"]')?.value));
   if(!row)return;
   const manual=t.value==="__one_time__",name=row.querySelector('[name="supplierName"]');name.hidden=!manual;
   for(const [field,key] of [["supplierName","name"],["supplierContact","contact"],["supplierPhone","phone"],["supplierEmail","email"]])row.querySelector('[name="'+field+'"]').value=v?.[key]||"";
   if(manual)name.focus();
   return;
  }
  if(t.matches('[name="supplierName"]')){
   // Explicit one-time entry is event-only, even when its name matches a master supplier.
   const row=t.closest("[data-supplier-row]");if(row){const pick=row.querySelector('[name="supplierId"]');if(!t.hidden)pick.value="__one_time__";}
   return;
  }
  if(t.matches('[name="eventType"]')){
   const root=host(),display=root?.querySelector("[data-ops-event-type-desc]");
   if(display)display.textContent=t.value?eventTypeDescription(t.value):"Select an event type to receive suggested activities";
   const couple=root?.querySelector("[data-ops-couple-fields]");
   if(couple)couple.hidden=!["Wedding","Sangeet","Engagement"].includes(t.value);
   return;
  }
  if(state.mode==="event"&&state.eventQueue){if(t.hasAttribute("data-event-queue-period")&&["week","month"].includes(t.value))state.queuePeriod=t.value;else if(t.hasAttribute("data-event-queue-date")&&/^\d{4}-\d{2}-\d{2}$/.test(t.value)&&Number.isFinite(Date.parse(t.value)))state.queueDate=t.value;else if(t.hasAttribute("data-event-queue-search"))state.queueSearch=t.value;else return;state.queuePage=0;render();return;}
   if(t.matches("[data-ops-week]")&&yellowDraftInputs().length){t.value=state.week;showError(Error("Save Yellow Zone quantities before changing week."));return;}
   if(t.matches("[data-ops-event]")&&yellowDraftInputs().length){t.value=state.eventId;showError(Error("Save Yellow Zone quantities before changing event."));return;}
   if(t.matches("[data-ops-week]")&&state.kitchenStaffingWeek){if(staffingDirty()&&!window.confirm("Discard unsaved Kitchen staffing changes?")){t.value=state.week;return;}const week=monday(t.value);if(!week){t.value=state.week;return;}state.week=week;state.kitchenStaffingAll=false;state.kitchenStaffingExpanded="";await loadKitchenStaffingWeek();return;}
   if(t.matches("[data-ops-week]")){state.week=monday(t.value);state.page=0;if(["YELLOW","BLUE"].includes(state.zone)&&state.mode==="dispatch")await refresh();else render();return;}
  if(t.matches("[data-ops-event]")){if(host()?.querySelector("[data-department-staffing]")?.hasUnsavedStaffing?.()&&!window.confirm("Discard unsaved Kitchen staffing changes?")){t.value=state.eventId;return;}state.eventId=t.value;onEventContext?.(event());if(state.mode==="dispatch"&&["BLUE","YELLOW"].includes(state.zone)){const selected=event();if(selected)state.week=monday(selected.date);state.page=0;}try{await refresh();}catch(e){showError(e)}return;}
  if(t.matches("[data-ops-settings-dept]")){state.zoneSettingDepartment=t.value;render();return;}
  if(t.hasAttribute("data-yellow-qty")){updateYellowDraftStatus();return;}
   if(t.hasAttribute("data-ops-qty")){
   if(busy)return;busy=true;
   try{
    const itemId=t.dataset.opsQty,session=t.dataset.opsSession,old=state.detail?.quantities?.find(r=>r.itemId===itemId&&r.session===session);
    const value=t.value===""?null:Number(t.value);
    if(value!==null&&(!Number.isSafeInteger(value)||value<0||value>1000000))throw Error("Enter a whole quantity between 0 and 1,000,000.");
    await call("/api/ops/kitchen/quantity","POST",{eventId:state.eventId,itemId,session,quantity:value,expectedRevision:old?.revision||0});dispatchUpdates?.postMessage("warehouse-requirements-saved");
    await loadKitchen();render();
   }catch(e){showError(e);await loadKitchen();render();}finally{busy=false;}return;
  }
  if(t.matches("[data-ops-required],[data-ops-override],[data-pack-reason]")){
   const row=t.closest("tr"),qty=row.querySelector("[data-ops-override]"),reasonInput=row.querySelector("[data-pack-reason]");
   const itemId=t.dataset.opsRequired||qty?.dataset.opsOverride,pack=state.detail?.packs?.find(p=>p.itemId===itemId);
   const required=t.hasAttribute("data-ops-required")?(t.value===""?null:t.value==="1"):pack?.required==null?null:pack.required===1;
   const prepareQty=qty?(qty.value===""?null:Number(qty.value)):pack?.prepareQty??null;
   const reason=reasonInput?reasonInput.value.trim():pack?.reason||"";
   if(t===reasonInput&&prepareQty===null)return;
   if(prepareQty!==null&&!reason){reasonInput?.setCustomValidity("Enter the reason for this pack override.");reasonInput?.reportValidity();reasonInput?.focus();return;}
   reasonInput?.setCustomValidity("");if(busy)return;busy=true;
   try{await call("/api/ops/kitchen/packing","POST",{eventId:state.eventId,itemId,required,prepareQty,reason});dispatchUpdates?.postMessage("warehouse-requirements-saved");await loadKitchen();render();}catch(e){showError(e);render();}finally{busy=false;}
  }
 }
 let autoSaving=false;
 function currentBarChoices(form){return Object.fromEntries([...form.querySelectorAll("[data-schedule-bar]")].map(r=>[r.dataset.scheduleBar,(r.matches("[data-schedule-bar-required]")?r:r.querySelector("[data-schedule-bar-required]"))?.value||""]));}
 function operationalScheduleInput(form){
  const val=(root,selector)=>root.querySelector(selector)?.value||"",rows=readEventSheetLogistics(form).itinerary,choices=currentBarChoices(form);
  const find=(kind,session)=>rows.find(r=>mandatoryTimelineKind(r)===kind&&(session===undefined||r.session===session));
  const meals=[...form.querySelectorAll("[data-event-session-row]")].filter(r=>Number(val(r,'[name="eventSessionPax"]'))>0&&val(r,'[name="eventSessionName"]').trim()).map(r=>{const session=val(r,'[name="eventSessionName"]').trim(),row=find("meal",session);return {session,start:row?.start||"",end:row?.end||""};});
  const bars=meals.map(m=>{const row=find("bar",m.session),required=choices[m.session];return {session:m.session,required:required==="yes"?true:required==="no"?false:null,...(required==="yes"?{start:row?.start||"",end:row?.end||""}:{})};});
  return {access:find("access")?.start||"",meals,bars,lastOrders:bars.some(b=>b.required)?find("last")?.start||"":"",carriages:find("carriages")?.start||"",clearance:find("clearance")?.end||""};
 }
 function scheduleComplete(schedule){const valid=v=>/^([01]\d|2[0-3]):[0-5]\d$/.test(v||"");return valid(schedule.access)&&valid(schedule.carriages)&&schedule.meals.length>0&&schedule.meals.every(x=>valid(x.start)&&valid(x.end)&&x.start!==x.end)&&schedule.bars.every(x=>x.required===false||x.required===true&&valid(x.start)&&valid(x.end)&&x.start!==x.end)&&(!schedule.bars.some(x=>x.required)||valid(schedule.lastOrders));}
 function installOperationalSchedule(root){
  const form=root.querySelector('[data-ops-form="event"]');if(!form)return;
  const update=()=>{
   const warning=form.querySelector("[data-required-timing-warning]");if(!warning)return;
   const choices=currentBarChoices(form),issues=[];
   for(const row of form.querySelectorAll("[data-itinerary-row]")){
    if(row.dataset.barLeader)continue;
    const read=name=>row.querySelector('[name="'+name+'"]'),start=read("itinStart"),end=read("itinEnd");
    const data={activity:read("itinActivity")?.value,session:read("itinSession")?.value,start:start?.value,end:end?.value,timingLink:row.dataset.timingLink};
    const kind=mandatoryTimelineKind(data);if(!kind||kind==="bar"&&choices[data.session]==="no")continue;
    for(const message of requiredTimelineWarnings([data])){
     if(kind!=="clearance"&&!data.start)issues.push({message:message+" · Start",field:start});
     if(kind==="clearance"||["bar","meal"].includes(kind)&&(!data.end||data.end===data.start))
      issues.push({message:message+" · End",field:end});
    }
   }
   for(const control of form.querySelectorAll("[data-schedule-bar-required]"))if(!control.value)issues.push({message:"Confirm bar applicability · "+control.dataset.scheduleBar,field:control,tab:"drinks"});
   fieldGuide(warning,form).update(issues);
  };
  form.refreshTimingChecks=update;
  // Moving a focused row detaches the time input and interrupts Tab navigation.
  form.addEventListener("focusout",e=>{
   const session=e.target.closest("[data-event-session-row]");
   if(session&&!session.parentNode.contains(e.relatedTarget))requestAnimationFrame(()=>{if(session.isConnected)refreshMealOrder(root);});
   const row=e.target.closest("[data-itinerary-row]");
   if(row&&!row.contains(e.relatedTarget))requestAnimationFrame(()=>{
    if(row.isConnected&&!form.querySelector(".ops-itinerary-table")?.contains(document.activeElement)){
     refreshLiveChronology(root);update();
    }
   });
  });
  form.addEventListener("input",ev=>{if(ev.target.closest("[data-itinerary-row]"))update();});
  form.addEventListener("change",ev=>{
   if(ev.target.hasAttribute("data-schedule-bar-required")){
    const control=ev.target,previous=control.dataset.previousBarChoice;
    if(previous==="yes"&&control.value==="no"&&readEventSheetLogistics(form).itinerary.some(r=>mandatoryTimelineKind(r)==="bar"&&r.session===control.dataset.scheduleBar&&(r.start||r.end))&&!window.confirm("Remove this meal's bar service timings from the draft? Other hall services will be retained.")){control.value=previous;return;}
    control.dataset.previousBarChoice=control.value;syncMenuItinerary(root);
   }
   update();
  });update();
 }
 const instructionFields={welcomeNote:"welcomeRich",signageNote:"signageRich",plannerArrangeNote:"plannerArrangeRich",specialRequests:"specialRequestsRich",runSheet:"runSheetRich",seatingNotes:"seatingNotesRich",venueNotes:"venueNotesRich",packageNotes:"packageNotesRich",supplierNotes:"supplierNotesRich"};
 function installInstructionEditors(root){
  const form=root.querySelector('[data-ops-form="event"]');if(!form)return;
  const d=state.sheet?.sheet?.data||{},locked=!state.sheet?.source||state.sheet?.sheet?.status==="Final"||state.sheet?.sheet?.plannerApproved||state.sheet?.sheet?.clientApproved;
  for(const n of form.querySelectorAll("textarea")){
   let initial=null;if(n.richEditor)continue;
   if(n.name==="hallSetupText"||n.name==="hallStage"){try{initial=JSON.parse(n.dataset.richNote||"null");}catch{}}
   else if(n.name==="mealInstruction")initial=(d.mealInstructions||[]).find(m=>m.session===n.dataset.instructionSession)?.rich||null;
   else if(Object.hasOwn(instructionFields,n.name))initial=d[instructionFields[n.name]]||null;
   else continue;
   if(locked)n.readOnly=true;mountRichNote(n,initial);
  }
 }
 function readInstructionFormats(form){
  const previous=state.sheet?.sheet?.data||{},out={};
  for(const [name,key] of Object.entries(instructionFields)){const n=form.querySelector('textarea[name="'+name+'"]');if(n?.richNote||Object.hasOwn(previous,key))out[key]=n?.richNote||null;}
  return out;
 }
 function refreshSavedRevision(root,sheet){
  if(!Number.isSafeInteger(sheet?.revision)||sheet.revision<1)return;
  const open=root.querySelector('[data-ops-action="open-local-renderer"]');
  if(open)open.dataset.opsRevision=String(sheet.revision);
  const title=root.querySelector('.ops-event-top-title');
  let badge=title?.querySelector('.ops-version-id');
  if(title&&!badge){badge=document.createElement('small');badge.className='ops-version-id';title.querySelector('h2')?.after(badge);}
  const label='R'+sheet.revision+' · '+sheet.status;
  const date=Number(sheet.updatedAt)>0?new Date(Number(sheet.updatedAt)*1000).toLocaleString('en-GB',{timeZone:'Europe/London'}):'';
  if(badge)badge.textContent=label+(date?' · '+date:'');
  const note=root.querySelector('[data-saved-sheet-version]');
  if(note)note.textContent='Version '+label+(date?' · Last modified: '+date:'');
 }
 function installDraftAutosave(root){
  const form=root.querySelector('[data-ops-form="event"]');if(!form)return;
  if(!state.sheet?.sheet?.plannerApproved&&!state.sheet?.sheet?.clientApproved&&state.sheet?.sheet?.status!=="Final")bindHallChanges(form,()=>syncMenuItinerary(root,form.menuTimingSnapshot,false));
  const editable=new Set(["information","sessions","itinerary","setup","drinks","staffing","suppliers","instructions"]);
  form.addEventListener("change",async ev=>{
   const target=ev.target,sectionNode=target.closest("[data-doc-section]");
   let section=sectionNode?.dataset.docSection;
   if(section==="personalisation")section="information";
   if(target.name==="mealInstruction"||target.name==="specialRequests")section="instructions";
   if(target.name==="hallStage")section="setup";
   // Linked menu, package selection, seating and external document actions have
   // their own revision/validation contracts. Do not write those through autosave.
   if(!editable.has(section)||!target.name||target.type==="file"||target.type==="hidden"||target.closest("[data-event-package-picker]")||target.closest("[data-shared-timing]"))return;
   const id=state.eventId,profile=getProfile(),epoch=eventLoadEpoch,sheet=state.sheet?.sheet;
   const status=form.querySelector("[data-event-save-status]");
   const note=message=>{if(status?.isConnected)status.textContent=message;};
   const active=()=>form.isConnected&&state.mode==="event"&&state.eventId===id&&profile===getProfile()&&epoch===eventLoadEpoch&&root===host()&&!root.hidden;
   if(!state.sectionProgress?.canEdit||sheet?.status==="Final")return;
   if(busy){note("Unsaved edit — use Sync & Save when the current action finishes.");return;}
   if(!target.checkValidity()){note("Check the changed field before saving.");return;}
   let data;try{data=readEventForm(form);}catch(e){note("Draft not saved: "+e.message);return;}
   busy=true;autoSaving=true;if(status)saveNotice(status,{state:"Saving…",auto:true,anchor:form.querySelector("[data-ops-sync]")});
   const priorInert=form.inert;form.inert=true;
   try{
    const saved=await call("/api/ops/event-sheet/"+encodeURIComponent(id),"POST",{expectedRevision:sheet?.revision||0,sectionSave:section,data,...(section==="itinerary"&&state.menuApprovalReview?.id===id&&state.menuApprovalReview?.revision===sheet?.revision?{expectedMenuRevision:state.menuApprovalReview.result?.revision}:{}),plannerApproved:false,clientApproved:false});
    if(!active())return;
    const fresh=await call("/api/ops/event-sheet/"+encodeURIComponent(id));if(!active())return;
    state.sheet=fresh;refreshSavedRevision(root,fresh.sheet);
    if(["information","sessions"].includes(section)){await syncSavedEventInfo(id,fresh);if(!active())return;}
    if(saved.revision!==(sheet?.revision||0))state.menuApprovalReview=null;
    await loadSectionProgress(root);if(!active())return;
    if(status)saveNotice(status,{auto:true,anchor:form.querySelector("[data-ops-sync]")});
    if(saved.revision!==(sheet?.revision||0))void refreshInlineMenuSummary();
   }catch(e){if(active())errorPopup("Draft save failed: "+e.message+" · Use Sync & Save to retry.",status);}
   finally{form.inert=priorInert;busy=false;autoSaving=false;}
  });
 }
 function installCompactEventHelp(root){
  for(const section of root.querySelectorAll('[data-doc-section]')){
   const notes=[...section.querySelectorAll(':scope > [data-event-help]')];
   const heading=section.querySelector(':scope > .ops-event-section-head,:scope > h3');
   if(!notes.length||!heading)continue;
   const help=document.createElement('details'),trigger=document.createElement('summary'),body=document.createElement('div');
   help.className='ops-heading-help';trigger.textContent='?';trigger.setAttribute('aria-label','Section help');trigger.title='Section help';body.className='ops-heading-help-body';
   help.append(trigger,body);for(const note of notes)body.append(note);
   if(heading.tagName==='H3'){const header=document.createElement('header');header.className='ops-event-section-head';heading.before(header);header.append(heading,help);}else heading.append(help);
  }
 }
 function installSectionActions(root){
  const form=root.querySelector('[data-ops-form="event"]');if(!form)return;
    const slots=["information","sessions","itinerary","setup","food","drinks","staffing","suppliers","instructions"].map(id=>[id,form.querySelector('[data-doc-section="'+id+'"]')]);
  // Fallback for the existing form when the print-layout organiser is unavailable.
  if(!slots.some(x=>x[1]))return;
  for(const [id,target] of slots.filter(([,target])=>target)){
   const bar=document.createElement("div");bar.className="ops-section-release-actions";bar.dataset.sectionActions=id;bar.textContent="Loading completion…";
   if(target){
    const heading=target.querySelector(':scope > h3'),head=document.createElement("header");head.className="ops-event-section-head";
    if(heading){heading.before(head);head.append(heading,bar);}else target.prepend(bar);
    const status=document.createElement("p");status.className="ops-event-action-status";status.dataset.sectionStatus=id;status.setAttribute("role","status");status.setAttribute("aria-live","polite");head.after(status);
   }else form.append(bar);
  }
 }
 async function loadSectionProgress(root){
  const id=state.eventId,profile=getProfile(),revision=state.sheet?.sheet?.revision||0;if(!id)return;
  state.sectionProgress=null;
  try{
   const r=await call("/api/ops/event-sections/"+encodeURIComponent(id));
   if(state.eventId!==id||profile!==getProfile()||root!==host()||(state.sheet?.sheet?.revision||0)!==revision)return;
   const p=r.events?.[0];state.sectionProgress=p;
   const scores=[],tiles=root.querySelector('.raga-tiles');
   for(const tile of tiles?.querySelectorAll('[data-tile]')||[]){
    const id=tile.dataset.tile;
    const {percent,label}=sectionProgress(p?.sections?.find(s=>s.id===id),p?.planningReadiness?.sections?.find(s=>s.id===id));
    const known=Number.isFinite(percent);
    if(known)scores.push(percent);
    tile.dataset.percent=known?percent+'%':label;
    tile.dataset.tone=!known?'neutral':percent===100?'ok':percent>=70?'info':percent>0?'warn':'bad';
    tile.title=tile.textContent+' · '+tile.dataset.percent+' · '+label;
   }
   if(tiles){
    let summary=tiles.parentElement.querySelector('.v7summary');
    if(!summary){summary=document.createElement('strong');summary.className='v7summary';tiles.before(summary)}
    summary.textContent=scores.length?Math.round(scores.reduce((a,b)=>a+b,0)/scores.length)+'% overall · '+scores.length+' sections scored equally':'Section progress unavailable'
   }
   const map={details:['information','sessions'],menu:['food','instructions'],itinerary:['itinerary'],setup:['setup'],drinks:['drinks'],staffing:['staffing'],suppliers:['suppliers'],instructions:['instructions']};
   const nav=root.querySelector(".ops-event-fixed-nav");
   for(const button of nav?.querySelectorAll('[data-ops-pro-tab]')||[]){
    const ids=map[button.dataset.opsProTab]||[];
    const progress=combinedProgress(ids.map(id=>sectionProgress(p?.sections?.find(s=>s.id===id),p?.planningReadiness?.sections?.find(s=>s.id===id))));
    button.querySelector('[data-document-progress]')?.remove();
    let name=button.querySelector('[data-ribbon-label]');
    if(!name){name=document.createElement('span');name.dataset.ribbonLabel='';name.textContent=button.textContent.trim();button.replaceChildren(name);}
    button.dataset.ribbonState=progress.state;
    button.title=name.textContent+' — '+(progress.percent===null?progress.label:progress.percent+'% · '+progress.label);
    button.setAttribute('aria-label',button.title);
    if(button.dataset.ribbonGroup==='management'){
     const sheet=state.sheet?.sheet,key=button.dataset.opsProTab;
     const label=key==='tasting'?root.querySelector('[data-live-tasting]')?.dataset.status||'Checking…':key==='approval-department-handover'?(sheet?.status==='Final'?'Final':sheet?.plannerApproved&&sheet?.clientApproved?'Approved':'Pending'):null;
     if(label){const tag=document.createElement('span');tag.dataset.documentProgress='';tag.textContent=label;button.append(tag);button.title=name.textContent+' — '+label;button.setAttribute('aria-label',button.title);}else{button.title=name.textContent;button.setAttribute('aria-label',button.title);}
     continue;
    }
    if(progress.percent===null){
     if(progress.state==='na'){const tag=document.createElement('span');tag.dataset.documentProgress='';tag.dataset.progressState='na';tag.textContent='N/A';button.append(tag);}
     continue;
    }
    const tag=document.createElement('span');tag.dataset.documentProgress='';tag.dataset.progressState=progress.state;
    const meter=document.createElement('progress');meter.max=100;meter.value=progress.percent;meter.setAttribute('aria-hidden','true');
    const value=document.createElement('span');value.textContent=progress.percent+'%';tag.append(meter,value);button.append(tag);
   }
   if(nav&&p?.planningReadiness){
    let total=root.querySelector("[data-planning-readiness]");if(!total){total=document.createElement("div");total.dataset.planningReadiness="";total.setAttribute("role","status");}
    const switcher=nav.querySelector('.ops-ribbon-switch');if(switcher)switcher.after(total);else nav.prepend(total);const ready=p.planningReadiness,percent=ready.progressPercent??ready.percent;
    const title=document.createElement('div');title.className='ops-ribbon-progress-heading';const name=document.createElement('strong');name.textContent='Planning progress';const value=document.createElement('strong');value.textContent=percent+'%';title.append(name,value);
    const meter=document.createElement('progress');meter.max=100;meter.value=percent;meter.setAttribute('aria-label','Overall planning progress');
    const count=document.createElement('small');count.textContent=ready.complete+' / '+ready.total+' sections complete';total.replaceChildren(title,meter,count);total.title="Equal-weight average of applicable saved planning checklist sections; separate from final approvals.";
   }
   const approval=[...root.querySelectorAll("h3")].find(h=>h.textContent==="Event Sheet approval / department handover")?.closest("section");
   if(approval){approval.querySelector("[data-handover-notice]")?.remove();const n=p?.handoverNotice;if(n){const note=document.createElement("p");note.dataset.handoverNotice="yes";note.className="ops-work-note";note.textContent=(n.kind==="amendment"?"Revised handover · Previous revision "+n.baseRevision+" · Affected: "+(n.affectedDepartments||[]).join(", ")+" · ":"Final handover · ")+"Revision "+n.revision+" · "+n.sections+" released section(s) / meal(s)"+(n.review?" · "+n.review+" require review":"")+". Existing issued orders are not reissued.";approval.append(note);if(p.canEdit){const venuePreview=document.createElement("a");venuePreview.textContent="Preview external venue handover";venuePreview.href="/api/ops/venue-handover-preview/"+encodeURIComponent(id)+"/"+n.revision;venuePreview.target="_blank";venuePreview.rel="noopener noreferrer";note.append(" ",venuePreview," · ");const recipientButton=document.createElement("button");recipientButton.type="button";recipientButton.textContent="Review venue recipient";note.append(recipientButton," · ");const grantButton=document.createElement("button");grantButton.type="button";grantButton.textContent="Manage venue access";note.append(grantButton," · ");grantButton.onclick=async()=>{grantButton.disabled=true;const active=()=>state.eventId===id&&profile===getProfile()&&root===host()&&note.isConnected;try{const endpoint="/api/ops/venue-handover-grant/"+encodeURIComponent(id)+"/"+n.revision;const data=await call(endpoint);if(!active())return;note.querySelector("[data-venue-grant]")?.remove();const panel=document.createElement("div"),status=document.createElement("p"),issue=document.createElement("button"),revoke=document.createElement("button");panel.dataset.venueGrant="yes";status.textContent="Venue access: "+data.status+(data.expiresAt?" · Expires "+new Date(data.expiresAt*1000).toLocaleString():"")+(data.sharingEnabled?"":" · External issuance disabled pending access-page readiness.");issue.type=revoke.type="button";issue.textContent=data.revision?"Rotate access link":"Create access link";revoke.textContent="Revoke access link";issue.disabled=!data.canIssue;revoke.disabled=!data.canRevoke;issue.onclick=async()=>{if(!active()||issue.disabled||!window.confirm("Create a new venue access link? Any previous link will be invalidated. No email is sent."))return;issue.disabled=revoke.disabled=true;try{const result=await call(endpoint,"POST",{confirm:true,expectedGrantRevision:data.revision,recipientRevision:data.recipientRevision,snapshotHash:data.snapshotHash});if(!active())return;const credentials=document.createElement("div"),url=document.createElement("input"),code=document.createElement("input"),l1=document.createElement("label"),l2=document.createElement("label");url.readOnly=code.readOnly=true;url.value=result.url;code.value=result.accessCode;l1.textContent="Access link ";l2.textContent="Separate access code ";l1.append(url);l2.append(code);credentials.append(l1,l2);status.textContent="Link created. Copy credentials now and deliver the code separately. Reopen to revoke or rotate.";panel.append(credentials);const mail=document.createElement("button"),mailPanel=document.createElement("div");mail.type="button";mail.textContent="Preview venue email";panel.append(mail,mailPanel);const token=new URL(result.url,location.origin).hash.slice(1);const mailEndpoint="/api/ops/venue-handover-mail/"+encodeURIComponent(id)+"/"+n.revision;mail.onclick=async()=>{if(!active()||!panel.isConnected||mail.disabled)return;mail.disabled=true;mailPanel.replaceChildren();try{const draft=await call(mailEndpoint,"POST",{action:"preview",token});if(!active()||!panel.isConnected)return;const pre=document.createElement("pre"),send=document.createElement("button"),mailStatus=document.createElement("p");pre.textContent="To: "+draft.to+"\nFrom: "+(draft.from||"Not configured")+"\nSubject: "+draft.subject+"\n\n"+draft.body;send.type="button";send.textContent="Send reviewed venue email";send.disabled=draft.state!=="not-sent"||!draft.from;mailStatus.textContent=draft.state+" · The access code is NOT included. Provide it through a separate verified channel.";send.onclick=async()=>{if(!active()||!panel.isConnected||send.disabled||!window.confirm("Send the reviewed access link to "+draft.to+"? The separate code will not be emailed."))return;send.disabled=mail.disabled=true;try{await call(mailEndpoint,"POST",{action:"send",token,reviewKey:draft.reviewKey,confirm:true});if(active()&&panel.isConnected)mailStatus.textContent="Submitted to Gmail — delivery not verified. Provide the access code separately.";}catch(e){if(active()&&panel.isConnected)mailStatus.textContent=e.message+" · Check Sent Items if submission is uncertain.";}finally{mail.disabled=false;}};mailPanel.append(pre,mailStatus,send);}catch(e){if(active()&&panel.isConnected)mailPanel.textContent=e.message;}finally{mail.disabled=false;}};}catch(e){if(active())status.textContent=e.message+" · Reopen to refresh.";}};revoke.onclick=async()=>{if(!active()||revoke.disabled||!window.confirm("Revoke the current venue access link?"))return;issue.disabled=revoke.disabled=true;try{await call(endpoint,"POST",{action:"revoke",confirm:true,expectedGrantRevision:data.revision});if(active())status.textContent="Access revoked. Reopen to refresh.";}catch(e){if(active())status.textContent=e.message+" · Reopen to refresh.";}};panel.append(status,issue,revoke);note.append(panel);}catch(e){if(active())say(e.message);}finally{grantButton.disabled=false;}};recipientButton.onclick=async()=>{recipientButton.disabled=true;const active=()=>state.eventId===id&&profile===getProfile()&&root===host()&&note.isConnected;try{const endpoint="/api/ops/venue-handover-recipient/"+encodeURIComponent(id)+"/"+n.revision;const data=await call(endpoint);if(!active())return;note.querySelector("[data-venue-recipient-review]")?.remove();const panel=document.createElement("div");panel.dataset.venueRecipientReview="yes";const label=document.createElement("label"),input=document.createElement("input"),review=document.createElement("button"),revoke=document.createElement("button"),status=document.createElement("p");label.textContent="Event-specific venue email ";input.type="email";input.maxLength=254;input.value=data.recipient;label.append(input);review.type=revoke.type="button";review.textContent="Save reviewed recipient";revoke.textContent="Revoke recipient review";status.textContent=data.status+" · External sharing disabled. Review the current preview and confirm the venue address before saving.";const lock=busy=>{input.disabled=busy;review.disabled=busy||!data.snapshotHash;revoke.disabled=busy||!data.revision||data.status==="revoked";};lock(false);review.onclick=async()=>{if(!active()||review.disabled||!input.value||!input.checkValidity())return;if(!window.confirm("Confirm you reviewed the current venue document and verified the intended venue recipient address? This does not send email or grant access."))return;lock(true);try{await call(endpoint,"POST",{action:"review",expectedRevision:data.revision,snapshotHash:data.snapshotHash,recipient:input.value.trim(),confirm:true});if(active())status.textContent="Recipient reviewed. No access granted or email sent. Reopen to change or revoke.";}catch(e){if(active())status.textContent=e.message+" · Reopen to refresh.";}finally{if(active()){input.disabled=review.disabled=revoke.disabled=true;}}};revoke.onclick=async()=>{if(!active()||revoke.disabled||!window.confirm("Revoke the saved venue recipient review?"))return;lock(true);try{await call(endpoint,"POST",{action:"revoke",expectedRevision:data.revision,confirm:true});if(active())status.textContent="Recipient review revoked. Reopen to review again.";}catch(e){if(active())status.textContent=e.message+" · Reopen to refresh.";}finally{if(active()){input.disabled=review.disabled=revoke.disabled=true;}}};panel.append(label,review,revoke,status);note.append(panel);}catch(e){if(active())say(e.message);}finally{recipientButton.disabled=false;}};const link=document.createElement("button");link.type="button";link.textContent="Preview departmental emails";note.append(" ",link);link.onclick=async()=>{link.disabled=true;try{const preview=await call("/api/ops/handover-email-preview/"+encodeURIComponent(id)+"/"+n.revision);if(state.eventId!==id||profile!==getProfile()||root!==host())return;note.querySelector("[data-handover-email-preview]")?.remove();const details=document.createElement("div");details.dataset.handoverEmailPreview="yes";details.textContent=preview.drafts.length?"Review departmental emails before submission.":"No released departments have configured email recipients.";for(const draft of preview.drafts){const section=document.createElement("details"),head=document.createElement("summary"),body=document.createElement("pre"),a=document.createElement("a");head.textContent=draft.department+" · "+draft.to;body.textContent=draft.subject+"\n\n"+draft.body;section.append(head,body);if(draft.path){a.textContent="Open authenticated handover";a.href=draft.path;a.target="_blank";a.rel="noopener noreferrer";section.append(a);}else if(draft.reviewOnly){const warning=document.createElement("p");warning.textContent="Action required — no current released departmental document.";section.append(warning);}const status=document.createElement("p"),send=document.createElement("button");send.type="button";send.textContent="Send "+draft.department+" email";const states={"submitted":"Submitted to Gmail — delivery not verified.","pending-review":"Submission uncertain — check Sent Items before retrying.","not-sent":draft.from?"From: "+draft.from:"Connect Gmail in Admin Email Configuration."};status.textContent=states[draft.state]||"Status unavailable";send.disabled=draft.state!=="not-sent"||!draft.from;send.onclick=async()=>{if(send.disabled||state.eventId!==id||profile!==getProfile()||root!==host())return;if(!window.confirm("Submit "+draft.department+" handover email to "+draft.to+" from "+draft.from+"?"))return;send.disabled=true;try{await call("/api/ops/handover-email-send/"+encodeURIComponent(id)+"/"+n.revision,"POST",{department:draft.department,reviewKey:draft.reviewKey,confirm:true});status.textContent="Submitted to Gmail — delivery not verified.";}catch(e){status.textContent=e.message+" · Refresh preview before retrying; check Sent Items if uncertain.";}};section.append(status,send);details.append(section);}note.append(details);}catch(e){say(e.message);}finally{link.disabled=false;}};}}}
   for(const bar of root.querySelectorAll("[data-section-actions]")){
    bar.replaceChildren();const m=p?.sections?.find(s=>s.id===bar.dataset.sectionActions);
    const navButton=root.querySelector('[data-ops-pro-tab="'+({information:'details',sessions:'details',food:'menu'}[bar.dataset.sectionActions]||bar.dataset.sectionActions)+'"]');
    if(navButton&&m){const readiness=p?.planningReadiness?.sections?.find(s=>s.id===m.id);const sectionState=readiness?readiness.state==='na'?'empty':readiness.state:m.status==='Complete'?'complete':m.contentPresent||m.status!=='Pending'?'progress':'empty';const tile=root.querySelector('[data-tile="'+m.id+'"]');if(tile)tile.dataset.status=({complete:'Complete',progress:'In progress',empty:'Not started'})[sectionState]||'Optional';if(bar.dataset.sectionActions==='sessions'){const prior=navButton.dataset.sectionState;navButton.dataset.sectionState=prior===sectionState?sectionState:'progress';}else navButton.dataset.sectionState=sectionState;}
    const label=document.createElement("strong");label.textContent=m?m.label+" · "+(m.status==="Complete"?"Y":"N"):"Progress unavailable";if(m){const readiness=p?.planningReadiness?.sections?.find(s=>s.id===m.id);label.textContent=readiness?({complete:"Complete",progress:"In progress",empty:"Not started",na:"Optional / not applicable"}[readiness.state]):m.status;label.title=label.textContent;label.dataset.completion=readiness?readiness.state==="complete"?"Y":"N":m.status==="Complete"?"Y":"N";}bar.append(label);
    if(!m||!p.canEdit)continue;

    const names=(m.units||[]).map(u=>u.label+" · "+(u.status==="Complete"?"Y":"N"));
    if(names.length){label.title=m.status+" — "+names.join("; ");label.setAttribute("aria-label",label.title);}
    // Final dual approval already creates departmental handover records. Retain the legacy API for historical releases, not a section-level action.
   }
   root.querySelector("[data-event-package-picker]")?.refreshPackageIndicators?.();
  }catch(e){if(state.eventId===id&&root===host())for(const bar of root.querySelectorAll("[data-section-actions]"))bar.textContent="Section actions unavailable: "+(e.message||String(e))+". Refresh the event.";}
 }
 function yellowDraftInputs(){
  const detail=state.yellowEvent;if(!detail?.editable||detail.eventId!==state.eventId)return [];
  return [...(host()?.querySelectorAll("[data-yellow-qty]:not(:disabled)")||[])].filter(t=>{
   const prior=detail.quantities?.find(x=>x.itemId===t.dataset.yellowQty&&x.session===t.dataset.yellowSession);
   return t.validity?.badInput||t.value!==String(prior?.quantity??"");
  });
 }
 function updateYellowDraftStatus(){
  const n=yellowDraftInputs().length,region=host()?.querySelector("[data-yellow-save-status]");if(region)region.textContent=n?n+" unsaved quantity changes":"No unsaved changes";
 }
 async function saveYellowDraft(button){
  if(busy)return;
  const eventId=state.eventId,detail=state.yellowEvent,profile=getProfile(),mode=state.mode,zone=state.zone,root=host();
  const active=()=>state.eventId===eventId&&state.mode===mode&&state.zone===zone&&getProfile()===profile&&host()===root;
  if(!eventId||detail?.eventId!==eventId||detail.editable!==true)throw Error("Yellow Zone editing permission is required. Refresh and select the event.");
  const edits=yellowDraftInputs().map(t=>{const id=t.dataset.yellowQty,session=t.dataset.yellowSession,prior=detail.quantities?.find(x=>x.itemId===id&&x.session===session),value=t.value===""?null:Number(t.value);
   if(t.validity?.badInput||value!==null&&(!Number.isSafeInteger(value)||value<0||value>1000000))throw Error("Enter a whole quantity from 0 to 1,000,000.");
   return {t,id,session,prior,value};});
  if(!edits.length){say("No quantity changes to save.",true);return;}
  busy=true;button.disabled=true;const inputs=[...root.querySelectorAll("[data-yellow-qty]:not(:disabled)")];for(const t of inputs)t.disabled=true;
  let saved=0;try{
   for(const {id,session,prior,value} of edits){
    if(!active())throw Error("Selected event changed. Remaining quantities were not saved.");
    const result=await call("/api/ops/yellow/quantity","POST",{eventId,itemId:id,session,quantity:value,expectedRevision:prior?.revision||0});dispatchUpdates?.postMessage("warehouse-requirements-saved");
    detail.quantities=[...(detail.quantities||[]).filter(q=>q.itemId!==id||q.session!==session),{eventId,itemId:id,session,quantity:value,revision:result.revision}];saved++;
   }
   if(active()){await refresh();if(active())say("Yellow Zone quantities saved.",true);}
  }catch(e){if(active())throw Error(saved+" of "+edits.length+" changes saved. Remaining entries retained; "+(e.message||e)+". Review conflicts before refreshing.");}
  finally{busy=false;button.disabled=false;for(const t of inputs)t.disabled=false;if(active())updateYellowDraftStatus();}
 }
 async function click(ev){
  const b=ev.target.closest("[data-ops-action]");if(!b)return;
  const a=b.dataset.opsAction;
  if(autoSaving)return;
  if(a==="sheet-history"){
   const currentEvent=event();
   const path="/api/ops/event-sheet/"+encodeURIComponent(currentEvent.id)+"?history=";
   const dialog=document.createElement("dialog");
   dialog.className="sheet-history";dialog.style.cssText="width:min(960px,96vw);max-height:90dvh;border:1px solid #cbb26b;border-radius:12px;color:#153e35";
   dialog.innerHTML='<button type="button" style="float:right">Close</button><button type="button" data-compare-print>Print comparison</button><h2>Event Sheet · Version history</h2><div style="display:flex;gap:10px;flex-wrap:wrap"><label>From <select></select></label><label>To <select></select></label><label><input type="checkbox" checked> Changes only</label></div><section aria-live="polite"></section>';
   document.body.append(dialog);dialog.onclose=()=>dialog.remove();dialog.querySelector("button").onclick=()=>dialog.close();dialog.showModal();
   dialog.querySelector("h2").textContent+=" · "+[currentEvent.no,currentEvent.title].filter(Boolean).join(" · ");
   dialog.querySelector("[data-compare-print]").onclick=()=>window.print();
   const [from,to]=dialog.querySelectorAll("select"),out=dialog.querySelector("section"),only=dialog.querySelector("input");
   let sequence=0;
   try{
    const {versions}=await call(path);
    if(!versions.length){out.textContent="No saved versions yet.";return}
    for(const v of versions)for(const sel of [from,to]){
     sel.style.maxWidth="min(380px,75vw)";
     sel.add(new Option("R"+v.revision+" · "+v.status+" · "+v.author+" · "+new Date(v.updated_at*1000).toLocaleString("en-GB",{timeZone:"Europe/London"}),v.revision));
    }
    from.add(new Option("Empty sheet",""));from.selectedIndex=1;
    const read=async rev=>rev?(await call(path+rev)).data:{};
    async function compare(){
     const n=++sequence;out.textContent="Loading versions…";
     try{
      const [before,after]=await Promise.all([read(from.value),read(to.value)]);
      if(n!==sequence||!dialog.open)return;
      const rows=[];
      function visit(x,y,key){
       if(only.checked&&JSON.stringify(x)===JSON.stringify(y))return;
       if([x,y].some(v=>v&&typeof v==="object")&&[x,y].every(v=>v==null||typeof v==="object")){
        for(const k of new Set([...Object.keys(x||{}),...Object.keys(y||{})]))visit(x?.[k],y?.[k],key+(key?" › ":"")+(/^\d+$/.test(k)?Number(k)+1:k.replace(/[A-Z]/g,c=>" "+c.toLowerCase())));
       }else{
        const val=v=>esc(String(v??"—").replace(/^data:.*$/s,"[Attachment]"));
        rows.push('<tr style="background:'+(x===y?"white":"#fff5d7")+'"><th>'+esc(key)+'</th><td>'+val(x)+'</td><td>'+val(y)+'</td></tr>');
       }
      }
      visit(before,after,"");
      out.innerHTML=rows.length?'<table style="table-layout:fixed;width:100%;overflow-wrap:anywhere;white-space:pre-wrap"><thead><tr><th>Field</th><th>Before</th><th>After</th></tr></thead><tbody>'+rows.join("")+'</tbody></table>':"No field changes.";
     }catch(err){out.textContent=err.message}
    }
    dialog.onchange=compare;await compare();
   }catch(err){out.textContent=err.message}
   return;
  }
  if(a==="review-sheet-approval"&&state.mode==="kitchen"){
   const id=event()?.id;
   if(!id||!$("open-ops-event-sheet")||$("open-ops-event-sheet").hidden)return;
   showWorkspace("ops-event-workspace");
   await open("event",id);
   if(state.mode!=="event"||state.eventId!==id)return;
   const target=host()?.querySelector('[data-ops-pro-tab="approval-department-handover"]');
   if(!target||target.disabled){say("Approval is unavailable for this event or account.");return;}
   target.click();
   const panel=Array.from(host().querySelectorAll('h3')).find(h=>h.textContent==="Event Sheet approval / department handover")?.closest("section");
   const focus=panel?.querySelector('form[data-ops-form="client-approve"] textarea:enabled, form[data-ops-form="client-approve"] input:enabled:not([type=hidden])')||panel?.querySelector("h3")||target;
   requestAnimationFrame(()=>{
    if(!focus.isConnected)return;
    if(focus.tagName==="H3")focus.tabIndex=-1;
    focus.focus({preventScroll:true});focus.scrollIntoView({block:"center"});
    focus.animate([{outline:"4px solid #b54708"},{outline:"3px solid #d09b38"}],{duration:3000});
   });
   return;
  }
  if((a==="refresh"||a==="kitchen-tastings"||a==="kitchen-overview"||a.startsWith("kitchen-dispatch:")||a==="kitchen-staffing-expand"||a==="kitchen-staffing-week"||a==="kitchen-van"||a==="kitchen-mise"||a.startsWith("kitchen-staff-period:"))&&state.mode==="kitchen"&&staffingDirty()&&!window.confirm("Discard unsaved Kitchen staffing changes?"))return;
  try{
   if(state.mode==="finance"&&a.startsWith("finance-tab:")){state.financeTab=a.slice(12);await refresh();return;}
   if(state.mode==="finance"&&a==="finance-event"){state.eventId=b.dataset.eventId;state.financeTab="event";await refresh();return;}
   if(a==="basic-menu"){const target=document.getElementById("open-basic-menu");if(target&&!target.hidden)target.click();return;}
   if(a==="queue-back"){if(host()?.querySelector('[data-ops-form="event"]')&&!window.confirm("Return to Event Sheets? Unsaved edits will be discarded."))return;await open("event");return;}
   if(state.mode==="event"&&state.eventQueue){
    if(a==="refresh"){await loadEventQueue();return;}
    if(a.startsWith("queue-filter:")){const key=a.split(":")[1];if(["all","new","draft","approval","final"].includes(key)){state.queueFilter=key;state.queuePage=0;render();}return;}
    if(a.startsWith("queue-page:")){state.queuePage+=a.endsWith(":next")?1:-1;render();return;}
    if(a==="queue-open"||a==="queue-staffing"){const e=state.queueEvents.find(x=>x.id===b.dataset.eventId);if(!e)return;if(a==="queue-open"&&e.canEdit)await open("event",e.id);else if(a==="queue-staffing"&&canEventTask("staffing",e))await openEventTask("staffing",e);return;}
    if(a==="queue-create"&&state.queueCanCreate){state.eventQueue=false;state.eventId="";state.events=[];state.creatingEvent=true;state.createDraft=null;state.createOptions=null;await refresh();return;}
    return;
   }
   if(a==="apply-guest-extra"){
    if(busy)return;
    const row=b.closest("[data-extra-row]"),extra=state.extras.find(x=>x.id===row?.dataset.extraRow),source=state.sheet?.source,sheet=state.sheet?.sheet;
    if(!extra||extra.guestApplication||!source||!sheet)return;
    const sessions=[...row.querySelectorAll("[data-guest-meal]:checked")].map(n=>n.value);
    if(!sessions.length)throw Error("Select at least one applicable meal.");
    const grid=row.closest('[data-ops-form="extras-grid"]');
    if(grid&&extraEdits(grid).length)throw Error("Save all Extra Charges first.");
    const preview=sessions.map(name=>{const s=source.sessions.find(x=>x.name===name);return name+": "+s.pax+" → "+(Number(s.pax)+extra.quantity);}).join("\n");
    if(!window.confirm("Apply this accepted guest addition once? Check that these guests have not already been added manually. Save other Event Sheet edits first; continuing reloads the Event Sheet.\n\n"+preview))return;
    const eventId=state.eventId,profile=getProfile(),root=host(),active=()=>state.eventId===eventId&&profile===getProfile()&&root===host();
    busy=true;b.disabled=true;
    try{
     await call("/api/ops/finance/extras/"+encodeURIComponent(extra.id)+"/apply-guests","POST",{sessions,confirm:true,expectedExtraRevision:extra.revision,expectedSheetRevision:sheet.revision,expectedPlanningRevision:source.sharedTiming?.planningRevision});
     if(active()){await loadEvents();await refresh();if(active())say("Additional guests applied. Review affected POs, staffing and dispatch before issue.",true);}
    }finally{busy=false;b.disabled=false;}
    return;
   }
   if(["add-extra-row","add-extra-guests","remove-extra-row"].includes(a)){
    if(busy)return;
    const form=b.closest('[data-ops-form="extras-grid"]');if(!form||!state.sheet?.source)return;
    if(a==="remove-extra-row"){const row=b.closest("[data-extra-row]");if(row?.dataset.extraRow.startsWith("new-"))row.remove();}
    else{const tbody=form.querySelector("tbody");if(!tbody)return;tbody.querySelector('tr:not([data-extra-row])')?.remove();tbody.insertAdjacentHTML("beforeend",extraRow(null,a==="add-extra-guests"?"Guests":"Other"));updateExtraRow(tbody.lastElementChild);}
    return;
   }
   if(a==="proposal-beer-kegs"){
    const id=state.eventId,root=host(),profile=getProfile();
    const grid=root.querySelector('[data-ops-form="extras-grid"]');
    if(grid&&extraEdits(grid).length)throw Error("Save Extras before reviewing proposal add-ons.");
    const result=await call("/api/ops/finance/beer-keg-proposal?eventId="+encodeURIComponent(id));
    if(state.eventId!==id||root!==host()||profile!==getProfile())return;
    const dialog=document.createElement("dialog");dialog.className="sheet-history";
    const title=document.createElement("h2");title.textContent="Proposal beer add-ons";dialog.append(title);
    const note=document.createElement("p");note.textContent="Requested items are added as Finance drafts for review. Client acceptance and billing remain separate.";dialog.append(note);
    if(!result.items.length){const empty=document.createElement("p");empty.textContent="No new linked proposal beer requests are available.";dialog.append(empty);}
    for(const item of result.items){
     const button=document.createElement("button");button.type="button";button.textContent=item.name+" · "+item.quantity+" kegs · £"+(item.salePence/100).toFixed(2)+" each ex VAT · Add draft";
     button.onclick=async()=>{button.disabled=true;try{
      await call("/api/ops/finance/beer-keg-proposal","POST",{eventId:id,index:item.index,proposalRevision:result.proposalRevision,confirm:true});
      button.textContent="Added as draft";
      if(state.eventId===id&&root===host()&&profile===getProfile()){await loadExtras();if(root===host()){const panel=root.querySelector("[data-extra-charge-panel]");if(panel)panel.outerHTML=extraChargePanel();syncFinanceExtraOptions(root);}}
     }catch(e){button.disabled=false;say(e.message,true)}};
     dialog.append(button);
    }
    const close=document.createElement("button");close.textContent="Close";close.type="button";close.onclick=()=>dialog.close();dialog.append(close);
    dialog.onclose=()=>dialog.remove();document.body.append(dialog);dialog.showModal();return;
   }
   if(a==="release-extra-charges"){
    if(busy)return;
    const id=state.eventId,root=host(),profile=getProfile(),release=state.extraRelease;
    const grid=root.querySelector('[data-ops-form="extras-grid"]');if(grid&&extraEdits(grid).length)throw Error("Save Extras before releasing to Finance.");
    if(!release?.canRelease||!release.fingerprint)throw Error("Review current saved extra charges first.");
    if(!window.confirm("Release all saved extra charges to Finance for review? This does not record client acceptance, post an invoice or alter the original contract."))return;
    busy=true;b.disabled=true;
    try{
     const result=await call("/api/ops/finance/extras-release","POST",{eventId:id,expectedFingerprint:release.fingerprint,confirm:true});
     if(state.eventId!==id||root!==host()||profile!==getProfile())return;
     state.extraRelease={...release,status:result.status};const label=root.querySelector("[data-extra-release-status]");if(label)label.textContent=result.status;
     say("Saved extra charges released to Finance for review.",true);
    }catch(e){b.disabled=false;throw e;}finally{busy=false;}return;
   }
   if(a==="record-timing-review"){
    if(busy)return;
    const root=host(),id=state.eventId,profile=getProfile(),epoch=eventLoadEpoch,alertId=b.dataset.alertId;
    if(!state.sheet?.source?.timingReview?.alerts?.some(x=>x.id===alertId))throw Error("Reload the current timing notices.");
    const note=window.prompt("Record an operational review note. This does not approve or reissue documents.","");
    if(note===null)return;
    if(!note.trim()||note.length>500)throw Error("Enter a review note of 1–500 characters.");
    busy=true;b.disabled=true;
    try{
     const result=await call("/api/ops/timing-review/"+encodeURIComponent(id),"POST",{alertId,note:note.trim()});
     if(state.mode!=="event"||state.eventId!==id||profile!==getProfile()||epoch!==eventLoadEpoch||root!==host()||root.hidden)return;
     // Never reload the form or overwrite unrelated unsaved edits for a note.
     const notices=state.sheet.source.timingReview;
     notices.alerts=notices.alerts.filter(x=>x.id!==alertId);
     b.closest("tr")?.remove();
     if(!notices.alerts.length)root.querySelector("[data-timing-notices]")?.remove();
     // Snapshot changed; next shared timing edit must reload the saved event.
     timingClean=null;
     say(result.message||"Operational review note recorded.",true);
    }finally{busy=false;b.disabled=false;}
    return;
   }
   if(a==="save-shared-timing"){
    if(busy)return;
    const root=host(),id=state.eventId,profile=getProfile(),epoch=eventLoadEpoch,form=root?.querySelector('[data-ops-form="event"]'),row=b.closest("[data-shared-timing-row]"),timing=state.sheet?.source?.sharedTiming;
    const active=()=>state.mode==="event"&&state.eventId===id&&profile===getProfile()&&epoch===eventLoadEpoch&&root===host()&&!root.hidden;
    if(!active()||!form||!row||!timing?.canSave||!timingClean||timingClean.id!==id||timingClean.profile!==profile||timingClean.epoch!==epoch||timingClean.sheet!==JSON.stringify(state.sheet)||timingClean.form!==JSON.stringify(readEventForm(form)))throw Error("Save other Event Sheet changes and reopen the event before saving shared timings.");
    const session=row.dataset.sharedTimingRow,start=row.querySelector("[data-shared-start]").value,end=row.querySelector("[data-shared-end]").value;
    const endDay=inferOvernightFinish(start,end)?1:0;
    if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(start)||!/^([01]\d|2[0-3]):[0-5]\d$/.test(end)||start===end||(endDay===0?start>end:end>=start))throw Error("Enter a valid start and finish; overnight finishes are detected automatically.");
    busy=true;b.disabled=true;const layout=root.querySelector(".ops-work-layout"),wasInert=layout?.inert;
    if(layout)layout.inert=true;
    let saved=false;
    try{
     const result=await call("/api/ops/shared-timing/"+encodeURIComponent(id),"POST",{session,start,end,endDay,kind:row.dataset.sharedTimingKind==="bar"?"bar":"meal",confirm:true,expectedPlanningRevision:timing.planningRevision,expectedSheetRevision:state.sheet.sheet.revision});
     saved=true;timingClean=null;
     if(!active())return;
     await refresh();
     if(state.mode==="event"&&state.eventId===id&&profile===getProfile()&&root===host()&&!root.hidden)say(result.unchanged?"Shared timings already match.":result.message||"Shared timing saved. Review dependent staffing and issued documents.",true);
    }catch(error){
     if(active()||saved&&state.mode==="event"&&state.eventId===id&&profile===getProfile()&&root===host()&&!root.hidden){
      if(saved)throw Error("Shared timing was saved, but the refreshed view could not load. Reopen the event before editing.");
      throw error;
     }
    }finally{if(layout)layout.inert=wasInert;busy=false;b.disabled=false;}
    return;
   }
   if(a==="yellow-save-quantities"){await saveYellowDraft(b);return;}
   if(host()?.querySelector("[data-yellow-save-status]")&&busy)return;
   if(yellowDraftInputs().length)throw Error("Save Yellow Zone quantities before changing view, printing or using another action.");
   if(a==="floor-attachment-preview"){
    if(busy||!state.sheet?.source)return;
    const id=state.eventId,profile=getProfile(),root=host(),revision=state.sheet?.sheet?.revision||0;
    const attachment=(state.sheet?.sheet?.data?.floorAttachments||[]).find(x=>x.id===b.dataset.attachmentId);
    if(!attachment||!(state.savedFloorAttachments||[]).some(v=>v.id===attachment.id))throw Error("Save the Event Sheet before opening this map.");
    const isActive=()=>state.eventId===id&&root===host()&&profile===getProfile()&&!root.hidden&&(state.sheet?.sheet?.revision||0)===revision;
    busy=true;b.disabled=true;
    try{await openFloorReference({eventId:id,attachment,editable:state.sheet.sheet.status!=="Final",isActive,onApply:calibration=>{
     if(!isActive()||state.sheet.sheet.status==="Final")throw Error("The event changed. Reopen the map.");
     const form=root.querySelector('[data-ops-form="event"]');if(!form)throw Error("Event editor unavailable.");
     const draft=readEventForm(form),attachments=state.sheet.sheet.data.floorAttachments.map(v=>v.id===attachment.id?{...v,calibration}:v);
     state.sheet.sheet.data={...state.sheet.sheet.data,...draft,floorAttachments:attachments};render();say("Measurements kept in draft. Save the Floor Plan & Event Sheet to retain them.",true);
    }});}finally{busy=false;b.disabled=false;}
    return;
   }
   if(a==="floor-attachment-upload"||a==="floor-attachment-remove"){
    if(busy||!state.sheet?.source||state.sheet?.sheet?.status==="Final")return;
    const id=state.eventId,profile=getProfile(),root=host(),form=root.querySelector('[data-ops-form="event"]'),current=state.sheet?.sheet?.data?.floorAttachments||[];
    if(!form)return;const draft=readEventForm(form);busy=true;b.disabled=true;
    try{
     let attachments=current;
     if(a==="floor-attachment-remove"){if(!window.confirm("Remove this file reference from the next saved Event Sheet revision?"))return;attachments=current.filter(x=>x.id!==b.dataset.attachmentId);}
     else{
      const file=root.querySelector("[data-floor-attachment-file]")?.files?.[0],scope=root.querySelector("[data-floor-attachment-scope]")?.value;
      if(!file||!scope||file.size>5242880||current.length>=20)throw Error("Choose a PDF, PNG or JPEG up to 5 MB. Maximum 20 attachments.");
      const [session,hall]=JSON.parse(scope),bytes=new Uint8Array(await file.arrayBuffer());let binary="";for(let i=0;i<bytes.length;i+=32768)binary+=String.fromCharCode(...bytes.subarray(i,i+32768));
      const result=await call("/api/ops/floor-attachment/"+encodeURIComponent(id),"POST",{name:file.name,session,hall,base64:btoa(binary),expectedRevision:state.sheet?.sheet?.revision||0});
      attachments=[...current,result.attachment];
     }
     if(state.eventId!==id||root!==host()||profile!==getProfile()||root.hidden)return;
     if(!state.sheet.sheet)state.sheet.sheet={revision:0,status:"Draft",data:{}};
     state.sheet.sheet.data={...state.sheet.sheet.data,...draft,floorAttachments:attachments};render();say("Floor plan attachment draft updated. Save the Event Sheet to retain it.",true);
    }finally{busy=false;b.disabled=false;}return;
   }
   if(a.startsWith("event-workspace-task:")){
    if(!event()||!canEventTask(a.slice(21),event())||!openEventTask)throw Error("Event task unavailable for this account.");
    await openEventTask(a.slice(21),event());return;
   }
   if(a.startsWith("section-save:")||a.startsWith("section-release:")){
    const id=state.eventId,section=a.split(":")[1],root=host(),form=root.querySelector('[data-ops-form="event"]'),release=a.startsWith("section-release:"),profile=getProfile(),unitKey=b.dataset.unitKey;
    const active=()=>state.mode==="event"&&state.eventId===id&&root===host()&&profile===getProfile()&&!root.hidden;
    const status=(message)=>{if(active()){const n=root.querySelector('[data-section-status="'+section+'"]');if(n)n.textContent=message;}};
    if(busy){status("Another action is in progress. Try again when it finishes.");return;}busy=true;b.disabled=true;status(release?"Checking release requirements…":"Saving section…");
    try{
     const previous=state.sectionProgress,m0=previous?.sections?.find(s=>s.id===section),u0=m0?.units?.find(u=>u.key===unitKey);
     if(!form||!previous?.canEdit||!m0||unitKey&&!u0)throw Error("Section editing unavailable.");
     if(release&&section==="drinks"&&root.querySelector("[data-event-package-picker]")?.dataset.packagePending==="yes")throw Error("Save and approve the edited drinks packages before releasing this section.");
     // Linked food and drinks choices are saved in their source workspaces.
     // Release those saved snapshots without re-saving the legacy menu source.
     const save=!release||(!["food","drinks"].includes(section)&&state.sheet?.sheet?.status!=="Final");
     if(save){
      if(section==="drinks")await root.querySelector("[data-event-package-picker]")?.savePackageDraftIfDirty?.();
      const saved=await call("/api/ops/event-sheet/"+encodeURIComponent(id),"POST",{expectedRevision:state.sheet?.sheet?.revision||0,sectionSave:section,...(u0?{sessionSave:u0.session}:{}),data:readEventForm(form),...(section==="itinerary"&&state.menuApprovalReview?.id===id&&state.menuApprovalReview?.revision===state.sheet?.sheet?.revision?{expectedMenuRevision:state.menuApprovalReview.result?.revision}:{}),plannerApproved:false,clientApproved:false});
      if(!active())return;
      const fresh=await call("/api/ops/event-sheet/"+encodeURIComponent(id));
      if(!active())return;
      state.sheet=fresh;refreshSavedRevision(root,fresh.sheet);if(["information","sessions"].includes(section)){await syncSavedEventInfo(id,fresh);if(!active())return;}state.savedSeating=structuredClone(fresh.sheet?.data?.seating||[]);state.savedFloorFixtures=structuredClone(fresh.sheet?.data?.floorFixtures||[]);state.savedFloorAttachments=structuredClone(fresh.sheet?.data?.floorAttachments||[]);
      await loadSectionProgress(root);
      if(!active())return;
      if(section==="itinerary")void refreshInlineMenuSummary();
      if(!release){status("Section saved successfully · revision "+fresh.sheet.revision+". Other unsaved inputs remain on screen.");say("Section saved. Other unsaved inputs remain on screen.",true);return;}
      if(saved.revision!==fresh.sheet?.revision)throw Error("Saved revision changed. Review the section again.");
     }
     const p=state.sectionProgress,m=p?.sections?.find(s=>s.id===section),target=unitKey?m?.units?.find(u=>u.key===unitKey):m;
     if(!target||p.revision!==state.sheet?.sheet?.revision)throw Error("Reload section progress before release.");
     const allUnits=!unitKey&&!!m.units?.length,targets=allUnits?m.units.filter(u=>u.status!=="Complete"):[target];
     if(target.blocked||targets.some(u=>u.blocked))throw Error("Save the current linked Menu Studio allergen summary before releasing food.");
     let reason="";
     const empty=targets.filter(u=>!u.contentPresent);
     if(empty.length){reason=window.prompt("Record why no additional requirements apply to "+empty.map(u=>u.label||m.label).join(", ")+".","")||"";if(!reason.trim()){status("Release cancelled. Enter a reason when reviewing empty requirements.");return;}}
     if(!window.confirm("Complete and release "+m.label+(allUnits?" · all meal sessions / activities":unitKey?" · "+target.label:"")+" to "+m.departments.join(", ")+"? Preliminary planning only until both event approvals.")){status("Release cancelled. Any saved changes remain saved.");return;}status("Releasing section…");
     await call("/api/ops/event-sections/"+encodeURIComponent(id),"POST",{expectedRevision:p.revision,section,...(unitKey?{unitKey}:{}),...(allUnits?{allUnits:true,expectedUnits:m.units.map(u=>({key:u.key,hash:u.hash}))}:{}),expectedHash:target.hash,reason});
     if(!active())return;
     await loadSectionProgress(root);status("Section released successfully. Final handover still requires both approvals.");say("Saved planning information released for the selected section/session.",true);
    }catch(e){status("Action failed: "+(e.message||String(e)));throw e;}finally{busy=false;b.disabled=false;}
    return;
   }
   if(a==="retry-amendment-release"){
    if(busy)return;
    const root=host(),id=state.eventId,profile=getProfile(),epoch=eventLoadEpoch,panel=b.closest("[data-event-amendment]"),draft=state.sheet?.source?.amendment;
    if(!panel||!draft?.approvals?.bothRecorded||draft.stale||!amendmentMatches(draft,readAmendmentEditor(panel)))throw Error("Reload the exact approved proposal.");
    busy=true;const wasInert=panel.inert;panel.inert=true;
    try{
     const r=await call("/api/ops/event-amendment-release-retry/"+encodeURIComponent(id),"POST",{baseRevision:draft.baseRevision,expectedRevision:draft.revision});
     if(state.mode!=="event"||state.eventId!==id||getProfile()!==profile||epoch!==eventLoadEpoch||root!==host()||root.hidden)return;
     if(r.release?.released){await refresh();say(r.message,true);}else say(r.message);
    }finally{panel.inert=wasInert;busy=false;}return;
   }
   if(a==="approve-amendment-planner"||a==="approve-amendment-client"){
    if(busy)return;
    const root=host(),id=state.eventId,profile=getProfile(),epoch=eventLoadEpoch,panel=b.closest("[data-event-amendment]"),draft=state.sheet?.source?.amendment,side=a.endsWith("client")?"client":"planner";
    if(!panel||!draft||!draft.revision||draft.stale||!amendmentMatches(draft,readAmendmentEditor(panel)))throw Error("Save the exact amendment proposal before recording approval.");
    let evidence="";
    if(side==="client"){
     const note=window.prompt("Enter verified written client acceptance for this exact saved amendment (reference / date).","");
     if(note===null)return;evidence=note.trim();if(!evidence||evidence.length>500)throw Error("Enter a valid acceptance reference.");
    }
    if(!window.confirm("Record "+(side==="client"?"verified client acceptance":"planner approval")+" for amendment revision "+draft.revision+"? If both approvals are recorded and release validation passes, eligible approved amendments may be released automatically."))return;
    busy=true;const wasInert=panel.inert;panel.inert=true;
    try{
     const r=await call("/api/ops/event-amendment-approval/"+encodeURIComponent(id),"POST",{baseRevision:draft.baseRevision,expectedRevision:draft.revision,side,confirm:true,evidence});
     if(state.mode!=="event"||state.eventId!==id||getProfile()!==profile||epoch!==eventLoadEpoch||root!==host()||root.hidden)return;
     if(r.release?.released){await refresh();say(r.message,true);return;}
     draft.approvals=r.approvals;panel.querySelector("[data-amend-approval]").innerHTML=amendmentApprovalMarkup(draft);
     timingClean=null;say(r.message,true);
    }finally{panel.inert=wasInert;busy=false;}return;
   }
   if(a==="save-event-amendment"){
    if(busy)return;
    const root=host(),id=state.eventId,profile=getProfile(),epoch=eventLoadEpoch,panel=b.closest("[data-event-amendment]"),draft=state.sheet?.source?.amendment;
    if(!panel||!draft||draft.stale)throw Error("Reload the amendment draft.");
    const itinerary=[...panel.querySelectorAll("[data-amendment-row]")].map(row=>({...Object.fromEntries([...row.querySelectorAll("[data-amend-field]")].map(n=>[n.dataset.amendField,n.value])),...(row.querySelector("[data-amend-next]").checked?{endDay:1}:{})}));
    const reason=panel.querySelector("[data-amend-reason]").value,runSheet=panel.querySelector("[data-amend-notes]").value;
    if(!reason.trim())throw Error("Enter a reason for the amendment.");
    busy=true;b.disabled=true;const wasInert=panel.inert;panel.inert=true;
    try{
     const result=await call("/api/ops/event-amendment/"+encodeURIComponent(id),"POST",{baseRevision:draft.baseRevision,expectedRevision:draft.revision,reason,itinerary,runSheet});
     if(state.mode!=="event"||state.eventId!==id||getProfile()!==profile||epoch!==eventLoadEpoch||root!==host()||root.hidden)return;
     state.sheet.source.amendment=result.amendment;
     panel.querySelector("[data-amend-timing-preview]").innerHTML=amendmentTimingPreviewMarkup(result.amendment);
     panel.querySelector("[data-amend-approval]").innerHTML=amendmentApprovalMarkup(result.amendment);
     panel.querySelector("[data-amend-status]").textContent="Draft revision "+result.amendment.revision+" saved. Approved service revision unchanged.";
     timingClean=null;say(result.message,true);
    }finally{panel.inert=wasInert;busy=false;b.disabled=false;}return;
   }
   if(a.startsWith("venue-prep-")){
    const form=b.closest('[data-ops-form="venue-prep"]'),body=form?.querySelector("tbody");
    if(!form||!body||!state.venuePrep?.canEdit||busy)return;
    if(a==="venue-prep-add"){body.querySelector("tr:not([data-venue-line])")?.remove();body.insertAdjacentHTML("beforeend",venuePrepRow({},body.rows.length));body.lastElementChild.querySelector("input")?.focus();return;}
    if(a==="venue-prep-delete"){b.closest("[data-venue-line]")?.remove();return;}
    if(a==="venue-prep-recalculate"){
     if(!window.confirm("Replace the editable draft rows with current calculated requirements? Saved venue quantities remain unchanged until you save."))return;
     const id=state.eventId,fresh=await call("/api/ops/venue-prep/"+encodeURIComponent(id));if(!form.isConnected||state.eventId!==id)return;
     if(fresh.sheet?.revision!==state.venuePrep.sheet?.revision)throw Error("Saved venue sheet changed. Reopen it before recalculating.");
     state.venuePrep=fresh;body.innerHTML=fresh.calculated.map((r,i)=>venuePrepRow(r,i)).join("");return;
    }
    if(a==="venue-prep-email"){
     const id=state.eventId,revision=state.venuePrep.sheet?.revision,region=form.querySelector("[data-venue-prep-mail-review]");
     if(!revision||!state.venuePrep.canIssue||!region)return;
     const unchanged=()=>JSON.stringify(readVenuePrepRows(form).map(r=>[r.item,r.itemId,r.category,r.variant,r.hall,r.quantity,r.note,r.meals]))===JSON.stringify((state.venuePrep.sheet.data.lines||[]).map(r=>[r.item,r.itemId,r.category,r.variant,r.hall,r.quantity,r.note,r.meals]))&&form.elements.recipient.value===state.venuePrep.sheet.recipient&&form.elements.status.value==="Reviewed";
     // Do not issue a stale draft when any visible input has been edited.
     if(!unchanged())throw Error("Save your reviewed venue changes before previewing email.");
     const path="/api/ops/venue-prep/"+encodeURIComponent(id);
     b.disabled=true;
     try{
      const review=await call(path,"POST",{action:"preview-mail",expectedRevision:revision});if(!form.isConnected||state.eventId!==id)return;
      region.innerHTML='<h4>Venue email preview</h4><p>From: '+esc(review.from||"Mailbox not connected")+' · To: '+esc(review.to)+'</p><p>'+esc(review.subject)+'</p><p style="white-space:pre-wrap">'+esc(review.body)+'</p><p>Attachment: '+esc(review.attachment)+'</p><p>'+esc(review.state)+'</p>';
      if(review.from&&review.state==="not-sent"){
       const send=document.createElement("button");send.type="button";send.textContent="Confirm & send";
       send.onclick=async()=>{if(busy||!form.isConnected||state.eventId!==id||!unchanged())return;if(!window.confirm("Send the approved venue preparation document to "+review.to+"?"))return;busy=true;send.disabled=true;try{await call(path,"POST",{action:"send-mail",expectedRevision:revision,reviewKey:review.reviewKey,confirm:true});region.textContent="Email submitted. Duplicate sending of this revision is blocked.";}catch(e){region.textContent=e.message;}finally{busy=false;}};
       region.append(send);
      }
     }finally{b.disabled=false;}return;
    }
    if(a==="venue-prep-print"){
     const id=state.eventId,revision=state.venuePrep.sheet?.revision;if(!revision)throw Error("Save the venue draft first.");
     const popup=window.open("","_blank");if(!popup)throw Error("Allow pop-ups for print preview.");popup.opener=null;
     try{
      const fresh=await call("/api/ops/venue-prep/"+encodeURIComponent(id));if(fresh.sheet?.revision!==revision||id!==state.eventId)throw Error("Saved revision changed. Reopen the venue sheet.");
      const lines=fresh.sheet.data.lines||[],e=fresh.event||event();
      popup.document.write('<!doctype html><html><head><meta charset="utf-8"><title>Venue Mis-en-place – Draft</title><style>@page{size:A4 portrait;margin:12mm}body{font:12px Arial;color:#111}table{border-collapse:collapse;width:100%}th,td{text-align:left;padding:6px;border-bottom:1px solid #ddd}thead{display:table-header-group}tr{break-inside:avoid}@media print{button{display:none}}</style></head><body><h2>RAGASAAN · Venue Mis-en-place</h2><p>DRAFT – NOT ISSUED · Revision '+revision+'</p><p>'+esc([e.title,e.date,e.venue].filter(Boolean).join(" · "))+'</p><table><thead><tr><th>Equipment</th><th>Meal breakdown</th><th>Hall</th><th>Qty</th><th>Instructions</th></tr></thead><tbody>'+lines.map(r=>'<tr>'+[r.item,Object.entries(r.meals||{}).map(([k,n])=>k+": "+n).join(" · "),r.hall,r.quantity,r.note].map(x=>'<td>'+esc(x)+'</td>').join("")+'</tr>').join("")+'</tbody></table><button onclick="window.print()">Print / Save PDF</button></body></html>');popup.document.close();
     }catch(err){popup.close();throw err;}return;
    }
   }
   if(a==="compare-archived-release"){
    const id=state.eventId,profile=getProfile(),epoch=eventLoadEpoch,rev=Number(b.dataset.releaseRevision),root=host();
    if(!state.sheet?.source?.releaseHistory?.releases?.some(r=>r.revision===rev))throw Error("Refresh the release history.");
    b.disabled=true;
    try{
     const [archived,latest]=await Promise.all([call("/api/ops/event-release-history/"+encodeURIComponent(id)+"/"+rev),call("/api/ops/event-sheet/"+encodeURIComponent(id))]);
     if(state.mode!=="event"||state.eventId!==id||getProfile()!==profile||eventLoadEpoch!==epoch||root!==host()||root.hidden||!b.isConnected||archived.event?.id!==id||archived.sheet?.revision!==rev||!archived.sheet?.archive||!latest.sheet?.revision||!latest.source)throw Error("Event selection or saved version changed. Refresh history.");
     const before=archived.sheet.data||{},after=latest.sheet.data||{};
     const canonical=v=>Array.isArray(v)?v.map(canonical):v&&typeof v==="object"?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v;
     const textValue=v=>v==null||v===""?"Not recorded":typeof v==="object"?JSON.stringify(canonical(v),null,2):String(v);
     const fields=[["Event type","eventType"],["Guest counts / session details","eventInfo"],["Menu courses","menus"],["Meal setup","mealSetup"],["Itinerary","itinerary"],["Run sheet","runSheet"],["Hall setup","hallSetup"],["Special instructions","specialRequests"],["Welcome note","welcomeNote"],["Print wording","printWording"],["Client menu","clientMenu"],["Food tasting","tasting"],["Approved drinks packages","approvedDrinksPackages"],["Seating","seating"],["Floor fixtures","floorFixtures"]];
     const rows=fields.flatMap(([label,k])=>{const a=textValue(before[k]),b=textValue(after[k]);return a===b?[]:["<tr><th>"+esc(label)+"</th><td><pre>"+esc(a)+"</pre></td><td><pre>"+esc(b)+"</pre></td></tr>"];});
     const panel=b.closest("section"),existing=panel.querySelector("[data-version-comparison]");existing?.remove();
     const details=document.createElement("div");details.dataset.versionComparison="";details.className="ops-work-panel";
     details.innerHTML="<h4>Approved R"+esc(rev)+" → Saved R"+esc(latest.sheet.revision)+"</h4><p>Saved values only; unsaved edits are excluded. "+(archived.sheet.archive.provenance==="legacy-capture"?"Legacy capture: historical values may reflect migration time. ":"")+"</p>"+(rows.length?table(["Section","Previous","Current"],rows,"ops-version-compare"):"<p>No differences in the tracked sections.</p>");
     panel.append(details);details.scrollIntoView({block:"nearest"});
    }finally{b.disabled=false;}
    return;
   }
   if(a==="preview-archived-release"){
    const id=state.eventId,profile=getProfile(),epoch=eventLoadEpoch,rev=Number(b.dataset.releaseRevision);
    if(!state.sheet?.source?.releaseHistory?.releases?.some(r=>r.revision===rev))throw Error("Refresh the release history.");
    const popup=window.open("","_blank");if(!popup)throw Error("Allow pop-ups to preview the saved revision.");popup.opener=null;
    try{
     const archived=await call("/api/ops/event-release-history/"+encodeURIComponent(id)+"/"+rev);
     if(state.mode!=="event"||state.eventId!==id||getProfile()!==profile||eventLoadEpoch!==epoch||archived.event?.id!==id||archived.sheet?.revision!==rev||!archived.sheet?.archive)throw Error("Event selection or archived revision changed.");
     openEventSheetPrint("planner",archived.event,archived.sheet,popup);
    }catch(error){popup.close();throw error;}return;
   }
   if(a.startsWith("print-event-sheet:")){
    const selectedEvent=event(),id=selectedEvent?.id,revision=state.sheet?.sheet?.revision,profile=getProfile();
    if(!id||!revision)throw Error("Save the Event Sheet first.");
    const popup=window.open("","_blank");if(!popup)throw Error("Allow pop-ups to preview the Event Sheet.");popup.opener=null;
    try{const saved=await call("/api/ops/event-sheet/"+encodeURIComponent(id));
     if(state.eventId!==id||saved.sheet?.revision!==revision)throw Error("Saved Event Sheet changed. Refresh before printing.");
     if(!saved.source)throw Error("Co-Ordinator or Admin access required to prepare recipient versions.");
     const kind=a.slice("print-event-sheet:".length);
     if(!saved.sheet.menuReview&&saved.sheet.status!=="Final"&&["planner","client","operations","staffing"].includes(kind)){
      try{
       const menu=await call("/api/ops/menu/saved-draft?eventId="+encodeURIComponent(id));
       saved.sheet.menuReview=await resolveEventMenuSummary(call,id,revision,menu,{allowSourcePreview:!saved.sheet.plannerApproved&&!saved.sheet.clientApproved});
      }catch{/* retain explicit unavailable warning */}
     }
     if(state.eventId!==id||state.sheet?.sheet?.revision!==revision)throw Error("Event selection changed. Reopen the print preview.");
     if(["planner","client","venue","operations","staffing"].includes(kind)&&saved.sheet.status==="Final"&&saved.sheet.plannerApproved&&saved.sheet.clientApproved){
      const path="/api/ops/event-document-print/"+encodeURIComponent(id)+"/"+kind,doc=await call(path);
      if(getProfile()!==profile||doc.sheetRevision!==revision||state.eventId!==id||state.sheet?.sheet?.revision!==revision)throw Error("Saved revision changed. Reopen print preview.");
      const {installDocumentToolbar}=await loadWorkspaceModule("./document-export.mjs",()=>import("./document-export.mjs"));
      installDocumentToolbar(popup,doc.markup);
      const bar=popup.document.querySelector(".document-toolbar"),status=bar.querySelector(".document-status"),confirmButton=popup.document.createElement("button");
      status.textContent="Document R"+doc.documentRevision+" · "+doc.printStatus;
      const version=popup.document.createElement("p");version.textContent="Document R"+doc.documentRevision+" · Event R"+doc.sheetRevision;popup.document.querySelector(".event-heading")?.append(version);
      confirmButton.type="button";confirmButton.textContent="Confirm printed / PDF saved";
      confirmButton.addEventListener("click",async()=>{
       if(getProfile()!==profile){status.textContent="Account changed. Reopen this document to record printing.";return;}
       if(!popup.confirm("Confirm this exact document was printed or saved as PDF?"))return;
       confirmButton.disabled=true;
       try{await call(path,"POST",{action:"printed",fingerprint:doc.fingerprint,sheetRevision:doc.sheetRevision});status.textContent="Document R"+doc.documentRevision+" · Print recorded";if(state.eventId===id&&!host()?.hidden)void loadSectionProgress(host());}
       catch(error){status.textContent=error.message;}
       finally{confirmButton.disabled=false;}
      });bar.append(confirmButton);
      const share=popup.document.createElement("details"),summary=popup.document.createElement("summary");summary.textContent="WhatsApp · manual";
      const active=()=>!popup.closed&&getProfile()===profile&&state.eventId===id&&state.sheet?.sheet?.revision===revision;
      const input={fingerprint:doc.fingerprint,sheetRevision:doc.sheetRevision};
      share.append(summary,manualRecipientReviewControls(popup.document,{active,onReview:number=>call(path,"POST",{...input,action:"manual-review",number}),onMark:(number,review,action)=>call(path,"POST",{...input,action,number,reviewKey:review.reviewKey})}));bar.append(share);
     }else openEventSheetPrint(kind,{...(saved.event||selectedEvent),...(kind==="planner"?{officeBookings:saved.source.bookings||[]}: {})},saved.sheet,popup);
    }catch(err){popup.close();throw err;}return;
   }
   if(a.startsWith("seating-print-")){
    const sheet=state.sheet?.sheet;if(!sheet)throw Error("Save the Event Sheet first.");
    const form=host()?.querySelector('[data-ops-form="event"]');if(form?.querySelector("[data-seating-editor]")&&(JSON.stringify(readSeating(form))!==JSON.stringify(state.savedSeating||[])||JSON.stringify(readFloorFixtures(form))!==JSON.stringify(state.savedFloorFixtures||[])))throw Error("Save the Floor Plan draft before printing. The saved revision has not been changed.");
    const panel=b.closest("[data-seating-print]"),scope=panel?.querySelector("[data-seating-print-scope]")?.value||((b.closest("[data-floor-print-shortcuts]")||b.hasAttribute("data-floor-studio-print"))?host()?.querySelector("[data-floor-scope]")?.value:"")||"",number=panel?.querySelector("[data-seating-print-number]")?.value||"",includeNames=!!panel?.querySelector("[data-seating-print-names]")?.checked,selectedEvent=event();
    const popup=window.open("","_blank");if(!popup)throw Error("Allow pop-ups to preview the print report.");popup.opener=null;
    try{const saved=await call("/api/ops/event-sheet/"+encodeURIComponent(selectedEvent.id));
     if(!saved.sheet)throw Error("Save the Event Sheet first.");
     if(saved.sheet.revision!==sheet.revision)throw Error("The saved revision changed. Refresh before printing.");
     openSeatingPrint(a.slice("seating-print-".length),saved.sheet.data?.seating||[],saved.event||selectedEvent,saved.sheet,scope,number,popup,includeNames);
    }catch(err){popup.close();throw err;}return;
   }
   if(a.startsWith("seating-")){
    if(!state.sheet?.source||state.sheet?.sheet?.status==="Final")throw Error("Seating changes are not permitted.");
    const form=host()?.querySelector('[data-ops-form="event"]');if(!form)return;
    const expandedTables=new Set([...form.querySelectorAll("[data-seat-dietary][open]")].map(n=>n.closest("[data-seat-table]")?.dataset.seatTable));
    const data=readEventForm(form),seating=data.seating||[];
    editSeating(a.slice(8),seating,event(),b,message=>window.confirm(message));
    if(!state.sheet.sheet)state.sheet.sheet={revision:0,status:"Draft",data:{}};
    state.sheet.sheet.data={...state.sheet.sheet.data,...data,seating};render();
    for(const n of host()?.querySelectorAll("[data-seat-dietary]")||[])if(expandedTables.has(n.closest("[data-seat-table]")?.dataset.seatTable))n.open=true;
    return;
   }
   if(a==="check-new-duplicates"){
    const form=host()?.querySelector('[data-ops-form="new-event"]');
    if(!form)return;
    const draft=readNewEventForm(form);
    if(!draft.date||!draft.venueId&&!draft.venueName)throw Error("Enter the date and venue before checking.");
    const result=await call("/api/ops/event-sheet/duplicate-check","POST",newEventPackageInput(draft,state.createPackageMaster).details);
    const n=result.conflicts?.length||0;
    state.duplicateMessage=n?result.message+" ("+n+" related event"+(n===1?"":"s")+
     " — review before saving).":"No other event found for this venue and date.";
    const notice=host()?.querySelector("[data-ops-duplicate-result]");
    if(notice)notice.textContent=state.duplicateMessage;
    return;
   }
   if(a==="new-event"){
    state.creatingEvent=true;state.createDraft=null;state.lastPlanningSync="";state.duplicateMessage="";
    await refresh();return;
   }
   if(a==="cancel-new-event"){
    state.creatingEvent=false;state.createDraft=null;
    if(!state.eventId){await open("event");return;}
    await refresh();return;
   }
   if(a==="add-create-session"||a==="remove-create-session"){
    const form=host()?.querySelector('[data-ops-form="new-event"]');
    if(!form)return;
    const draft=readNewEventForm(form,{keepBlankSessions:true});
    if(a==="add-create-session")draft.sessions.push({name:"",pax:0,hall:"",pack:"No drinks"});
    else{
     const index=Number(b.dataset.index);
     if(Number.isSafeInteger(index)&&index>=0&&index<draft.sessions.length)draft.sessions.splice(index,1);
    }
    state.createDraft=draft;render();return;
   }
   if(a==="add-event-session"||a==="remove-event-session"){
    const root=host(),form=root?.querySelector('[data-ops-form="event"]');
    if(!form||busy||state.sheet?.sheet?.status==="Final")return;
    // Preserve row order, including other unfinished rows, during local edits.
    // The normal save path still validates and excludes unnamed sessions.
    const data=readEventForm(form,null,{keepBlankSessions:true}),info=data.eventInfo,list=info.sessions;
    const adding=a==="add-event-session";
    let index=Number(b.dataset.index);
    if(adding){index=list.length;list.push({name:"",pax:0,hall:"",pack:"No drinks"});}
    else{if(!Number.isSafeInteger(index)||index<0||index>=list.length)return;list.splice(index,1);}
    if(!state.sheet)state.sheet={sheet:null,source:{}};
    if(!state.sheet.sheet)state.sheet.sheet={revision:0,status:"Draft",data:{}};
    state.sheet.sheet.data={...state.sheet.sheet.data,...data,eventInfo:{...info,sessions:list}};
    state.eventSectionView="details";
    render();
    const section=host()?.querySelector('[data-doc-section="sessions"]');
    const rows=section?.querySelectorAll("[data-event-session-row]");
    const target=rows?.[Math.min(index,list.length-1)]?.querySelector('[name="eventSessionName"]')||section?.querySelector('[data-ops-action="add-event-session"]');
    target?.focus({preventScroll:true});
    (target||section)?.scrollIntoView({block:"nearest",behavior:"auto"});
    return;
   }
   if(a==="find-past-sheets"){
    stashEventForm();
    const q=host()?.querySelector("[data-ops-copy-search]")?.value||"";
    if(await loadCopySources(q)){state.copySource=null;render();}return;
   }
   if(a==="preview-past-sheet"){
    const sourceId=host()?.querySelector("[data-ops-copy-select]")?.value;
    if(!sourceId)throw Error("Choose a past Event Sheet.");
    stashEventForm();
    const target=state.eventId,profile=getProfile(),epoch=eventLoadEpoch,choice=state.copySources.find(x=>x.eventId===sourceId);
    const preview=await call("/api/ops/event-sheet/copy-source/"+encodeURIComponent(sourceId)+"?target="+encodeURIComponent(target)+(choice?.venueProfile?"&profile=1":""));
    if(target!==state.eventId||profile!==getProfile()||epoch!==eventLoadEpoch)return;
    state.copySource=preview;render();return;
   }
   if(a==="apply-past-sheet"){
    if(state.sheet?.sheet?.status==="Final")throw Error("Final Event Sheets cannot be changed.");
    if(!state.copySource?.data)throw Error("Preview a past Event Sheet first.");
    const checked=[...host().querySelectorAll("[data-ops-reuse-section]:checked")].map(x=>x.dataset.opsReuseSection);
    if(!checked.length)throw Error("Select at least one section to reuse.");
    if(checked.some(key=>!(state.copySource.sections||REUSABLE_SHEET_SECTIONS).some(x=>x.key===key)))throw Error("Choose available reusable sections only.");
    if(!window.confirm("Copy selected generic structures into this Event Sheet draft? Existing entries in those sections will be replaced. No client approvals, contacts, guest counts or booked suppliers are copied."))return;
    const form=host().querySelector('[data-ops-form="event"]');
    const current=readEventForm(form);
    const copied=reuseEventSheetSections(state.copySource.data,current,checked);
    if(!state.sheet.sheet)state.sheet.sheet={revision:0,status:"Draft",data:{}};
    state.sheet.sheet.data={...state.sheet.sheet.data,...copied};
    state.copySource=null;
    render();say("Past Event Sheet sections copied into the unsaved draft. Review and save to retain changes.",true);
    return;
   }
   if(a.startsWith("yellow-filter:")){state.yellowFilter=a.split(":")[1];render();return;}
   if(a==="yellow-kitchen-back"){state.kitchenYellow=false;state.mode="dispatch";state.zone="YELLOW";revealHost();await refresh();return;}
   if(a==="yellow-open-kitchen"||a==="yellow-kitchen-input"){if(!dispatchAllowed())throw Error("Kitchen packing unavailable.");state.kitchenYellow=true;state.mode="dispatch";state.zone="YELLOW";state.view="event";revealHost();await refresh();return;}
   if(a==="yellow-prepare"||a==="yellow-print"){
    if(busy)return;
    if(yellowDraftInputs().length)throw Error("Save the edited Kitchen quantities first.");
    if(!state.yellowWeek?.ok)throw Error("Load Yellow Zone quantities before continuing.");
    const id=state.eventId,week=state.week,profile=getProfile(),root=host(),shown=state.yellowWeek.events?.find(e=>e.id===id);
    if(!shown)throw Error("Select an event first.");
    const active=()=>state.eventId===id&&state.week===week&&state.mode==="dispatch"&&state.zone==="YELLOW"&&profile===getProfile()&&root===host()&&!root.hidden;
    const path="/api/ops/yellow/week?week="+encodeURIComponent(week);
    busy=true;b.disabled=true;
    try{
     const latest=await call(path);if(!active())return;
     const selected=latest.events.find(e=>e.id===id);
     if(!selected||selected.yellowFingerprint!==shown.yellowFingerprint){state.yellowWeek=latest;await refresh();throw Error("Yellow quantities changed. Review the refreshed event before continuing.");}
     if(selected.yellowBlocked)throw Error("Review outstanding Finance or Office additions before preparing or printing.");
     if(a==="yellow-prepare"){
      if(!window.confirm("Confirm the current packing quantities, including any overlapping Kitchen and PO lines, have been reviewed?"))return;
      await call(path,"POST",{action:"prepare",eventId:id,fingerprint:selected.yellowFingerprint,reviewed:true});dispatchUpdates?.postMessage("warehouse-requirements-saved");
      if(active()){await refresh();say("Yellow preparation saved.",true);}return;
     }
     if(!["Prepared","Printed"].includes(selected.yellowDispatch))throw Error("Save preparation before printing the current Yellow packing sheet.");
     const printRoot=root.querySelector(".ops-print-root");if(!printRoot)throw Error("Print area unavailable.");
     printRoot.innerHTML=yellowPrintMarkup({...latest,events:[selected]});if(!printRoot.querySelector("tbody td"))throw Error("No positive packing quantities to print.");window.print();
     if(active()&&window.confirm("Confirm the selected event sheet was printed or saved as PDF?")){
      await call(path,"POST",{action:"printed",eventId:id,fingerprint:selected.yellowFingerprint});dispatchUpdates?.postMessage("warehouse-requirements-saved");
      if(active())await refresh();
     }
    }finally{busy=false;b.disabled=false;}
    return;
   }
   if(a.startsWith("yellow-archive:")){
    const detail=state.yellowEvent,id=a.slice("yellow-archive:".length),eventId=state.eventId,profile=getProfile();
    if(busy||detail?.canArchive!==true||!id.startsWith("YEL-"))return;
    if(yellowDraftInputs().length)throw Error("Save edited quantities first.");
    if(!window.confirm("Archive this unused custom item? Items with saved quantities cannot be archived."))return;
    busy=true;b.disabled=true;
    try{await call("/api/ops/yellow/item","POST",{action:"archive",id});if(getProfile()===profile&&state.eventId===eventId){state.yellowEvent=await call("/api/ops/yellow/event/"+encodeURIComponent(eventId));render();say("Unused Yellow item archived.",true);}dispatchUpdates?.postMessage("warehouse-requirements-saved");}finally{busy=false;b.disabled=false;}
    return;
   }
   if(a==="yellow-add-inline"||a.startsWith("yellow-edit:")){
    const detail=state.yellowEvent,row=b.closest("tr"),id=a==="yellow-add-inline"?"":a.slice("yellow-edit:".length),item=detail?.items?.find(x=>x.id===id);
    if(busy||detail?.editable!==true||!row||(id&&(!item||!id.startsWith("YEL-"))))return;
    const name=row.querySelector("[data-yellow-item-name]")?.value.trim(),unit=row.querySelector("[data-yellow-item-unit]")?.value.trim(),category=item?.category||row.querySelector("[data-yellow-item-category]")?.value;
    if(!name||!unit||!category)throw Error("Enter item name, unit and category in this row.");
    if(yellowDraftInputs().length)throw Error("Save edited quantities first.");
    busy=true;b.disabled=true;const eventId=state.eventId,profile=getProfile();
    try{
     await call("/api/ops/yellow/item","POST",{...(id?{id}:{}),name,unit,category});
     if(state.eventId===eventId&&getProfile()===profile){const updated=await call("/api/ops/yellow/event/"+encodeURIComponent(eventId));if(state.eventId===eventId&&getProfile()===profile){state.yellowEvent=updated;render();say(id?"Yellow custom item updated.":"Kitchen Yellow item added.",true);}}
     dispatchUpdates?.postMessage("warehouse-requirements-saved");
    }finally{busy=false;b.disabled=false;}
    return;
   }
   if(a==="refresh"){await loadEvents();await refresh();return;}
   if(a.startsWith("kitchen-staff-period:")){if(!state.kitchenStaffingWeek)return;const period=a.split(":")[1];if(!["all","-1","0","1"].includes(period))return;state.kitchenStaffingAll=period==="all";if(!state.kitchenStaffingAll)state.week=relativeKitchenWeek(Number(period));state.kitchenStaffingExpanded="";await loadKitchenStaffingWeek();return;}
   if(a==="kitchen-today"||a==="kitchen-exceptions"||a==="kitchen-summary-event"){
    if(!kitchenAllowed())throw Error("Kitchen unavailable.");
    if(staffingDirty()&&!window.confirm("Discard unsaved Kitchen staffing changes?"))return;
    if(a==="kitchen-summary-event"){
     if(!state.events.some(e=>e.id===b.dataset.eventId))return;
     state.eventId=b.dataset.eventId;onEventContext?.(event());state.kitchenSummary="";
    }else state.kitchenSummary=a==="kitchen-today"?"today":"exceptions";
    state.mode="kitchen";state.kitchenMise=false;state.kitchenVan=false;state.kitchenStaffingWeek=false;state.kitchenTastings=false;
    revealHost();await refresh();return;
   }
   if(["kitchen-tastings","kitchen-mise","kitchen-van","kitchen-staffing-week","kitchen-overview"].includes(a)||a.startsWith("kitchen-dispatch:"))state.kitchenSummary="";
   if(a==="kitchen-tastings"){
    if(!tastingTabAllowed())throw Error("Tasting calendar unavailable.");
    state.mode="kitchen";state.kitchenYellow=false;state.kitchenStaffingWeek=false;state.kitchenVan=false;state.kitchenMise=false;state.kitchenTastings=true;
    revealHost();render();return;
   }
   if(["kitchen-mise","kitchen-van","kitchen-staffing-week","kitchen-overview"].includes(a)||a.startsWith("kitchen-dispatch:"))state.kitchenTastings=false;
   if(a==="kitchen-mise"){if(!kitchenAllowed()){if(dispatchAllowed()&&state.mode==="dispatch"&&!unitZone()){state.kitchenYellow=false;state.view="event";await refresh();return;}throw Error("Kitchen unavailable.");}state.mode="kitchen";state.kitchenYellow=false;state.kitchenStaffingWeek=false;state.kitchenVan=false;state.kitchenMise=true;revealHost();render();return;}
   if(a==="kitchen-van"){state.kitchenMise=false;if(!kitchenAllowed()||!staffingPermission(getProfile(),"kitchenStaffing"))throw Error("Van Schedule unavailable.");state.mode="kitchen";state.kitchenYellow=false;state.kitchenStaffingWeek=false;state.kitchenVan=true;render();return;}
   if(a==="kitchen-staffing-week"){state.kitchenMise=false;state.kitchenVan=false;if(!kitchenAllowed()||!staffingPermission(getProfile(),"kitchenStaffing"))throw Error("Kitchen staffing unavailable.");state.mode="kitchen";state.kitchenYellow=false;state.kitchenStaffingWeek=true;state.kitchenStaffingExpanded="";await loadKitchenStaffingWeek();return;}
   if(a==="kitchen-staffing-expand"){if(!state.kitchenStaffingWeek||!state.kitchenStaffingData?.events.some(e=>e.id===b.dataset.eventId))return;state.kitchenStaffingExpanded=state.kitchenStaffingExpanded===b.dataset.eventId?"":b.dataset.eventId;render();return;}
   if(a==="kitchen-overview"){state.kitchenMise=false;state.kitchenVan=false;state.kitchenStaffingWeek=false;if(!kitchenAllowed())throw Error("Kitchen overview unavailable.");state.mode="kitchen";state.kitchenYellow=false;await refresh();return;}
   if(a.startsWith("kitchen-dispatch:")){const zone=a.split(":")[1];state.kitchenMise=false;state.kitchenVan=false;state.kitchenStaffingWeek=false;if(!dispatchAllowed()||!["PURPLE","GREEN","YELLOW"].includes(zone))throw Error("Dispatch zone unavailable.");state.mode="dispatch";state.zone=zone;state.view="weekly";state.page=0;state.kitchenYellow=false;state.department="";if(event())state.week=monday(event().date);revealHost();await refresh();return;}
   if(a.startsWith("zone:")){const zone=a.split(":")[1];if(!dispatchAllowed()||zone!=="BLUE"||!blueAllowed())throw Error("Dispatch zone unavailable.");state.zone=zone;state.kitchenYellow=false;state.view="weekly";state.page=0;state.department="";state.zoneSettingDepartment="";state.zoneGuidance=null;revealHost();await refresh();return;}
   if(a.startsWith("view:")){const view=a.split(":")[1];if(!["event","weekly"].includes(view))return;state.view=view;state.page=0;if(state.zone==="BLUE"){await refresh();}else render();return;}
   if(a==="prev-page"){state.page=Math.max(0,state.page-1);render();return;}
   if(a==="next-page"){state.page=Math.min(Math.max(0,Math.ceil((state.zone==="YELLOW"?(state.yellowWeek?.events||[]):eventsThisWeek()).length/8)-1),state.page+1);render();return;}
   if(a==="blue-reset-quantity"||a==="blue-reset-overrides"){if(a==="blue-reset-overrides"&&!window.confirm("Reset all manual packing quantities for this event to their saved sources?"))return;await saveBlueQuantity(b,a==="blue-reset-overrides",true);return;}
   if(a.startsWith("blue-filter:")){state.blueAllocatedOnly=a==="blue-filter:allocated";render();return;}
   if(a==="prev-blue-page"){state.page=Math.max(0,state.page-1);render();return;}
   if(a==="next-blue-page"){state.page=Math.min(Math.max(0,Math.ceil((state.blueData?.events||[]).length/8)-1),state.page+1);render();return;}
   if(["blue-prepare","blue-printed","blue-print-event","blue-print-week"].includes(a)){
    if(blueBusy)return;
    if(!state.blueData?.ok)throw Error("Load Blue Zone allocations first.");
    const week=state.week,profile=getProfile(),root=host(),shown=state.blueData,view=state.view,selected=state.eventId;
    const single=true;
    const eventId=single?selected:"";
    if(single&&!eventId)throw Error("Select an event first.");
    const active=()=>state.mode==="dispatch"&&state.zone==="BLUE"&&state.week===week&&state.eventId===selected&&state.view===view&&getProfile()===profile&&root===host()&&!root.hidden;
    blueBusy=true;b.disabled=true;
    try{
     const path="/api/ops/blue-zone?week="+encodeURIComponent(week);
     const latest=await call(path);
     if(!active())return;
     if(latest.reviewKey!==shown.reviewKey){acceptBlue(latest);render();throw Error("PO allocations changed. Review the refreshed quantities before continuing.");}
     if(a.startsWith("blue-print")){
      root.querySelector(".ops-print-root").innerHTML=blueDispatchPrint(latest,eventId);window.print();
      // The browser cannot prove paper output. Record only a user's explicit confirmation.
      if(active()&&window.confirm("Confirm that the selected event sheet was printed or saved as PDF?")){await call(path,"POST",{action:"printed",eventId,reviewKey:latest.reviewKey});if(active())await refresh();}return;
     }
     if(!window.confirm(a==="blue-prepare"?"Confirm saved PO quantities for "+(single?"this event":"all Blue Zone events this week")+"?":"Confirm the "+(single?"event sheet has":"weekly sheets have")+" been printed?"))return;
     await call(path,"POST",{action:a==="blue-prepare"?"prepare":"printed",eventId,reviewKey:latest.reviewKey});
     if(active()){if(a==="blue-prepare")for(const key of state.blueChanged||[])if(JSON.parse(key)[1]===eventId)state.blueChanged.delete(key);await refresh();say("Blue Zone status updated.",true);}
    }finally{blueBusy=false;b.disabled=false;}
    return;
   }
   if(a==="open-drinks-package-planner"){navigate("drinksPackages:"+state.eventId);return;}
   if(a==="open-routing"){navigate("routing");return;}
   if(a==="routing-edit"||a==="routing-cancel"){if(busy)return;state.routeEdit=a==="routing-edit"?b.dataset.ruleId:"";render();return;}
   if(a==="routing-delete"){if(busy)return;const rule=state.routeRules.find(x=>x.id===b.dataset.ruleId);if(!rule||!window.confirm("Delete this routing rule? Existing issued documents are retained."))return;busy=true;b.disabled=true;try{await call("/api/ops/routing","POST",{action:"delete",id:rule.id,expected:rule});state.routeEdit="";await loadRouting();render();say("Routing rule deleted.",true);}finally{busy=false;b.disabled=false;}return;}
   if(["client-review-create","client-review-select","client-review-drinks","client-review-preview","client-review-receipts","client-review-revoke","client-review-save-permissions","client-review-save-branding"].includes(a)){
    const id=state.eventId,region=host()?.querySelector('[data-ops-client-review-result]');if(!id||!region)return;
    if(b.disabled)return;
    const action=['client-review-select','client-review-drinks'].includes(a)?'create':a.slice('client-review-'.length),input={action};
    let latestReview=null;
    const feedback=message=>{if(state.eventId===id&&region.isConnected)clientPortalFeedback(b,message);};
    b.disabled=true;
    try{
    feedback('');
    if((action==='create'||action==='preview')&&(!state.sheet?.sheet||state.sheet.sheet.status==="Final"||state.sheet.sheet.plannerApproved||state.sheet.sheet.clientApproved))throw Error('Client Portal requires an editable Draft Event Sheet. Reopen only through the approved revision workflow.');

    if(action==='save-branding'){
     input.expectedRevision=state.sheet?.source?.clientPortalSettings?.revision||0;
     const old=state.sheet?.source?.clientPortalSettings?.branding||{},root=host();
     input.branding={welcome:root.querySelector('[data-portal-welcome]')?.value.trim()||"",showCompanyLogo:!!root.querySelector('[data-portal-company-logo]')?.checked,coverRef:root.querySelector('[data-portal-remove-cover]')?.checked?"":old.coverRef||""};
    }
    if(action==='save-permissions'){input.expectedRevision=state.sheet?.source?.clientPortalSettings?.revision||0;input.permissions=Object.fromEntries([...host().querySelectorAll('[data-portal-permission]')].map(n=>[n.dataset.portalPermission,n.value]));}
    if(['client-review-select','client-review-drinks','client-review-preview'].includes(a))input.shareCatalogue=true;
    if(['client-review-drinks','client-review-preview'].includes(a)){input.shareDrinks=true;input.sharePortal=true;input.permissions=Object.fromEntries([...host().querySelectorAll('[data-portal-permission]')].map(n=>[n.dataset.portalPermission,n.value]));}
    if(action==='create'||action==='preview'){
     const current=state.menuApprovalReview,revision=state.sheet?.sheet?.revision;
     if(!revision)throw Error('Save the Event Sheet first.');
     feedback('Checking the latest saved menu…');
     const latest=await call("/api/ops/menu/saved-draft?eventId="+encodeURIComponent(id)+"&working=1");
     if(state.eventId!==id||!region.isConnected||state.sheet?.sheet?.revision!==revision)return;
     if(latest.locked||eventMenuSummary(latest,revision).state!=='draft'||!latest.revision)throw Error('Open Menu & Allergens, review and save the menu against the current Event Sheet revision, then preview the portal.');
     if(action==='create'&&![current,state.portalPreviewReview].some(review=>review?.id===id&&(review===current||review.profile===getProfile())&&review.revision===revision&&review.result?.revision===latest.revision&&!review.result.stale&&!review.result.locked))throw Error('The saved menu has changed or has not been reviewed. Preview the portal before sharing.');
     input.sheetRevision=revision;input.menuRevision=latest.revision;
     latestReview={id,revision,result:latest,profile:getProfile()};
     if(action==='create'&&input.sharePortal&&!window.confirm('Share client contact details, event itinerary and hall setup with the verified client, alongside the menu and enabled drinks selection?')){feedback('Cancelled. No changes made.');return;}
     if(action==='create'&&input.shareDrinks&&!window.confirm('Share the enabled drinks package selection and its saved price visibility setting?')){feedback('Cancelled. No changes made.');return;}
     if(action==='create'&&input.sharePortal&&input.shareDrinks&&input.permissions?.drinks!=='hidden'&&input.permissions?.extras!=='hidden')input.sharePayments=window.confirm('Also share recorded payment balances for the currently released drinks charges? Cancel means share the portal without payment balances.');
     if(action==='create'&&!window.confirm(input.shareCatalogue?'Share the active client-safe dish catalogue for this event? Names, categories, dietary labels and declarations are shared; no prices or internal notes. Verify the recipient and share the access code separately. Client selections remain requests.':'Create a confidential review link for this exact revision? Verify the intended recipient and share the access code separately.')){feedback('Cancelled. No changes made.');return;}
    }
    if(action==='revoke'&&!window.confirm('Revoke all active review links for this event?')){feedback('Cancelled. No changes made.');return;}
    feedback(action==='create'?'Creating client link…':'Processing portal action…');
     if(action==='save-branding'){
      const file=host().querySelector('[data-portal-cover]')?.files?.[0];
      if(file){
       if(!["image/png","image/jpeg","image/webp"].includes(file.type)||file.size>20*1024*1024)throw Error("Choose a PNG, JPEG or WebP image under 20 MB.");
       const bitmap=await createImageBitmap(file);
       try{
        const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');if(!ctx)throw Error("Image conversion unavailable.");
        let limit=1200,image="";
        while(limit>=240){const scale=Math.min(1,limit/Math.max(bitmap.width,bitmap.height));canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));ctx.fillStyle="#ffffff";ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);image=canvas.toDataURL("image/png");if(image.length<=333350)break;limit=Math.floor(limit*.8);}
        if(!image.startsWith("data:image/png;base64,")||image.length>333350)throw Error("Cover image too large after resizing. Choose another photo.");
        if(state.eventId!==id||!region.isConnected)return;
        const uploaded=await call('/api/ops/client-portal-cover/'+encodeURIComponent(id),'POST',{logo:image});
        input.branding.coverRef=uploaded.ref;
       }finally{bitmap.close();}
      }
      if(state.eventId!==id||!region.isConnected)return;
     }
     const response=await call('/api/ops/client-review/'+encodeURIComponent(id),'POST',input);
     if(state.eventId!==id||!region.isConnected)return;
     region.replaceChildren();
     feedback(action==='create'?response.proposal?'Review the client and release to their existing portal below.':'Client link and access code generated below.':action==='preview'?'Client preview ready below.':action==='receipts'?'Client responses loaded below.':action==='save-permissions'?'Client permissions saved.':action==='save-branding'?'Portal branding saved.':'Review links revoked.');
     if(action==='save-permissions'||action==='save-branding'){
      state.sheet.source.clientPortalSettings=response.settings;
      if(state.sheet.source.sharedTiming)state.sheet.source.sharedTiming.planningRevision=response.planningRevision;
      region.textContent=action==='save-branding'?'Portal branding saved for this event.':'Client permissions saved for this event.';
      if(action==='save-branding'){const cover=host().querySelector('[data-portal-cover]'),remove=host().querySelector('[data-portal-remove-cover]'),status=host().querySelector('[data-portal-cover-status]');if(cover)cover.value="";if(remove)remove.checked=false;if(status)status.textContent=response.settings.branding?.coverRef?'Cover saved':'No cover selected';}
     }else if(action==='create'&&response.proposal){
      publishToProposal(region,response,call,id);
     }else if(action==='create'){
      const link=document.createElement('input');link.readOnly=true;link.value=response.url;link.setAttribute('aria-label','Confidential client review link');link.style.width='100%';
      const code=document.createElement('input');code.readOnly=true;code.value=response.accessCode;code.setAttribute('aria-label','Separate access code');code.style.width='100%';
      const notice=document.createElement('p');notice.textContent='Confidential link (expires '+response.expiresAt+'). Copy it now.';
      const codeLabel=document.createElement('p');codeLabel.textContent='Separate access code — share through a different channel. Verify the recipient before sharing. Both are displayed only now.';
      region.append(notice,link,codeLabel,code);link.focus();link.select();publishToProposal(region,response,call,id);
     }else if(action==='preview'){
      const model=response.preview,make=(tag,value)=>{const el=document.createElement(tag);el.textContent=value;return el;};
      const preview=make('section','');preview.className='raga-client-preview';region.append(preview);
      const hero=make('header','');hero.className='raga-client-preview-hero';hero.append(make('small','RAGASAAN · YOUR EVENT'),make('h2',model.event.title),make('p',[model.event.date,model.event.venue].filter(Boolean).join(' · ')));if(model.portal?.branding?.logo){const logo=document.createElement('img');logo.className='raga-portal-logo';logo.alt='Ragasaan';logo.src=model.portal.branding.logo;hero.prepend(logo);}if(model.portal?.branding?.cover){const cover=document.createElement('img');cover.className='raga-portal-cover';cover.alt='Event cover photograph';cover.src=model.portal.branding.cover;hero.prepend(cover);}if(model.portal?.branding?.welcome||model.portal?.personalisation?.welcome)hero.append(make('p',model.portal?.branding?.welcome||model.portal.personalisation.welcome));preview.append(hero);
      const section=(title,lines)=>{const n=make('section','');n.className='raga-client-preview-section';n.append(make('h3',title));for(const line of lines)n.append(make('p',line));preview.append(n);};
      section('Event details',[model.event.title,model.event.date,model.event.venue,...(model.portal?.clientContact?[([model.portal.clientContact.name,model.portal.clientContact.phone].filter(Boolean).join(' · '))]:[])].filter(Boolean));
      if(model.permissions?.guests!=="hidden")section('Meal sessions',model.event.sessions.map(s=>[s.name,s.guests===null?'':s.guests+' guests',s.hall].filter(Boolean).join(' · ')));
      if(model.portal?.itinerary){section('Itinerary',model.portal.itinerary.map(r=>[r.start,r.end,r.activity,r.hall].filter(Boolean).join(' · ')));}if(model.portal?.hallSetup){section('Hall setup',model.portal.hallSetup.map(r=>[r.session,r.hall,r.tables===null?'':r.tables+' tables',r.layout,r.seating].filter(Boolean).join(' · ')));}
      for(const meal of model.menu)section(meal.name,meal.dishes.map(d=>[d.name,d.course,d.dietary,'Declared: '+(d.declared.join(', ')||'Verify with catering team'),'May contain: '+(d.may.join(', ')||'Verify with catering team')].filter(Boolean).join(' · ')));
      if(model.drinks)section('Available drinks packages',model.drinks.packages.map(p=>p.name+(typeof p.price==='number'?' · £'+p.price.toFixed(2)+' + VAT / guest':'')));
      if(model.iceCharge)section('Ice Charges',[model.iceCharge.label,'Total including VAT '+cash(model.iceCharge.grossPence),'Agreed charge · display only']);
      preview.append(make('small','Client-safe content preview · no invitation created or response submitted.'));
      state.portalPreviewReview=latestReview;
     }else if(action==='receipts'){
      if(!response.receipts?.length&&!response.drafts?.length)region.textContent='No client responses recorded.';
      for(const portal of response.activePortals||[]){if(portal.sectionProgress){const p=document.createElement('p');p.textContent='Client review progress (not final acceptance): '+(portal.sectionProgress.sections.join(', ')||'None selected')+' · '+portal.sectionProgress.savedAt;region.append(p);}const renew=document.createElement('button');renew.type='button';renew.textContent='Release revised portal on existing link · Sheet '+portal.sheetRevision+' / Menu '+portal.menuRevision;region.append(renew);renew.onclick=async()=>{if(busy||state.eventId!==id||!region.isConnected)return;const current=state.menuApprovalReview,revision=state.sheet?.sheet?.revision;if(!current||current.id!==id||current.revision!==revision||!current.result?.saved||current.result.stale||current.result.locked){feedback('Save and review the revised menu first.');return;}if(!window.confirm('Release the revised event to the same verified recipient, using the existing link and access code? Previous responses will be retained and fresh acceptance required.'))return;busy=true;renew.disabled=true;try{const result=await call('/api/ops/client-review/'+encodeURIComponent(id),'POST',{action:'republish',linkId:portal.id,confirm:true,sharePortal:true,shareCatalogue:true,shareDrinks:true,sharePayments:host().querySelector('[data-portal-permission="drinks"]')?.value!=='hidden'&&host().querySelector('[data-portal-permission="extras"]')?.value!=='hidden'&&window.confirm('Share recorded payment balances for currently released drinks charges on this revised portal?'),sheetRevision:revision,menuRevision:current.result.revision,permissions:Object.fromEntries([...host().querySelectorAll('[data-portal-permission]')].map(n=>[n.dataset.portalPermission,n.value]))});if(state.eventId===id&&region.isConnected){region.replaceChildren();region.textContent=result.message;}}catch(e){feedback(e.message||String(e));}finally{busy=false;renew.disabled=false;}};}
      for(const draft of response.drafts||[]){const card=document.createElement('section');card.className='raga-client-preview-section';const title=document.createElement('h3');title.textContent=draft.stale?'Previous client draft · review required':'Client draft · not submitted';card.append(title);for(const line of ['Saved '+draft.submittedAt,'Draft revision '+draft.draftRevision,draft.note,draft.proposalSummary].filter(Boolean)){const p=document.createElement('p');p.textContent=line;card.append(p);}region.append(card);}
      for(const receipt of response.receipts||[]){const p=document.createElement('p');p.textContent=[receipt.decision,receipt.submittedAt,'Sheet revision '+receipt.sheetRevision,'Menu revision '+receipt.menuRevision,receipt.note,receipt.proposalSummary?'Requested changes: '+receipt.proposalSummary:'','Receipt '+receipt.id].join(' · ');region.append(p);
       if(receipt.decision==='accept'&&!receipt.revisionReview&&(response.activePortals||[]).some(l=>l.id===receipt.id)&&receipt.sheetRevision===state.sheet?.sheet?.revision&&state.sheet?.sheet?.status==='Draft'&&!state.sheet.sheet.plannerApproved&&!state.sheet.sheet.clientApproved){const verify=document.createElement('button');verify.type='button';verify.textContent='Verify online acceptance & record Co-Ordinator approval';region.append(verify);verify.onclick=async()=>{if(busy||state.eventId!==id||!region.isConnected)return;try{const sheet=state.sheet.sheet,seatingForm=host()?.querySelector('[data-ops-form="event"]');if(seatingForm?.querySelector('[data-seating-editor]')&&(JSON.stringify(readSeating(seatingForm))!==JSON.stringify(state.savedSeating||[])||JSON.stringify(readFloorFixtures(seatingForm))!==JSON.stringify(state.savedFloorFixtures||[])||JSON.stringify(sheet.data?.floorAttachments||[])!==JSON.stringify(state.savedFloorAttachments||[])))throw Error('Save seating changes before recording acceptance.');const args=menuApprovalArgs();if(sheet.revision!==receipt.sheetRevision||args.expectedMenuRevision!==receipt.menuRevision)throw Error('Client receipt is stale. Release the revised portal.');if(!window.confirm('Confirm Co-Ordinator review and verify the online client acceptance for this exact saved event and menu revision? This can release the final departmental handover.'))return;busy=true;verify.disabled=true;const approved=await call('/api/ops/event-sheet/'+encodeURIComponent(id),'POST',{expectedRevision:sheet.revision,data:sheet.data,plannerApproved:true,clientApproved:true,portalReceiptId:receipt.id,...args});await refresh();say(approvalResultMessage(approved,'Online client acceptance and Co-Ordinator approval recorded.'),true);}catch(e){showError(e);}finally{busy=false;verify.disabled=false;}};}
       if(receipt.profileChanges?.length){
        const card=document.createElement('section');card.className='raga-client-preview-section';const h=document.createElement('h3');h.textContent='Apply client details';card.append(h);
        const choices=[];for(const change of receipt.profileChanges){const label=document.createElement('label'),check=document.createElement('input');check.type='checkbox';check.checked=true;choices.push({id:change.id,check});label.append(check,document.createTextNode(' '+change.label+': '+(change.before||'Blank')+' → '+change.after));card.append(label);}
        const apply=document.createElement('button');apply.type='button';apply.textContent='Apply selected changes';card.append(apply);region.append(card);
        apply.onclick=async()=>{if(busy||state.eventId!==id||!card.isConnected)return;const selected=choices.filter(x=>x.check.checked).map(x=>x.id);if(!selected.length){clientPortalFeedback(apply,'Select at least one client change.');return;}if(!window.confirm('Apply the selected client changes to the saved draft? Save any other Event Sheet edits first. The linked menu must be reviewed again.'))return;
         busy=true;apply.disabled=true;try{const result=await call('/api/ops/client-review/'+encodeURIComponent(id),'POST',{action:'apply-profile',receiptId:receipt.id,sheetRevision:receipt.sheetRevision,menuRevision:receipt.menuRevision,selected,confirm:true});if(state.eventId===id){await refresh();say(result.message,true);}}catch(e){clientPortalFeedback(apply,'Portal action failed: '+(e.message||String(e)));showError(e);}finally{busy=false;apply.disabled=false;}
        };
       }
       if(receipt.canApplyDietary){
        const card=document.createElement('section');card.className='raga-client-preview-section';const h=document.createElement('h3');h.textContent='Review dietary requirements';card.append(h);
        for(const change of receipt.proposals.dietaryChanges){const p=document.createElement('p');const describe=r=>r?[r.diet,r.allergy?'Allergy: '+r.allergy:''].filter(Boolean).join(' · ')||'No visible declaration':'New requirement';p.textContent=[change.session,change.hall,'Table '+change.number,change.after.seat?'Seat '+change.after.seat:'Whole table',describe(change.before)+' → '+describe(change.after)].filter(Boolean).join(' · ');card.append(p);}
        const label=document.createElement('label'),check=document.createElement('input');check.type='checkbox';label.append(check,document.createTextNode(' I verified all dietary and allergy amendments, including any removed declarations, with the client and catering team.'));card.append(label);
        const apply=document.createElement('button');apply.type='button';apply.textContent='Apply dietary requirements';apply.disabled=true;check.onchange=()=>apply.disabled=!check.checked;card.append(apply);region.append(card);
        apply.onclick=async()=>{if(busy||!check.checked||state.eventId!==id||!card.isConnected)return;if(!window.confirm('Apply the reviewed dietary requirements to the saved Event Sheet? Save other edits first. Review the linked menu and regenerate dietary labels before release.'))return;busy=true;apply.disabled=true;try{const result=await call('/api/ops/client-review/'+encodeURIComponent(id),'POST',{action:'apply-dietary',receiptId:receipt.id,sheetRevision:receipt.sheetRevision,menuRevision:receipt.menuRevision,confirm:true,dietaryReviewed:true});if(state.eventId===id){await refresh();say(result.message,true);}}catch(e){clientPortalFeedback(apply,'Portal action failed: '+(e.message||String(e)));showError(e);}finally{busy=false;apply.disabled=!check.checked;}};
       }
       if(receipt.guestCommercialReview){
        const p=document.createElement('p');p.textContent='Guest numbers: commercial review required. Use Extra Charges for accepted additional guests; reductions require an agreed amendment.';region.append(p);
       }
       if(receipt.canApplyGuests){
        const card=document.createElement('section');card.className='raga-client-preview-section';const h=document.createElement('h3');h.textContent='Review guest numbers';card.append(h);
        const choices=[];for(const change of receipt.proposals.guestCounts){const label=document.createElement('label'),check=document.createElement('input');check.type='checkbox';check.checked=true;choices.push({index:change.sessionIndex,check});label.append(check,document.createTextNode(' '+[change.name,change.hall].filter(Boolean).join(' · ')+': '+change.previous+' → '+change.requested+' guests'));card.append(label);}
        const apply=document.createElement('button');apply.type='button';apply.textContent='Apply guest numbers';card.append(apply);region.append(card);
        apply.onclick=async()=>{if(busy||state.eventId!==id||!card.isConnected)return;const selected=choices.filter(x=>x.check.checked).map(x=>x.index);if(!selected.length){clientPortalFeedback(apply,'Select at least one meal session.');return;}if(!window.confirm('Confirm these guest changes have been commercially reviewed and do not require an additional charge or contract amendment. Save other Event Sheet edits first. Planning, staffing and POs will require review.'))return;
         busy=true;apply.disabled=true;try{const result=await call('/api/ops/client-review/'+encodeURIComponent(id),'POST',{action:'apply-guests',receiptId:receipt.id,sheetRevision:receipt.sheetRevision,menuRevision:receipt.menuRevision,selected,confirm:true,commercialReviewed:true});if(state.eventId===id){await refresh();say(result.message,true);}}catch(e){clientPortalFeedback(apply,'Portal action failed: '+(e.message||String(e)));showError(e);}finally{busy=false;apply.disabled=false;}
        };
       }
       if(receipt.canApplyMenuLogo){
        const card=document.createElement('section');card.className='raga-client-preview-section';const h=document.createElement('h3');h.textContent='Bride & Groom logo';card.append(h);
        const note=document.createElement('p');note.textContent=receipt.proposals.menuLogo.ref?'Client requested a replacement logo. Open the uploaded image to verify it before applying.':'Client requested logo removal.';card.append(note);
        let reviewed=!receipt.proposals.menuLogo.ref;
        const apply=document.createElement('button');apply.type='button';apply.textContent='Apply logo change';apply.disabled=!reviewed;
        if(receipt.proposals.menuLogo.ref){const inspect=document.createElement('button');inspect.type='button';inspect.textContent='Preview uploaded logo';card.append(inspect);inspect.onclick=async()=>{if(busy||state.eventId!==id||!card.isConnected)return;inspect.disabled=true;try{const data=await call('/api/ops/client-review/'+encodeURIComponent(id),'POST',{action:'preview-menu-logo',receiptId:receipt.id});if(state.eventId!==id||!card.isConnected)return;const image=document.createElement('img');image.className='raga-portal-logo';image.alt='Client submitted Bride & Groom logo';image.src=data.image;card.insertBefore(image,apply);reviewed=true;apply.disabled=false;}catch(e){clientPortalFeedback(inspect,'Portal action failed: '+(e.message||String(e)));showError(e);}finally{inspect.disabled=false;}};}
        card.append(apply);region.append(card);
        apply.onclick=async()=>{if(busy||!reviewed||state.eventId!==id||!card.isConnected)return;if(!window.confirm('Apply the reviewed logo change to the saved Menu Studio draft? The menu will require renewed approval.'))return;busy=true;apply.disabled=true;try{const result=await call('/api/ops/client-review/'+encodeURIComponent(id),'POST',{action:'apply-menu-logo',receiptId:receipt.id,sheetRevision:receipt.sheetRevision,menuRevision:receipt.menuRevision,confirm:true});if(state.eventId===id){await refresh();say(result.message,true);}}catch(e){clientPortalFeedback(apply,'Portal action failed: '+(e.message||String(e)));showError(e);}finally{busy=false;apply.disabled=!reviewed;}};
       }
       if(receipt.canApplyFood){
        const card=document.createElement('section');card.className='raga-client-preview-section';const heading=document.createElement('h3');heading.textContent='Review food selections';card.append(heading);
        for(const change of [...(receipt.proposals.selection.remove||[]).map(x=>({...x,action:'Remove'})),...(receipt.proposals.selection.add||[]).map(x=>({...x,action:'Add'}))]){const p=document.createElement('p');p.textContent=[change.action,change.meal,change.course,change.name,...(change.action==='Add'?['Declared: '+(change.declared?.join(', ')||'Verify with catering team'),'May contain: '+(change.may?.join(', ')||'Verify with catering team'),change.dietary]:[])].filter(Boolean).join(' · ');card.append(p);}
        const apply=document.createElement('button');apply.type='button';apply.textContent='Apply food selections';card.append(apply);region.append(card);
        apply.onclick=async()=>{if(busy||state.eventId!==id||!card.isConnected)return;if(!window.confirm('Apply these dish changes to the saved Menu Studio draft? Save other Event Sheet edits first. This does not approve the menu.'))return;busy=true;apply.disabled=true;try{const result=await call('/api/ops/client-review/'+encodeURIComponent(id),'POST',{action:'apply-food',receiptId:receipt.id,sheetRevision:receipt.sheetRevision,menuRevision:receipt.menuRevision,confirm:true});if(state.eventId===id){await refresh();say(result.message,true);}}catch(e){clientPortalFeedback(apply,'Portal action failed: '+(e.message||String(e)));showError(e);}finally{busy=false;apply.disabled=false;}};
       }
       if(receipt.proposals?.drinks){const link=document.createElement('button');link.type='button';link.textContent='Review drinks request in package planner';link.onclick=()=>navigate('drinksPackages:'+id+':'+receipt.id);region.append(link);}}
     }else region.textContent='Review links revoked.';
    }catch(e){feedback('Portal action failed: '+(e.message||String(e)));if(state.eventId===id&&region.isConnected)showError(e);}
    finally{b.disabled=false;}
    return;
   }
   if(a==="open-local-renderer"){
     const id=state.eventId;let revision=Number(b.dataset.opsRevision);
     if(!id||!Number.isSafeInteger(revision)||revision<1)throw Error("Save the Event Sheet draft first.");
     b.disabled=true;b.hidden=true;
     const root=host(),mount=root?.querySelector("[data-ops-pro-editor]"),profile=getProfile(),warning=root?.querySelector("[data-menu-recovery-warning]");
     const active=()=>state.mode==="event"&&state.eventId===id&&state.eventSectionView==="menu"&&state.menuPane!=="summary"&&mount?.isConnected&&state.sheet?.sheet?.revision===revision&&root===host()&&!root.hidden&&profile===getProfile();
     const review=root?.querySelector("[data-ops-menu-review]"),region=root?.querySelector("[data-ops-designer-review]"),repair=root?.querySelector(".ops-menu-source");
     if(review)review.hidden=false;
     if(region){region.hidden=false;region.replaceChildren();}
     if(repair){repair.hidden=true;repair.open=false;}
     if(warning)warning.textContent="Opening saved menu…";
     try{
      const draftPath="/api/ops/menu/saved-draft?eventId="+encodeURIComponent(id)+"&working=1";
      const saved=await call(draftPath+"&recover=1");
      if(!active()||saved.sourceRevision!==revision)throw Error("Event Sheet changed. Reopen the selected event.");
      if(saved.locked)throw Error("Editable menu unavailable; reload the event.");
      let recovered=recoverMenuDraft(saved,revision);
      let recoveryPending=saved.stale===true;
      const handoffPath="/api/ops/menu/designer-handoff?eventId="+encodeURIComponent(id)+"&format=designer-draft&catalog=1";
      let result;
      try{result=await call(handoffPath);}catch(error){if(!recovered)throw error;}
      if(!active()||result&&result.source?.revision!==revision)throw Error("Saved Event Sheet revision changed. Reopen the event.");
      const initialEmptyDraft=!recovered&&saved.revision===0&&result?.initialSnapshot&&result.source?.saved&&result.source.status==='Draft'&&result.printApproval===false;
      if(!recovered&&!initialEmptyDraft&&result?.readyForDesignerDraft!==true){
       if(repair){repair.hidden=false;repair.open=true;}
       const empty=Array.isArray(result?.issues)&&result.issues.length>0&&result.issues.every(x=>["NO_SUPPORTED_MEALS","NO_MATCHED_DISHES"].includes(x.code));
       if(region)region.innerHTML=empty?"":designerReviewMarkup(result);
       if(warning)warning.textContent=empty?"Select dishes and save the menu draft to open Menu Builder.":"Review the meal or dish mapping and save the corrected menu.";
       b.hidden=false;return;
      }
      if(saved.stale){
       if(!result?.coursePlans)throw Error("Reload the current Event Sheet to synchronise course selections.");
       recovered=syncRecoveredCoursePlans(recovered,result.coursePlans);
      }
      const fresh=recovered||(initialEmptyDraft?validateRendererPreviewPackage({format:'po-raga-renderer-preview-v1',printApproval:false,sourceRevision:revision,snapshot:result.initialSnapshot},{allowEmpty:true}):makeRendererPreviewPackage(result));
      const itinerary=readEventSheetLogistics(root.querySelector('[data-ops-form="event"]')).itinerary;
      if(saved.stale&&fresh.snapshot)fresh.snapshot=applyItineraryToSnapshot(fresh.snapshot,itinerary);
      const message=saved.pendingMaterial?"Menu content changes pending approval. The previous approved handover remains unchanged.":recoveryPending?"Warning: previous menu from Event Sheet revision "+saved.previousDraft.sourceRevision+" opened against revision "+revision+". Review meal changes, dishes, allergens and design. Save to confirm this revision; food release remains blocked until saved.":!result?.readyForDesignerDraft&&recovered?"Saved menu opened. Event Sheet source requires review; compare meal details and declarations before saving.":"";
      if(warning)warning.textContent=message;
      const sheet=state.sheet.sheet,canEditMealInstructions=sheet.status==="Draft"&&!sheet.plannerApproved&&!sheet.clientApproved;
      const authoritativeNames=new Set((sheet.data?.eventInfo?.sessions||event()?.sessions||[]).map(m=>m.name));
      const instructionSessions=canEditMealInstructions?[...new Set((fresh.snapshot?.sessions||[]).map(m=>m.name).filter(n=>authoritativeNames.has(n)))]:[];
      const hostMealInstructions=(sheet.data?.mealInstructions||[]).filter(n=>instructionSessions.includes(n.session)).map(n=>({session:n.session,note:n.note,formatted:!!n.rich}));
      mount.dataset.mealInstructionSessions=JSON.stringify(instructionSessions);
      await openIntegratedRenderer(async()=>{
       if(!active())throw Error("Event selection changed.");
       return {...fresh,draftRevision:saved.revision,savedDraft:recovered,catalog:result?.catalog||{items:[]},recoveryWarning:message,initialEmptyDraft:!!initialEmptyDraft,liveSave:!message&&!saved.stale,hostMealInstructionSessions:instructionSessions,hostMealInstructions};
      },window,async(draft,expectedRevision,mealInstructionChanges)=>{
       if(!active()||draft?.sourceRevision!==revision||!Number.isSafeInteger(expectedRevision)||expectedRevision<0)throw Error("Invalid or changed draft revision");
       // Saving the current working revision does not constitute allergen confirmation or release approval.
       const result=await call(draftPath,"POST",{sourceRevision:revision,expectedRevision,draft,syncItinerary:true,...(canEditMealInstructions&&mealInstructionChanges!==undefined?{mealInstructionChanges}:{})});
       if(!result?.ok)throw Error(result?.error||"Draft save failed");
       if((result.itinerarySynced||result.mealInstructionsSynced)&&active()){
        try{const updated=await call("/api/ops/event-sheet/"+encodeURIComponent(id));if(active()&&updated.sheet?.revision===result.sourceRevision){revision=result.sourceRevision;state.sheet=updated;refreshSavedRevision(root,updated.sheet);b.dataset.opsRevision=String(revision);
         if(result.itinerarySynced)syncMenuItinerary(root,draft.snapshot);
         if(result.mealInstructionsSynced){
          for(const item of mealInstructionChanges||[]){const n=[...root.querySelectorAll("[data-instruction-session]")].find(n=>n.dataset.instructionSession===item.session);const text=updated.sheet.data?.mealInstructions?.find(x=>x.session===item.session)?.note||"";if(n&&n.value!==text){if(n.applySavedRichNote)n.applySavedRichNote(text);else{n.value=text;n.richNote=null;}}}
         }}else if(warning?.isConnected)warning.textContent="Menu saved. Reopen the event to load the latest Event Sheet.";}
        catch{if(warning?.isConnected)warning.textContent="Menu saved. Reopen the event to load the saved Event Sheet.";}
       }
       recoveryPending=false;if(warning?.isConnected&&active())warning.textContent="Current menu saved. The approved service snapshot remains separate.";
       void refreshInlineMenuSummary();void loadSectionProgress(root);
       const changeHost=root?.querySelector("[data-menu-change-notification]");if(changeHost)void loadWorkspaceModule("./menu-change-controls.mjs",()=>import("./menu-change-controls.mjs")).then(m=>{if(active()&&changeHost.isConnected)return m.mountMenuChangeNotification({host:changeHost,call,eventId:id,active:()=>active()&&changeHost.isConnected,onChange:()=>refresh()});}).catch(()=>{});
       return result;
      },Object.assign({mount,menuBuildOnly:true,mealInstructionEditing:canEditMealInstructions},{onTimingPreview:snapshot=>{if(active())syncMenuItinerary(root,snapshot);}}));
      if(active()&&mount?.firstElementChild){mount.dataset.nativeEditorReady="";placeMealNotes(root);if(repair){repair.open=false;repair.hidden=true;}if(region){region.replaceChildren();region.hidden=true;}if(review)review.hidden=true;}
      say(message||"Current menu loaded. Editing does not alter the approved handover.",!message);
     }catch(e){if(active()){b.hidden=false;if(warning)warning.textContent="Menu opening failed: "+(e.message||String(e));throw e;}}finally{b.disabled=false;}
     return;
    }
    if(a==="export-renderer-preview"){
     const id=state.eventId,revision=Number(b.dataset.opsRevision);
     if(!id||!Number.isSafeInteger(revision))return;
     b.disabled=true;
     try{
      const result=await call("/api/ops/menu/designer-handoff?eventId="+encodeURIComponent(id)+"&format=designer-draft");
      if(state.eventId!==id||result.source?.revision!==revision)throw Error("Saved Event Sheet revision changed. Review the menu again before exporting.");
      const draft=makeRendererPreviewPackage(result);
      const blob=new Blob([JSON.stringify(draft,null,2)],{type:"application/json"});
      const url=URL.createObjectURL(blob),link=document.createElement("a");
      link.href=url;link.download="PO-Raga-Menu-Preview-"+id.replace(/[^a-z0-9-]/gi,"-")+"-r"+revision+".json";
      link.click();setTimeout(()=>URL.revokeObjectURL(url),2000);
      say("Draft preview file downloaded. It is not approved for printing.",true);
     }finally{b.disabled=false;}
     return;
    }
    if(a==="review-designer-draft"){
     // The legacy action must never mount a second full preview.
     const open=host()?.querySelector('[data-ops-menu-review] > [data-ops-action="open-local-renderer"]');
     if(state.eventSectionView==="menu"&&state.menuPane!=="summary"&&open&&!open.disabled)open.click();
     return;
    }
    if(a==="menu-studio"){navigate("menu");return;}
   if(a==="kitchen-green"||a==="kitchen-purple"){if(!dispatchAllowed())throw Error("Dispatch zone unavailable.");state.mode="dispatch";state.zone=a==="kitchen-green"?"GREEN":"PURPLE";state.view="weekly";state.page=0;state.department="";revealHost();await refresh();return;}
   if((["zone-save","print-a3"].includes(a)||a.startsWith("kitchen-item-"))&&state.zone==="PURPLE"){
    if(busy)return;
    const incomplete=[...host().querySelectorAll("[data-ops-override]")].find(input=>input.value!==""&&!input.closest("td").querySelector("[data-pack-reason]")?.value.trim());
    if(incomplete)throw Error("Complete the Purple pack override reason before saving or printing.");
   }
   if(a==="temporary-create"||a==="temporary-update"){
    if(busy||!["GREEN","PURPLE"].includes(state.zone))return;
    const row=b.closest("tr"),create=a==="temporary-create",zone=state.zone,profile=getProfile();
    const eventId=create?row.querySelector("[data-temp-event]").value:row.dataset.tempOwner;
    const input=row.querySelector("[data-temp-qty]"),quantity=input.valueAsNumber;
    if(!Number.isSafeInteger(quantity)||quantity<(create?1:0)||quantity>1000000)throw Error("Enter a valid whole quantity.");
    const extra=create?{department:row.dataset.kitchenDepartment,name:row.querySelector("[data-kitchen-item-name]").value.trim(),unit:row.querySelector("[data-kitchen-item-unit]").value.trim()}:{id:row.dataset.tempId,previous:Number(row.dataset.tempPrevious)};
    if(create&&(!extra.name||!extra.unit))throw Error("Enter an item name and unit.");
    busy=true;b.disabled=true;
    try{
     await call("/api/ops/kitchen/event-item","POST",{action:create?"create":"quantity",eventId,zone,quantity,...extra});
     dispatchUpdates?.postMessage("warehouse-requirements-saved");
     if(profile===getProfile()&&state.zone===zone&&row.isConnected){await loadKitchen();render();say("Event quantity saved.",true);}
    }finally{busy=false;b.disabled=false;}
    return;
   }
   if(a.startsWith("kitchen-item-")){
    if(busy||state.kitchenCatalogueEditable!==true||!["GREEN","PURPLE"].includes(state.zone))return;
    const [command,id]=a.split(":"),action=command.slice("kitchen-item-".length),row=b.closest("tr");
    if(!row||!["create","update","archive"].includes(action))return;
    const zone=state.zone,eventId=state.eventId,profile=getProfile(),department=row.dataset.kitchenDepartment||row.querySelector("[data-kitchen-item-department]")?.value;
    const name=row.querySelector("[data-kitchen-item-name]")?.value.trim(),unit=row.querySelector("[data-kitchen-item-unit]")?.value.trim();
    if(action!=="archive"&&(!name||!unit||!department))throw Error("Enter the department, name and unit.");
    if(action==="archive"&&!window.confirm("Archive this unused shared custom item? Items with saved packing quantities cannot be archived."))return;
    busy=true;b.disabled=true;
    try{await call("/api/ops/kitchen/catalog-item","POST",{action,id,zone,department,name,unit});state.catalog=[];if(getProfile()===profile&&state.eventId===eventId&&state.zone===zone){await loadCatalog();await loadKitchen();render();say("Shared kitchen catalogue updated.",true);}dispatchUpdates?.postMessage("warehouse-requirements-saved");}
    catch(e){if(String(e.message).includes("KITCHEN_ITEM_IN_USE_OR_DUPLICATE"))throw Error("Name already exists, or the item has saved quantities. Use a replacement item rather than changing its unit or archiving it.");throw e;}finally{busy=false;b.disabled=false;}
    return;
   }
   if(a==="zone-save"){
    if(busy||!state.eventId||!["GREEN","PURPLE"].includes(state.zone))return;
    const id=state.eventId,zone=state.zone,profile=getProfile(),root=host(),review=state.zoneReview;
    if(!review)throw Error("Refresh the packing data before saving.");
    if(review.missing?.length||review.conflict?.length)throw Error("Resolve missing or conflicting packing quantities before saving.");
    busy=true;b.disabled=true;
    try{await call("/api/ops/kitchen/zone-review/"+encodeURIComponent(id)+"?zone="+zone,"POST",{action:"save",fingerprint:review.fingerprint});dispatchUpdates?.postMessage("warehouse-requirements-saved");if(state.eventId===id&&state.zone===zone&&profile===getProfile()&&root===host()){await loadKitchen();render();say("Event preparation saved.",true);}}finally{busy=false;b.disabled=false;}return;
   }
   if(a==="print-a3"){await printA3();return;}
   if(a==="section-required"||a==="section-not-required"||a==="section-reviewed"){
    const department=b.closest("[data-dispatch-department]")?.dataset.dispatchDepartment;
    if(!sections().includes(department))throw Error("Select a valid department.");
    const review=state.detail?.sections?.find(s=>s.zone===state.zone&&s.department===department);
    const required=a==="section-required"?true:a==="section-not-required"?false:review?.required===1?true:review?.required===0?false:null;
    const reviewed=a==="section-reviewed"?!(review?.reviewedAt):false;
    await call("/api/ops/kitchen/section","POST",{eventId:state.eventId,zone:state.zone,department,required,reviewed});dispatchUpdates?.postMessage("warehouse-requirements-saved");
    await loadKitchen();render();return;
   }
   if(["hall-instruction-add","hall-location-add","hall-instruction-remove","hall-location-remove"].includes(a)){
    const form=host()?.querySelector('[data-ops-form="event"]'),table=form?.querySelector('.ops-hall-note-table');if(!table)return;
    if(state.sheet?.sheet?.status==="Final"||!state.sheet?.source)throw Error("This Event Sheet is read-only.");
    const group=b.closest('[data-hall-location]'),row=b.closest('[data-hall-row]');
    const remove=r=>{const fixed=r.dataset.hallFixed==="yes",bar=[...form.querySelectorAll("[data-bar-row]")].find(n=>n.dataset.barRow===r.dataset.hallRow),stage=bar?.querySelector('[name="hallStage"]')?.value||r.querySelector('[name="hallOriginalStage"]')?.value||"";if(fixed||stage){for(const n of r.querySelectorAll('[name="hallActivity"],[name="hallTables"],[name="hallLayout"],[name="hallSeating"],[name="hallEquipment"],[name="hallNotes"],[name="hallSetupText"]')){n.value="";n.resetRichNote?.();}}else{bar?.remove();r.remove();}};
    if(a==="hall-instruction-remove"&&row){if(row.querySelector('[name="hallSetupText"]')?.value.trim()&&!window.confirm("Clear or remove this setup instruction?"))return;remove(row);if(group&&!group.querySelector('[data-hall-row]'))group.remove();return;}
    if(a==="hall-location-remove"&&group){const rows=[...group.querySelectorAll('[data-hall-row]')];if(rows.some(r=>r.dataset.hallFixed==="yes"))throw Error("Selected meal locations cannot be deleted. Clear individual instructions instead.");if(!window.confirm("Remove this optional setup location and its instructions? Existing bar notes are retained."))return;rows.forEach(remove);if(!group.querySelector('[data-hall-row]'))group.remove();return;}
    if(table.querySelectorAll('[data-hall-row]').length>=40)throw Error("Maximum 40 setup rows.");
    const location=a==="hall-location-add"?(window.prompt("Location name (e.g. Entrance, Green Room)")||"").trim():group?.dataset.hallLocation;
    if(!location)return;if(location.length>100)throw Error("Location name is too long.");
    const session=(window.prompt("Meal / activity label (leave blank for General)", "")??null);if(session===null)return;if(session.length>80)throw Error("Label is too long.");
    const indexes=[...table.querySelectorAll('[data-hall-row]'),...form.querySelectorAll('[data-bar-row]')].map(n=>Number(n.dataset.hallRow??n.dataset.barRow)).filter(Number.isFinite);
    const item={index:Math.max(-1,...indexes)+1,hall:location,session:session.trim(),setupText:"",fixed:false};
    const existing=[...table.querySelectorAll('[data-hall-location]')].find(n=>n.dataset.hallLocation===location);
    if(existing)existing.insertAdjacentHTML("beforeend",hallInstructionRow(item));else table.insertAdjacentHTML("beforeend",hallInstructionGroup(location,[item]));
    const note=table.querySelector('[data-hall-row="'+item.index+'"] textarea');if(note){mountRichNote(note);note.richEditor?.focus();}return;
   }
   if(a==="apply-event-template"||["add-itinerary-evening","add-itinerary","remove-itinerary","toggle-itinerary","add-hall","remove-hall","add-supplier","remove-supplier"].includes(a)){
    const form=host()?.querySelector('[data-ops-form="event"]');
    if(!form)return;
    const omitted=a==="remove-hall"?[...form.querySelectorAll("[data-hall-row]")].find(n=>n.dataset.hallRow===b.dataset.index):null;
    if(a==="remove-hall"&&!omitted)return;
    const draft=readEventForm(form,omitted),source=state.sheet?.source||{},e=event();
    if(a==="apply-event-template"){
     if(!EVENT_TYPES.includes(draft.eventType))throw Error("Choose an event type first.");
     if(!window.confirm("Replace only the current itinerary and hall setup rows with suggested "+draft.eventType+" arrangements? All itinerary times remain unconfirmed. Supplier orders and staffing are not changed."))return;
     const proposed=suggestEventSheet(draft.eventType,source.sessions||e?.sessions||[],"",e?.hall||"");
     draft.itinerary=proposed.itinerary;draft.hallSetup=proposed.hallSetup;
    }else{
     const list=a.includes("itinerary")?draft.itinerary:a.includes("hall")?draft.hallSetup:draft.supplierPlan;
     if(a.startsWith("add-")){
      if(a==="add-itinerary-evening"){
       const entry=eveningArrival(draft.eventInfo?.sessions||source.sessions||e?.sessions||[],list);
       if(entry)list.push(entry);
      }
      if(a==="add-itinerary")list.push({start:"",end:"",activity:"",session:"",hall:e?.hall||"",team:"",notes:""});
      if(a==="add-hall"){
       const session=b.dataset.hallSession??draft.eventInfo?.sessions?.[0]?.name??"";
       const meal=draft.eventInfo?.sessions?.find(x=>x.name===session);
       list.push({session,activity:"",hall:meal?.hall||draft.eventInfo?.hall||e?.hall||"",tables:"",layout:"",seating:"",stage:"",equipment:"",notes:""});
      }
      if(a==="add-supplier")list.push({kind:"",supplier:"",supplierId:"",status:"To confirm",arrival:"",collection:"",contact:"",phone:"",email:"",notes:""});
     }else if(a!=="remove-hall"){
      const index=Number(b.dataset.index);
      if(!Number.isSafeInteger(index)||index<0||index>=list.length)return;
      if(a.includes("itinerary")&&mandatoryTimelineKind(list[index]))throw Error("Mandatory timeline entries cannot be hidden or removed.");if(a==="toggle-itinerary"){if(list[index].timingLink)list[index].hidden=!list[index].hidden;}else if(a!=="remove-itinerary"||!list[index].timingLink)list.splice(index,1);
     }
    }
    if(!state.sheet)state.sheet={sheet:null,source};
    if(!state.sheet.sheet)state.sheet.sheet={revision:0,status:"Draft",data:{}};
    state.sheet.sheet.data={...state.sheet.sheet.data,...draft};
    render();
    return;
   }
   if(a==="menu-meal-tab"){
    const layout=b.closest("[data-menu-source-layout]");if(!layout)return;
    const meal=b.dataset.menuMeal;state.menuMealTab={eventId:state.eventId,meal};
    for(const tab of layout.querySelectorAll("[data-ops-action=\"menu-meal-tab\"]"))tab.setAttribute("aria-pressed",String(tab.dataset.menuMeal===meal));
    for(const panel of layout.querySelectorAll("[data-menu-meal-panel]"))panel.hidden=panel.dataset.menuMealPanel!==meal;
    return;
   }
   if(a==="lux-menu"){
    const form=b.closest('form'),start=b.closest('[data-menu-row]'),read=(row,k)=>row.querySelector('[name="'+k+'"]').value;
    const plans=[...form.querySelectorAll('[data-menu-row]')].filter(syncMenuCourseGate).map(row=>{
     const target=row.querySelector('[name="dishes"]');
     return {session:read(row,"session"),course:read(row,"course"),style:read(row,"servingType"),
      get:()=>target.value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean).map(name=>state.dishCatalog.find(m=>m.name===name)||{name}),
      set:rows=>{target.value=rows.map(x=>x.name).join("\n");target.dispatchEvent(new Event("input",{bubbles:true}));syncMenuCourseGate(row)}}
    });
    const mod=await import("./lux-menu.mjs");
    mod.luxuryMenu({studio:true,custom:true,plans,dishes:state.dishCatalog,account:getProfile()?.username,meal:read(start,"session"),course:read(start,"course"),context:[event()?.venue,event()?.date,event()?.title].filter(Boolean).join(" · "),save:()=>form.querySelector("[data-ops-sync]")?.click()});return;
   }
   if(a==="add-dish"){
    const form=host().querySelector('[data-ops-form="event"]');
    const row=b.closest("[data-menu-row]");
    if(!form||!row)return;
    if(!syncMenuCourseGate(row))throw Error("Complete meal session, meal time and serving type before adding dishes.");
    const name=row.querySelector("[data-ops-dish-select]")?.value.trim()||"";
    if(!name)return;
    // The dropdown is sourced from the canonical imported dish master; free text
    // remains possible, but is never silently counted as a verified master match.
    const existing=row.querySelector('[name="dishes"]');
    const lines=existing.value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
    if(!lines.some(x=>x.toLowerCase()===name.toLowerCase()))lines.push(name);
    existing.value=lines.join("\n");syncMenuCourseGate(row);
    row.querySelector("[data-ops-dish-select]").value="";
    return;
   }
   if(a==="import-linked-menu"){
    const linked=state.linkedMenu;
    if(!linked?.linked||!linked.menus?.length)return;
    if(!window.confirm("Replace the current draft course rows with the explicitly linked approved Menu Studio event? This does not verify client acceptance."))return;
    const form=host().querySelector('[data-ops-form="event"]');
    const data=readEventForm(form);
    data.menus=linked.menus.map(m=>({...m}));
    data.clientMenu={...data.clientMenu,sourceId:linked.sourceId};
    if(!state.sheet.sheet)state.sheet.sheet={revision:0,status:"Draft",data:{}};
    state.sheet.sheet.data={...state.sheet.sheet.data,...data};
    render();
    return;
   }
   if(a==="add-menu"||a==="remove-menu"){
    const form=host().querySelector('[data-ops-form="event"]');
    const data=readEventForm(form),list=data.menus;
    if(a==="add-menu"){const meal=b.dataset.menuMeal??state.menuMealTab?.meal??event()?.sessions?.[0]?.name??"";list.push({session:meal,course:"",servingType:"",time:"",dishes:[]});state.menuMealTab={eventId:state.eventId,meal};}
    else {const index=[...form.querySelectorAll("[data-menu-row]")].indexOf(b.closest("[data-menu-row]"));if(index<0)return;list.splice(index,1);}
    if(!state.sheet.sheet)state.sheet.sheet={revision:0,status:"Draft",data:{}};
    state.sheet.sheet.data={...state.sheet.sheet.data,...data,menus:list};
    render();return;
   }
  }catch(e){showError(e);}
 }
 function syncOvernightControls(row){
  const start=row.querySelector('[name="itinStart"],[data-shared-start],[data-amend-field="start"]'),end=row.querySelector('[name="itinEnd"],[data-shared-end],[data-amend-field="end"]'),next=row.querySelector('[name="itinNextDay"],[data-shared-next-day],[data-amend-next]');
  if(start&&end&&next)next.checked=inferOvernightFinish(start.value,end.value);
  const indicator=row.querySelector("[data-itin-next]");if(indicator)indicator.hidden=!inferOvernightFinish(start?.value,end?.value);
 }
 function syncMenuItinerary(root,snapshot=null,preferMenu=true){
  const form=root?.querySelector('[data-ops-form="event"]'),sheet=state.sheet?.sheet;
  if(!form||sheet?.status==="Final"||sheet?.plannerApproved||sheet?.clientApproved)return;
  const e=event(),source=state.sheet?.source||{},data={...sheet?.data,eventInfo:draftRooms(form)},val=(row,name)=>row.querySelector('[name="'+name+'"]')?.value||"";
  const menus=[...form.querySelectorAll("[data-menu-row]")].map(row=>({session:val(row,"session"),course:val(row,"course"),time:val(row,"time")}));
  const current=readEventSheetLogistics(form).itinerary;
  const next=integratedItinerary(current,data.eventInfo.sessions.map(s=>({...s,hall:s.hall||data.eventInfo.hall})),{snapshot,menus,shared:source.sharedTiming,packages:data.approvedDrinksPackages||[],preferMenu});
  if(snapshot)form.menuTimingSnapshot=snapshot;
  const body=form.querySelector(".ops-itinerary-table tbody");if(!body)return;
  const temp=document.createElement("template");temp.innerHTML=eventSheetLogistics(e,{...data,itinerary:next},{...source,barChoices:currentBarChoices(form)});
  const halls=temp.content.querySelector("#ops-event-hall-list");if(halls)form.querySelector("#ops-event-hall-list")?.replaceWith(halls);
  const newBody=temp.content.querySelector(".ops-itinerary-table tbody");if(newBody){body.replaceChildren(...newBody.children);refreshMealOrder(root);form.refreshTimingChecks?.();}
 }
 function refreshMealOrder(root){
  const rows=[...(root?.querySelectorAll("[data-event-session-row]")||[])];if(!rows.length)return;
  const form=rows[0].closest("form"),values=rows.map(row=>({row,name:row.querySelector('[name="eventSessionName"]').value}));
  const itinerary=readEventSheetLogistics(form).itinerary;
  if(rows[0].parentNode.contains(document.activeElement))return;
  for(const [i,x] of orderMealSessions(values,itinerary).entries()){x.row.parentNode.append(x.row);x.row.dataset.eventSessionRow=String(i);const remove=x.row.querySelector('[data-ops-action="remove-event-session"]');if(remove)remove.dataset.index=String(i);}
 }
 function refreshLiveChronology(root){
  const body=root?.querySelector(".ops-itinerary-table tbody");if(!body)return;
  const rows=[...body.querySelectorAll("[data-itinerary-row]")];
  const values=rows.map((r,i)=>({i,start:r.querySelector('[name="itinStart"]').value,end:r.querySelector('[name="itinEnd"]').value,activity:r.querySelector('[name="itinActivity"]').value,session:r.querySelector('[name="itinSession"]').value}));
  for(const [i,v] of sortIntegratedItinerary(values).entries()){const row=rows[v.i];body.append(row);row.dataset.itineraryRow=String(i);const b=row.querySelector('button[data-index]');if(b)b.dataset.index=String(i);}
 }
 function syncMenuCourseGate(row){
  const field=name=>row.querySelector('[name="'+name+'"]'),session=field("session"),time=field("time"),service=field("servingType");
  const ready=!!session?.value&&!!service?.value&&/^([01]\d|2[0-3]):[0-5]\d$/.test(time?.value||"");
  const items=row.querySelector("[data-menu-items]");if(items)items.disabled=!ready;
  const note=row.querySelector("[data-menu-required-note]");if(note)note.textContent=ready?"":"Complete meal session, time and serving type to select dishes.";
  const title=row.querySelector("[data-menu-course-title]");if(title)title.textContent=field("course")?.value||"New course";
  const count=row.querySelector("[data-menu-course-count]");if(count)count.textContent=(field("dishes")?.value||"").split(/\r?\n/).filter(x=>x.trim()).length+" dishes";
  return ready;
 }
 function readEventForm(form,omitHallRow=null,{keepBlankSessions=false}={}){
  const input=name=>form.elements.namedItem(name)?.value||"";
  const menus=[...form.querySelectorAll("[data-menu-row]")].map(tr=>({
   session:tr.querySelector('[name="session"]').value,course:tr.querySelector('[name="course"]').value,
   servingType:tr.querySelector('[name="servingType"]').value,time:tr.querySelector('[name="time"]').value,
   dishes:tr.querySelector('[name="dishes"]').value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean)
  }));
  return {eventType:input("eventType"),eventInfo:readEventMasterForm(form,{keepBlankSessions}),brideName:input("brideName"),groomName:input("groomName"),welcomeNote:input("welcomeNote"),signageNote:input("signageNote"),plannerArrangeNote:input("plannerArrangeNote"),plannerArrangeHidden:form.querySelector(".ops-planner-arrange")?.open===false,mealInstructions:[...form.querySelectorAll("[data-instruction-session]")].map(n=>({session:n.dataset.instructionSession,note:n.value,...(n.richNote?{rich:n.richNote}:{})})).filter(n=>n.note.trim()),...readInstructionFormats(form),printWording:input("printWording"),
   ...(form.querySelector("[data-event-arrangements]")?.readArrangements?{arrangements:form.querySelector("[data-event-arrangements]").readArrangements()}:{}),
   barChoices:currentBarChoices(form),logoUrl:input("logoUrl"),runSheet:input("runSheet"),specialRequests:input("specialRequests"),menus,
   clientMenu:{status:state.sheet?.sheet?.data?.clientMenu?.status||"Awaiting selection",reference:input("clientMenuReference"),
    notes:input("clientMenuNotes"),sourceId:state.sheet?.sheet?.data?.clientMenu?.sourceId||""},
   ...readEventSheetLogistics(form,omitHallRow),
   ...(state.sheet?.sheet?.data?.floorAttachments!==undefined?{floorAttachments:state.sheet.sheet.data.floorAttachments}:{}),
   ...(form.querySelector("[data-seating-editor]")?{seating:readSeating(form),floorFixtures:readFloorFixtures(form)}:{}),
   tasting:{status:"Not booked",...state.sheet?.sheet?.data?.tasting,
    venue:input("tastingVenue"),followupDate:input("tastingFollowupDate"),
    followupNote:input("tastingFollowupNote"),finalisedDate:input("tastingFinalisedDate")}};
 }
 async function syncSavedEventInfo(id,fresh){
  const info=fresh?.sheet?.data?.eventInfo;if(!info)throw Error("Saved event information is unavailable for synchronisation.");
  const details={...info,brideName:fresh.sheet.data.brideName,groomName:fresh.sheet.data.groomName,eventType:fresh.sheet.data.eventType||""};
  try{const acknowledgement=await duplicateConfirmation(details,id),result=await call("/api/ops/event-sheet/sync","POST",{eventId:id,expectedRevision:state.createOptions?.revision,details,...acknowledgement});if(state.eventId===id){if(state.createOptions)state.createOptions.revision=result.revision;await loadEvents();if(state.eventId===id)state.sheet=await call("/api/ops/event-sheet/"+encodeURIComponent(id));}return result;}
  catch(e){throw Error("Event Sheet saved, but Planning synchronisation failed: "+e.message+" · Review and retry Sync & Save.");}
 }
 async function duplicateConfirmation(details,excludeId=""){
  const check=await call("/api/ops/event-sheet/duplicate-check","POST",{...details,excludeId});
  const matches=check.conflicts||[];
  if(!matches.length)return {confirmDuplicate:false,duplicateReason:""};
  const previews=matches.slice(0,5).map(c=>c.restricted?
   "Another event exists at the same venue/date (details restricted)":
   [c.date,c.eventNo||c.title,c.kind==="SESSION_OVERLAP"?"Overlapping: "+(c.overlappingSessions||[]).join(", "):"Same venue/date"].filter(Boolean).join(" · "));
  if(!window.confirm(check.message+"\n\n"+previews.join("\n")+
   "\n\nCheck the venue, date, hall and sessions. Only continue if this is definitely a separate event.")){
   throw Error("No event was created or synchronised. Correct the date/venue/sessions or review the existing event.");
  }
  const reason=window.prompt("Why is this a separate event? Required for duplicate audit (e.g. different booking / separate hall).","");
  if(!reason?.trim())throw Error("A reason is required to acknowledge the overlapping event.");
  if(reason.length>300)throw Error("Keep the duplicate review reason under 300 characters.");
  return {confirmDuplicate:true,duplicateReason:reason.trim()};
 }
 async function submit(ev){
  const form=ev.target;if(!form.matches("[data-ops-form]"))return;
  ev.preventDefault();if(busy){showError(Error("Another action is in progress. Try again when it finishes."));return;}if(yellowDraftInputs().length){showError(Error("Save Yellow Zone quantities first."));return;}busy=true;
  const submitter=ev.submitter,saveRegion=form.querySelector("[data-event-save-status]");if(saveRegion)saveRegion.textContent="Saving Event Sheet…";if(submitter)submitter.disabled=true;
  const x=Object.fromEntries(new FormData(form).entries()),kind=form.dataset.opsForm;
  const done=async(msg)=>{await refresh();say(msg,true);const region=host().querySelector("[data-ops-status]");if(region)region.textContent=msg;};
  try{
   if(kind==="yellow-item"){
     await call("/api/ops/yellow/item","POST",{name:x.name,category:x.category,unit:x.unit});
     state.yellowEvent=await call("/api/ops/yellow/event/"+encodeURIComponent(state.eventId));
     render();say("Kitchen Yellow item added.",true);
    }else if(kind==="yellow-handover"){
     await call("/api/ops/yellow/handover","POST",{eventId:state.eventId,status:x.status,note:x.note||""});dispatchUpdates?.postMessage("warehouse-requirements-saved");
     state.yellowEvent=await call("/api/ops/yellow/event/"+encodeURIComponent(state.eventId));
     render();say("Kitchen Yellow handover status updated.",true);
    }else if(kind==="planner-approve"){
    const seatingForm=host()?.querySelector('[data-ops-form="event"]');
    if(seatingForm?.querySelector("[data-seating-editor]")&&(JSON.stringify(readSeating(seatingForm))!==JSON.stringify(state.savedSeating||[])||JSON.stringify(readFloorFixtures(seatingForm))!==JSON.stringify(state.savedFloorFixtures||[])||JSON.stringify(state.sheet?.sheet?.data?.floorAttachments||[])!==JSON.stringify(state.savedFloorAttachments||[])))throw Error("Save seating changes before approving.");
    if(!state.sheet?.sheet?.revision)throw Error("Save the Event Sheet draft before approving.");
    const approved=await call("/api/ops/event-sheet/"+encodeURIComponent(state.eventId),"POST",{
      expectedRevision:state.sheet.sheet.revision,data:state.sheet.sheet.data,
      plannerApproved:true,clientApproved:false,...menuApprovalArgs(false)});
    await done(approvalResultMessage(approved,"Co-Ordinator approval recorded. Awaiting client acceptance verification."));
   }else if(kind==="client-approve"){
    const seatingForm=host()?.querySelector('[data-ops-form="event"]');
    if(seatingForm?.querySelector("[data-seating-editor]")&&(JSON.stringify(readSeating(seatingForm))!==JSON.stringify(state.savedSeating||[])||JSON.stringify(readFloorFixtures(seatingForm))!==JSON.stringify(state.savedFloorFixtures||[])||JSON.stringify(state.sheet?.sheet?.data?.floorAttachments||[])!==JSON.stringify(state.savedFloorAttachments||[])))throw Error("Save seating changes before recording acceptance.");
    if(!state.sheet?.sheet?.revision)throw Error("Save the Event Sheet draft before recording client acceptance.");
    const approved=await call("/api/ops/event-sheet/"+encodeURIComponent(state.eventId),"POST",{
      expectedRevision:state.sheet.sheet.revision,
      data:{...state.sheet.sheet.data,clientApprovalEvidence:x.evidence},
      plannerApproved:false,clientApproved:true,...menuApprovalArgs(true)});
    await done(approvalResultMessage(approved,"Written client acceptance evidence recorded for this revision."));
   }else if(kind==="new-event"){
    const draft=readNewEventForm(form);
    if(!draft.venueId&&!draft.venueName.trim())throw Error("Select an existing venue or enter a new venue name.");
    if(!draft.date)throw Error("Enter the event date.");
    const {details,selection}=newEventPackageInput(draft,state.createPackageMaster);
    const acknowledgement=await duplicateConfirmation(details);
    const created=await call("/api/ops/event-sheet/create","POST",{...details,...acknowledgement});
    state.creatingEvent=false;state.createDraft=null;state.eventId=created.id;
    state.copySources=[];state.copySource=null;
    const customSoftSession=draft.sessions.find(s=>s.pack==="__custom-soft")?.name||"",customAlcohol=draft.alcoholPackageId==="__custom-alcohol";
    state.pendingCreateCustom=(customSoftSession||customAlcohol)?{id:created.id,type:customSoftSession&&customAlcohol?"both":customSoftSession?"soft":"alcohol",session:customSoftSession}:null;
    let packageMessage="";
    if(selection){try{await call("/api/drinks-packages/event/"+encodeURIComponent(created.id),"POST",{action:"save-selection-draft",selection,expectedRevision:0,masterRevision:state.createPackageMaster.revision,shareWithClient:false,showPrices:false});packageMessage=" Drinks package draft saved; review and approve it in Drinks packages.";}catch(error){packageMessage=" Event created, but drinks package draft was not saved: "+error.message+". Open the existing event and select packages again; do not create a duplicate.";}}
    await loadEvents();
    await done(created.sheetReady===false?"Planning event "+created.eventNo+" was created, but its Draft Event Sheet could not be stored. Check D1 migrations before continuing.":
     "Event "+created.eventNo+" and Draft Event Sheet created in Weekly Planning. You can now edit the sheet or reuse a past one."+packageMessage);
    if(state.pendingCreateCustom){host()?.querySelector('[data-ops-pro-tab="details"]')?.click();say("Configure the selected custom package in Bar & Drinks Service before approval.",true);}
   }else if(kind==="event"){
    if(state.sheet?.sheet?.status==="Final")throw Error("Final Event Sheets are locked. Reopen through the approved revision workflow.");
    const data={...state.sheet?.sheet?.data,...readEventForm(form)},schedule=operationalScheduleInput(form);
    if(ev.submitter?.dataset?.opsMenuSave==="yes"&&data.menus.some(m=>m.dishes?.length&&(!m.session||!m.servingType||!/^([01]\d|2[0-3]):[0-5]\d$/.test(m.time||""))))throw Error("Complete meal session, meal time and serving type for each course containing dishes before saving the menu.");
    const syncRequested=true;
    let acknowledgement={confirmDuplicate:false,duplicateReason:""};
    if(syncRequested){
     if(!data.eventInfo?.venueId&&!data.eventInfo?.venueName)throw Error("Select or enter a venue before syncing Planning.");
     acknowledgement=await duplicateConfirmation({...data.eventInfo,eventType:data.eventType},state.eventId);
    }
    const packageHost=form.querySelector("[data-event-package-picker]");
    if(packageHost?.savePackageDraftIfDirty)await packageHost.savePackageDraftIfDirty();
    await form.querySelector("[data-office-requirements]")?.saveRequirementsIfDirty?.();
    await call("/api/ops/event-sheet/"+encodeURIComponent(state.eventId),"POST",{
     expectedRevision:state.sheet?.sheet?.revision||0,data,...(state.menuApprovalReview?.id===state.eventId&&state.menuApprovalReview?.revision===state.sheet?.sheet?.revision?{expectedMenuRevision:state.menuApprovalReview.result?.revision}:{}),plannerApproved:false,clientApproved:false});
    if(syncRequested){
     try{
      const result=await call("/api/ops/event-sheet/sync","POST",{
       eventId:state.eventId,expectedRevision:state.createOptions?.revision,
       details:{...data.eventInfo,brideName:data.brideName,groomName:data.groomName,eventType:data.eventType},...acknowledgement
      });
      state.lastPlanningSync=result.ordersNeedReview?
       "Planning synchronised. Linked Drinks/CCLG POs and dispatch require review.":"Planning successfully synchronised.";
      let timingMessage="";
      if(scheduleComplete(schedule)&&(!data.itinerary.some(r=>mandatoryTimelineKind(r)==="clearance")||!!schedule.clearance)){
       const fresh=await call("/api/ops/event-sheet/"+encodeURIComponent(state.eventId));
       if(fresh.source?.sharedTiming?.canSave){
        try{const timing=await call("/api/ops/shared-timing/"+encodeURIComponent(state.eventId),"POST",{kind:"schedule",confirm:true,...schedule,expectedPlanningRevision:fresh.source.sharedTiming.planningRevision,expectedSheetRevision:fresh.sheet.revision,...(Number.isSafeInteger(fresh.source.sharedTiming.menuDraftRevision)?{expectedMenuRevision:fresh.source.sharedTiming.menuDraftRevision}:{})});timingMessage=" "+(timing.message||"Shared timings synchronised.");}catch(error){timingMessage=" Timing synchronisation failed: "+error.message+" · review before releasing dependent documents.";}
       }else timingMessage=" Shared timings are locked; use the amendment workflow.";
      }else timingMessage=" Mandatory timings incomplete — draft saved; staffing and PO timing calculations require review.";
      await loadEvents();await done("Event Sheet draft saved and "+state.lastPlanningSync+timingMessage);
     }catch(error){
      await loadEvents();await refresh();
      throw Error("Event Sheet draft was saved, but Weekly Planning was NOT synchronised: "+(error.message||error)+
       ". Review the event and retry Save & Sync. Existing orders were not replaced.");
     }
    }
    if(ev.submitter?.dataset?.opsMenuSave==="yes")host()?.querySelector('[data-ops-pro-tab="menu"]')?.click();
   }else if(kind==="venue-prep"){
    const rows=readVenuePrepRows(form);
    await call("/api/ops/venue-prep/"+encodeURIComponent(state.eventId),"POST",{
      expectedRevision:state.venuePrep?.sheet?.revision||0,lines:rows,
      status:x.status,recipient:x.recipient||""
    });
    await done("Venue Mis-en-place reviewed draft saved. No email has been sent.");
   }else if(kind==="ice-charge"){
    await call("/api/ops/finance/extras","POST",{eventId:state.eventId,iceCharge:true,category:"Ice",description:"Additional ice provision",quantity:1,units:1,unitCostPence:amount(x.cost),unitSalePence:amount(x.sale),vatBasisPoints:Number(x.vat),note:"Consolidated unlimited ice charge including delivery; procurement remains in Ice PO."});
    await done("Ice charge saved as Draft. Confirm agreement separately.");
   }else if(kind==="ice-confirm"){
    const ice=state.extras.find(r=>r.iceChargeManaged);if(!ice)throw Error("Reload the saved ice charge.");
    if(!window.confirm("Confirm that this additional ice charge is agreed and you are authorised to record it? This does not issue an invoice or record payment."))return;
    await call("/api/ops/finance/extras/"+encodeURIComponent(ice.id),"PATCH",{expectedRevision:ice.revision,plannerIceConfirmation:true,confirm:true,evidence:x.evidence});
    await done("Agreed ice charge recorded. Release extras to Finance for billing review.");
   }else if(kind==="extras-grid"){
    const eventId=state.eventId,profile=getProfile(),root=host(),active=()=>form.isConnected&&state.eventId===eventId&&profile===getProfile()&&root===host();
    const rows=extraEdits(form).map(row=>({row,old:state.extras.find(x=>x.id===row.dataset.extraRow),values:extraValues(row)}));
    if(rows.some(({values:v})=>!v.description||!Number.isSafeInteger(v.quantity)||v.quantity<1||v.quantity>10000||v.unitCostPence>1e8||v.unitSalePence>1e8||!Number.isSafeInteger(v.quantity*v.units*v.unitSalePence)||!Number.isSafeInteger(v.quantity*v.units*v.unitCostPence)))throw Error("Check all extra descriptions, whole quantities and prices before saving.");
    if(!rows.length){await loadExtras();if(active()){form.closest("[data-extra-charge-panel]").outerHTML=extraChargePanel();syncFinanceExtraOptions(root);}say("No extra charge changes to save.",true);return;}
    const controls=[...form.querySelectorAll("input:not(:disabled),select:not(:disabled),button:not(:disabled)")];for(const control of controls)control.disabled=true;
    let saved=0;
    try{
     for(const {row,old,values} of rows){
      if(!active())throw Error("Selected event changed. Remaining entries were not saved.");
      let result;
      if(old)result=await call("/api/ops/finance/extras/"+encodeURIComponent(old.id),"PATCH",{expectedRevision:old.revision,values});
      else result=await call("/api/ops/finance/extras","POST",{eventId,...values});
      if(!active())return;
      const record={...old,id:old?.id||result.id,revision:result.revision??1,category:values.category,description:values.description,quantity:values.quantity,units:values.units,unit_cost_pence:values.unitCostPence,unit_sale_pence:values.unitSalePence,vat_basis_points:values.vatBasisPoints,note:values.note,client_status:"Draft",billing_status:"Unbilled"};
      state.extras=[...state.extras.filter(x=>x.id!==record.id),record];row.dataset.extraRow=record.id;row.querySelector('[data-ops-action="remove-extra-row"]')?.remove();saved++;
     }
     if(active()){await loadExtras();if(active()){const panel=form.closest("[data-extra-charge-panel]");panel.outerHTML=extraChargePanel();syncFinanceExtraOptions(root);say("Extra charges saved as Draft.",true);}}
    }catch(e){if(active()){const msg=saved+" of "+rows.length+" changes saved. Remaining entries retained. "+(e.message||e);state.extraRelease=null;const release=form.closest("[data-extra-charge-panel]")?.querySelector('[data-ops-action="release-extra-charges"]');if(release)release.disabled=true;form.querySelector("[data-extra-grid-status]").textContent=msg;throw Error(msg);}}
    finally{for(const control of controls)control.disabled=false;}
   }else if(kind==="extra"){
    const grid=form.closest("[data-extra-charge-panel]")?.querySelector('[data-ops-form="extras-grid"]');
    if(grid&&extraEdits(grid).length)throw Error("Save Extras before adding a routed operational item.");
    await call("/api/ops/finance/extras","POST",{eventId:state.eventId,category:x.category,operationalKey:x.operationalKey==="__custom"?"custom:"+x.operationalFilter+":"+x.customCategory:x.operationalKey||"",description:x.description,quantity:Number(x.quantity),
     units:Number(x.units),unitCostPence:amount(x.cost),unitSalePence:amount(x.sale),vatBasisPoints:Number(x.vat),note:x.note||""});
    await done("Co-Ordinator addition saved as Draft. Finance must verify client acceptance before billing.");
   }else if(kind==="approval"){
    const extra=state.extras.find(e=>e.id===x.extraId);if(!extra)throw Error("Choose an extra.");
    await call("/api/ops/finance/extras/"+encodeURIComponent(extra.id),"PATCH",{expectedRevision:extra.revision,clientStatus:x.clientStatus,evidence:x.evidence||""});
    await done("Client agreement status recorded with evidence reference.");
   }else if(kind==="settle-drinks"){
    const p=state.drinksPayments?.settlements?.find(v=>v.id===x.requestId);
    if(!p)throw Error("Refresh the accepted terms.");
    const cancel=p.settlementScope==="cancel-all",b=p.reconciliation;
    if(!b?.review||b.hold)throw Error("Review the current invoice, payment and order details.");
    const linked=!!b.review.orderId;
    const issued=b.dispatches?.length>0;
    const acknowledgements=(b.dispatches||[]).map((_,i)=>x["ack"+i]?.trim());
    if(acknowledgements.some(v=>!v)||b.invoice&&!x.verifiedCredit)throw Error("Verify the documents and enter each supplier acknowledgement.");
    const order=linked?" Cancel linked PO "+b.reference+" revision "+b.review.orderRevision+" too? "+(issued?"Confirm all suppliers have acknowledged cancellation of the entire order.":"Confirm all its contents can be cancelled and no supplier has received it."):"";
    if(!window.confirm((cancel?"Cancel the full drinks package and reconcile its charge?":"Reduce the drinks charge from "+cash(p.originalPence)+" to "+cash(p.proposedPence)+" without changing service?")+order+" Net paid "+cash(b.net)+". Possible overpayment "+cash(b.overpayment)+". Client sharing will close. No refund or supplier message will be sent."))return;
    await call("/api/ops/finance/drinks-discounts","POST",{eventId:state.eventId,action:"settle-service",confirm:true,requestId:p.id,scope:p.settlementScope,originalPence:p.originalPence,expectedPence:p.proposedPence,review:b.review,confirmUnsent:linked&&!issued,confirmSupplierCancellation:issued,acknowledgements,confirmCredit:!!x.verifiedCredit,invoiceReference:b.invoice?.reference,creditReference:b.credit?.reference});
    await done((linked?"Drinks and linked PO cancelled.":cancel?"Drinks cancelled.":"Price reduction applied.")+(b.overpayment?" Review the overpayment of "+cash(b.overpayment)+".":""));
   }else if(kind==="drinks-discount"){
    const row=state.drinksDiscounts?.rows?.find(r=>r.id===x.commercialId);if(!row)throw Error("Select a drinks package.");
    const discount=(kind,value)=>!kind||kind==="none"?null:{kind,value:amount(value)};
    if(!window.confirm("Approve this discount and update the saved quotation and Finance charge?"))return;
    await call("/api/ops/finance/drinks-discounts","POST",{eventId:state.eventId,commercialId:row.id,expectedRevision:row.revision,expectedDraftRevision:state.drinksDiscounts.draftRevision,discount:discount(x.packageKind,x.packageValue),wineDiscount:discount(x.wineKind,x.wineValue),reason:x.reason});
    await done("Discount approved. Commercial charges updated.");
   }else if(kind==="mixer-credit"){
    const row=state.drinksPayments?.receivables?.find(r=>r.id===x.commercialId&&r.kind==="mixer");if(!row)throw Error("Select an issued mixer invoice.");
    if(!window.confirm("Record an already-issued price credit? This does not change the approved service, guest count, supplier orders or send a refund."))return;
    await call("/api/ops/finance/drinks-payments","POST",{action:"credit",eventId:state.eventId,commercialId:row.id,expectedRevision:row.revision,netPence:Number(x.net)===0?0:amount(x.net),vatPence:Number(x.vat)===0?0:amount(x.vat),entryDate:x.entryDate,reference:x.reference,reason:x.reason,evidence:x.evidence,confirm:true});
    await done("Mixer price credit recorded.");
   }else if(kind==="mixer-invoice"){
    const row=state.drinksPayments?.receivables?.find(r=>r.id===x.commercialId&&r.kind==="mixer");if(!row)throw Error("Select an approved mixer charge.");
    if(!window.confirm("Record an already-issued standalone mixer invoice for "+cash(row.grossPence)+"? Do not use this for charges included in another invoice or already in the ledger."))return;
    await call("/api/ops/finance/drinks-payments","POST",{action:"invoice",eventId:state.eventId,commercialId:row.id,expectedRevision:row.revision,entryDate:x.entryDate,reference:x.reference,confirm:true});
    await done("Mixer invoice recorded.");
   }else if(kind==="drinks-refund"){
    const receipt=state.drinksPayments?.payments?.find(p=>p.id===x.ledgerId),row=state.drinksPayments?.receivables?.find(r=>r.id===receipt?.commercial_id);if(!row||!receipt)throw Error("Select the original receipt.");
    if(!window.confirm("Record money already returned to the client? This does not send money or issue a credit note."))return;
    await call("/api/ops/finance/drinks-payments","POST",{action:"refund",eventId:state.eventId,commercialId:row.id,ledgerId:receipt.id,expectedRevision:row.revision,amountPence:amount(x.amount),entryDate:x.entryDate,reference:x.reference,reason:x.reason});
    await done("Refund recorded and net receipts updated.");
   }else if(kind==="drinks-payment"){
    const row=state.drinksPayments?.receivables?.find(r=>r.id===x.commercialId);if(!row)throw Error("Select a confirmed drinks package.");
    await call("/api/ops/finance/drinks-payments","POST",{eventId:state.eventId,commercialId:row.id,expectedRevision:row.revision,amountPence:amount(x.amount),entryDate:x.entryDate,reference:x.reference});
    await done("Payment recorded and outstanding balance updated.");
   }else if(kind==="routing"){
    const existing=state.routeRules.find(r=>r.id===state.routeEdit);
    await call("/api/ops/routing","POST",{...(existing?{action:"update",id:existing.id,expected:existing}:{}),productSku:x.productSku,venueId:x.venueId||"",hireType:x.hireType||"",
      source:x.source,priority:Number(x.priority),enabled:x.enabled==="yes"});
    state.routeEdit="";await done("Routing rule saved.");
   }
  }catch(e){if(["planner-approve","client-approve"].includes(kind)&&String(e.message).includes("DRINKS_CLASSIFICATION_REQUIRED")){e=Error("Review & classify the saved drinks selection, obtain acceptance and approve it before approving the Event Sheet.");}showError(e);if(saveRegion?.isConnected)saveRegion.textContent="Save failed: "+(e.message||String(e));}finally{busy=false;if(submitter)submitter.disabled=kind==="event"&&state.sheet?.sheet?.status==="Final";}
 }
 // Existing PO save channel: refresh an open Blue Zone in another same-origin tab.
 const dispatchUpdates=typeof BroadcastChannel==="function"?new BroadcastChannel("ragasaan-workspace-updates"):null;
 let alertBusy=false,lastAlert=null;
 function paintDispatchAlert(banner,status){
  banner.hidden=!["Needs reprint","Needs review"].includes(status);
  banner.textContent=banner.hidden?"":status==="Needs reprint"?"UNIT Prep changed after printing. Replace the previous preparation sheet.":"UNIT Prep quantities changed. Review before dispatch.";
 }
 async function checkDispatchAlert(){
  const root=host(),profile=getProfile(),id=state.eventId;
  const banner=root?.querySelector("[data-dispatch-alert]");
  if(alertBusy||!banner||!id||!profile||root.hidden||document.hidden)return;
  alertBusy=true;
  try{
   const data=await call("/api/ops/dispatch-alert/"+encodeURIComponent(id));
   if(id!==state.eventId||profile!==getProfile()||!banner.isConnected)return;
   paintDispatchAlert(banner,data.status);
   if(data.status==="Needs reprint"&&lastAlert?.profile===profile&&lastAlert.id===id&&lastAlert.status!==data.status)try{
    const a=new AudioContext(),o=a.createOscillator(),g=a.createGain();g.gain.value=.05;o.connect(g);g.connect(a.destination);o.start();o.stop(a.currentTime+.2);o.onended=()=>a.close();
   }catch{}
   lastAlert={profile,id,status:data.status};
  }catch{/* Retain last verified status; no automatic changes to event forms. */}
  finally{alertBusy=false;}
 }
 const refreshVisibleBlue=()=>{
  if(state.mode==="dispatch"&&state.zone==="BLUE"&&state.view!=="settings"&&getProfile()&&host()&&!host().hidden&&!blueBusy&&!busy&&!host().querySelector("details[open] [data-zone-filter],input:focus,select:focus,textarea:focus"))refresh().catch(showError);
 };
 if(dispatchUpdates)dispatchUpdates.onmessage=e=>{
  if(["po-saved","planning-updated","warehouse-requirements-saved"].includes(e.data)){refreshVisibleBlue();void checkDispatchAlert();}
 };
 if(typeof window!=="undefined"){
  window.addEventListener("focus",()=>{if(state.mode==="event")void syncTastingPanel(host());refreshVisibleBlue();void checkDispatchAlert();});
  setInterval(()=>void checkDispatchAlert(),30000);
 }
 return {open,hasPendingQuantities:()=>state.mode==="dispatch"&&!host()?.hidden&&yellowDraftInputs().length>0};
}

export function sheetFloorArrival(staffing,event){
 // The queue only supplies event metadata. Use confirmed, assigned floor rows from the sheet.
 if(!Array.isArray(staffing?.rows))return firstFloorArrival(event||{});
 return firstFloorArrival({waiterShifts:staffing.rows.filter(row=>row.role==='Floor Staff'&&!row.suggestedTiming&&Number(row.count)>0)});
}


