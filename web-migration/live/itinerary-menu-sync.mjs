import {DRAFT_KIND,PIN,approvalGuard} from './menu-approval-lock.mjs';
import {normalizeSavedDraft} from './public/menu-saved-draft.mjs';
import {applyItineraryToSnapshot,integratedItinerary} from './public/run-sheet-model.mjs';

// Only the current unapproved menu is eligible. Do not auto-rebase stale
// drafts, approved snapshots, or unrelated Event Sheet changes.
export function prepareItineraryMenuSync({eventId,previous,raw,next,row,expectedMenuRevision}){
 if(!previous||previous.status!=='Draft'||previous.planner_approved_at||previous.client_approved_at||raw[PIN]||!row)return null;
 if(row.planning_event_id!==eventId||row.status!=='draft')throw Error('MENU_DRAFT_REVISION_CONFLICT');
 const p=JSON.parse(row.event_json);
 if(p.kind!==DRAFT_KIND)throw Error('MENU_DRAFT_REVISION_CONFLICT');
 const current=normalizeSavedDraft(p.draft);
 if(current.sourceRevision!==previous.revision)return null;
 const linked=r=>Array.isArray(r)?r.filter(x=>typeof x.timingLink==='string'&&x.timingLink):[];
 const before=new Map(linked(raw.itinerary).map(r=>[r.timingLink,r.start]));
 const changed=linked(next.itinerary).filter(r=>!before.has(r.timingLink)||before.get(r.timingLink)!==r.start);
 const keys=new Set();
 for(const r of changed){if(keys.has(r.timingLink))throw Error('MENU_DRAFT_REVISION_CONFLICT');keys.add(r.timingLink);}
 const snapshot=applyItineraryToSnapshot(current.snapshot,changed);
 if(JSON.stringify(snapshot)!==JSON.stringify(current.snapshot)&&expectedMenuRevision!==row.revision)throw Error('MENU_DRAFT_REVISION_CONFLICT');
 // Even an itinerary-only non-menu edit advances the sheet revision, so
 // retain the current reviewed draft and all its designs and declarations.
 const draft=normalizeSavedDraft({...current,sourceRevision:previous.revision+1,snapshot});
 const payload=JSON.stringify({...p,draft});
 if(payload.length>1000000)throw Error('MENU_DRAFT_TOO_LARGE');
 return {guard:approvalGuard(eventId,row),row:{...row,event_json:payload,revision:row.revision+1},previousRow:row};
}
export function itineraryMenuWrite(db,eventId,sync,sheetRevision,sheetPayload){
 const old=sync.previousRow;
 return db.prepare("UPDATE ms_events SET event_json=?,revision=revision+1,updated_at=unixepoch() WHERE id=? AND planning_event_id=? AND status='draft' AND revision=? AND event_json=? AND EXISTS(SELECT 1 FROM ops_event_sheet WHERE event_id=? AND revision=? AND payload=? AND status='Draft' AND planner_approved_at IS NULL AND client_approved_at IS NULL)").bind(sync.row.event_json,old.id,eventId,old.revision,old.event_json,eventId,sheetRevision,sheetPayload);
}

// Menu builder saves only project the validated saved menu times into the
// itinerary. Preserve manually entered finishes, notes and hidden flags.
export function prepareMenuItinerarySync({event,sheet,draft,previousDraft}){
 if(!sheet||sheet.status!=='Draft'||sheet.planner_approved_at||sheet.client_approved_at)return null;
 const raw=JSON.parse(sheet.payload||'{}');if(raw[PIN])return null;
 const times=s=>(s?.sessions||[]).map(m=>[m.name,m.time,Object.entries(m.courseTimes||{}).sort()]);
 if(previousDraft&&JSON.stringify(times(previousDraft.snapshot))===JSON.stringify(times(draft.snapshot)))return null;
 const rows=Array.isArray(raw.itinerary)?raw.itinerary:[];
 const sessions=(raw.eventInfo?.sessions||event.sessions||[]).map(s=>({...s,hall:s.hall||(raw.eventInfo?.hall??event.hall??"")}));
 const next=integratedItinerary(rows,sessions,{snapshot:draft.snapshot,menus:raw.menus||[],preferMenu:true});
 if(JSON.stringify(next)===JSON.stringify(rows))return null;
 return {...raw,itinerary:next};
}

// A full-sheet save may include changed meal definitions or other material
// data. Do not silently mark that menu reviewed against the new source.
const canonical=value=>Array.isArray(value)?value.map(canonical):value&&typeof value==='object'?Object.fromEntries(Object.keys(value).sort().map(k=>[k,canonical(value[k])])):value;
const comparable=value=>JSON.stringify(canonical(value));
export function prepareWholeSheetItinerarySync(input){
 const {raw,next}=input;
 if(comparable(raw.itinerary||[])===comparable(next.itinerary||[]))return null;
 const sync=prepareItineraryMenuSync(input);
 if(!sync)return null;
 const other=data=>Object.fromEntries(Object.entries(data).filter(([k])=>k!=='itinerary'&&k!=='runSheet'&&k!=='clientApprovalEvidence'));
 if(comparable(other(raw))===comparable(other(next)))return sync;
 const old=normalizeSavedDraft(JSON.parse(sync.previousRow.event_json).draft);
 const updated=normalizeSavedDraft(JSON.parse(sync.row.event_json).draft);
 if(comparable(old.snapshot)!==comparable(updated.snapshot))throw Error('SAVE_ITINERARY_BEFORE_OTHER_CHANGES');
 return null;
}

// Only explicit, changed meal notes may be applied. Unallocated and legacy
// instructions, and formatting on untouched notes, stay byte-for-byte intact.
export function prepareMealInstructionSync({event,sheet,draft,changes}){
 if(changes===undefined)return null;
 if(!Array.isArray(changes)||changes.length>20)throw Error("Invalid meal instructions");
 if(!changes.length)return null;
 if(!sheet||sheet.status!=="Draft"||sheet.planner_approved_at||sheet.client_approved_at)throw Error("MEAL_INSTRUCTIONS_LOCKED");
 const raw=JSON.parse(sheet.payload||"{}");
 if(raw[PIN])throw Error("MEAL_INSTRUCTIONS_LOCKED");
 const sessions=new Set((raw.eventInfo?.sessions||event.sessions||[]).map(s=>s.name));
 const menuSessions=new Set((draft.snapshot?.sessions||[]).map(s=>s.name));
 const unique=new Set(),original=Array.isArray(raw.mealInstructions)?raw.mealInstructions:[],notes=structuredClone(original);
 for(const change of changes){
  if(!change||typeof change!=="object"||Array.isArray(change)||Object.keys(change).some(k=>!["session","note"].includes(k))||
   typeof change.session!=="string"||!sessions.has(change.session)||!menuSessions.has(change.session)||unique.has(change.session)||
   typeof change.note!=="string"||change.note.length>4000||/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(change.note))throw Error("Invalid meal instructions");
  unique.add(change.session);
  const index=notes.findIndex(n=>n.session===change.session);
  if(index>=0&&notes[index].note===change.note)continue;
  if(!change.note.trim()){if(index>=0)notes.splice(index,1);continue;}
  const next={session:change.session,note:change.note};
  if(index>=0)notes[index]=next;else notes.push(next);
 }
 if(notes.length>40)throw Error("Invalid meal instructions");
 return JSON.stringify(notes)===JSON.stringify(original)?null:notes;
}
