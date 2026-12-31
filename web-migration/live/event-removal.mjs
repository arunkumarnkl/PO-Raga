import {protectedPO} from "./po-protected-order.mjs";
const parse=value=>JSON.parse(value||"{}");
// A failed guarded write aborts the entire D1 batch, including earlier events.
function checkedStatements(db,statements,expected){return statements.flatMap((s,i)=>[s,db.prepare("SELECT CASE WHEN changes()="+Number(expected[i])+" THEN 1 ELSE json('conflict') END")]);}
const cleanId=s=>typeof s==="string"&&/^[A-Za-z_][A-Za-z0-9_]*$/.test(s);
const quote=s=>{if(!cleanId(s))throw Error("EVENT_REMOVAL_SCHEMA_REVIEW");return '"'+s+'"';};
const tableRows=async(db,sql,args=[])=>((await (args.length?db.prepare(sql).bind(...args):db.prepare(sql)).all()).results||[]);
const draftKind="po-raga-unified-designer-draft-v1";
const auditTables=new Set(["ops_operations_audit","ms_audit_log","ops_event_removal_archive","po_order_revisions"]);
const managedTables=new Set(["ops_event_sheet","ms_events","weekly_planning_po_links"]);
const reasons=new Map(Object.entries({
 ops_portfolio_event_tasks:"Portfolio tasks — review assignments, notes and progress in Tasks.",
 ops_event_task_deadline_override:"Task deadlines — reset custom deadlines to inherited dates in Tasks.",
 ops_event_custom_task:"Custom tasks — review the event’s tasks and completion evidence.",
 ops_event_venue_visit:"Venue visit — check bookings, notes and visit evidence.",
 ops_event_document_prints:"Printed event documents — print history is protected.",
 ops_document_refs:"Event documents — review linked files in the Event Sheet.",
 ops_kitchen_session_qty:"Kitchen session quantities — review the kitchen plan.",
 ops_kitchen_section_review:"Kitchen section reviews — review the kitchen plan.",
 ops_venue_miseenplace:"Venue mise en place — review setup records.",
 r22_staffing_plans:"Staffing plans — review staff allocations and confirmations.",
 r22_kitchen_requirements:"Kitchen requirements — review the kitchen plan.",
 r22_cash_entries:"Cash entries — review with Finance.",
 sales_cases:"Sales proposal — review the linked case in Proposals.",
 ops_event_section_release:"Released Event Sheet sections — review release status."
}));
const group=table=>reasons.get(table)||("Protected record · "+table.replace(/^(ops_|r22_|ms_)/,"").replaceAll("_"," "));
const querySchema="SELECT m.name AS table_name,p.name AS column_name FROM sqlite_schema m JOIN pragma_table_info(m.name) p WHERE m.name <> '_cf_KV' AND m.type='table' AND m.name NOT LIKE 'sqlite_%' AND p.name IN ('event_id','planning_event_id','menu_event_id','order_id','po_order_id','linked_po_id','drinks_po_id')";
// New event-linked tables are protected by default, rather than implicitly
// becoming eligible for cascade deletion. A schema inspection failure fails closed.
export async function removalDependencies(db,includeDraftExtras=false,tables=null){
 let rows;
 try{rows=await tableRows(db,querySchema);}
 catch{
  // Some D1 environments disallow table-valued pragmas. Inspect every table
  // with the statement form instead. Missing metadata must still block removal.
  const tables=await tableRows(db,"SELECT name FROM sqlite_master WHERE name <> '_cf_KV' AND type='table' AND name NOT LIKE 'sqlite_%'");
  rows=[];
  const linked=new Set(["event_id","planning_event_id","menu_event_id","order_id","po_order_id","linked_po_id","drinks_po_id"]);
  for(let i=0;i<tables.length;i+=30){
   const chunk=tables.slice(i,i+30);
   const info=await db.batch(chunk.map(t=>db.prepare("PRAGMA table_info("+quote(t.name)+")")));
   for(const [j,t] of chunk.entries()){
    const columns=info[j]?.results;
    if(!columns?.length||columns.some(c=>typeof c.name!=="string"))throw Error("EVENT_REMOVAL_SCHEMA_REVIEW");
    for(const c of columns)if(linked.has(c.name.toLowerCase()))rows.push({table_name:t.name,column_name:c.name.toLowerCase()});
   }
  }
 }
 for(const required of ["ops_event_sheet","ms_events","weekly_planning_po_links"])
  if(!rows.some(r=>r.table_name===required))throw Error("EVENT_REMOVAL_SCHEMA_REVIEW");
 const clauses=new Map();
 for(const {table_name:t,column_name:c} of rows){
  tables?.add(t);
  if(auditTables.has(t)||managedTables.has(t))continue;
  const col=quote(c),which=c==="event_id"||c==="planning_event_id"?"event_id":c==="menu_event_id"?"menu_id":"po_id";
  const conditions=clauses.get(t)||[];conditions.push("target."+which+" IS NOT NULL AND "+col+"=target."+which);clauses.set(t,conditions);
 }
 const select=[...clauses].map(([t,conditions])=>{
  // Clearing the last chef leaves a versioned empty draft. Keep this row for
  // restore. Only the exact empty Kitchen payload is inert, including at write time.
  // Retain reset rows and their revisions. Any subsequent work reinstates the block.
  const extra=t==="ms_client_links"?(tables?" AND 0":" AND revoked_at IS NULL"):
   t==="ops_drinks_package_requests"?" AND CASE WHEN json_valid(payload) THEN json_extract(payload,'$.status') IS NOT 'Draft' ELSE 1 END":
   t==="ops_event_task_deadline_override"?
   " AND NOT (mode IS 'inherit' AND due_date IS NULL AND days_before IS NULL)":t==="ops_portfolio_event_tasks"?
   " AND NOT (status IS 'Not started' AND assigned_user_id IS NULL AND note IS '' AND completed_by IS NULL AND completed_at IS NULL AND reviewed_by IS NULL AND reviewed_at IS NULL)":t==="ops_event_venue_visit"?
   " AND NOT (status IS 'not-required' AND visit_date IS NULL AND visit_time IS '' AND note IS '' AND evidence IS '')":t==="ops_finance_extras"&&includeDraftExtras?" AND NOT (client_status IS 'Draft' AND billing_status IS 'Unbilled' AND operational_key IS '')":t==="ops_event_section_release"?" AND state='released'":t==="r22_staffing_plans"?
   ` AND NOT (department IS 'kitchen' AND status IS 'draft' AND payload IS '{"rows":[],"legacyAcknowledged":false}')`:"";
  return "SELECT '"+t+"' AS linked_table FROM target WHERE EXISTS(SELECT 1 FROM "+quote(t)+" WHERE ("+conditions.join(" OR ")+")"+extra+")";
 });
 // Any PO claiming this event in its saved JSON but not in the exact
 // canonical link needs explicit reconciliation, never fuzzy matching.
 select.push("SELECT 'unmatched_po_order' AS linked_table FROM target WHERE EXISTS(SELECT 1 FROM po_orders WHERE json_extract(plan_json,'$.planningEventId')=target.event_id AND (target.po_id IS NULL OR id<>target.po_id))");
 // Keep the guard atomic even when dozens of new linked tables are added.
 // Scalar subqueries produce NULL for absent links. Filter those out before
 // the same query is used by preview, archive and restore.
 return "SELECT column1 AS linked_table FROM (VALUES "+select.map(sql=>"(("+sql+"))").join(",")+") WHERE column1 IS NOT NULL";
}
async function digest(value){
 const bytes=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(JSON.stringify(value)));
 return Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,"0")).join("");
}
const linkQuery="SELECT l.order_id,l.input_stamp,o.status,o.revision,o.plan_json,o.snapshot_json,o.po_number FROM weekly_planning_po_links l JOIN po_orders o ON o.id=l.order_id WHERE l.event_id=?";
const sheetQuery="SELECT event_id,revision,status,payload,planner_approved_at,client_approved_at,updated_by,updated_at FROM ops_event_sheet WHERE event_id=?";
const menuGuard="(SELECT json_group_array(json_array(id,revision,status)) FROM (SELECT id,revision,status FROM ms_events WHERE planning_event_id=? ORDER BY id))=?";
const menuSnapshot=menus=>JSON.stringify(menus.map(m=>[m.id,m.revision,m.status]));
const liveLinks="menu_event_id IN (SELECT id FROM ms_events WHERE planning_event_id=?) AND revoked_at IS NULL";
const menuQuery="SELECT id,planning_event_id,status,revision,event_json FROM ms_events WHERE planning_event_id=? ORDER BY id";
function planningEvidence(e){
 return !!(e.approvedDrinksPackages||["Prepared","Printed","Needs reprint"].includes(e.dispatch)||["cclg","linen","furniture","ice"].some(k=>e[k]?.finalised||e[k]?.deliveries?.some(d=>d.sent||d.issued||d.status==="Sent")));
}
const equipment=["cclg","linen","furniture","ice"];
const ttl=30*86400;
const stamp="json_extract(venue_json,'$.bin.version')=1";
export const currentBin="(COALESCE("+stamp+",0)=0 OR removed_at>unixepoch()-"+ttl+")";
export async function expireEventBin(db){
 // Only records explicitly placed in the new timed bin are eligible.
 return db.prepare("DELETE FROM ops_event_removal_archive WHERE restored_at IS NULL AND "+stamp+" AND removed_at<=unixepoch()-"+ttl).run();
}
const extrasSQL="SELECT * FROM ops_finance_extras WHERE event_id=? ORDER BY id";
function guardExtras(rows,eventId,conditions,args){
 conditions.push("(SELECT count(*) FROM ops_finance_extras WHERE event_id=?)=?");
 args.push(eventId,rows.length);
 if(rows.length){
  conditions.push("NOT EXISTS(SELECT 1 FROM ops_finance_extras f WHERE f.event_id=? AND NOT EXISTS(SELECT 1 FROM json_each(?) j WHERE f.id=json_extract(j.value,'$.id') AND f.revision=json_extract(j.value,'$.revision')))");
  args.push(eventId,JSON.stringify(rows.map(({id,revision})=>({id,revision}))));
 }
}
export async function inspectEventRemoval(db,rec,event,finance=false){
 const extras=finance?await tableRows(db,extrasSQL,[event.id]):[];
 const tables=new Set();
 const [sheet,menus,po,dependencies]=await Promise.all([
  db.prepare(sheetQuery).bind(event.id).first(),
  tableRows(db,menuQuery,[event.id]),
  db.prepare(linkQuery).bind(event.id).first(),
  removalDependencies(db,finance,tables)
 ]);
 const menu=menus.length===1?menus[0]:null,blockers=[];
 const links=tables.has("ms_client_links")?await tableRows(db,"SELECT id FROM ms_client_links WHERE "+liveLinks+" ORDER BY id",[event.id]):null;
 const drinks=tables.has("ops_drinks_package_requests")?await db.prepare("SELECT revision,payload FROM ops_drinks_package_requests WHERE event_id=?").bind(event.id).first():undefined;
 const add=reason=>{if(!blockers.includes(reason))blockers.push(reason);};
 const sheetData=sheet?parse(sheet.payload):{};
 if(planningEvidence(event))add("Approved package, issued order or prepared dispatch: use its own cancellation workflow.");
 if(sheet&&(sheet.status!=="Draft"||sheet.planner_approved_at||sheet.client_approved_at||sheetData.proMenuApproval))add("Event Sheet has approval evidence.");
 if(menus.length&&(menus.length!==1||menu.id!=="unified-draft:"+event.id||menu.status!=="draft"||parse(menu.event_json).kind!==draftKind))add("Linked menu is not an isolated working draft.");
 if(po&&(po.status!=="Draft"&&po.status!=="Cancelled"||protectedPO(parse(po.plan_json))||parse(po.plan_json).packagePolicy))add("Linked PO has an approved package or protected service.");
 const args=[event.id,menu?.id||null,po?.order_id||null];
 const related=await tableRows(db,"WITH target(event_id,menu_id,po_id) AS (VALUES(?,?,?)) "+dependencies,args);
 for(const row of related)add(group(row.linked_table));
 const choices=[];
 if(sheet){choices.push({key:"sheet",label:"Event Sheet draft and its document references"});if(Array.isArray(sheetData.floorAttachments)&&sheetData.floorAttachments.length)choices.push({key:"files",label:"Floor-plan attachment references only ("+sheetData.floorAttachments.length+")"});}
 if(menu)choices.push({key:"menu",label:"Linked working menu draft"});
 if(po?.status==="Draft")choices.push({key:"po",label:"Linked Drinks PO "+po.po_number});
 for(const key of equipment)if(event[key])choices.push({key,label:({cclg:"CCLG",linen:"Linen",furniture:"Furniture",ice:"Ice"})[key]+" PO draft"});
 if(extras.length&&!blockers.length)choices.push({key:"finance",label:"Unbilled finance drafts ("+extras.length+")"});
 const fingerprint=await digest([links,drinks,extras,event,sheet,menus,po,related.map(r=>r.linked_table).sort()]);
 const token=await digest([rec.revision,fingerprint]);
 return {poIssued:related.some(r=>/supplier_mail|po_delivery|po_issue|po_send|po_print/i.test(r.linked_table)),protectedCount:blockers.length,links,drinks,fingerprint,extras,finance,revision:rec.revision,token,choices,blockers,sheet,menu,menus,po,dependencies,args};
}
export function publicRemovalPreview(info){const wholeOnly=info.protectedCount>0;
 return {wholeOnly,linkWarning:wholeOnly?"Recycle the entire event including approved packages. Linked records stay on file. Sent orders are not cancelled. Existing client links will be revoked and must be reissued after restore.":info.links?.length?"Removing the event, Event Sheet or menu permanently revokes existing client links. Restoring requires new links.":"",fingerprint:info.fingerprint,revision:info.revision,token:wholeOnly?"whole-"+info.token:info.token,choices:wholeOnly?[]:info.choices,blockers:info.blockers.slice(info.protectedCount)};}
const validSelection=(info,selected)=>Array.isArray(selected)&&new Set(selected).size===selected.length&&selected.every(k=>info.choices.some(c=>c.key===k))&&!(selected.includes("sheet")&&selected.includes("files"));
const activeArchive="EXISTS(SELECT 1 FROM ops_event_removal_archive WHERE id=? AND restored_at IS NULL)";
function guards(info,event,whole){
 const sql=[],args=[];
 const equal=(table,where,values,row)=>{sql.push((row?"EXISTS":"NOT EXISTS")+"(SELECT 1 FROM "+table+" WHERE "+where+")");args.push(...values);};
 if(whole){
  if(info.sheet)equal("ops_event_sheet","event_id=? AND revision=? AND payload=? AND status IS ? AND planner_approved_at IS ? AND client_approved_at IS ?",[event.id,info.sheet.revision,info.sheet.payload,info.sheet.status,info.sheet.planner_approved_at,info.sheet.client_approved_at],true);
  else equal("ops_event_sheet","event_id=?",[event.id],false);
  sql.push(menuGuard);args.push(event.id,menuSnapshot(info.menus));
 }else{
 if(info.sheet)equal("ops_event_sheet","event_id=? AND revision=? AND payload=? AND status='Draft' AND planner_approved_at IS NULL AND client_approved_at IS NULL",[event.id,info.sheet.revision,info.sheet.payload],true);
 else equal("ops_event_sheet","event_id=?",[event.id],false);
 if(info.menu){
  equal("ms_events","planning_event_id=? AND id=? AND revision=? AND status='draft' AND event_json=?",[event.id,info.menu.id,info.menu.revision,info.menu.event_json],true);
  equal("ms_events","planning_event_id=? AND id<>?",[event.id,info.menu.id],false);
 }else equal("ms_events","planning_event_id=?",[event.id],false);
 }
 if(info.po)equal("weekly_planning_po_links l JOIN po_orders o ON o.id=l.order_id","l.event_id=? AND l.order_id=? AND l.input_stamp=? AND o.revision=? AND o.status=? AND o.plan_json=? AND o.snapshot_json=?",[event.id,info.po.order_id,info.po.input_stamp,info.po.revision,info.po.status,info.po.plan_json,info.po.snapshot_json],true);
 else equal("weekly_planning_po_links","event_id=?",[event.id],false);
 if(!whole){sql.push("NOT EXISTS(WITH target(event_id,menu_id,po_id) AS (VALUES(?,?,?)) "+info.dependencies+")");args.push(...info.args);}
 if(info.links){
  sql.push("(SELECT json_group_array(id) FROM (SELECT id FROM ms_client_links WHERE "+liveLinks+" ORDER BY id))=?");
  args.push(event.id,JSON.stringify(info.links.map(l=>l.id)));
 }
 if(info.drinks)equal("ops_drinks_package_requests","event_id=? AND revision=? AND payload=?",[event.id,info.drinks.revision,info.drinks.payload],true);
 else if(info.drinks===null)equal("ops_drinks_package_requests","event_id=?",[event.id],false);
 if(info.finance)guardExtras(info.extras,event.id,sql,args);
 return {sql:sql.join(" AND "),args};
}
export async function archiveEventRemoval(db,rec,event,info,input,actor,{prepareOnly=false}={}){
 const scope=input?.scope;
 const single=scope&&scope!=="event";
 if(scope){
  if(input.confirm!==true||input.revision!==rec.revision||input.token!==(info.protectedCount?"whole-":"")+info.token||info.blockers.length!==info.protectedCount)throw Error("EVENT_REMOVAL_PREVIEW_CHANGED");
  if(single){
   if(input.keepEvent!==true||input.selected?.length!==1||input.selected[0]!==scope||!["sheet","po",...equipment].includes(scope)||!info.choices.some(c=>c.key===scope)||scope==="po"&&info.poIssued)throw Error("INVALID_EVENT_REMOVAL_SELECTION");
  }else{
   if(input.keepEvent!==false||input.selected?.length!==0)throw Error("INVALID_EVENT_REMOVAL_SELECTION");
   if(!info.protectedCount)input={...input,selected:info.choices.map(c=>c.key).filter(k=>k!=="files")};
  }
 }
 const whole=!single&&!!info.protectedCount&&input?.token==="whole-"+info.token;
 if(input?.revision!==rec.revision||(!single&&!whole&&input?.token!==info.token))throw Error("EVENT_REMOVAL_PREVIEW_CHANGED");
 if(!single&&info.blockers.length&&(!whole||info.blockers.length!==info.protectedCount||input.keepEvent!==false||input.selected?.length!==0))throw Error("EVENT_REMOVAL_PROTECTED");
 if(!validSelection(info,input.selected)||input.confirm!==true)throw Error("INVALID_EVENT_REMOVAL_SELECTION");
 const selected=new Set(input.selected),sheetAction=selected.has("sheet")?"sheet":selected.has("files")?"files":"keep";
 const venue=(rec.data.temporaryVenues||[]).find(v=>v.id===event.venueId);
 const plan=rec.data.plans.find(p=>p.id===event.planId);
 if(!plan)throw Error("EVENT_REMOVAL_SCHEMA_REVIEW");
 const id=crypto.randomUUID(),g=guards(info,event,whole||single),data={...rec.data,events:rec.data.events.filter(e=>e.id!==event.id)};
 const partial=input.keepEvent===true;
 if(!partial)for(const key of equipment)if(event[key])selected.add(key);
 if(partial&&!selected.size)throw Error("INVALID_EVENT_REMOVAL_SELECTION");
 const designs=scope==="sheet"?info.menus.filter(m=>m.status!=="archived").map(({id,status,revision})=>({id,status,revision})):[];
 if(designs.length)selected.add("menu");
 const archiveKey=single?event.id+":"+scope:event.id;
 const bin={version:1,scope,designs,whole,menus:whole?menuSnapshot(info.menus):undefined,drinksRevision:whole?info.drinks?.revision:undefined,partial,selected:[...selected],extras:selected.has("finance")?info.extras:[],financeRetained:selected.has("finance")?[]:info.extras.map(({id,revision})=>({id,revision}))};
 if(partial){
  data.events=structuredClone(rec.data.events);
  const live=data.events.find(e=>e.id===event.id);
  for(const k of equipment)if(selected.has(k))delete live[k];
 }
 const archive=db.prepare("INSERT INTO ops_event_removal_archive(id,event_id,event_json,venue_json,plan_json,sheet_json,sheet_action,menu_id,menu_revision,menu_status,menu_archived,po_id,po_revision,po_status,po_archived,po_stamp,removed_by) SELECT ?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM weekly_planning_state WHERE singleton=1 AND revision=?) AND NOT EXISTS(SELECT 1 FROM ops_event_removal_archive WHERE event_id=? AND restored_at IS NULL) AND "+g.sql)
 .bind(id,archiveKey,JSON.stringify(event),JSON.stringify({bin,venue,profile:rec.data.venueProfiles?.[venue?.id]||null}),JSON.stringify(plan),info.sheet&&(!single||scope==="sheet")?JSON.stringify(info.sheet):null,sheetAction,single?null:info.menu?.id||null,single?null:info.menu?.revision||null,single?null:info.menu?.status||null,!single&&selected.has("menu")?1:0,single&&scope!=="po"?null:info.po?.order_id||null,info.po?.revision||null,info.po?.status||null,selected.has("po")?1:0,info.po?.input_stamp||null,actor,rec.revision,archiveKey,...g.args);
 const update=db.prepare("UPDATE weekly_planning_state SET payload=?,revision=revision+1,updated_by=?,updated_at=unixepoch() WHERE singleton=1 AND revision=? AND "+activeArchive).bind(JSON.stringify(data),actor,rec.revision,id);
 const statements=[archive,update];
 if(selected.has("finance"))statements.push(db.prepare("DELETE FROM ops_finance_extras WHERE event_id=? AND "+activeArchive).bind(event.id,id));
 if(sheetAction==="sheet")statements.push(db.prepare("DELETE FROM ops_event_sheet WHERE event_id=? AND revision=? AND "+activeArchive).bind(event.id,info.sheet.revision,id));
 if(sheetAction==="files"){
  const payload={...parse(info.sheet.payload),floorAttachments:[]};
  statements.push(db.prepare("UPDATE ops_event_sheet SET payload=?,revision=revision+1,updated_by=?,updated_at=unixepoch() WHERE event_id=? AND revision=? AND "+activeArchive).bind(JSON.stringify(payload),actor,event.id,info.sheet.revision,id));
 }
 for(const m of designs)statements.push(db.prepare("UPDATE ms_events SET status='archived',revision=revision+1,updated_at=unixepoch() WHERE id=? AND revision=? AND "+activeArchive).bind(m.id,m.revision,id));
 if(!single&&selected.has("menu"))statements.push(db.prepare("UPDATE ms_events SET status='archived',revision=revision+1,updated_at=unixepoch() WHERE id=? AND status='draft' AND revision=? AND "+activeArchive).bind(info.menu.id,info.menu.revision,id));
 if(selected.has("po"))statements.push(db.prepare("UPDATE po_orders SET status='Cancelled',updated_at=unixepoch() WHERE id=? AND status='Draft' AND revision=? AND "+activeArchive).bind(info.po.order_id,info.po.revision,id));
 statements.push(db.prepare("INSERT INTO ops_operations_audit(id,event_id,record_type,record_id,action,payload,actor_id) SELECT ?,?,?,?,?,?,? WHERE "+activeArchive).bind(crypto.randomUUID(),event.id,"event-removal",id,"archived",JSON.stringify({selected:[...selected],scope,order:scope==="po"||scope==="event"?info.po?.order_id:undefined}),actor,id));
 const revoke=info.links?.length&&(!partial||selected.has("menu")||selected.has("sheet"));
 if(revoke)statements.push(db.prepare("UPDATE ms_client_links SET revoked_at=CURRENT_TIMESTAMP WHERE "+liveLinks+" AND "+activeArchive).bind(event.id,id));
 const expected=statements.map((_,i)=>revoke&&i===statements.length-1?info.links.length:i===2&&selected.has("finance")?info.extras.length:1);
 if(prepareOnly)return {statements:checkedStatements(db,statements,expected),data,revision:rec.revision+1};
 const result=await db.batch(statements);
 if(result.some((r,i)=>r.meta?.changes!==expected[i]))throw Error("EVENT_REMOVAL_PREVIEW_CHANGED");
 return {id,data,revision:rec.revision+1};
}
// Legacy planning numbers may repeat on different dates. Never permit an
// identity collision or same-day reuse. Ordinary restores remain strict.
export function restoreNumberStatus(events,event){
 const key=n=>String(n??"").trim().toLowerCase();
 const dateOK=d=>typeof d==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d;
 if(events.some(e=>e.id===event.id))return "blocked";
 const collisions=events.filter(e=>key(event.no)&&key(e.no)===key(event.no));
 if(!collisions.length)return "clear";
 return dateOK(event.date)&&collisions.every(e=>dateOK(e.date)&&e.date!==event.date)?"different-date":"blocked";
}
export async function restoreEventRemoval(db,rec,archive,actor,{keepDifferentDateNumber=false,prepareOnly=false}={}){
 const event=parse(archive.event_json),id=archive.id;
 const bin=parse(archive.venue_json).bin;
 if(bin?.version===1&&archive.removed_at+ttl<=Math.floor(Date.now()/1000))throw Error("EVENT_RESTORE_EXPIRED");
 const numbering=bin?.partial?"clear":restoreNumberStatus(rec.data.events,event);
 if(numbering==="blocked"||numbering==="different-date"&&keepDifferentDateNumber!==true)throw Error("EVENT_RESTORE_NUMBER_IN_USE");
 if(!bin?.partial&&rec.data.events.length>=1300)throw Error("EVENT_RESTORE_CAPACITY");
 const data=structuredClone(rec.data),plan=parse(archive.plan_json);
 if(bin?.partial){
  const live=data.events.find(e=>e.id===event.id);
  if(!live||live.no!==event.no||live.date!==event.date||(!bin.scope&&planningEvidence(live)))throw Error("EVENT_RESTORE_CONFLICT");
  for(const key of equipment)if(bin.selected.includes(key)){
   if(live[key])throw Error("EVENT_RESTORE_CONFLICT");
   live[key]=event[key];
  }
 }else{
 if(!data.plans.some(p=>p.id===event.planId)&&data.plans.length>=270)throw Error("EVENT_RESTORE_CAPACITY");
 if(!data.plans.some(p=>p.id===event.planId))data.plans.push(plan);
 if(parse(archive.venue_json).venue){
  const {venue,profile}=parse(archive.venue_json);data.temporaryVenues||=[];
  if(!data.temporaryVenues.some(v=>v.id===venue.id)){data.temporaryVenues.push(venue);if(profile)data.venueProfiles={...data.venueProfiles,[venue.id]:profile};}
 }
 data.events.push(event);
 }
 const original=archive.sheet_json?parse(archive.sheet_json):null;
 const conditions=[],args=[];
 const condition=(table,where,values,exists)=>{conditions.push((exists?"EXISTS":"NOT EXISTS")+"(SELECT 1 FROM "+table+" WHERE "+where+")");args.push(...values);};
 const isolated=bin?.partial&&bin.scope;
 if(isolated){
  if(bin.scope==="sheet"){
   condition("ops_event_sheet","event_id=?",[event.id],false);
   for(const m of bin.designs)condition("ms_events","id=? AND planning_event_id=? AND status='archived' AND revision=?",[m.id,event.id,m.revision+1],true);
   condition("ms_events","planning_event_id=? AND status<>'archived'",[event.id],false);
  }
 }else if(bin?.whole){
  if(original)condition("ops_event_sheet","event_id=? AND revision=? AND status IS ? AND payload=?",[event.id,original.revision,original.status,original.payload],true);
  else condition("ops_event_sheet","event_id=?",[event.id],false);
  conditions.push(menuGuard);args.push(event.id,bin.menus);
  if(bin.drinksRevision!=null)condition("ops_drinks_package_requests","event_id=? AND revision=?",[event.id,bin.drinksRevision],true);
 }else{
 if(!original||archive.sheet_action==="sheet")condition("ops_event_sheet","event_id=?",[event.id],false);
 else condition("ops_event_sheet","event_id=? AND revision=? AND payload=? AND status='Draft' AND planner_approved_at IS NULL AND client_approved_at IS NULL",[event.id,original.revision+(archive.sheet_action==="files"?1:0),archive.sheet_action==="files"?JSON.stringify({...parse(original.payload),floorAttachments:[]}):original.payload],true);
 if(archive.menu_id){
  condition("ms_events","id=? AND planning_event_id=? AND revision=? AND status=?",[archive.menu_id,event.id,archive.menu_revision+archive.menu_archived,archive.menu_archived?"archived":archive.menu_status],true);
  condition("ms_events","planning_event_id=? AND id<>?",[event.id,archive.menu_id],false);
 }else condition("ms_events","planning_event_id=?",[event.id],false);
 }
 if(!isolated||bin.scope==="po"){
 if(archive.po_id)condition("weekly_planning_po_links l JOIN po_orders o ON o.id=l.order_id","l.event_id=? AND l.order_id=? AND l.input_stamp=? AND o.revision=? AND o.status=?",[event.id,archive.po_id,archive.po_stamp,archive.po_revision,archive.po_archived?"Cancelled":archive.po_status],true);
 else condition("weekly_planning_po_links","event_id=?",[event.id],false);
 }
 const financial=bin?.extras||[];
 const retained=bin?.financeRetained||[];
 if(!isolated&&(financial.length||retained.length))guardExtras(retained,event.id,conditions,args);
 if(!isolated&&!bin?.whole){const dependencies=await removalDependencies(db,retained.length>0,bin?.partial?new Set():null);conditions.push("NOT EXISTS(WITH target(event_id,menu_id,po_id) AS (VALUES(?,?,?)) "+dependencies+")");args.push(event.id,archive.menu_id,archive.po_id);}
 // A new, unique operation token gates every restore write. An old
 // restore or concurrent retry cannot satisfy this transaction's gate.
 const restoreToken=crypto.randomUUID();
 const mark=db.prepare("UPDATE ops_event_removal_archive SET restored_at=unixepoch(),restored_by=?,restore_token=? WHERE id=? AND restored_at IS NULL AND "+currentBin+" AND EXISTS(SELECT 1 FROM weekly_planning_state WHERE singleton=1 AND revision=?) AND "+conditions.join(" AND ")).bind(actor,restoreToken,id,rec.revision,...args);
 const gate="EXISTS(SELECT 1 FROM ops_event_removal_archive WHERE id=? AND restore_token=?)";
 const gateArgs=[id,restoreToken];
 const update=db.prepare("UPDATE weekly_planning_state SET payload=?,revision=revision+1,updated_by=?,updated_at=unixepoch() WHERE singleton=1 AND revision=? AND changes()=1 AND "+gate).bind(JSON.stringify(data),actor,rec.revision,...gateArgs);
 const restored="EXISTS(SELECT 1 FROM weekly_planning_state WHERE singleton=1 AND revision=?) AND "+gate;
 const restoreArgs=[rec.revision+1,...gateArgs];
 const statements=[mark,update];
 if(financial.length){
  const cols=Object.keys(financial[0]);
  const insert="INSERT INTO ops_finance_extras("+cols.map(quote).join(",")+") SELECT "+cols.map(k=>"json_extract(value,'$."+k+"')").join(",")+" FROM json_each(?) WHERE "+restored;
  statements.push(db.prepare(insert).bind(JSON.stringify(financial),...restoreArgs));
 }
 if(isolated&&bin.scope==="sheet"){
  statements.push(db.prepare("INSERT INTO ops_event_sheet(event_id,revision,status,payload,planner_approved_at,client_approved_at,updated_by) SELECT ?,?,?,?,?,?,? WHERE "+restored).bind(event.id,original.revision+1,original.status,original.payload,original.planner_approved_at,original.client_approved_at,actor,...restoreArgs));
  for(const m of bin.designs)statements.push(db.prepare("UPDATE ms_events SET status=?,revision=revision+1,updated_at=unixepoch() WHERE id=? AND revision=? AND status='archived' AND "+restored).bind(m.status,m.id,m.revision+1,...restoreArgs));
 }else if(original&&archive.sheet_action==="sheet")statements.push(db.prepare("INSERT INTO ops_event_sheet(event_id,revision,status,payload,planner_approved_at,client_approved_at,updated_by) SELECT ?,?,'Draft',?,NULL,NULL,? WHERE "+restored).bind(event.id,original.revision+1,original.payload,actor,...restoreArgs));
 if(original&&archive.sheet_action==="files")statements.push(db.prepare("UPDATE ops_event_sheet SET revision=revision+1,payload=?,updated_by=?,updated_at=unixepoch() WHERE event_id=? AND revision=? AND "+restored).bind(original.payload,actor,event.id,original.revision+1,...restoreArgs));
 if(archive.menu_archived)statements.push(db.prepare("UPDATE ms_events SET status=?,revision=revision+1,updated_at=unixepoch() WHERE id=? AND status='archived' AND revision=? AND "+restored).bind(archive.menu_status,archive.menu_id,archive.menu_revision+1,...restoreArgs));
 if(archive.po_archived)statements.push(db.prepare("UPDATE po_orders SET status=?,updated_at=unixepoch() WHERE id=? AND status='Cancelled' AND revision=? AND "+restored).bind(archive.po_status,archive.po_id,archive.po_revision,...restoreArgs));
 statements.push(db.prepare("INSERT INTO ops_operations_audit(id,event_id,record_type,record_id,action,payload,actor_id) SELECT ?,?,?,?,?,?,? WHERE "+restored).bind(crypto.randomUUID(),event.id,"event-removal",id,"restored",JSON.stringify(numbering==="different-date"?{keptNumberAcrossDates:true}:{}),actor,...restoreArgs));
 const expected=statements.map((_,i)=>i===2&&financial.length?financial.length:1);
 if(prepareOnly)return {statements:checkedStatements(db,statements,expected),data,revision:rec.revision+1};
 const result=await db.batch(statements);
 if(result.some((r,i)=>r.meta?.changes!==expected[i]))throw Error("EVENT_RESTORE_CONFLICT");
 return {data,revision:rec.revision+1};
}

// Early expiry of a single timed recovery copy. Never touch live records.
export async function purgeEventBin(db,rec,row,actor,input){
 if(input?.confirm!==true||input.revision!==rec.revision||input.removedAt!==row.removed_at)throw Error("EVENT_RESTORE_CONFLICT");
 const [deleted]=await db.batch([
  db.prepare("DELETE FROM ops_event_removal_archive WHERE id=? AND event_id=? AND removed_at=? AND restored_at IS NULL AND "+stamp+" AND "+currentBin+" AND EXISTS(SELECT 1 FROM weekly_planning_state WHERE singleton=1 AND revision=?)").bind(row.id,row.event_id,row.removed_at,rec.revision),
  db.prepare("INSERT INTO ops_operations_audit(id,event_id,record_type,record_id,action,payload,actor_id) SELECT ?,?,'event-removal',?,'purged','{}',? WHERE changes()=1").bind(crypto.randomUUID(),parse(row.event_json).id,row.id,actor)
 ]);
 if(deleted.meta.changes!==1)throw Error("EVENT_RESTORE_CONFLICT");
}
