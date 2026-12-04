import {normalizeSavedDraft} from './public/menu-saved-draft.mjs';
import {eventMenuSummary} from './public/menu-event-summary.mjs';
import {DRAFT_KIND,lockedSummary,draftRow,menuMaterialBasis} from './menu-approval-lock.mjs';
import {approvedSummaryHtml,approvedSummaryDocx} from './menu-approved-export.mjs';

const canonicalList=values=>[...new Set(values.map(v=>String(v).trim().toLowerCase()))].sort();
// A fingerprint covers the actual dish declarations, not font, print format,
// display ordering, logo, sheet approval, or unrelated planning revisions.
export function allergenContentBasis(input){
 const draft=normalizeSavedDraft(input),s=draft.snapshot;
 const rows=s.items.map(i=>{
  const meal=s.sessions.find(m=>m.id===i.sessionId);
  const course=i.menuCourse.startsWith('station:')?meal.stations?.find(st=>'station:'+st.id===i.menuCourse)?.name||i.menuCourse:i.menuCourse;
  return JSON.stringify([meal.name,course,i.id,i.name,i.desc,i.dietaryType,canonicalList(i.allergens),canonicalList(i.mayContain)]);
 }).sort();
 return rows;
}
export async function allergenFingerprint(draft){
 const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(allergenContentBasis(draft))));
 return Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
}
export function printReceiptStatus(receipt,fingerprint){
 return !receipt?'Not printed':receipt.fingerprint===fingerprint?'Up to date':'Reprint required';
}
export function currentAllergenDraft(sheet,row){
 if(!sheet||!Number.isSafeInteger(sheet.revision)||sheet.revision<1)return null;
 const pin=lockedSummary(JSON.parse(sheet.payload||'{}'),sheet);
 if(row){
  if(row.status!=='draft'||row.planning_event_id!==sheet.event_id)return null;
  const payload=JSON.parse(row.event_json);
  if(payload.kind!==DRAFT_KIND)return null;
  const draft=normalizeSavedDraft(payload.draft);
  if(draft.sourceRevision===sheet.revision)return {ok:true,sourceRevision:sheet.revision,revision:row.revision,saved:draft};
  // Approval advances the sheet revision without editing the menu. Only the
  // exact pinned draft is eligible for this fallback; never use a stale newer draft.
  if(pin&&draft.sourceRevision>=pin.approvedSourceRevision&&draft.sourceRevision<sheet.revision&&menuMaterialBasis(draft)===menuMaterialBasis(pin.saved))return {...pin,revision:row.revision,saved:{...draft,sourceRevision:sheet.revision}};
  return null;
 }
 return pin;
}
const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"};
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{...headers,'Content-Type':'application/json; charset=utf-8'}});
export async function currentAllergenRoute(request,db,eventId,actor,department){
 const u=new URL(request.url),format=u.searchParams.get('format')||'status';
 if(!['','Kitchen','Operations'].includes(department))return json({ok:false,error:'ROLE_FORBIDDEN'},403);
 if(!['GET','POST'].includes(request.method))return json({ok:false,error:'METHOD_NOT_ALLOWED'},405);
 if(request.method==='POST'&&!department)return json({ok:false,error:'ROLE_FORBIDDEN'},403);
 const [sheet,row]=await Promise.all([
  db.prepare('SELECT event_id,revision,status,payload,planner_approved_at,client_approved_at FROM ops_event_sheet WHERE event_id=?').bind(eventId).first(),
  draftRow(db,eventId)
 ]);
 let result;try{result=currentAllergenDraft(sheet,row);}catch{return json({ok:false,error:'CURRENT_MENU_UNAVAILABLE'},409);}
 if(!result)return json({ok:false,error:'CURRENT_MENU_UNAVAILABLE'},409);
 const summary=eventMenuSummary(result,sheet.revision);
 if(summary.state!=='draft'||!summary.count)return json({ok:false,error:'CURRENT_MENU_UNAVAILABLE'},409);
 const fingerprint=await allergenFingerprint(result.saved);
 const receipt=department?await db.prepare('SELECT fingerprint,menu_revision AS menuRevision,printed_at AS printedAt FROM ops_allergen_print_receipts WHERE event_id=? AND department=?').bind(eventId,department).first():null;
 if(request.method==='GET'&&format==='status')return json({ok:true,department,trackPrint:!!department,fingerprint,menuRevision:result.revision,sheetRevision:sheet.revision,printStatus:department?printReceiptStatus(receipt,fingerprint):null,printedAt:receipt?.printedAt||null});
 if(request.method==='POST'){
  let x;try{x=await request.json();}catch{return json({ok:false,error:'INVALID_PRINT_RECEIPT'},400);}
  if(x?.action!=='printed'||x.fingerprint!==fingerprint)return json({ok:false,error:'MENU_REVISION_CONFLICT'},409);
  // Both records are checked inside the write. A menu edit racing a print
  // receipt can never mark the newer document as printed.
  const draftGuard=row?'EXISTS(SELECT 1 FROM ms_events WHERE id=? AND revision=? AND event_json=? AND status=?)':'NOT EXISTS(SELECT 1 FROM ms_events WHERE id=?)';
  const args=row?[row.id,row.revision,row.event_json,row.status]:['unified-draft:'+eventId];
  const write=await db.prepare('INSERT INTO ops_allergen_print_receipts(event_id,department,fingerprint,menu_revision,printed_at,printed_by) SELECT ?,?,?,?,unixepoch(),? WHERE EXISTS(SELECT 1 FROM ops_event_sheet WHERE event_id=? AND revision=? AND payload=?) AND '+draftGuard+' ON CONFLICT(event_id,department) DO UPDATE SET fingerprint=excluded.fingerprint,menu_revision=excluded.menu_revision,printed_at=excluded.printed_at,printed_by=excluded.printed_by').bind(eventId,department,fingerprint,result.revision,actor,eventId,sheet.revision,sheet.payload,...args).run();
  return write.meta?.changes===1?json({ok:true,printStatus:'Up to date'}):json({ok:false,error:'MENU_REVISION_CONFLICT'},409);
 }
 if(!['html','docx'].includes(format)||u.searchParams.get('fingerprint')!==fingerprint)return json({ok:false,error:'MENU_REVISION_CONFLICT'},409);
 const {title:event,date,venue,planningEventNo:eventNo}=result.saved.snapshot;
 const m={...summary,event,date,venue,eventNo,current:true,approvedSourceRevision:result.approvedSourceRevision||sheet.revision};
 return format==='html'?new Response(approvedSummaryHtml(m),{headers:{...headers,'Content-Type':'text/html; charset=utf-8'}}):new Response(approvedSummaryDocx(m),{headers:{...headers,'Content-Type':'application/vnd.openxmlformats-officedocument.wordprocessingml.document','Content-Disposition':'attachment; filename="Menu-Allergen-Summary-'+eventId+'-r'+result.revision+'.docx"'}});
}

// Shared role mapping for both print actions and dashboard alerts. Planners
// may print current menus, but never read or record a departmental receipt.
export function allergenPrintDepartments(session,access,kitchen,permitted){
 if(['Planner','Standard user','Bartenders'].includes(session.policyRole)||access.role==='Planner')return [];
 const departments=[];
 if(kitchen&&permitted(session,'kitchenDashboard')||access.role==='OPM'&&permitted(session,'kitchenDashboard'))departments.push('Kitchen');
 if(['OPM','GM'].includes(access.role)&&permitted(session,'eventSheets'))departments.push('Operations');
 return departments;
}
export async function attachAllergenReprints(db,events,maps,departments){
 if(!departments.length||!events.length)return events;
 const ids=events.map(e=>e.id),receipts=new Map();
 for(let i=0;i<ids.length;i+=40){
  const chunk=ids.slice(i,i+40),q=chunk.map(()=>'?').join(','),d=departments.map(()=>'?').join(',');
  const r=await db.prepare('SELECT event_id,department,fingerprint,printed_at AS printedAt FROM ops_allergen_print_receipts WHERE event_id IN ('+q+') AND department IN ('+d+')').bind(...chunk,...departments).all();
  for(const receipt of r.results||[]){if(!receipts.has(receipt.event_id))receipts.set(receipt.event_id,[]);receipts.get(receipt.event_id).push(receipt);}
 }
 return Promise.all(events.map(async event=>{
  const printed=receipts.get(event.id);if(!printed?.length)return event;
  let current;try{current=currentAllergenDraft(maps.sheets.get(event.id),maps.drafts.get(event.id));}catch{return {...event,allergenPrintReviewUnavailable:true};}
  if(!current)return {...event,allergenPrintReviewUnavailable:true};
  const fingerprint=await allergenFingerprint(current.saved);
  const allergenReprints=printed.filter(r=>r.fingerprint!==fingerprint).map(r=>({department:r.department,printedAt:r.printedAt}));
  return allergenReprints.length?{...event,allergenReprints}:event;
 }));
}
