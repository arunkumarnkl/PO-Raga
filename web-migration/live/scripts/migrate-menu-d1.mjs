/* Legacy Menu Studio D1 -> PO-Raga namespaced archive.
 * Input is an ephemeral JSON export of selected live D1 columns. No password
 * hashes, salts or sessions may enter the input or SQL output.
 * Generates bounded SQL files and counts for separate, verified remote import.
 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const sourceFile=process.argv[2],dishesFile=process.argv[3],outputDir=process.argv[4];
if(!sourceFile||!dishesFile||!outputDir)throw Error("Usage: migrate-menu-d1.mjs source.json dishes.json sql_output_dir");
const source=JSON.parse(fs.readFileSync(sourceFile,"utf8"));
const dishes=JSON.parse(fs.readFileSync(dishesFile,"utf8"));
if(!Array.isArray(dishes)||dishes.length<1||dishes.length>5000)throw Error("INVALID_MENU_DISH_SOURCE");
const TABLES=[
 "users","events","app_settings","audit_log","client_links","design_submissions",
 "staff_invite_links","staff_invite_registrations","border_designs","border_generation_requests"
];
for(const t of TABLES)if(!Array.isArray(source[t]))throw Error("SOURCE_TABLE_NOT_READ:"+t);
// Fail closed rather than allowing password/session data to appear in SQL.
for(const t of TABLES)for(const row of source[t]){
 if(!row||typeof row!=="object"||Array.isArray(row))throw Error("BAD_SOURCE_RECORD:"+t);
 for(const k of Object.keys(row))if(/password|\bsalt\b|session.*token|raw_token/i.test(k))throw Error("SENSITIVE_SOURCE_FIELD:"+t+":"+k);
}
if(source.events.length<1)throw Error("SOURCE_EVENTS_EMPTY");
for(const item of source.events)if(!item.id||!item.name||!item.event_json||!JSON.stringify(item.event_json))throw Error("BAD_EVENT");
const uniq=(rows,label)=>{const ids=new Set();for(const r of rows){if(typeof r.id!=="string"||!r.id||ids.has(r.id))throw Error("BAD_OR_DUPLICATED_ID:"+label);ids.add(r.id)}};
for(const t of TABLES)if(t!=="app_settings")uniq(source[t],t);
uniq(dishes,"dish registry");
const destId=items=>new Set(items.map(x=>x.id));
const eventIds=destId(source.events),links=destId(source.client_links);
for(const l of source.client_links)if(!eventIds.has(l.event_id))throw Error("CLIENT_LINK_EVENT_MISSING:"+l.id);
for(const s of source.design_submissions)if(!eventIds.has(s.event_id)||(s.client_link_id&&!links.has(s.client_link_id)))throw Error("SUBMISSION_REFERENCES_MISSING:"+s.id);
const sqlVal=v=>v===null||v===undefined?"NULL":typeof v==="number"?Number.isFinite(v)?String(v):"NULL":typeof v==="boolean"?v?"1":"0":"'"+String(v).replaceAll("'","''")+"'";
const json=v=>JSON.stringify(v);
const insert=(table,fields,values)=>"INSERT INTO "+table+" ("+fields.join(",")+") VALUES ("+values.map(sqlVal).join(",")+");";
const out=[];
const rows=[];
function stage(section,table,fields,mapper,records){for(const x of records)rows.push({section,sql:insert(table,fields,mapper(x))})}
stage("01-legacy-users","ms_legacy_users",["id","email","display_name","role","active","created_at","updated_at"],x=>[x.id,x.email,x.display_name,x.role,x.active,x.created_at,x.updated_at],source.users);
stage("02-events","ms_events",["id","planning_event_id","legacy_planner_user_id","owner_po_user_id","name","event_date","venue","party_no","status","event_json","legacy_created_at","legacy_updated_at","legacy_created_by","legacy_updated_by"],x=>[x.id,null,x.planner_user_id,null,x.name,x.event_date,x.venue,x.party_no,x.status,x.event_json,x.created_at,x.updated_at,x.created_by,x.updated_by],source.events);
stage("03-settings","ms_settings",["key","value_json","updated_at","revision"],x=>[x.key,x.value_json,x.updated_at,1],source.app_settings);
stage("04-links","ms_client_links",["id","menu_event_id","token_hash","label","expires_at","revoked_at","legacy_created_by","created_at"],x=>[x.id,x.event_id,x.token_hash,x.label,x.expires_at,x.revoked_at,x.created_by,x.created_at],source.client_links);
stage("05-designs","ms_design_submissions",["id","menu_event_id","client_link_id","revision","design_json","status","submitted_at","reviewed_at","review_note","legacy_reviewed_by"],x=>[x.id,x.event_id,x.client_link_id,x.revision,x.design_json,x.status,x.submitted_at,x.reviewed_at,x.review_note,x.reviewed_by],source.design_submissions);
stage("06-audit","ms_audit_log",["id","menu_event_id","actor_type","action","target_type","target_id","details_json","created_at","legacy_actor_user_id","legacy_actor_role","legacy_created_at"],x=>[x.id,x.event_id&&eventIds.has(x.event_id)?x.event_id:null,x.actor_role==="client"?"client":x.actor_role==="admin"?"admin":"staff",x.action,x.target_type,x.target_id,x.details_json,Number.isFinite(Date.parse(x.created_at))?Math.floor(Date.parse(x.created_at)/1000):0,x.actor_user_id,x.actor_role,x.created_at],source.audit_log);
stage("07-staff-invites","ms_legacy_staff_invites",["id","token_hash","role","label","max_uses","use_count","expires_at","revoked_at","created_by_legacy_id","created_at"],x=>[x.id,x.token_hash,x.role,x.label,x.max_uses,x.use_count,x.expires_at,x.revoked_at,x.created_by,x.created_at],source.staff_invite_links);
stage("08-staff-registrations","ms_legacy_staff_registrations",["id","invite_id","legacy_user_id","email","display_name","status","reviewed_at","reviewed_by_legacy_id","created_at"],x=>[x.id,x.invite_id,x.user_id,x.email,x.display_name,x.status,x.reviewed_at,x.reviewed_by,x.created_at],source.staff_invite_registrations);
stage("09-borders","ms_border_designs",["id","owner_key","name","image","prompt","created_at"],x=>[x.id,x.owner_key,x.name,x.image,x.prompt,x.created_at],source.border_designs);
stage("10-generation-usage","ms_border_generation_requests",["id","owner_key","day","created_at"],x=>[x.id,x.owner_key,x.day,x.created_at],source.border_generation_requests);
for(const d of dishes){
 if(typeof d.name!=="string"||typeof d.category!=="string"||!d.name.trim()||!d.category.trim())throw Error("BAD_DISH");
 const dietaryType=d.dietaryType==="none"?"not_specified":d.dietaryType||"not_specified";
 const normalized={...d,dietaryType,additionalDietaryLabels:d.dietaryExtras||[],otherDietaryDetails:d.dietaryExtraDetail||""};
 rows.push({section:"11-master-dishes",sql:insert("ms_dishes",["id","name","category","subcategory","data_json"],[d.id,d.name,d.category,d.subcategory||"",JSON.stringify(normalized)])});
}
fs.mkdirSync(outputDir,{recursive:true});
let buffer=[],bytes=0,count=0,section="";
function flush(){
 if(!buffer.length)return;
 const p=path.join(outputDir,String(count++).padStart(3,"0")+"-"+section+".sql");
 fs.writeFileSync(p,"-- Prepared isolated legacy import. No delete/update of existing PO records.\n"+buffer.join("\n")+"\n");
 buffer=[];bytes=0;
}
for(const r of rows){
 const b=Buffer.byteLength(r.sql);
 if(b>750000)throw Error("INDIVIDUAL_RECORD_TOO_LARGE:"+r.section);
 if(buffer.length&&(section!==r.section||bytes+b>60000))flush();
 section=r.section;buffer.push(r.sql);bytes+=b;
}
flush();
const fingerprint=crypto.createHash("sha256").update(JSON.stringify({source,dishes})).digest("hex");
const counts=Object.fromEntries(TABLES.map(t=>[t,source[t].length]));
const meta={source_counts:counts,dish_count:dishes.length,export_fingerprint:fingerprint,sql_files:count};
fs.writeFileSync(path.join(outputDir,"manifest.json"),json(meta));
console.log("PREPARED_MENU_IMPORT "+json({counts,dish_count:dishes.length,sql_files:count,fingerprint:fingerprint.slice(0,16)}));
