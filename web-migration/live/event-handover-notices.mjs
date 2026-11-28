export function projectHandoverNotice(progress,receipt){
 if(!progress?.final||!receipt||receipt.event_id!==progress.id)return null;
 let data;try{data=JSON.parse(receipt.payload)}catch{return null}
 if(data?.revision!==progress.revision||!Array.isArray(data.sections)||!Array.isArray(data.withheld))return null;
 const visible=new Map();
 for(const s of progress.sections||[]){
  for(const u of s.units?.length?s.units:[s])visible.set(u.key||s.id,{status:u.status,section:s.id});
 }
 const released=[...new Set(data.sections.map(r=>r?.id).filter(id=>visible.has(id)))];
 const current=released.filter(id=>visible.get(id).status==="Complete");
 const review=new Set(released.filter(id=>visible.get(id).status!=="Complete"));
 for(const r of data.withheld)if(r?.reason==="REVIEW_REQUIRED"&&visible.has(r.id)&&visible.get(r.id).status!=="Complete")review.add(r.id);
 if(!current.length&&!review.size)return null;
 const amendment=data.kind==="amendment"&&Number.isSafeInteger(data.baseRevision)&&data.baseRevision===progress.revision-1;
 const allowed=new Set((progress.sections||[]).flatMap(s=>s.departments||[]));
 const affectedDepartments=amendment&&Array.isArray(data.affectedDepartments)?[...new Set(data.affectedDepartments.filter(d=>allowed.has(d)))]:[];
 return {revision:progress.revision,releasedAt:receipt.recorded_at,sections:current.length,review:review.size,...(amendment?{kind:"amendment",baseRevision:data.baseRevision,affectedDepartments}: {})};
}
export async function attachHandoverNotices(db,progress){
 const ids=progress.filter(p=>p.final).map(p=>p.id),receipts=new Map();
 for(let i=0;i<ids.length;i+=40){
  const chunk=ids.slice(i,i+40);
  const rows=await db.prepare("SELECT a.event_id,a.payload,a.recorded_at FROM ops_operations_audit a JOIN ops_event_sheet s ON s.event_id=a.event_id WHERE a.record_type='event-handover' AND a.action='final-department-release' AND s.status='Final' AND json_extract(CASE WHEN json_valid(a.payload) THEN a.payload ELSE '{}' END,'$.revision')=s.revision AND a.event_id IN ("+chunk.map(()=>"?").join(",")+") ORDER BY a.recorded_at DESC,a.id DESC").bind(...chunk).all();
  for(const row of rows.results||[])if(!receipts.has(row.event_id))receipts.set(row.event_id,row);
 }
 return progress.map(p=>{const notice=projectHandoverNotice(p,receipts.get(p.id));return notice?{...p,handoverNotice:notice}:p});
}
