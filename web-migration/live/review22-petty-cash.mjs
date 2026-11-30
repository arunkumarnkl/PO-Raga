import {pettyCashSummary,reconciliation} from "./review22-domain.mjs";
export const ACCOUNT="central-gbp";
export const CATEGORIES=Object.freeze(["Food","Drinks","Kitchen","Event","Staffing","Transport","Parking","Warehouse","Office","Welfare","Maintenance","Other"]);
const kinds=["top_up","direct_expense","advance_issue","advance_return","advance_expense"];
const date=s=>typeof s==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s+"T00:00:00Z"))&&new Date(s+"T00:00:00Z").toISOString().slice(0,10)===s;
export function nextWeek(s){if(!date(s)||new Date(s+"T00:00:00Z").getUTCDay()!==1)throw Error("MONDAY_REQUIRED");return new Date(Date.parse(s+"T00:00:00Z")+7*86400000).toISOString().slice(0,10);}
const money=(n,zero=false)=>{if(!Number.isSafeInteger(n)||n<(zero?0:1)||n>1000000000)throw Error("INVALID_CASH_AMOUNT");return n;};
const text=(v,max=240)=>{if(typeof v!=="string"||v.length>max||/[\x00-\x1f]/.test(v))throw Error("INVALID_CASH_TEXT");return v.trim();};
const id=(v)=>{if(typeof v!=="string"||!/^[a-z0-9-]{1,64}$/i.test(v))throw Error("INVALID_CASH_REFERENCE");return v;};
export function cashEntry(input,week,events,entryId){
 const kind=input.kind,entryDate=input.entryDate;
 if(!kinds.includes(kind)||!date(entryDate)||entryDate<week||entryDate>=nextWeek(week))throw Error("INVALID_CASH_ENTRY_DATE_OR_TYPE");
 const eventId=input.eventId?id(input.eventId):null;
 if(eventId&&!events.some(e=>e.id===eventId))throw Error("EVENT_NOT_FOUND");
 const category=text(input.category??"",40),description=text(input.description??""),payee=text(input.payee??"",100);
 if(["direct_expense","advance_expense"].includes(kind)&&!CATEGORIES.includes(category))throw Error("CASH_CATEGORY_REQUIRED");
 if(!description)throw Error("CASH_DESCRIPTION_REQUIRED");
 if(kind==="advance_issue"&&!payee)throw Error("ADVANCE_RECIPIENT_REQUIRED");
 return {id:id(entryId),kind,entryDate,amountPence:money(input.amountPence),eventId,category,description,payee,advanceId:kind==="advance_issue"?entryId:["advance_return","advance_expense"].includes(kind)?id(input.advanceId):null,receiptRef:text(input.receiptRef??"",160)||null};
}
const model=r=>({id:r.id,kind:r.kind,amountPence:r.amount_pence,advanceId:r.advance_id});
export function cashbookSummary(weeks,entries){
 if(!weeks.length)return {weeks:[],advances:[]};
 const opening=weeks[0].opening_pence,all=[],results=[],advances=new Map();
 for(const week of weeks){
  const before=pettyCashSummary(opening,all);
  if(before.closingPence!==week.opening_pence)throw Error("CASH_CARRY_FORWARD_MISMATCH");
  const selected=entries.filter(e=>e.week_start===week.week_start);
  for(const e of selected){
   all.push(model(e));
   if(e.kind==="advance_issue")advances.set(e.advance_id,{id:e.advance_id,payee:e.payee,eventId:e.event_id,issuedDate:e.entry_date,outstandingPence:e.amount_pence});
   else if(["advance_return","advance_expense"].includes(e.kind)&&advances.has(e.advance_id))advances.get(e.advance_id).outstandingPence-=e.amount_pence;
  }
  const after=pettyCashSummary(opening,all);
  results.push({...week,cashIn:after.cashIn-before.cashIn,cashOut:after.cashOut-before.cashOut,expensePence:after.expensePence-before.expensePence,closingPence:after.closingPence,outstandingAdvancePence:after.outstandingAdvancePence,entries:selected});
 }
 return {weeks:results,advances:[...advances.values()].filter(a=>a.outstandingPence>0)};
}
const reply=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{"Content-Type":"application/json","Cache-Control":"private, no-store"}});
const fail=(error,status=422)=>reply({ok:false,error},status);
async function read(db){
 const weeks=(await db.prepare("SELECT * FROM r22_cash_weeks WHERE account_id=? ORDER BY week_start").bind(ACCOUNT).all()).results||[];
 const entries=(await db.prepare("SELECT * FROM r22_cash_entries WHERE account_id=? ORDER BY entry_date,rowid").bind(ACCOUNT).all()).results||[];
 return {weeks,entries,summary:cashbookSummary(weeks,entries)};
}
export async function pettyCashRoute(request,db,session,events,editable){
 const method=request.method;
 if(!["GET","POST"].includes(method))return fail("METHOD_NOT_ALLOWED",405);
 const current=await read(db),last=current.weeks.at(-1),summary=current.summary;
 const url=new URL(request.url),requested=url.searchParams.get("week"),selected=requested?summary.weeks.find(w=>w.week_start===requested):summary.weeks.at(-1);
 const view=()=>({ok:true,editable,categories:CATEGORIES,events:events.map(e=>({id:e.id,date:e.date,title:e.title||e.id})),weeks:summary.weeks.map(w=>({weekStart:w.week_start,status:w.status,revision:w.revision})),week:selected||null,advances:summary.advances,nextWeek:last?.status==="closed"?nextWeek(last.week_start):null});
 if(method==="GET")return reply(view());
 if(!editable)return fail("ROLE_FORBIDDEN",403);
 let input;try{input=await request.json();}catch{return fail("INVALID_CASH_REQUEST");}
 if(!input||typeof input!=="object")return fail("INVALID_CASH_REQUEST");
 try{
  let write,entry=null,action=input.action,week=input.weekStart;
  nextWeek(week);
  if(action==="open"){
   if(last&&(last.status!=="closed"||week!==nextWeek(last.week_start)||input.expectedRevision!==last.revision))return fail("CASH_WEEK_CONFLICT",409);
   if(!last&&input.expectedRevision!==0)return fail("CASH_WEEK_CONFLICT",409);
   const opening=last?summary.weeks.at(-1).closingPence:money(input.openingPence,true);
   write=last?db.prepare("INSERT OR IGNORE INTO r22_cash_weeks(account_id,week_start,opening_pence) SELECT ?,?,? WHERE EXISTS(SELECT 1 FROM r22_cash_weeks WHERE account_id=? AND week_start=? AND revision=? AND status='closed') AND NOT EXISTS(SELECT 1 FROM r22_cash_weeks WHERE account_id=? AND week_start>?)").bind(ACCOUNT,week,opening,ACCOUNT,last.week_start,last.revision,ACCOUNT,last.week_start):
   db.prepare("INSERT OR IGNORE INTO r22_cash_weeks(account_id,week_start,opening_pence) SELECT ?,?,? WHERE NOT EXISTS(SELECT 1 FROM r22_cash_weeks WHERE account_id=?)").bind(ACCOUNT,week,opening,ACCOUNT);
  }else{
   if(!last||last.week_start!==week||last.status!=="open"||input.expectedRevision!==last.revision)return fail("CASH_WEEK_CONFLICT",409);
   if(action==="add"){
    entry=cashEntry(input,week,events,crypto.randomUUID());
    const candidate={id:entry.id,week_start:week,entry_date:entry.entryDate,kind:entry.kind,amount_pence:entry.amountPence,advance_id:entry.advanceId,payee:entry.payee,event_id:entry.eventId};
    cashbookSummary(current.weeks,[...current.entries,candidate].sort((a,b)=>a.entry_date.localeCompare(b.entry_date)));
    write=db.prepare("UPDATE r22_cash_weeks SET revision=revision+1 WHERE account_id=? AND week_start=? AND revision=? AND status='open'").bind(ACCOUNT,week,last.revision);
   }else if(action==="close"){
    const physical=money(input.physicalPence,true);
    if(!reconciliation(summary.weeks.at(-1),physical).balanced)return fail("CASH_RECONCILIATION_MISMATCH",409);
    write=db.prepare("UPDATE r22_cash_weeks SET revision=revision+1,status='closed',physical_pence=?,closed_by=?,closed_at=unixepoch() WHERE account_id=? AND week_start=? AND revision=? AND status='open'").bind(physical,session.id,ACCOUNT,week,last.revision);
   }else return fail("INVALID_CASH_ACTION");
  }
  const statements=[write];
  if(entry)statements.push(db.prepare("INSERT INTO r22_cash_entries(id,account_id,week_start,entry_date,kind,amount_pence,event_id,category,description,payee,advance_id,receipt_ref,actor_id) SELECT ?,?,?,?,?,?,?,?,?,?,?,?,? WHERE changes()=1").bind(entry.id,ACCOUNT,week,entry.entryDate,entry.kind,entry.amountPence,entry.eventId,entry.category,entry.description,entry.payee,entry.advanceId,entry.receiptRef,session.id));
  statements.push(db.prepare("INSERT INTO r22_audit(id,actor_id,record_type,record_id,action,details_json) SELECT ?,?,?,?,?,? WHERE changes()=1").bind(crypto.randomUUID(),session.id,"petty_cash",week,action,JSON.stringify(entry?{entryId:entry.id}:{week})));
  const result=await db.batch(statements);
  if(!result[0]?.meta?.changes)return fail("CASH_WEEK_CONFLICT",409);
  return reply({ok:true,weekStart:week});
 }catch(e){if(/^[A-Z_]+$/.test(e.message))return fail(e.message);throw e;}
}
