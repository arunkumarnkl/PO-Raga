import {normalizeSavedDraft} from './public/menu-saved-draft.mjs';
import {DRAFT_KIND,PIN,lockedSummary,makePin,canonicalMenus,menuMaterialBasis,draftRow} from './menu-approval-lock.mjs';
import {readSectionRows,sectionModels} from './event-section-progress.mjs';
import {amendmentHandoverPlan,amendmentHandoverProof} from './event-amendment-handover.mjs';

const canonical=v=>Array.isArray(v)?v.map(canonical):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v;
const equal=(a,b)=>JSON.stringify(canonical(a))===JSON.stringify(canonical(b));
const sessions=s=>s.sessions.map(({id,name,time,serviceMode,courseTimes,courseServices,stations})=>({id,name,time,serviceMode,courseTimes,courseServices,stations:stations||[]})).sort((a,b)=>a.id.localeCompare(b.id));
const dish=i=>({id:i.id,name:i.name,category:i.category,subcategory:i.subcategory,description:i.desc,dietary:i.dietaryType,declared:[...i.allergens].sort(),mayContain:[...i.mayContain].sort()});
const dishKey=i=>JSON.stringify([i.sessionId,i.menuCourse,i.id]);
const grouped=s=>{const m=new Map();for(const i of s.items){const k=dishKey(i),r=m.get(k)||[];r.push(dish(i));m.set(k,r);}for(const r of m.values())r.sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b)));return m;};
export function menuChangeDiff(before,after){
 const a=normalizeSavedDraft(before).snapshot,b=normalizeSavedDraft(after).snapshot,changes=[];
 const oldSessions=new Map(sessions(a).map(s=>[s.id,s])),newSessions=new Map(sessions(b).map(s=>[s.id,s]));
 for(const id of new Set([...oldSessions.keys(),...newSessions.keys()])){
  const old=oldSessions.get(id)||null,next=newSessions.get(id)||null;
  if(!equal(old,next))changes.push({section:'Meal / service',label:next?.name||old?.name||id,before:old,after:next});
 }
 const old=grouped(a),next=grouped(b);
 for(const key of new Set([...old.keys(),...next.keys()])){
  const aa=old.get(key)||[],bb=next.get(key)||[],[session,course]=JSON.parse(key),meal=newSessions.get(session)||oldSessions.get(session);
  // Ignore identical occurrences first, so order-only changes produce no rows.
  const remaining=bb.slice(),removed=[];
  for(const x of aa){const idx=remaining.findIndex(y=>equal(x,y));if(idx<0)removed.push(x);else remaining.splice(idx,1);}
  for(let i=0;i<Math.max(removed.length,remaining.length);i++){
   const x=removed[i]||null,y=remaining[i]||null;
   changes.push({section:'Dish',label:[meal?.name||session,course==='Other'?'General':course,y?.name||x?.name].join(' · '),before:x,after:y});
  }
 }
 return {changes,structural:!equal(sessions(a),sessions(b))};
}
async function hash(value){const b=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value));return Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,'0')).join('');}
export async function menuChangeCandidate(sheet,row){
 if(sheet?.status!=='Final'||!sheet.planner_approved_at||!sheet.client_approved_at||row?.status!=='draft'||row.planning_event_id!==sheet.event_id)return null;
 const pin=lockedSummary(JSON.parse(sheet.payload),sheet);
 if(!pin)return null;
 const payload=JSON.parse(row.event_json);
 if(payload.kind!==DRAFT_KIND||payload.draft?.sourceRevision!==sheet.revision)return null;
 const draft=normalizeSavedDraft(payload.draft);
 const material=menuMaterialBasis(draft);
 if(material===menuMaterialBasis(pin.saved))return null;
 const diff=menuChangeDiff(pin.saved,draft);
 const sorted=diff.changes.map(c=>({c,key:JSON.stringify(canonical(c))})).sort((a,b)=>a.key.localeCompare(b.key));
 const changes=await Promise.all(sorted.map(async ({c,key},i)=>({...c,id:await hash(JSON.stringify([key,i]))})));
 return {eventId:sheet.event_id,baseRevision:sheet.revision,menuRevision:row.revision,fingerprint:await hash(material),...diff,changes};
}
export const menuChangeReceiptId=(p,side)=>['menu-change',p.eventId,p.baseRevision,p.fingerprint,side].join(':');
async function receipts(db,p){
 const rows=await db.prepare("SELECT id,action,payload,recorded_at FROM ops_operations_audit WHERE event_id=? AND record_type='menu-change-approval' AND id IN (?,?,?)").bind(p.eventId,...['planner','client','decline'].map(s=>menuChangeReceiptId(p,s))).all();
 const result={};
 for(const r of rows.results||[]){
  const side=['planner','client','decline'].find(s=>r.id===menuChangeReceiptId(p,s)&&r.action===s);
  if(!side)continue;
  const data=JSON.parse(r.payload);
  if(data.baseRevision===p.baseRevision&&data.fingerprint===p.fingerprint&&Number.isSafeInteger(r.recorded_at)&&r.recorded_at>0&&(side!=='client'||data.evidence?.trim()))result[side]={...r,evidence:data.evidence||''};
 }
 const items=await db.prepare("SELECT record_id FROM ops_operations_audit WHERE event_id=? AND record_type='menu-change-item-approval' AND action='planner-item' AND json_extract(payload,'$.baseRevision')=? AND json_extract(payload,'$.fingerprint')=?").bind(p.eventId,p.baseRevision,p.fingerprint).all();
 const valid=new Set(p.changes.map(c=>c.id));
 result.items=[...new Set((items.results||[]).map(x=>x.record_id).filter(id=>valid.has(id)))];
 return result;
}
async function clientRevisionResponse(db,p){
 const row=await db.prepare("SELECT d.id,d.status,d.design_json,l.label FROM ms_design_submissions d JOIN ms_client_links l ON l.id=d.client_link_id AND l.menu_event_id=d.menu_event_id WHERE d.menu_event_id=? AND d.revision=? AND l.revoked_at IS NULL AND json_extract(l.label,'$.revisionReview')=1 AND json_extract(l.label,'$.sheetRevision')=? AND json_extract(l.label,'$.menuRevision')=? ORDER BY d.submitted_at DESC,d.id DESC LIMIT 1").bind('unified-draft:'+p.eventId,p.menuRevision,p.baseRevision,p.menuRevision).first();
 if(!row)return null;
 const e=JSON.parse(row.design_json);
 if(e.revisionReview!==true||e.reviewed!==true||e.sheetRevision!==p.baseRevision||e.menuRevision!==p.menuRevision)return null;
 if(e.decision==='accept'&&row.status==='submitted')return {...row,decision:'accept',note:e.note||''};
 if(e.decision==='changes'&&row.status==='changes_requested')return {...row,decision:'changes',note:e.note||''};
 return null;
}
const publicProposal=(p,r,clientResponse=null)=>({...p,approvals:{planner:!!r.planner,client:!!r.client,declined:!!r.decline,plannerItems:r.planner?p.changes.map(c=>c.id):r.items||[]},...(clientResponse?{clientResponse:{id:clientResponse.id,decision:clientResponse.decision,note:clientResponse.note}}:{}),releaseBlocked:p.structural?'Meal or service structure changed; operational synchronisation is required before release.':''});
export async function attachMenuChangeNotices(db,events,maps){
 return Promise.all(events.map(async e=>{
  if(!e.canEdit)return e;
  const p=await menuChangeCandidate(maps.sheets.get(e.id),maps.drafts.get(e.id));
  if(!p)return e;
  return {...e,menuChange:publicProposal(p,await receipts(db,p),await clientRevisionResponse(db,p))};
 }));
}
const fail=(error,status=409)=>({ok:false,error,status});
const sheetGuard="event_id=? AND status='Final' AND revision=? AND payload=? AND planner_approved_at IS NOT NULL AND client_approved_at IS NOT NULL";
const draftGuard="EXISTS(SELECT 1 FROM ms_events WHERE id=? AND planning_event_id=? AND status='draft' AND revision=? AND event_json=?)";
const planningGuard="EXISTS(SELECT 1 FROM weekly_planning_state WHERE singleton=1 AND revision=?)";
const baseArgs=(sheet,row,planningRevision)=>[sheet.event_id,sheet.revision,sheet.payload,row.id,sheet.event_id,row.revision,row.event_json,planningRevision];
async function releaseMenuChange(db,{event,planningRevision,actor,sheet,row,p,r}){
 const hold=reason=>({released:false,reason});
 if(r.decline||!r.planner||!r.client)return hold('BOTH_APPROVALS_REQUIRED');
 if(p.structural)return hold('MEAL_STRUCTURE_SYNCHRONISATION_REQUIRED');
 const archived=await db.prepare('SELECT sheet_payload,planning_event_payload FROM ops_event_release_history WHERE event_id=? AND sheet_revision=?').bind(event.id,p.baseRevision).first();
 if(!archived||archived.sheet_payload!==sheet.payload||!archived.planning_event_payload||!equal(JSON.parse(archived.planning_event_payload),event))return hold('APPROVED_PLANNING_DEPENDENCIES_CHANGED');
 const draft=JSON.parse(row.event_json).draft,pin=makePin({ok:true,revision:row.revision,sourceRevision:sheet.revision,saved:draft},sheet.revision);
 const payload=JSON.stringify({...JSON.parse(sheet.payload),menus:canonicalMenus(pin),[PIN]:pin,clientApprovalEvidence:r.client.evidence});
 if(payload.length>1150000)return hold('EVENT_SHEET_TOO_LARGE');
 const next={...sheet,revision:sheet.revision+1,payload,planner_approved_at:r.planner.recorded_at,client_approved_at:r.client.recorded_at};
 const maps=await readSectionRows(db,[event.id]);
 if(maps.sheets.get(event.id)?.revision!==sheet.revision||maps.sheets.get(event.id)?.payload!==sheet.payload)return hold('MENU_REVISION_CONFLICT');
 const previous=await sectionModels(event,sheet,row,maps.releases),models=await sectionModels(event,next,row,maps.releases);
 const plan=amendmentHandoverPlan(models,previous,{promoteSections:['food']});
 const proof=JSON.stringify(maps.releases.map(x=>({id:x.section_id,fingerprint:x.fingerprint,state:x.state})));
 const receiptsGuard="EXISTS(SELECT 1 FROM ops_operations_audit WHERE id=? AND event_id=? AND payload=?) AND EXISTS(SELECT 1 FROM ops_operations_audit WHERE id=? AND event_id=? AND payload=?) AND NOT EXISTS(SELECT 1 FROM ops_operations_audit WHERE id=?)";
 const releasesGuard="(SELECT COUNT(*) FROM ops_event_section_release WHERE event_id=?)=json_array_length(?) AND NOT EXISTS(SELECT 1 FROM ops_event_section_release x WHERE x.event_id=? AND NOT EXISTS(SELECT 1 FROM json_each(?) j WHERE json_extract(j.value,'$.id')=x.section_id AND json_extract(j.value,'$.fingerprint')=x.fingerprint AND json_extract(j.value,'$.state')=x.state))";
 const update=db.prepare("UPDATE ops_event_sheet SET revision=?,payload=?,planner_approved_at=?,client_approved_at=?,updated_by=?,updated_at=unixepoch() WHERE "+sheetGuard+" AND "+draftGuard+" AND "+planningGuard+" AND "+receiptsGuard+" AND "+releasesGuard+" AND EXISTS(SELECT 1 FROM ops_event_release_history WHERE event_id=? AND sheet_revision=? AND sheet_payload=?) AND NOT EXISTS(SELECT 1 FROM ops_event_release_history WHERE event_id=? AND sheet_revision=?)").bind(next.revision,payload,next.planner_approved_at,next.client_approved_at,actor,...baseArgs(sheet,row,planningRevision),r.planner.id,event.id,r.planner.payload,r.client.id,event.id,r.client.payload,menuChangeReceiptId(p,'decline'),event.id,proof,event.id,proof,event.id,sheet.revision,sheet.payload,event.id,next.revision);
 const releaseId=crypto.randomUUID();
 const receipt=db.prepare("INSERT INTO ops_operations_audit(id,event_id,record_type,record_id,action,payload,actor_id) SELECT ?,?,?,?,?,?,? WHERE changes()=1").bind(releaseId,event.id,'menu-change',event.id,'released',JSON.stringify({baseRevision:p.baseRevision,menuRevision:p.menuRevision,sheetRevision:next.revision,fingerprint:p.fingerprint,reviewIssuedDocuments:true}),actor);
 const marks=plan.promote.map(t=>db.prepare("INSERT INTO ops_event_section_release(event_id,section_id,fingerprint,state,reason,updated_by) SELECT ?,?,?,'released',?,? WHERE EXISTS(SELECT 1 FROM ops_operations_audit WHERE id=?) ON CONFLICT(event_id,section_id) DO UPDATE SET fingerprint=excluded.fingerprint,state='released',reason=excluded.reason,updated_by=excluded.updated_by,updated_at=unixepoch()").bind(event.id,t.id,t.hash,'Dual-approved menu amendment',actor,releaseId));
 const reviews=plan.withdraw.map(t=>db.prepare("UPDATE ops_event_section_release SET state='review',reason=?,updated_at=unixepoch() WHERE event_id=? AND section_id=? AND EXISTS(SELECT 1 FROM ops_operations_audit WHERE id=?)").bind('Menu change requires departmental review',event.id,t.id,releaseId));
 const handover=db.prepare("INSERT INTO ops_operations_audit(id,event_id,record_type,record_id,action,payload,actor_id) SELECT ?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM ops_operations_audit WHERE id=?)").bind(crypto.randomUUID(),event.id,'event-handover',event.id,'final-department-release',JSON.stringify(amendmentHandoverProof(plan,{revision:next.revision,baseRevision:sheet.revision,planningRevision})),actor,releaseId);
 const [result]=await db.batch([update,receipt,...marks,...reviews,handover]);
 return result.meta?.changes===1?{released:true,sheetRevision:next.revision,affectedDepartments:plan.affectedDepartments,documentsReissued:false}:hold('MENU_REVISION_CONFLICT');
}
export async function menuChangeRoute(request,db,{event,planningRevision,actor}){
 const [sheet,row]=await Promise.all([db.prepare('SELECT event_id,revision,status,payload,planner_approved_at,client_approved_at FROM ops_event_sheet WHERE event_id=?').bind(event.id).first(),draftRow(db,event.id)]);
 const p=await menuChangeCandidate(sheet,row);
 if(request.method==='GET')return {ok:true,proposal:p?publicProposal(p,await receipts(db,p),await clientRevisionResponse(db,p)):null};
 if(request.method!=='POST')return fail('METHOD_NOT_ALLOWED',405);
 let x;try{x=await request.json();}catch{return fail('INVALID_MENU_CHANGE',400);}
 if(!p||x?.baseRevision!==p.baseRevision||x.menuRevision!==p.menuRevision||x.fingerprint!==p.fingerprint)return fail('MENU_REVISION_CONFLICT');
 if(!['planner','planner-selected','client','client-receipt','decline','release'].includes(x.action))return fail('INVALID_MENU_CHANGE',400);
 const response=x.action==='client-receipt'?await clientRevisionResponse(db,p):null;
 if(x.action==='client-receipt'&&(response?.decision!=='accept'||response.id!==x.receiptId))return fail('CLIENT_ACCEPTANCE_RECEIPT_REQUIRED',409);
 const action=x.action==='client-receipt'?'client':x.action;
 const evidence=response?'Verified client portal receipt '+response.id:typeof x.evidence==='string'?x.evidence.trim():'';
 if(action==='client'&&(!evidence||evidence.length>500||/[\x00-\x1f]/.test(evidence)))return fail('CLIENT_ACCEPTANCE_EVIDENCE_REQUIRED',422);
 let r=await receipts(db,p);
 if(r.decline)return fail('MENU_CHANGE_DECLINED');
 if(action==='planner-selected'){
  const ids=x.changeIds,valid=new Set(p.changes.map(c=>c.id));
  if(!Array.isArray(ids)||!ids.length||ids.length>valid.size||new Set(ids).size!==ids.length||ids.some(id=>!valid.has(id)))return fail('INVALID_MENU_CHANGE_SELECTION',422);
  if(!r.planner){
   const prefix=menuChangeReceiptId(p,'item')+':';
   const payload=JSON.stringify({baseRevision:p.baseRevision,menuRevision:p.menuRevision,fingerprint:p.fingerprint});
   const selected=db.prepare("INSERT INTO ops_operations_audit(id,event_id,record_type,record_id,action,payload,actor_id) SELECT ?||j.value,?,'menu-change-item-approval',j.value,'planner-item',?,? FROM json_each(?) j WHERE EXISTS(SELECT 1 FROM ops_event_sheet WHERE "+sheetGuard+") AND "+draftGuard+" AND "+planningGuard+" AND NOT EXISTS(SELECT 1 FROM ops_operations_audit WHERE id=?) ON CONFLICT(id) DO NOTHING").bind(prefix,event.id,payload,actor,JSON.stringify(ids),...baseArgs(sheet,row,planningRevision),menuChangeReceiptId(p,'decline'));
   // A full planner receipt is created only when every current change has an
   // immutable individual receipt. No partially approved service snapshot.
   const complete=db.prepare("INSERT INTO ops_operations_audit(id,event_id,record_type,record_id,action,payload,actor_id) SELECT ?,?,'menu-change-approval',?,'planner',?,? WHERE EXISTS(SELECT 1 FROM ops_event_sheet WHERE "+sheetGuard+") AND "+draftGuard+" AND "+planningGuard+" AND NOT EXISTS(SELECT 1 FROM ops_operations_audit WHERE id=?) AND NOT EXISTS(SELECT 1 FROM json_each(?) j WHERE NOT EXISTS(SELECT 1 FROM ops_operations_audit a WHERE a.id=?||j.value AND a.event_id=? AND a.record_type='menu-change-item-approval' AND a.action='planner-item')) ON CONFLICT(id) DO NOTHING").bind(menuChangeReceiptId(p,'planner'),event.id,event.id,JSON.stringify({baseRevision:p.baseRevision,menuRevision:p.menuRevision,fingerprint:p.fingerprint,evidence:'',individual:true}),actor,...baseArgs(sheet,row,planningRevision),menuChangeReceiptId(p,'decline'),JSON.stringify([...valid]),prefix,event.id);
   await db.batch([selected,complete]);
   r=await receipts(db,p);
   if(r.decline||(!r.planner&&ids.some(id=>!r.items.includes(id))))return fail('MENU_REVISION_CONFLICT');
  }
 }else if(action!=='release'&&!r[action]){
  const payload=JSON.stringify({baseRevision:p.baseRevision,menuRevision:p.menuRevision,fingerprint:p.fingerprint,evidence:action==='client'?evidence:'',...(response?{clientReceiptId:response.id}:{})});
  const sql="INSERT INTO ops_operations_audit(id,event_id,record_type,record_id,action,payload,actor_id) SELECT ?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM ops_event_sheet WHERE "+sheetGuard+") AND "+draftGuard+" AND "+planningGuard+" AND NOT EXISTS(SELECT 1 FROM ops_operations_audit WHERE id=?)"+(response?" AND EXISTS(SELECT 1 FROM ms_design_submissions d JOIN ms_client_links l ON l.id=d.client_link_id AND l.menu_event_id=d.menu_event_id WHERE d.id=? AND d.menu_event_id=? AND d.status='submitted' AND d.design_json=? AND l.label=? AND l.revoked_at IS NULL)":"")+" ON CONFLICT(id) DO NOTHING";
  const w=await db.prepare(sql).bind(menuChangeReceiptId(p,action),event.id,'menu-change-approval',event.id,action,payload,actor,...baseArgs(sheet,row,planningRevision),menuChangeReceiptId(p,'decline'),...(response?[response.id,'unified-draft:'+event.id,response.design_json,response.label]:[])).run();
  if(w.meta?.changes!==1)return fail('MENU_REVISION_CONFLICT');
  r=await receipts(db,p);
 }
 const release=await releaseMenuChange(db,{event,planningRevision,actor,sheet,row,p,r});
 return {ok:true,proposal:publicProposal(p,r,await clientRevisionResponse(db,p)),release};
}
