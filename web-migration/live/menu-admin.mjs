import {tastingCards} from './tasting-cards.mjs';
// Menu Studio master management under the existing PO-Raga login, CSRF and role policies.
// Stage-only until historical Menu Studio D1 records are verified and imported.
// Never forward credentials to the old Menu Studio Security Worker.
import {can} from "./public/permissions.mjs";
import {canonicalDishKey} from "./food-menu-dedup.mjs";

const KEYS={
 "choices":{dbKey:"choice_catalog_v1",label:"Menu choices & defaults",permission:"menuTemplates"},
 "meal-defaults":{dbKey:"meal_defaults_v1",label:"Meal sessions & service styles",permission:"menuTemplates"},
 "printing-rules":{dbKey:"printing_rules_v1",label:"Print formats & layout rules",permission:"menuTemplates"},
 "theme-profiles":{label:"Design themes & graphics",permission:"menuTemplates"},
 "dietary-logo-rules":{dbKey:"dietary_logos_v1",label:"Dietary badges & logos",permission:"menuMaster"},
 "a4-text-fit":{dbKey:"staff_a4_text_fit_v1",label:"Print text sizing & overflow",permission:"menuTemplates"},
 "client-formats":{dbKey:"client_print_formats",label:"Client design and print formats",permission:"menuClients"},
 "client-defaults":{label:"Client invitation and approvals defaults",permission:"menuClients"},
 "branding":{dbKey:"company_logo",label:"Company logo",permission:"menuTemplates"},
 "feedback-qr":{dbKey:"feedback_qr",label:"Guest feedback QR",permission:"menuTemplates"},
 "feedback-copy":{dbKey:"feedback_copy",label:"Guest feedback wording",permission:"menuTemplates"},
 "workspace-mode":{dbKey:"staff_workspace_mode_v1",label:"Basic / Pro / Wizard defaults",permission:"menuTemplates"},
 "special-requests":{label:"Special request menu options",permission:"menuTemplates"}
};
const response=(value,status=200)=>new Response(JSON.stringify(value),{
 status,headers:{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff"}
});
const fail=(message,status=422)=>response({ok:false,error:message},status);
const safe=(v,max=160)=>typeof v==="string"?v.trim().slice(0,max):"";
const denied=(session,feature,action="view")=>!can(session,feature,action);
async function inputJson(request,max=50000){
 if(!String(request.headers.get("content-type")||"").toLowerCase().startsWith("application/json"))throw Error("JSON_REQUIRED");
 const raw=await request.text();if(raw.length>max)throw Error("MENU_PAYLOAD_TOO_LARGE");
 let obj;try{obj=JSON.parse(raw);}catch{throw Error("INVALID_JSON");}
 if(!obj||typeof obj!=="object"||Array.isArray(obj))throw Error("INVALID_BODY");
 return obj;
}
const uniqueLabels=(x,max=30)=>{
 if(!Array.isArray(x)||x.length>max||x.some(v=>typeof v!=="string"||!v.trim()||v.length>110))throw Error("INVALID_MENU_LABELS");
 return [...new Set(x.map(s=>s.trim()))];
};
export function cleanMenuDish(raw){
 if(!raw||typeof raw!=="object"||Array.isArray(raw))throw Error("INVALID_MENU_DISH");
 const name=safe(raw.name,180),category=safe(raw.category,100),subcategory=safe(raw.subcategory,100),
  desc=safe(raw.desc??raw.description,3000),dietaryType=safe(raw.dietaryType||"not_specified",30).toLowerCase().replace(/\s+/g,"_");
 if(!name||!category||!["vegan","vegetarian","not_specified"].includes(dietaryType))throw Error("INVALID_MENU_DISH");
 const allergens=uniqueLabels(raw.allergens||[]),mayContain=uniqueLabels(raw.mayContain||[]);
 const additionalDietaryLabels=uniqueLabels(raw.additionalDietaryLabels||[],12);
 return {name,category,subcategory,desc,allergens,mayContain,dietaryType,additionalDietaryLabels,
  otherDietaryDetails:safe(raw.otherDietaryDetails,400),price:safe(String(raw.price??""),100)};
}
const dishView=row=>({
 id:row.id,name:row.name,category:row.category,subcategory:row.subcategory,
 ...JSON.parse(row.data_json),masterUid:row.master_uid,revision:row.revision,archived:row.archived===1,
 updatedAt:row.updated_at
});
function validId(id){return typeof id==="string"&&/^[a-zA-Z0-9][a-zA-Z0-9:_-]{0,127}$/.test(id);}
async function duplicateDishIds(db,name,exceptId=null){
 const rows=(await db.prepare("SELECT id,name FROM ms_dishes WHERE archived=0").all()).results||[];
 const key=canonicalDishKey(name);
 return rows.filter(x=>x.id!==exceptId&&canonicalDishKey(x.name)===key).map(x=>x.id);
}
async function dishes(request,db,session,path,csrfOkay){
 const method=request.method;
 if(denied(session,"menuMaster",method==="GET"?"view":method==="POST"?"add":method==="PATCH"?"edit":"delete"))
  return fail("ROLE_FORBIDDEN",403);
 if(method!=="GET"&&!csrfOkay(request,session))return fail("CSRF_CHECK_FAILED",403);
 if(method==="GET"){
  if(path!=="/api/menu/admin/dishes")return fail("METHOD_NOT_ALLOWED",405);
  const url=new URL(request.url),term=safe(url.searchParams.get("q")||"",100),category=safe(url.searchParams.get("category")||"",100);
  const limit=Math.min(100,Math.max(1,Number(url.searchParams.get("limit"))||50)),offset=Math.min(10000,Math.max(0,Number(url.searchParams.get("offset"))||0));
  const rows=await db.prepare("SELECT id,master_uid,name,category,subcategory,data_json,revision,archived,updated_at FROM ms_dishes WHERE archived=0 AND (?='' OR name LIKE ? OR category LIKE ? OR subcategory LIKE ?) AND (?='' OR category=?) ORDER BY category,name,id LIMIT ? OFFSET ?")
   .bind(term,"%"+term+"%","%"+term+"%","%"+term+"%",category,category,limit,offset).all();
  return response({ok:true,dishes:(rows.results||[]).map(dishView),limit,offset});
 }
 if(method==="POST"&&path==="/api/menu/admin/dishes"){
  const body=await inputJson(request),clean=cleanMenuDish(body.dish||body),id=validId(body.id)?body.id:crypto.randomUUID();
  const duplicates=await duplicateDishIds(db,clean.name);
  if(duplicates.length)return response({ok:false,error:"DISH_ALREADY_EXISTS_LINK_INSTEAD",matchingDishIds:duplicates},409);
  try{
   await db.prepare("INSERT INTO ms_dishes(id,name,category,subcategory,data_json,updated_by_po_user_id) VALUES(?,?,?,?,?,?)")
    .bind(id,clean.name,clean.category,clean.subcategory,JSON.stringify(clean),session.id).run();
  }catch(e){if(/unique constraint/i.test(String(e.message)))return fail("DISH_ALREADY_EXISTS",409);throw e;}
  await log(db,session,"menu_dish_created",id);
  return response({ok:true,id,revision:1},201);
 }
 const match=/^\/api\/menu\/admin\/dishes\/([a-zA-Z0-9:_-]{1,128})$/.exec(path);
 if(!match)return fail("NOT_FOUND",404);
 if(method!=="PATCH"&&method!=="DELETE")return fail("METHOD_NOT_ALLOWED",405);
 const body=await inputJson(request),revision=body.expectedRevision;
 if(!Number.isSafeInteger(revision)||revision<1)return fail("REVISION_REQUIRED");
 const id=match[1];
 let result;
 if(method==="PATCH"){
  const clean=cleanMenuDish(body.dish);
  const current=await db.prepare("SELECT name FROM ms_dishes WHERE id=? AND archived=0").bind(id).first();
  if(!current)return fail("DISH_NOT_FOUND",404);
  if(canonicalDishKey(current.name)!==canonicalDishKey(clean.name)){
   const duplicates=await duplicateDishIds(db,clean.name,id);
   if(duplicates.length)return response({ok:false,error:"DISH_ALREADY_EXISTS_LINK_INSTEAD",matchingDishIds:duplicates},409);
  }
  result=await db.prepare("UPDATE ms_dishes SET name=?,category=?,subcategory=?,data_json=?,revision=revision+1,updated_by_po_user_id=?,updated_at=unixepoch() WHERE id=? AND revision=? AND archived=0")
   .bind(clean.name,clean.category,clean.subcategory,JSON.stringify(clean),session.id,id,revision).run();
 }else{
  result=await db.prepare("UPDATE ms_dishes SET archived=1,revision=revision+1,updated_by_po_user_id=?,updated_at=unixepoch() WHERE id=? AND revision=? AND archived=0")
   .bind(session.id,id,revision).run();
 }
 if(!result.meta?.changes)return fail("DISH_REVISION_CONFLICT",409);
 await log(db,session,method==="PATCH"?"menu_dish_updated":"menu_dish_archived",id);
 return response({ok:true,id,revision:revision+1});
}
async function log(db,session,action,id){
 await db.prepare("INSERT INTO ms_audit_log(id,actor_po_user_id,actor_type,action,target_type,target_id) VALUES(?,?,?,?,?,?)")
  .bind(crypto.randomUUID(),session.id,"admin",action,"menu_master",id).run();
}
const imageSettingKeys=new Set(["branding","feedback-qr"]);
const validMenuImage=(image,max=150000)=>typeof image==="string"&&(image===""||(/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(image)&&image.length<=Math.ceil(max/3)*4+40&&Math.floor(image.split(",")[1].length*3/4)-(image.endsWith("==")?2:image.endsWith("=")?1:0)<=max));
export function menuSettingView(key,value){
 if(imageSettingKeys.has(key)&&typeof value==="string")return {image:value};
 if(key==="client-formats"&&Array.isArray(value))return {formats:value};
 return value;
}
function menuSettingStored(key,value){
 if(imageSettingKeys.has(key)){if(!validMenuImage(value.image))throw Error("INVALID_MENU_IMAGE");return value.image;}
 if(key==="client-formats"){if(!Array.isArray(value.formats)||!value.formats.length||new Set(value.formats).size!==value.formats.length||value.formats.some(v=>!["a4","a6-grid","a4-live","half-a4"].includes(v)))throw Error("INVALID_MENU_SETTING");return value.formats;}
 if(key==="feedback-copy"){if(typeof value.title!=="string"||!value.title.trim()||value.title.length>120||typeof value.message!=="string"||!value.message.trim()||value.message.length>700)throw Error("INVALID_MENU_SETTING");return {title:value.title.trim(),message:value.message.trim()};}
 if(key==="dietary-logo-rules"){if(typeof value.enabled!=="boolean"||!["circle","outline"].includes(value.regularStyle)||!["circle","outline"].includes(value.smallStyle)||!Number.isInteger(value.regularMm)||value.regularMm<6||value.regularMm>10||!Number.isInteger(value.smallMm)||value.smallMm<5||value.smallMm>8||!validMenuImage(value.veganImage??"",50000)||!validMenuImage(value.vegetarianImage??"",50000))throw Error("INVALID_MENU_SETTING");return {enabled:value.enabled,regularStyle:value.regularStyle,smallStyle:value.smallStyle,regularMm:value.regularMm,smallMm:value.smallMm,veganImage:value.veganImage??"",vegetarianImage:value.vegetarianImage??""};}
 return value;
}
// Shared working-menu presentation settings only; no access to administrative secrets.
export async function readWorkingMenuPresentation(db){
 const result={};
 try{
  const rows=await db.prepare("SELECT key,value_json FROM ms_settings WHERE key IN ('company_logo','feedback_qr','feedback_copy','dietary_logos_v1')").all();
  for(const row of rows.results||[]){try{
   const raw=JSON.parse(row.value_json);
   if(row.key==="company_logo"||row.key==="feedback_qr"){const image=typeof raw==="string"?raw:raw?.image;if(validMenuImage(image))result[row.key]=image;}
   if(row.key==="feedback_copy")result.feedback_copy=menuSettingStored("feedback-copy",raw);
   if(row.key==="dietary_logos_v1")result.dietary_logos_v1=menuSettingStored("dietary-logo-rules",raw);
  }catch{}}
 }catch{}
 return result;
}
async function settings(request,db,session,csrfOkay,readOnly=false){
 const method=request.method;
 if(!["GET","PATCH"].includes(method))return fail("METHOD_NOT_ALLOWED",405);
 const url=new URL(request.url),key=url.searchParams.get("key");
 if(key&&!Object.hasOwn(KEYS,key))return fail("UNKNOWN_MENU_SETTING");
 if(key){
  const permission=KEYS[key].permission,dbKey=KEYS[key].dbKey||key,action=method==="GET"?"view":"edit";
  if(denied(session,permission,action))return fail("ROLE_FORBIDDEN",403);
  if(method==="GET"){
   const row=await db.prepare("SELECT value_json,revision,updated_at FROM ms_settings WHERE key=?").bind(dbKey).first();
   return response({ok:true,key,label:KEYS[key].label,value:row?menuSettingView(key,JSON.parse(row.value_json)):null,revision:row?.revision||0,updatedAt:row?.updated_at||null});
  }
  if(!csrfOkay(request,session))return fail("CSRF_CHECK_FAILED",403);
  const large=imageSettingKeys.has(key)||key==="dietary-logo-rules";
  const body=await inputJson(request,large?230000:50000),revision=body.expectedRevision;
  if(!Number.isSafeInteger(revision)||revision<0)return fail("REVISION_REQUIRED");
  const value=body.value;
  if(!value||typeof value!=="object"||Array.isArray(value)||JSON.stringify(value).length>(large?220000:18000))return fail("INVALID_MENU_SETTING");
  let stored;try{stored=menuSettingStored(key,value);}catch(e){return fail(e.message);}
  let result;
  if(revision===0){
   result=await db.prepare("INSERT OR IGNORE INTO ms_settings(key,value_json,updated_by_po_user_id,revision) VALUES(?,?,?,1)")
    .bind(dbKey,JSON.stringify(stored),session.id).run();
  }else{
   result=await db.prepare("UPDATE ms_settings SET value_json=?,revision=revision+1,updated_by_po_user_id=?,updated_at=CURRENT_TIMESTAMP WHERE key=? AND revision=?")
    .bind(JSON.stringify(stored),session.id,dbKey,revision).run();
  }
  if(!result.meta?.changes)return fail("REVISION_CONFLICT",409);
  await log(db,session,"menu_setting_updated",key);
  return response({ok:true,key,revision:revision+1});
 }
 if(method!=="GET")return fail("KEY_REQUIRED");
 return response({ok:true,sections:Object.entries(KEYS)
  .filter(([,v])=>!denied(session,v.permission)).map(([key,v])=>({key,...v,canEdit:!readOnly&&!denied(session,v.permission,"edit")}))});
}
// Legacy menu deletion is reversible and never touches a linked, approved or client-reviewed record.
const removedBooking="EXISTS(SELECT 1 FROM ops_operations_audit a WHERE a.record_type='event-removal' AND a.event_id=ms_events.planning_event_id AND a.action='archived' AND json_extract(a.payload,'$.scope')='event' AND NOT EXISTS(SELECT 1 FROM ops_operations_audit r WHERE r.record_type=a.record_type AND r.record_id=a.record_id AND r.action='restored'))";
const legacyMenuGuard="COALESCE(json_extract(event_json,'$.kind'),'') <> 'po-raga-unified-designer-draft-v1'";
const isolatedLegacyMenu="planning_event_id IS NULL AND NOT EXISTS(SELECT 1 FROM ms_client_links l WHERE l.menu_event_id=ms_events.id) AND NOT EXISTS(SELECT 1 FROM ms_design_submissions d WHERE d.menu_event_id=ms_events.id)";
const restorableLegacyMenu="EXISTS(SELECT 1 FROM ms_audit_log a WHERE a.menu_event_id=ms_events.id AND a.action='historical-draft-archived' AND json_extract(a.details_json,'$.revision')=ms_events.revision)";
export async function changeHistoricalDraftArchive(db,id,input,actor){
 if(!input||typeof input.archive!=="boolean"||!Number.isSafeInteger(input.expectedRevision)||input.expectedRevision<1||input.confirm!==true||Object.keys(input).some(k=>!["archive","expectedRevision","confirm"].includes(k)))return {ok:false,error:"INVALID_HISTORICAL_ARCHIVE"};
 const from=input.archive?"draft":"archived",to=input.archive?"archived":"draft";
 const guard=legacyMenuGuard+" AND "+isolatedLegacyMenu+(input.archive?"":" AND "+restorableLegacyMenu);
 const [updated,audit]=await db.batch([
  db.prepare("UPDATE ms_events SET status=?,revision=revision+1,updated_at=unixepoch() WHERE id=? AND revision=? AND status=? AND "+guard).bind(to,id,input.expectedRevision,from),
  db.prepare("INSERT INTO ms_audit_log(id,menu_event_id,actor_po_user_id,actor_type,action,target_type,target_id,details_json) SELECT ?,?,?,'admin',?,'historical-menu',?,? WHERE changes()=1").bind(crypto.randomUUID(),id,actor,input.archive?"historical-draft-archived":"historical-draft-restored",id,JSON.stringify({previousStatus:from,revision:input.expectedRevision+1}))
 ]);
 if(updated.meta?.changes!==1||audit.meta?.changes!==1)return {ok:false,error:"HISTORICAL_MENU_PROTECTED_OR_STALE"};
 return {ok:true,revision:input.expectedRevision+1,status:to};
}
export async function menuAdminRoute(request,env,session,csrfOkay){
 if(!session||session.must_reset)return fail("LOGIN_REQUIRED",401);
 // Production dashboard may be released before historical Menu Studio records
 // are reconciled. Prevent new master edits from creating divergent data.
 if(env.MENU_STUDIO_WRITE_ENABLED==="false"&&request.method!=="GET")
  return fail("MENU_STUDIO_IMPORT_PENDING",423);
 const path=new URL(request.url).pathname;
 try{
  const cardPath=/^\/api\/menu\/admin\/food-cards\/([A-Z0-9]+)\/items(?:\/([a-zA-Z0-9-]+))?$/.exec(path);
  if(cardPath){
   if(denied(session,"menuAdmin","edit"))return fail("ROLE_FORBIDDEN",403);
   if(!csrfOkay(request,session))return fail("CSRF_CHECK_FAILED",403);
   const [,code,entry]=cardPath, method=request.method;
   if(!(entry?["PATCH","DELETE"].includes(method):method==="POST"))return fail("METHOD_NOT_ALLOWED",405);
   const body=await inputJson(request);
   const card=await env.DB.prepare("SELECT code FROM ms_workbook_cards WHERE code=?").bind(code).first();
   if(!card)return fail("CARD_NOT_FOUND",404);
   let result;
   if(method==="DELETE"){
    result=await env.DB.prepare("DELETE FROM ms_workbook_card_items WHERE code=? AND entry_id=? AND revision=?").bind(code,entry,body.revision).run();
   }else{
    const name=safe(body.name,500),section=safe(body.section,180),subsection=safe(body.subsection,180);
    if(!name)return fail("DISH_NAME_REQUIRED");
    const selected=body.recipeId?await env.DB.prepare("SELECT master_uid,name FROM ms_dishes WHERE id=? AND archived=0").bind(body.recipeId).first():null;
    if(!selected?.master_uid)return fail("SELECT_ACTIVE_ALLERGEN_MASTER_DISH",409);
    if(!entry&&name!==selected.name)return fail("USE_MASTER_DISH_NAME",409);
    const uid=selected.master_uid,status=body.confirmed===true?"Admin confirmed":"Review";
    if(entry){
     result=await env.DB.prepare("UPDATE ms_workbook_card_items SET display_name=?,section=?,subsection=?,master_uid=?,match_status=?,revision=revision+1 WHERE code=? AND entry_id=? AND revision=?")
      .bind(name,section,subsection,uid||null,status,code,entry,body.revision).run();
    }else{
     result=await env.DB.prepare("INSERT INTO ms_workbook_card_items(entry_id,code,position,section,subsection,source_name,display_name,master_uid,match_status) SELECT ?,?,coalesce(max(position),0)+1,?,?,?,?,?,? FROM ms_workbook_card_items WHERE code=?")
      .bind(crypto.randomUUID(),code,section,subsection,name,name,uid||null,status,code).run();
    }
   }
   if(!result.meta?.changes)return fail("REVISION_CONFLICT",409);
   return response({ok:true});
  }
  if(path==="/api/menu/food-catalog"&&request.method==="GET"){
   if(denied(session,"recipeBook")&&denied(session,"menuMaster"))return fail("ROLE_FORBIDDEN",403);
   const u=new URL(request.url),q=safe(u.searchParams.get("q")||"",100);
   const limit=Math.max(1,Math.min(150,Number(u.searchParams.get("limit"))||100));
   const offset=Math.max(0,Math.min(10000,Number(u.searchParams.get("offset"))||0));
   const rows=await env.DB.prepare("SELECT id,master_uid,name,category,subcategory,data_json,revision,updated_at FROM ms_dishes WHERE archived=0 AND (?='' OR name LIKE ? OR category LIKE ?) ORDER BY category,name,id LIMIT ? OFFSET ?")
    .bind(q,"%"+q+"%","%"+q+"%",limit,offset).all();
   const total=await env.DB.prepare("SELECT COUNT(*) AS total FROM ms_dishes WHERE archived=0 AND (?='' OR name LIKE ? OR category LIKE ?)").bind(q,"%"+q+"%","%"+q+"%").first();
   return response({ok:true,items:(rows.results||[]).map(dishView),total:total?.total||0,offset,limit,dishAccess:{canAdd:env.MENU_STUDIO_WRITE_ENABLED!=="false"&&!denied(session,"menuMaster","add"),canEdit:env.MENU_STUDIO_WRITE_ENABLED!=="false"&&!denied(session,"menuMaster","edit"),canDelete:env.MENU_STUDIO_WRITE_ENABLED!=="false"&&!denied(session,"menuMaster","delete")}});
  }
  if(path==="/api/menu/food-collections"&&request.method==="GET"){
   if(denied(session,"recipeBook")&&denied(session,"menuMaster"))return fail("ROLE_FORBIDDEN",403);
   const rows=await env.DB.prepare("SELECT c.id AS menuId,c.title,c.menu_type AS menuType,c.source_reference AS sourceReference,c.revision, i.dish_id AS dishId,i.course,i.display_order AS displayOrder,i.card_note AS cardNote FROM ms_food_menu_collections c LEFT JOIN ms_food_menu_items i ON i.menu_id=c.id WHERE c.archived=0 ORDER BY c.title,i.display_order,i.dish_id").all();
   const map=new Map();
   for(const row of rows.results||[]){
    if(!map.has(row.menuId))map.set(row.menuId,{id:row.menuId,title:row.title,menuType:row.menuType,sourceReference:row.sourceReference,revision:row.revision,dishes:[]});
    if(row.dishId)map.get(row.menuId).dishes.push({dishId:row.dishId,course:row.course,order:row.displayOrder,note:row.cardNote});
   }
   const workbook=await env.DB.prepare(`SELECT c.code,c.title,c.source,i.entry_id AS entryId,
    i.section,i.subsection,i.position AS displayOrder,i.display_name AS name,i.master_uid AS masterUid,
    i.match_status AS matchStatus,i.revision,d.id AS dishId FROM ms_workbook_cards c
    LEFT JOIN ms_workbook_card_items i ON i.code=c.code
    LEFT JOIN ms_dishes d ON d.master_uid=i.master_uid AND d.archived=0
    ORDER BY c.position,i.position`).all();
   const cards=new Map();
   for(const r of workbook.results||[]){
    if(!cards.has(r.code))cards.set(r.code,{code:r.code,title:r.title,menuType:"Cuisine menu",sourceReference:r.source,dishes:[]});
    if(r.entryId)cards.get(r.code).dishes.push(r);
   }
   return response({ok:true,canEdit:env.MENU_STUDIO_WRITE_ENABLED!=="false"&&!denied(session,"menuAdmin","edit"),menus:[...cards.values(),...map.values(),...(await tastingCards(env.DB)).map(c=>({...c,tastingCard:true}))]});
  }
  if(path==="/api/menu/admin/overview"){
   if(request.method!=="GET")return fail("METHOD_NOT_ALLOWED",405);
   if(denied(session,"menuAdmin"))return fail("ROLE_FORBIDDEN",403);
   const [d,s,e,batch,approvals]=await Promise.all([
    env.DB.prepare("SELECT count(*) count FROM ms_dishes WHERE archived=0").first(),
    env.DB.prepare("SELECT count(*) count FROM ms_settings").first(),
    env.DB.prepare("SELECT count(*) count FROM ms_events").first(),
    env.DB.prepare("SELECT count(*) count FROM ms_import_batches WHERE status='committed'").first(),
    env.DB.prepare("SELECT count(DISTINCT menu_event_id) count FROM ms_design_submissions WHERE status='submitted'").first()
   ]);
   return response({ok:true,counts:{dishes:d?.count||0,settings:s?.count||0,events:e?.count||0,pendingMenus:approvals?.count||0},migrated:!!batch?.count,writesEnabled:env.MENU_STUDIO_WRITE_ENABLED!=="false"});
  }
  if(path==="/api/menu/admin/events"&&request.method==="GET"){
   if(denied(session,"menuAdmin"))return fail("ROLE_FORBIDDEN",403);
   const url=new URL(request.url),q=safe(url.searchParams.get("q")||"",90),archived=url.searchParams.get("archived")==="1";
   const loadList=async legacyMenuGuard=>env.DB.prepare("SELECT id,name,event_date,venue,party_no,status,revision,updated_at,CASE WHEN status='draft' AND "+isolatedLegacyMenu+" THEN 1 ELSE 0 END AS can_archive,CASE WHEN status='archived' AND "+isolatedLegacyMenu+" AND "+restorableLegacyMenu+" THEN 1 ELSE 0 END AS can_restore FROM ms_events WHERE "+legacyMenuGuard+" AND "+(archived?"status='archived'":"status<>'archived'")+" AND (?='' OR name LIKE ? OR venue LIKE ?) ORDER BY event_date DESC,updated_at DESC LIMIT 100")
     .bind(q,"%"+q+"%","%"+q+"%").all();
   // Standalone historical Menu Studio databases may predate planning.
   const history=await env.DB.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='ops_operations_audit'").first();
   const list=await loadList(legacyMenuGuard+(history&&!archived?" AND NOT "+removedBooking:""));
   return response({ok:true,events:list.results||[],legacyData:true,unmapped:true,readOnly:true,archiveAccess:env.MENU_STUDIO_WRITE_ENABLED!=="false"&&!denied(session,"menuAdmin","delete"),restoreAccess:env.MENU_STUDIO_WRITE_ENABLED!=="false"&&!denied(session,"menuAdmin","edit")});
  }
  const eventMatch=/^\/api\/menu\/admin\/events\/([a-zA-Z0-9:_-]{1,128})$/.exec(path);
  if(eventMatch&&request.method==="POST"){
   if(denied(session,"menuAdmin"))return fail("ROLE_FORBIDDEN",403);
   if(!csrfOkay(request,session))return fail("CSRF_CHECK_FAILED",403);
   const input=await inputJson(request,2500);
   if(denied(session,"menuAdmin",input.archive===true?"delete":"edit"))return fail("ROLE_FORBIDDEN",403);
   const result=await changeHistoricalDraftArchive(env.DB,eventMatch[1],input,session.id);
   return response(result,result.ok?200:409);
  }
  if(eventMatch&&request.method==="GET"){
   if(denied(session,"menuAdmin"))return fail("ROLE_FORBIDDEN",403);
   const row=await env.DB.prepare("SELECT id,name,event_date,venue,party_no,status,event_json,revision,planning_event_id FROM ms_events WHERE id=? AND COALESCE(json_extract(event_json,'$.kind'),'') <> 'po-raga-unified-designer-draft-v1'").bind(eventMatch[1]).first();
   if(!row)return fail("MENU_EVENT_NOT_FOUND",404);
   // Historical records remain admin-only until verified Planning event mapping.
   return response({ok:true,event:{id:row.id,name:row.name,eventDate:row.event_date,venue:row.venue,partyNo:row.party_no,status:row.status,revision:row.revision,eventData:JSON.parse(row.event_json)},readOnly:true,mapped:!!row.planning_event_id});
  }
  if(path.startsWith("/api/menu/admin/dishes"))return dishes(request,env.DB,session,path,csrfOkay);
  if(path==="/api/menu/admin/settings")return settings(request,env.DB,session,csrfOkay,env.MENU_STUDIO_WRITE_ENABLED==="false");
  return fail("NOT_FOUND",404);
 }catch(e){
  if(["INVALID_MENU_DISH","INVALID_MENU_LABELS","INVALID_JSON","INVALID_BODY","JSON_REQUIRED","MENU_PAYLOAD_TOO_LARGE"].includes(e.message))return fail(e.message);
  throw e;
 }
}
