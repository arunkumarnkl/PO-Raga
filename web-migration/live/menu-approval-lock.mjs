import {normalizeSavedDraft} from './public/menu-saved-draft.mjs';
export const DRAFT_KIND='po-raga-unified-designer-draft-v1';
export const PIN='proMenuApproval';
const key=id=>'unified-draft:'+id;
const integer=n=>Number.isSafeInteger(n)&&n>0;
export function sheetData(raw){const {[PIN]:pin,...data}=raw||{};return data;}
// Only server-owned snapshots may be pinned. UI cannot send a PIN property.
export function makePin(result,revision){
 if(!result?.ok||result.stale||!result.saved||!integer(result.revision)||result.sourceRevision!==revision||result.saved.sourceRevision!==revision)throw Error('PRO_MENU_REVIEW_REQUIRED');
 const draft=normalizeSavedDraft(result.saved);
 if(draft.snapshot.items.some(i=>[...i.allergens,...i.mayContain].some(a=>!a.trim())))throw Error('PRO_MENU_REVIEW_REQUIRED');
 return {revision:result.revision,sourceRevision:revision,draft};
}
export function canonicalMenus(pin){
 const s=pin.draft.snapshot, rows=new Map();
 for(const dish of s.items){
  const m=s.sessions.find(v=>v.id===dish.sessionId),c=dish.menuCourse;
  if(!m)throw Error('PRO_MENU_REVIEW_REQUIRED');
  const course=c.startsWith('station:')?(m.stations?.find(v=>'station:'+v.id===c)?.name||c):c==='Other'?'Single Menu':c;
  const servingType=m.serviceMode==='Plated Service'?(['Canapé','Live Station'].includes(c)?c:m.courseServices?.[c]||'Plated Service'):m.serviceMode==='Multi Stations'?'Buffet':m.serviceMode;
  const k=JSON.stringify([m.id,c]);if(!rows.has(k))rows.set(k,{session:m.name,course,servingType,time:m.courseTimes?.[c]||m.time||'',dishes:[]});
  rows.get(k).dishes.push(dish.name);
 }
 return [...rows.values()];
}
export function lockedSummary(raw,sheet){
 const pin=raw?.[PIN];if(!pin)return null;
 if(!integer(pin.revision)||!integer(pin.sourceRevision)||pin.draft?.sourceRevision!==pin.sourceRevision||!integer(sheet?.revision)||(!sheet.planner_approved_at&&!sheet.client_approved_at))throw Error('PRO_MENU_REVIEW_REQUIRED');
 const draft=normalizeSavedDraft(pin.draft);
 // Display the immutable approved snapshot against the current sheet revision;
 // preserve its actual source revision separately for audit.
 return {ok:true,revision:pin.revision,sourceRevision:sheet.revision,approvedSourceRevision:pin.sourceRevision,stale:false,locked:true,approvalStatus:sheet.status==='Final'&&sheet.planner_approved_at&&sheet.client_approved_at?'Final':'Under approval',saved:{...draft,sourceRevision:sheet.revision}};
}
export async function draftRow(db,eventId){return db.prepare('SELECT id,planning_event_id,status,revision,event_json FROM ms_events WHERE id=?').bind(key(eventId)).first();}
// Compare exact draft bytes and revision within the sheet UPDATE itself. A race
// with draft saving fails closed; first approval cannot capture an unseen menu.
export function approvalGuard(eventId,row){
 if(!row)return {sql:' AND NOT EXISTS (SELECT 1 FROM ms_events WHERE id=?)',args:[key(eventId)]};
 if(row.planning_event_id!==eventId||row.status!=='draft'||!integer(row.revision))throw Error('PRO_MENU_REVIEW_REQUIRED');
 return {sql:" AND EXISTS (SELECT 1 FROM ms_events WHERE id=? AND planning_event_id=? AND status='draft' AND revision=? AND event_json=?)",args:[key(eventId),eventId,row.revision,row.event_json]};
}
export function resolveApproval({eventId,row,previous,revision,expectedMenuRevision,verified,existingPin}){
 const guard=approvalGuard(eventId,row);
 if(!row){if(existingPin)throw Error('PRO_MENU_REVIEW_REQUIRED');return {pin:null,guard};}
 let payload;try{payload=JSON.parse(row.event_json);}catch{throw Error('PRO_MENU_REVIEW_REQUIRED');}
 if(payload.kind!==DRAFT_KIND||expectedMenuRevision!==row.revision||verified!==true)throw Error('PRO_MENU_REVIEW_REQUIRED');
 const pin=existingPin||makePin({ok:true,revision:row.revision,sourceRevision:revision,saved:payload.draft},revision);
 if(pin.revision!==row.revision||pin.sourceRevision!==payload.draft?.sourceRevision||JSON.stringify(normalizeSavedDraft(pin.draft))!==JSON.stringify(normalizeSavedDraft(payload.draft)))throw Error('PRO_MENU_REVIEW_REQUIRED');
 if(existingPin&&!previous)throw Error('PRO_MENU_REVIEW_REQUIRED');
 return {pin,guard};
}
