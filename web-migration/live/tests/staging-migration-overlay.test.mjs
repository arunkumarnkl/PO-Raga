import test from 'node:test';
import assert from 'node:assert/strict';
import {planFromSql} from '../scripts/prepare-staging-migration-overlay.mjs';

const baseCols=[
  ['ms_events','legacy_created_by'],['ms_events','legacy_updated_by'],
  ['ms_design_submissions','legacy_reviewed_by'],
  ['ms_audit_log','legacy_actor_user_id'],['ms_audit_log','legacy_actor_role'],['ms_audit_log','legacy_created_at']
];
function baseline({already=false,malformed=false}={}){
 const statements=['CREATE TABLE d1_migrations(name TEXT PRIMARY KEY);',
  'CREATE TABLE ms_settings(key TEXT PRIMARY KEY'+(already?', revision INTEGER NOT NULL DEFAULT '+(malformed?2:1)+' CHECK(revision >= 1)':'')+');',
  'CREATE TABLE ms_events(id TEXT PRIMARY KEY);',
  'CREATE TABLE ms_design_submissions(id TEXT PRIMARY KEY);',
  'CREATE TABLE ms_audit_log(id TEXT PRIMARY KEY);'];
 if(already){for(const [t,c] of baseCols)statements.push('ALTER TABLE '+t+' ADD COLUMN '+c+' TEXT;');}
 return statements.join('\n');
}
const migrations={
 '0020_menu_master_settings.sql':'CREATE TABLE IF NOT EXISTS ms_dishes(id TEXT PRIMARY KEY);\nALTER TABLE ms_settings ADD COLUMN revision INTEGER NOT NULL DEFAULT 1 CHECK(revision >= 1);\nCREATE INDEX IF NOT EXISTS idx_dishes_id ON ms_dishes(id);',
 '0021_menu_legacy_archive.sql':'CREATE TABLE IF NOT EXISTS ms_legacy_users(id TEXT PRIMARY KEY);\n'+baseCols.map(([t,c])=>'ALTER TABLE '+t+' ADD COLUMN '+c+' TEXT;').join('\n')+'\nCREATE INDEX IF NOT EXISTS idx_legacy_users_id ON ms_legacy_users(id);',
 '0022_menu_setting_fragments.sql':'CREATE TABLE IF NOT EXISTS ms_import_setting_fragments(setting_key TEXT PRIMARY KEY);',
};
test('existing compatible columns are omitted only in staging plan',()=>{
 const plan=planFromSql({backupSql:baseline({already:true}),migrations});
 assert.equal(plan.summary.pendingSimulated,3);
 assert.equal(plan.summary.skippedColumns,7);
 assert.equal(plan.summary.adjustedFiles,2);
 assert.match(plan.output['0020_menu_master_settings.sql'],/CREATE TABLE IF NOT EXISTS ms_dishes/);
 assert.match(plan.output['0020_menu_master_settings.sql'],/CREATE INDEX IF NOT EXISTS idx_dishes_id/);
 assert.doesNotMatch(plan.output['0020_menu_master_settings.sql'],/ALTER TABLE ms_settings/);
 assert.match(plan.output['0021_menu_legacy_archive.sql'],/CREATE INDEX IF NOT EXISTS idx_legacy_users_id/);
 assert.match(plan.output['0022_menu_setting_fragments.sql'],/CREATE TABLE/);
});
test('fresh database executes original ALTERs without adjustment',()=>{
 const plan=planFromSql({backupSql:baseline(),migrations});
 assert.equal(plan.summary.pendingSimulated,3);
 assert.equal(plan.summary.skippedColumns,0);
 assert.equal(plan.output['0020_menu_master_settings.sql'],migrations['0020_menu_master_settings.sql']);
 assert.equal(plan.output['0021_menu_legacy_archive.sql'],migrations['0021_menu_legacy_archive.sql']);
});
test('mismatched revision default stops reconciliation',()=>{
 assert.throws(()=>planFromSql({backupSql:baseline({already:true,malformed:true}),migrations}),/SCHEMA_CONFLICT_revision_DEFAULT/);
});
test('unknown migration tracker entry stops reconciliation',()=>{
 assert.throws(()=>planFromSql({backupSql:baseline()+"\nINSERT INTO d1_migrations(name) VALUES ('unknown.sql');",migrations}),/TRACKER_CONTAINS_UNKNOWN_MIGRATION/);
});
test('changed migration source cannot be silently adjusted',()=>{
 const changed={...migrations,'0020_menu_master_settings.sql':migrations['0020_menu_master_settings.sql'].replace('DEFAULT 1 CHECK','DEFAULT 2 CHECK')};
 assert.throws(()=>planFromSql({backupSql:baseline({already:true}),migrations:changed}),/MIGRATION_SOURCE_MISMATCH/);
});
test('unapproved duplicate column in later migration is never bypassed',()=>{
 const changed={...migrations,'0022_menu_setting_fragments.sql':'ALTER TABLE ms_events ADD COLUMN legacy_created_by TEXT;'};
 assert.throws(()=>planFromSql({backupSql:baseline({already:true}),migrations:changed}),/MIGRATION_FAILED_0022_menu_setting_fragments.sql/);
});
test('tracked migrations are not rerun',()=>{
 const backupSql=baseline({already:true})+"\nINSERT INTO d1_migrations(name) VALUES ('0020_menu_master_settings.sql');";
 const plan=planFromSql({backupSql,migrations});
 assert.equal(plan.summary.baselineTracked,1);
 assert.equal(plan.summary.pendingSimulated,2);
 assert.equal(plan.summary.skippedColumns,6);
});
test('tracked migration cannot conceal missing required columns',()=>{
 const backupSql=baseline()+"\nINSERT INTO d1_migrations(name) VALUES ('0020_menu_master_settings.sql');";
 assert.throws(()=>planFromSql({backupSql,migrations}),/TRACKED_MIGRATION_COLUMN_MISSING_ms_settings_revision/);
});
