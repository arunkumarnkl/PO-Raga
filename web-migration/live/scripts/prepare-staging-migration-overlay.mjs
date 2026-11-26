/**
 * PO-Raga staging-only migration overlay preparation.
 * All SQL execution is on an ephemeral IN-MEMORY SQLite database.
 * No Wrangler, network access, D1 writes, or source migration modification.
 * A generated overlay must NOT be applied to any database until its schema
 * and migration tracker have been independently matched to this baseline.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {DatabaseSync} from 'node:sqlite';

const SELF = fileURLToPath(import.meta.url);
const ALLOWED = Object.freeze({
  '0020_menu_master_settings.sql': [
    ['ms_settings','revision','INTEGER NOT NULL DEFAULT 1 CHECK(revision >= 1)'],
  ],
  '0021_menu_legacy_archive.sql': [
    ['ms_events','legacy_created_by','TEXT'],
    ['ms_events','legacy_updated_by','TEXT'],
    ['ms_design_submissions','legacy_reviewed_by','TEXT'],
    ['ms_audit_log','legacy_actor_user_id','TEXT'],
    ['ms_audit_log','legacy_actor_role','TEXT'],
    ['ms_audit_log','legacy_created_at','TEXT'],
  ],
});
const MAX_D1_SQL_BYTES=100000;

function columnInfo(db,table,col) {
  // Table/column names are from hardcoded allowlist, not input or SQL backup.
  const exists=db.prepare('SELECT 1 FROM sqlite_master WHERE type = ? AND name = ?').get('table',table);
  if (!exists) return null;
  return db.prepare('PRAGMA table_info("'+table+'")').all().find(x=>x.name===col)||null;
}
function isCompatible(db,table,col,definition) {
  const info=columnInfo(db,table,col);
  if (!info) return false;
  const type=definition.match(/^([A-Z]+)\b/)[1];
  if (String(info.type).toUpperCase()!==type || info.pk) throw new Error('SCHEMA_CONFLICT_'+table+'_'+col+'_TYPE');
  const notNull=/\bNOT NULL\b/.test(definition);
  if (Boolean(info.notnull)!==notNull) throw new Error('SCHEMA_CONFLICT_'+table+'_'+col+'_NULLABILITY');
  if (col==='revision') {
    if (String(info.dflt_value??'').replace(/[()\s]/g,'')!=='1') throw new Error('SCHEMA_CONFLICT_revision_DEFAULT');
    const schema=db.prepare('SELECT sql FROM sqlite_master WHERE type = ? AND name = ?').get('table',table)?.sql||'';
    if (!/CHECK\s*\(\s*["\x60\[]?revision["\x60\]]?\s*>=\s*1\s*\)/i.test(schema)) throw new Error('SCHEMA_CONFLICT_revision_CHECK');
  } else if (info.dflt_value!==null) {
    throw new Error('SCHEMA_CONFLICT_'+table+'_'+col+'_DEFAULT');
  }
  return true;
}
function replacementPattern(table,col,definition) {
  const quote=x=>x.replace(/[.*+?^$\{\}()|[\]\\]/g,'\\$&');
  return new RegExp('^[ \t]*ALTER\\s+TABLE\\s+'+quote(table)+'\\s+ADD\\s+COLUMN\\s+'+quote(col)+'\\s+'+quote(definition)+';[ \t]*$', 'gmi');
}
export function reconcileMigration(source,name,db) {
  let output=source;
  const skipped=[];
  for(const [table,col,def] of ALLOWED[name]||[]) {
    const pat=replacementPattern(table,col,def);
    const matches=[...output.matchAll(pat)];
    if(matches.length!==1) throw new Error('MIGRATION_SOURCE_MISMATCH_'+name+'_'+table+'_'+col);
    if(columnInfo(db,table,col) && isCompatible(db,table,col,def)) {
      output=output.replace(pat, '-- STAGING-ONLY VERIFIED ALREADY PRESENT: '+table+'.'+col);
      skipped.push(table+'.'+col);
    }
  }
  return {sql:output,skipped};
}
function forbiddenSql(sql) {
  return /(?:^|[;\n])\s*(?:ATTACH|DETACH|VACUUM)\b/i.test(sql)||/\bload_extension\s*\(/i.test(sql);
}
function safeFileName(s){return /^\d{4}_[a-z0-9_-]+\.sql$/i.test(s);}
function tableExists(db,table){return Boolean(db.prepare('SELECT 1 FROM sqlite_master WHERE type=? AND name=?').get('table',table));}
function checkTracker(db){
  if(!tableExists(db,'d1_migrations')) throw new Error('MIGRATION_TRACKER_MISSING');
  const cols=db.prepare('PRAGMA table_info("d1_migrations")').all().map(x=>x.name);
  if(!cols.includes('name'))throw new Error('MIGRATION_TRACKER_INVALID');
  return db.prepare('SELECT name FROM d1_migrations').all().map(x=>String(x.name));
}
function integrity(db){return Object.values(db.prepare('PRAGMA integrity_check').get()||{})[0]==='ok';}
function fkCount(db){return db.prepare('PRAGMA foreign_key_check').all().length;}
export function planFromSql({backupSql,migrations}) {
  if(forbiddenSql(backupSql)) throw new Error('BACKUP_CONTAINS_UNSAFE_SQL');
  const files=Object.keys(migrations).sort();
  if(!files.length||files.some(x=>!safeFileName(x)))throw new Error('MIGRATION_FILE_SET_INVALID');
  const db=new DatabaseSync(':memory:');
  try {
    db.exec(backupSql);
    if(!integrity(db))throw new Error('ORIGINAL_BACKUP_INTEGRITY_FAIL');
    const baselineFk=fkCount(db);
    if(baselineFk!==0)throw new Error('BASELINE_FOREIGN_KEYS_INVALID');
    const tracked=checkTracker(db);
    const unknown=tracked.filter(x=>!files.includes(x));
    if(unknown.length)throw new Error('TRACKER_CONTAINS_UNKNOWN_MIGRATION');
    if(new Set(tracked).size!==tracked.length)throw new Error('TRACKER_CONTAINS_DUPLICATE_NAMES');
    const applied=new Set(tracked);
    // Never accept a migration recorded as applied if its required columns are absent or incompatible.
    for (const [filename, columns] of Object.entries(ALLOWED)) {
      if (!applied.has(filename)) continue;
      for (const [table,col,def] of columns) {
        if (!columnInfo(db,table,col)) throw new Error('TRACKED_MIGRATION_COLUMN_MISSING_'+table+'_'+col);
        isCompatible(db,table,col,def);
      }
    }
    const output={}; const skipped={}; let pending=0;
    for(const name of files) {
      let sql=migrations[name];
      if(forbiddenSql(sql))throw new Error('MIGRATION_CONTAINS_UNSAFE_SQL_'+name);
      if(!applied.has(name)) {
        const transformed=reconcileMigration(sql,name,db);
        sql=transformed.sql;
        if(transformed.skipped.length)skipped[name]=transformed.skipped;
        if(Buffer.byteLength(sql,'utf8')>MAX_D1_SQL_BYTES){
          // Conservative fail closed: if the file is >100 KB, we cannot prove each statement is below the D1 limit.
          throw new Error('MIGRATION_FILE_OVER_D1_LIMIT_'+name);
        }
        try {
          db.exec('BEGIN');
          db.exec(sql);
          db.prepare('INSERT INTO d1_migrations(name) VALUES (?)').run(name);
          db.exec('COMMIT');
          pending++;
        } catch(e){
          try {db.exec('ROLLBACK');} catch {}
          throw new Error('MIGRATION_FAILED_'+name+'_'+String(e?.code||'SQL_ERROR').replace(/[^\w]/g,''));
        }
      }
      output[name]=sql;
    }
    if(!integrity(db))throw new Error('POST_MIGRATION_INTEGRITY_FAIL');
    if(fkCount(db)>baselineFk)throw new Error('POST_MIGRATION_NEW_FK_VIOLATIONS');
    if(checkTracker(db).length!==files.length)throw new Error('FINAL_TRACKER_COUNT_MISMATCH');
    return {output,skipped,summary:{sourceMigrationCount:files.length,baselineTracked:tracked.length,pendingSimulated:pending,
       adjustedFiles:Object.keys(skipped).length,skippedColumns:Object.values(skipped).reduce((n,a)=>n+a.length,0),
       postIntegrity:'PASS',postForeignKeyViolations:0}};
  }finally {db.close();}
}
export function prepareOnDisk({project,backup,out}) {
  if(!project||!backup||!out)throw new Error('REQUIRED_ARGUMENT_MISSING');
  const root=path.resolve(project),backupFile=path.resolve(backup),outDir=path.resolve(out);
  if(!fs.existsSync(path.join(root,'package.json')))throw new Error('PROJECT_PACKAGE_JSON_NOT_FOUND');
  const dirs=[path.join(root,'web-migration','live','migrations'),path.join(root,'live','migrations'),path.join(root,'migrations')];
  const migrationDir=dirs.find(p=>fs.existsSync(p)&&fs.statSync(p).isDirectory());
  if(!migrationDir)throw new Error('MIGRATIONS_FOLDER_NOT_FOUND');
  if(outDir===root||outDir.startsWith(root+path.sep))throw new Error('OVERLAY_MUST_BE_OUTSIDE_REPOSITORY');
  if(fs.existsSync(outDir))throw new Error('OVERLAY_OUTPUT_ALREADY_EXISTS');
  if(!fs.statSync(backupFile).isFile()||!backupFile.toLowerCase().endsWith('.sql'))throw new Error('ORIGINAL_BACKUP_MUST_BE_SQL');
  const names=fs.readdirSync(migrationDir).filter(s=>s.endsWith('.sql')).sort();
  if(names.length!==31||names.some(s=>!safeFileName(s)))throw new Error('EXPECTED_31_MIGRATIONS_NOT_FOUND');
  const migrations=Object.fromEntries(names.map(n=>[n,fs.readFileSync(path.join(migrationDir,n),'utf8')]));
  const beforeHash=crypto.createHash('sha256').update(fs.readFileSync(backupFile)).digest('hex');
  const plan=planFromSql({backupSql:fs.readFileSync(backupFile,'utf8'),migrations});
  const afterHash=crypto.createHash('sha256').update(fs.readFileSync(backupFile)).digest('hex');
  if(beforeHash!==afterHash)throw new Error('ORIGINAL_BACKUP_CHANGED');
  const migrationOut=path.join(outDir,'migrations');
  fs.mkdirSync(migrationOut,{recursive:true});
  for(const [name,sql] of Object.entries(plan.output))fs.writeFileSync(path.join(migrationOut,name),sql,'utf8');
  const lines=[
    'PO-Raga — OFFLINE STAGING MIGRATION OVERLAY PREPARATION',
    'MODE: OFFLINE_ONLY; NO_WRANGLER; NO_NETWORK; NO_DATABASE_WRITES',
    'STATUS: PREPARED_NOT_DEPLOYED',
    'ORIGINAL_BACKUP_UNCHANGED: YES',
    'SOURCE_MIGRATIONS_UNCHANGED: YES',
    'SOURCE_MIGRATION_FILES: '+plan.summary.sourceMigrationCount,
    'ALREADY_TRACKED: '+plan.summary.baselineTracked,
    'PENDING_SIMULATED: '+plan.summary.pendingSimulated,
    'MIGRATIONS_ADJUSTED: '+plan.summary.adjustedFiles,
    'VERIFIED_DUPLICATE_COLUMNS_OMITTED: '+plan.summary.skippedColumns,
    'SQLITE_INTEGRITY: '+plan.summary.postIntegrity,
    'AFTER_REHEARSAL_FK_VIOLATIONS: '+plan.summary.postForeignKeyViolations,
    'STAGING_SCHEMA_MATCH_VERIFIED: NO',
    'STAGING_RESTORE_PERFORMED: NO',
    'CLOUDFLARE_DEPLOYMENT_AUTHORISED: NO',
    'NOTE: Five original backup statements exceed the D1 100KB statement limit; this overlay does not repair backup import.',
    'PRIVATE: Keep original backup and SQL copy local. Share ONLY this summary report.',
  ];
  for (const [name,cols] of Object.entries(plan.skipped)) lines.push('STAGING_ONLY_OMISSIONS: '+name+' : '+cols.join(', '));
  const report=path.join(outDir,'PO-Raga-staging-overlay-safe-report.txt');
  fs.writeFileSync(report,lines.join('\r\n')+'\r\n');
  return {report,summary:plan.summary};
}
function argValue(name){let idx=process.argv.indexOf(name);return idx>=0?process.argv[idx+1]:undefined;}
if(process.argv[1]&&path.resolve(process.argv[1])===SELF){
  try {const result=prepareOnDisk({project:argValue('--project'),backup:argValue('--backup'),out:argValue('--out')});
    console.log('PASS. Share ONLY the safe report:',result.report);
  }catch(e){console.error('STOP:',String(e.message||e).replace(/[^a-zA-Z0-9_ .-]/g,''));process.exitCode=2;}
}
