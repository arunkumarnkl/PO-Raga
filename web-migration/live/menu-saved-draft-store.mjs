import {normalizeSavedDraft} from './public/menu-saved-draft.mjs';
import {lockedSummary,menuMaterialBasis} from './menu-approval-lock.mjs';
const kind='po-raga-unified-designer-draft-v1';
const key=id=>'unified-draft:'+id;
export async function readMenuDraft(db,eventId,sourceRevision,{recover=false}={}){
 const row=await db.prepare('SELECT id,planning_event_id,status,revision,event_json FROM ms_events WHERE id=?').bind(key(eventId)).first();
 if(!row)return {ok:true,revision:0,sourceRevision,saved:null,stale:false};
 if(row.status!=='draft'||row.planning_event_id!==eventId)throw Error('MENU_DRAFT_RECORD_PROTECTED');
 const payload=JSON.parse(row.event_json);
 if(payload.kind!==kind)throw Error('MENU_DRAFT_RECORD_PROTECTED');
 const draft=normalizeSavedDraft(payload.draft);
 const stale=draft.sourceRevision!==sourceRevision;
 return {ok:true,revision:row.revision,sourceRevision,saved:stale?null:draft,stale,...(stale&&recover?{previousDraft:draft}:{})};
}
// Current editable version is separate from the immutable approval pin.
export async function readEditableMenuDraft(db,eventId,sheet,{recover=false}={}){
 const current=await readMenuDraft(db,eventId,sheet.revision,{recover:true});
 const pin=lockedSummary(JSON.parse(sheet.payload||'{}'),sheet);
 if(pin&&!current.revision)throw Error('MENU_DRAFT_RECORD_PROTECTED');
 const draft=current.saved||current.previousDraft;
 const same=!!pin&&!!draft&&menuMaterialBasis(draft)===menuMaterialBasis(pin.saved);
 // A sheet revision bump due to approval is not an edit to menu content.
 // Preserve the latest layout even if the pinned material was approved earlier.
 if(current.stale&&same&&draft.sourceRevision>=pin.approvedSourceRevision&&draft.sourceRevision<sheet.revision){
  current.saved={...draft,sourceRevision:sheet.revision};current.stale=false;
 }
 if(!recover||!current.stale)delete current.previousDraft;
 return {...current,locked:false,approvalStatus:pin&&same?pin.approvalStatus:pin?'Changes pending approval':'Draft',pendingMaterial:!!pin&&!same,approvedMenuRevision:pin?.revision||null};
}
// Single SQL statement protects the Event Sheet revision and the draft revision,
// including simultaneous first saves. Existing approved/legacy records are never changed.
export const SAVE_SQL=`INSERT INTO ms_events(id,planning_event_id,owner_po_user_id,name,event_date,venue,party_no,status,event_json,revision)
 SELECT ?,?,?,?,?,?,?,'draft',?,1
 WHERE EXISTS (SELECT 1 FROM ops_event_sheet WHERE event_id=? AND revision=?)
 AND (?=0 OR EXISTS(SELECT 1 FROM ms_events WHERE id=? AND revision=? AND status='draft' AND planning_event_id=? AND json_extract(event_json,'$.kind')=?))
 ON CONFLICT(id) DO UPDATE SET event_json=excluded.event_json,name=excluded.name,event_date=excluded.event_date,venue=excluded.venue,party_no=excluded.party_no,updated_at=unixepoch(),revision=ms_events.revision+1
 WHERE ms_events.revision=? AND ms_events.status='draft' AND ms_events.planning_event_id=excluded.planning_event_id AND json_extract(ms_events.event_json,'$.kind')=?`;
export async function writeMenuDraft(db,event,actor,sourceRevision,expectedRevision,input){
 if(!Number.isSafeInteger(sourceRevision)||sourceRevision<1||!Number.isSafeInteger(expectedRevision)||expectedRevision<0||input?.sourceRevision!==sourceRevision)throw Error('INVALID_MENU_DRAFT_REVISION');
 const draft=normalizeSavedDraft(input);
 // Authoritative event identity comes from Planning, not from the renderer.
 draft.snapshot.name=String(event.title||event.venue||event.id).slice(0,180);
 draft.snapshot.title=String(event.title||'').slice(0,180);
 draft.snapshot.date=String(event.date||'').slice(0,30);
 draft.snapshot.venue=String(event.venue||'').slice(0,180);
 draft.snapshot.planningEventNo=String(event.no||'').slice(0,48);
 const payload=JSON.stringify({kind,draft});if(payload.length>1_000_000)throw Error('MENU_DRAFT_TOO_LARGE');
 const id=key(event.id);
 const result=await db.prepare(SAVE_SQL).bind(id,event.id,actor,draft.snapshot.name,draft.snapshot.date,draft.snapshot.venue,draft.snapshot.planningEventNo,payload,event.id,sourceRevision,expectedRevision,id,expectedRevision,event.id,kind,expectedRevision,kind).run();
 if(result.meta?.changes!==1)return {ok:false,error:'MENU_DRAFT_REVISION_CONFLICT'};
 return {ok:true,revision:expectedRevision+1,sourceRevision};
}
