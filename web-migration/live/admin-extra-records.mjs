/* Administrator-only additional records with permanent/event/date-limited scope.
   Only Blue/Purple/Green are directly integrated. Other types are clearly
   held as references until linked to their existing canonical masters. */
const TYPES=["Blue Zone","Purple Zone","Green Zone","Products","Food Dishes","Drinks Recipes","Venues","Suppliers","Staff Contacts","Other"];
const INTEGRATED=new Set(TYPES.slice(0,3));
const escName=s=>String(s||"").normalize("NFKD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/&/g," and ").replace(/[^a-z0-9]+/g," ").trim().replace(/\s+/g," ");
const validId=s=>typeof s==="string"&&/^[a-z0-9][a-z0-9-]{0,63}$/i.test(s);
const printable=(s,max)=>typeof s==="string"&&s.trim().length>0&&s.length<=max&&!/[\x00-\x08\x0e-\x1f]/.test(s);
const optional=(s,max)=>typeof s==="string"&&s.length<=max&&!/[\x00-\x08\x0e-\x1f]/.test(s);
const iso=s=>typeof s==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&new Date(s+"T12:00:00Z").toISOString().slice(0,10)===s;
const respond=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{"Content-Type":"application/json; charset=utf-8","Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"}});
const fail=(error,status=422,more={})=>respond({ok:false,error,...more},status);
export const extraRecordEligible=(r,eventId,eventDate)=>{
 if(!r||!r.active)return false;
 if(r.record_scope==="Permanent")return true;
 if(r.record_scope!=="Temporary")return false;
 if(r.event_id&&r.event_id!==eventId)return false;
 if(r.valid_from&&(!eventDate||eventDate<r.valid_from))return false;
 if(r.valid_to&&(!eventDate||eventDate>r.valid_to))return false;
 return true;
};
export async function adminExtraRecordsRoute(request,env,session,csrfOkay){
 if(session.role!=="Admin")return fail("ADMIN_REQUIRED",403);
 if(request.method!=="GET"&&!csrfOkay(request,session))return fail("CSRF_CHECK_FAILED",403);
 const db=env.DB,path=new URL(request.url).pathname;
 if(path==="/api/admin/extra-records"&&request.method==="GET"){
  const [list,planning,blue,kitchen]=await Promise.all([
   db.prepare("SELECT id,record_type AS recordType,record_name AS name,category,unit,description,record_scope AS scope,event_id AS eventId,valid_from AS validFrom,valid_to AS validTo,native_status AS nativeStatus,revision,active,created_at AS createdAt FROM ops_admin_extra_records ORDER BY created_at DESC,id LIMIT 1000").all(),
   db.prepare("SELECT payload FROM weekly_planning_state WHERE singleton=1").first(),
   db.prepare("SELECT item_id AS id,item_name AS name,department AS category,unit,active FROM ops_blue_accessories ORDER BY department,item_name").all(),
   db.prepare("SELECT item_id AS id,item_name AS name,department AS category,unit,active,zone FROM ops_kitchen_items WHERE zone IN ('PURPLE','GREEN') AND item_id NOT LIKE 'KTE-%' AND item_id NOT IN (SELECT source_kitchen_item_id FROM ops_blue_accessories WHERE source_kitchen_item_id IS NOT NULL) ORDER BY zone,department,item_name").all()
  ]);
  const events=planning?.payload?(JSON.parse(planning.payload).events||[]):[];
  return respond({ok:true,types:TYPES,records:list.results||[],packing:[...(blue.results||[]).map(r=>({...r,recordType:"Blue Zone"})),...(kitchen.results||[]).map(r=>({...r,recordType:r.zone==="PURPLE"?"Purple Zone":"Green Zone"}))],
   events:events.map(e=>({id:e.id,no:e.no||e.id,date:e.date||"",venueId:e.venueId||""}))
   .filter(e=>validId(e.id)).slice(-500)});
 }
 if(path==="/api/admin/extra-records"&&request.method==="POST"){
  let x;try{x=await request.json()}catch{return fail("INVALID_JSON")}
  if(!x||!TYPES.includes(x.recordType)||!printable(x.name,150)||!optional(x.category||"",90)||
     !printable(x.unit||"Each",35)||!optional(x.description||"",750)||
     !["Permanent","Temporary"].includes(x.scope)||x.eventId!==undefined&&x.eventId!==null&&!validId(x.eventId)||
     x.validFrom!==undefined&&x.validFrom!==null&&!iso(x.validFrom)||
     x.validTo!==undefined&&x.validTo!==null&&!iso(x.validTo))return fail("INVALID_EXTRA_RECORD");
  const eventId=x.eventId||null,from=x.validFrom||null,to=x.validTo||null;
  if(x.scope==="Permanent"&&(eventId||from||to))return fail("PERMANENT_RECORD_MUST_BE_GLOBAL");
  if(x.scope==="Temporary"&&!eventId&&!to)return fail("TEMPORARY_NEEDS_EVENT_OR_EXPIRY");
  if(from&&to&&to<from)return fail("END_DATE_BEFORE_START_DATE");
  if(eventId){
   const state=await db.prepare("SELECT payload FROM weekly_planning_state WHERE singleton=1").first();
   if(!(JSON.parse(state?.payload||"{}").events||[]).some(e=>e.id===eventId))return fail("EVENT_NOT_FOUND",404);
  }
  const key=escName(x.name);
  if(!key)return fail("INVALID_NAME");
  const existing=await db.prepare("SELECT id,record_name FROM ops_admin_extra_records WHERE active=1 AND record_type=? AND name_key=? AND record_scope=? AND COALESCE(event_id,'')=COALESCE(?,'') AND COALESCE(valid_from,'')=COALESCE(?,'') AND COALESCE(valid_to,'')=COALESCE(?,'')").bind(x.recordType,key,x.scope,eventId,from,to).first();
  if(existing)return fail("RECORD_ALREADY_EXISTS",409,{existingId:existing.id,existingName:existing.record_name});
  if(INTEGRATED.has(x.recordType)){
   const blue=x.recordType==="Blue Zone";
   const old=blue?
    (await db.prepare("SELECT item_id AS id,item_name AS name FROM ops_blue_accessories WHERE active=1").all()).results||[]:
    (await db.prepare("SELECT item_id AS id,item_name AS name FROM ops_kitchen_items WHERE zone=? AND active=1").bind(x.recordType==="Purple Zone"?"PURPLE":"GREEN").all()).results||[];
   const match=old.find(r=>escName(r.name)===key);
   if(match)return fail("USE_EXISTING_ITEM_INSTEAD",409,{existingId:match.id,existingName:match.name});
  }
  const bluePacking=x.recordType==="Blue Zone"&&x.scope==="Permanent"&&x.destination==="blue-packing";
  if(bluePacking&&/\bgarnish(?:es)?\b/i.test(x.name+" "+x.category))return fail("INVALID_EXTRA_RECORD");
  const id=(bluePacking?"BZ-":"X-")+crypto.randomUUID(),nativeStatus=INTEGRATED.has(x.recordType)?"Integrated":"Reference Only";
  const q=[
   db.prepare("INSERT INTO ops_admin_extra_records(id,record_type,record_name,name_key,category,unit,description,record_scope,event_id,valid_from,valid_to,native_status,created_by,updated_by) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)")
    .bind(id,x.recordType,x.name.trim(),key,x.category?.trim()||"",x.unit||"Each",x.description?.trim()||"",x.scope,eventId,from,to,nativeStatus,session.id,session.id)
  ];
  if(x.recordType==="Blue Zone"&&!bluePacking)
   q.push(db.prepare("INSERT INTO ops_blue_accessories(item_id,item_name,department,unit,active) VALUES(?,?,?,?,1)")
    .bind(id,x.name.trim(),x.category?.trim()||"Additional Service Accessories",x.unit||"Each"));
  else if(x.recordType==="Purple Zone"||x.recordType==="Green Zone")
   q.push(db.prepare("INSERT INTO ops_kitchen_items(item_id,zone,department,item_name,unit,active) VALUES(?,?,?,?,?,1)")
    .bind(id,x.recordType==="Purple Zone"?"PURPLE":"GREEN",x.category?.trim()||"Additional Items",x.name.trim(),x.unit||"Each"));
  q.push(db.prepare("INSERT INTO ops_operations_audit(id,event_id,record_type,record_id,action,payload,actor_id) VALUES(?,?,?,?,?,?,?)")
   .bind(crypto.randomUUID(),eventId||"","admin-extra-record",id,"created",JSON.stringify({type:x.recordType,scope:x.scope,eventId,from,to,nativeStatus}),session.id));
  try{await db.batch(q)}catch(e){if(/UNIQUE constraint/i.test(e.message||""))return fail("DUPLICATE_OR_ID_CONFLICT",409);throw e}
  return respond({ok:true,id,nativeStatus,scope:x.scope,recordType:x.recordType},201);
 }
 if(path==="/api/admin/extra-records/packing"&&request.method==="PATCH"){
  let x;try{x=await request.json()}catch{return fail("INVALID_JSON")}
  if(!x||!INTEGRATED.has(x.recordType)||!printable(x.id,150)||!printable(x.name,150)||!printable(x.category,90)||!printable(x.unit,35)||!x.before||typeof x.before.name!=="string"||typeof x.before.category!=="string"||typeof x.before.unit!=="string")return fail("INVALID_PACKING_CHANGE");
  const blue=x.recordType==="Blue Zone",zone=x.recordType==="Purple Zone"?"PURPLE":"GREEN",table=blue?"ops_blue_accessories":"ops_kitchen_items";
  const key=escName(x.name);if(!key)return fail("INVALID_NAME");
  const current=await (blue?db.prepare("SELECT item_name AS name,department AS category,unit,active FROM ops_blue_accessories WHERE item_id=?").bind(x.id):db.prepare("SELECT item_name AS name,department AS category,unit,active FROM ops_kitchen_items WHERE item_id=? AND zone=? AND item_id NOT IN (SELECT source_kitchen_item_id FROM ops_blue_accessories WHERE source_kitchen_item_id IS NOT NULL)").bind(x.id,zone)).first();
  if(!current||!current.active)return fail("NOT_FOUND",404);
  if(current.name!==x.before.name||current.category!==x.before.category||current.unit!==x.before.unit)return fail("REVISION_CONFLICT",409);
  const siblings=await (blue?db.prepare("SELECT item_id AS id,item_name AS name FROM ops_blue_accessories WHERE active=1").all():db.prepare("SELECT item_id AS id,item_name AS name FROM ops_kitchen_items WHERE zone=? AND active=1").bind(zone).all());
  if((siblings.results||[]).some(r=>r.id!==x.id&&escName(r.name)===key))return fail("RECORD_ALREADY_EXISTS",409);
  const statement="UPDATE "+table+" SET item_name=?,department=?,unit=? WHERE item_id=? AND item_name=? AND department=? AND unit=? AND active=1"+(blue?"":" AND zone=?");
  const values=[x.name.trim(),x.category.trim(),x.unit.trim(),x.id,current.name,current.category,current.unit,...(blue?[]:[zone])];
  const q=[db.prepare(statement).bind(...values),
   db.prepare("INSERT INTO ops_operations_audit(id,event_id,record_type,record_id,action,payload,actor_id) SELECT ?,?,?,?,?,?,? WHERE changes()=1").bind(crypto.randomUUID(),"","packing-master",x.id,"updated",JSON.stringify({type:x.recordType,before:current,after:{name:x.name.trim(),category:x.category.trim(),unit:x.unit.trim()}}),session.id),
   db.prepare("UPDATE ops_admin_extra_records SET record_name=?,name_key=?,category=?,unit=?,revision=revision+1,updated_by=?,updated_at=unixepoch() WHERE id=? AND record_type=? AND changes()=1").bind(x.name.trim(),key,x.category.trim(),x.unit.trim(),session.id,x.id,x.recordType)];
  try{const result=await db.batch(q);if(!result[0]?.meta?.changes)return fail("REVISION_CONFLICT",409);}catch(e){if(/UNIQUE constraint/i.test(e.message||""))return fail("DUPLICATE_OR_ID_CONFLICT",409);throw e;}
  return respond({ok:true,id:x.id});
 }
 const match=path.match(/^\/api\/admin\/extra-records\/([a-z0-9-]{1,64})$/i);
 if(match&&request.method==="PATCH"){
  let x;try{x=await request.json()}catch{return fail("INVALID_JSON")}
  if(x?.action!=="archive"||!Number.isSafeInteger(x.expectedRevision)||x.expectedRevision<1)return fail("INVALID_RECORD_CHANGE");
  const record=await db.prepare("SELECT id,record_type AS type,revision,active,event_id AS eventId FROM ops_admin_extra_records WHERE id=?").bind(match[1]).first();
  if(!record)return fail("NOT_FOUND",404);
  if(!record.active)return fail("ALREADY_ARCHIVED",409);
  if(x.expectedRevision!==record.revision)return fail("REVISION_CONFLICT",409);
  const q=[db.prepare("UPDATE ops_admin_extra_records SET active=0,revision=revision+1,updated_by=?,updated_at=unixepoch() WHERE id=? AND revision=? AND active=1")
   .bind(session.id,record.id,record.revision)];
  if(record.type==="Blue Zone")q.push(db.prepare("UPDATE ops_blue_accessories SET active=0 WHERE item_id=?").bind(record.id));
  if(record.type==="Purple Zone"||record.type==="Green Zone")q.push(db.prepare("UPDATE ops_kitchen_items SET active=0 WHERE item_id=?").bind(record.id));
  q.push(db.prepare("INSERT INTO ops_operations_audit(id,event_id,record_type,record_id,action,payload,actor_id) VALUES(?,?,?,?,?,?,?)")
   .bind(crypto.randomUUID(),record.eventId||"","admin-extra-record",record.id,"archived","{}",session.id));
  const result=await db.batch(q);
  if(!result[0]?.meta?.changes)return fail("REVISION_CONFLICT",409);
  return respond({ok:true,revision:record.revision+1});
 }
 return fail("NOT_FOUND",404);
}
