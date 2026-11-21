/* Safely imports Menu Studio source D1 to the existing PO D1 using Wrangler.
 * No passwords, sessions, PO masters, products, staffing or event assignments are changed.
 * All detailed source rows remain inside the ephemeral Actions runner.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {execFileSync} from "node:child_process";
import crypto from "node:crypto";

if(process.env.MENU_MIGRATION_APPROVED!=="2026-11-21-VERIFIED")throw Error("MIGRATION_NOT_APPROVED");
const dir=fs.mkdtempSync(path.join(os.tmpdir(),"ragasaan-menu-transfer-"));
const cli=path.resolve("node_modules/.bin/wrangler");
const tmp=name=>path.join(dir,name);
const must=(v,msg)=>{if(!v)throw Error(msg)};
const run=(args,opts={})=>execFileSync(cli,args,{encoding:"utf8",maxBuffer:24*1024*1024,timeout:opts.timeout||180000,stdio:["ignore","pipe","pipe"]});
const sqlJson=(config,sql)=>{
 const raw=run(["d1","execute","DB","--remote","--config",config,"--json","--command",sql]);
 const parsed=JSON.parse(raw);
 if(!Array.isArray(parsed)||parsed[0]?.success===false)throw Error("D1_QUERY_FAILED");
 return parsed[0]?.results||[];
};
const config=(name,id)=>{const p=tmp(name+"-wrangler.toml");fs.writeFileSync(p,[
 'name = "menu-migrate-only"',
 'main = "./live/worker.mjs"',
 'compatibility_date = "2026-11-08"',
 '[[d1_databases]]',
 'binding = "DB"',
 'database_name = "'+name+'"',
 'database_id = "'+id+'"',''].join("\n"));return p};
const expected={
 users:"id,email,display_name,role,active,created_at,updated_at",
 events:"id,name,event_date,venue,party_no,planner_user_id,event_json,created_by,updated_by,status,created_at,updated_at",
 app_settings:"key,value_json,updated_at",
 audit_log:"id,event_id,actor_user_id,actor_role,action,target_type,target_id,details_json,created_at",
 client_links:"id,event_id,token_hash,label,expires_at,revoked_at,created_by,created_at",
 design_submissions:"id,event_id,client_link_id,revision,design_json,status,submitted_at,reviewed_at,reviewed_by,review_note",
 staff_invite_links:"id,token_hash,role,label,max_uses,use_count,expires_at,revoked_at,created_by,created_at",
 staff_invite_registrations:"id,invite_id,user_id,email,display_name,status,reviewed_at,reviewed_by,created_at",
 border_designs:"id,owner_key,name,image,prompt,created_at",
 border_generation_requests:"id,owner_key,day,created_at"
};
const rows=Object.keys(expected);
const counts=source=>Object.fromEntries(rows.map(t=>[t,Number(sqlJson(source,'SELECT count(*) AS n FROM "'+t+'"')[0]?.n)]));
function verifySourceBeforeAfter(a,b){for(const t of rows)if(a[t]!==b[t])throw Error("SOURCE_CHANGED_DURING_IMPORT:"+t)}
const outputDir=tmp("sql");
let released=false;
try{
 console.log("Verifying Cloudflare D1 source and destination identities");
 const found=JSON.parse(run(["d1","list","--json"])),dbs=Array.isArray(found)?found:found.databases||found.result||[];
 const source=dbs.find(x=>x.name==="ragasaan-menu-db"),dest=dbs.find(x=>x.name==="ragasaan-po-live-staging");
 must(source&&dest,"SOURCE_OR_DEST_D1_UNAVAILABLE");
 const sourceId=source.uuid||source.id||source.database_id,destId=dest.uuid||dest.id||dest.database_id;
 must(sourceId&&destId&&sourceId!==destId,"INVALID_D1_IDS");
 const sourceCfg=config(source.name,sourceId),destCfg=config(dest.name,destId);
 const before=counts(sourceCfg);
 console.log("SOURCE_COUNTS "+JSON.stringify(before));
 must(before.events>=1&&before.users>=1,"UNEXPECTED_EMPTY_SOURCE");
 // Security: never print or archive the sensitive SQL dumps.
 console.log("Exporting private source/target rollback snapshots to ephemeral runner");
 run(["d1","export","DB","--remote","--config",sourceCfg,"--output",tmp("source-backup.sql")],{timeout:240000});
 run(["d1","export","DB","--remote","--config",destCfg,"--output",tmp("target-backup.sql")],{timeout:240000});
 for(const f of ["source-backup.sql","target-backup.sql"])must(fs.existsSync(tmp(f))&&fs.statSync(tmp(f)).size>500,"BACKUP_MISSING:"+f);
 const existing=sqlJson(destCfg,"SELECT (SELECT count(*) FROM ms_events) ev,(SELECT count(*) FROM ms_client_links) links,(SELECT count(*) FROM ms_settings) settings,(SELECT count(*) FROM ms_dishes) dishes,(SELECT count(*) FROM ms_import_batches) batches");
 must(existing.length===1&&Number(existing[0].batches)===0&&Number(existing[0].links)===0&&Number(existing[0].ev)<=before.events&&Number(existing[0].settings)<=before.app_settings&&Number(existing[0].dishes)<=1246,"DEST_PARTIAL_IMPORT_UNEXPECTED");
 const master=sqlJson(destCfg,"SELECT count(*) AS n FROM po_master_snapshots WHERE dataset IN ('ingredients','recipe','po_rules','po_settings','po_alcohol_matrix','po_supplier_prices','venue','contacts','vendor_data')");
 must(Number(master[0]?.n)===9,"DEST_PO_MASTERS_MISSING");
 must(sqlJson(destCfg,"SELECT count(*) AS n FROM auth_users WHERE role='Admin'")[0]?.n>=1,"DEST_ADMIN_MISSING");
 console.log("Source/target snapshots exported and existing protected PO masters verified");
 const payload={};
 for(const [t,fields] of Object.entries(expected))payload[t]=sqlJson(sourceCfg,"SELECT "+fields+' FROM "'+t+'"');
 fs.writeFileSync(tmp("source-selected.json"),JSON.stringify(payload),{mode:0o600});
 // Avoid downloading Menu Studio from a private repo in CI: the code-reviewed
 // master file was transferred to this branch and validated before deployment.
 const masterFile=path.resolve("web-migration/live/menu-studio/legacy-dishes.json");
 run(["--version"]); // Verify Wrangler CLI remains available before any write.
 execFileSync(process.execPath,[path.resolve("web-migration/live/scripts/migrate-menu-d1.mjs"),tmp("source-selected.json"),masterFile,outputDir],{
  encoding:"utf8",maxBuffer:2000000,stdio:["ignore","pipe","pipe"]
 });
 const manifest=JSON.parse(fs.readFileSync(path.join(outputDir,"manifest.json"),"utf8"));
 for(const [name,n] of Object.entries(before))must(manifest.source_counts[name]===n,"SOURCE_MISMATCH:"+name);
 must(manifest.dish_count===1246,"REGISTRY_COUNT_MISMATCH");
 const afterRead=counts(sourceCfg);verifySourceBeforeAfter(before,afterRead);
 const sourceEventData=new Map(payload.events.map(x=>[x.id,x.event_json]));
 for(const row of sqlJson(destCfg,"SELECT id,event_json FROM ms_events"))
  must(sourceEventData.has(row.id)&&sourceEventData.get(row.id)===row.event_json,"PARTIAL_EVENT_DIVERGED");
 const sourceSettingsData=new Map(payload.app_settings.map(x=>[x.key,x.value_json]));
 for(const row of sqlJson(destCfg,"SELECT key,length(value_json) AS n FROM ms_settings"))
  must(sourceSettingsData.has(row.key)&&Array.from(sourceSettingsData.get(row.key)).length===Number(row.n),"PARTIAL_SETTING_DIVERGED");
 const sourceLegacyIds=new Set(payload.users.map(x=>x.id));
 for(const row of sqlJson(destCfg,"SELECT id FROM ms_legacy_users"))
  must(sourceLegacyIds.has(row.id),"PARTIAL_USER_ID_DIVERGED");
 console.log("Stable snapshots verified. Applying additive archive schema.");
 const schemaExists=sqlJson(destCfg,"SELECT count(*) AS n FROM sqlite_master WHERE type='table' AND name='ms_legacy_users'")[0]?.n;
 must(Number(schemaExists)===0||Number(schemaExists)===1,"UNEXPECTED_ARCHIVE_SCHEMA");
 if(Number(schemaExists)===0)
  run(["d1","execute","DB","--remote","--config",destCfg,"--file",path.resolve("web-migration/live/migrations/0021_menu_legacy_archive.sql")],{timeout:180000});
 const fragmentsExist=sqlJson(destCfg,"SELECT count(*) AS n FROM sqlite_master WHERE type='table' AND name='ms_import_setting_fragments'")[0]?.n;
 if(Number(fragmentsExist)===0)
  run(["d1","execute","DB","--remote","--config",destCfg,"--file",path.resolve("web-migration/live/migrations/0022_menu_setting_fragments.sql")],{timeout:180000});
 const files=fs.readdirSync(outputDir).filter(s=>s.endsWith(".sql")).sort();
 must(files.length===manifest.sql_files&&files.length>=12,"IMPORT_FILES_MISSING");
 console.log("Applying "+files.length+" isolated SQL slices (source data never logged)");
 for(const file of files)run(["d1","execute","DB","--remote","--config",destCfg,"--file",path.join(outputDir,file)],{timeout:180000});
 const targets={
  users:"ms_legacy_users",events:"ms_events",app_settings:"ms_settings",audit_log:"ms_audit_log",
  staff_invite_links:"ms_legacy_staff_invites",staff_invite_registrations:"ms_legacy_staff_registrations",
  border_designs:"ms_border_designs",border_generation_requests:"ms_border_generation_requests"
 };
 must(Number(sqlJson(destCfg,"SELECT count(*) AS n FROM ms_client_links")[0]?.n)===0,"TEST_CLIENT_LINK_IMPORTED");
 must(Number(sqlJson(destCfg,"SELECT count(*) AS n FROM ms_design_submissions")[0]?.n)===0,"TEST_CLIENT_DESIGN_IMPORTED");
 for(const [sourceTable,table]of Object.entries(targets)){
  const got=sqlJson(destCfg,"SELECT count(*) AS n FROM "+table)[0]?.n;
  must(Number(got)===before[sourceTable],"TARGET_COUNT_MISMATCH:"+table+" expected "+before[sourceTable]+" got "+got);
 }
 for(const value of payload.app_settings){
  const escaped=String(value.key).replaceAll("'","''");
  const result=sqlJson(destCfg,"SELECT length(value_json) AS chars,json_valid(value_json) AS valid FROM ms_settings WHERE key='"+escaped+"'");
  must(result.length===1&&Number(result[0].valid)===1&&Number(result[0].chars)===Array.from(value.value_json).length,
   "MIGRATED_SETTING_INCOMPLETE:"+value.key);
 }
 const dishes=sqlJson(destCfg,"SELECT count(*) AS n FROM ms_dishes")[0]?.n;
 must(Number(dishes)===1246,"TARGET_DISH_COUNT_MISMATCH");
 const fk=sqlJson(destCfg,"PRAGMA foreign_key_check");
 must(fk.length===0,"DEST_FOREIGN_KEY_VIOLATION");
 // All imported events remain UNMAPPED: no staff sees confidential historical
 // events unless an admin explicitly verifies the PO event/identity mapping.
 must(Number(sqlJson(destCfg,"SELECT count(*) AS n FROM ms_events WHERE planning_event_id IS NOT NULL OR owner_po_user_id IS NOT NULL")[0]?.n)===0,"UNEXPECTED_EVENT_LINKS");
 const batchId="menu-source-"+manifest.export_fingerprint.slice(0,24);
 const note="verified legacy import sha256="+manifest.export_fingerprint;
 const sql="INSERT INTO ms_import_batches(id,status,source_schema_version,source_event_count,source_client_link_count,source_design_count,notes,created_by,committed_at) SELECT '"+batchId+"','committed','ragasaan-menu-db-20261121',"+before.events+",0,0",'"+note+"',id,unixepoch() FROM auth_users WHERE role='Admin' ORDER BY created_at LIMIT 1";
 run(["d1","execute","DB","--remote","--config",destCfg,"--command",sql]);
 released=true;
 console.log("MENU_MIGRATION_COMMITTED "+JSON.stringify({
  events:before.events,clientsImported:0,designsImported:0,excludedTestLinks:before.client_links,excludedTestDesigns:before.design_submissions,masterDishes:dishes,
  historicalAccounts:before.users,settings:before.app_settings,audit:before.audit_log,
  staffInvitations:before.staff_invite_links,staffRegistrations:before.staff_invite_registrations,
  borderDesigns:before.border_designs,borderUsage:before.border_generation_requests
 }));
}catch(e){console.error("MIGRATION_FAILED "+String(e.message||e).slice(0,700));if(!released)console.error("Migration is not marked committed. Preserve current Worker; review D1 before any retry.");process.exitCode=1}
finally{try{fs.rmSync(dir,{recursive:true,force:true})}catch{}}
