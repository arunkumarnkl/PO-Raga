# PO-Raga D1 staging-only migration reconciliation

**This procedure does NOT authorise production deployment or database writes.**

## Findings from the offline reports (24 November 2026)

- There are 31 migration SQL files, with five names recorded in the original backup's D1 migration tracker.
- All 26 pending migrations passed a locally adjusted in-memory SQLite simulation; this is **not** a Cloudflare staging pass.
- Seven columns are already present even though their migration files are not recorded as applied:
  - 0020_menu_master_settings.sql: ms_settings.revision.
  - 0021_menu_legacy_archive.sql: ms_events.legacy_created_by, ms_events.legacy_updated_by, ms_design_submissions.legacy_reviewed_by, ms_audit_log.legacy_actor_user_id, ms_audit_log.legacy_actor_role, ms_audit_log.legacy_created_at.
- Five statements in the private SQL backup exceed Cloudflare D1's 100,000-byte statement limit; the largest reported was 415,412 bytes. This tool does not fix the backup import issue.

## Using the new offline tool

1. Obtain the latest project branch with this patch and place the project in a private folder on your PC.
2. Double-click Run-PO-Raga-Staging-Migration-Overlay.cmd beside package.json.
3. Choose your **original private SQL backup** through the Windows file picker. Never place the backup in GitHub.
4. The script uses Node.js 22+, loads the backup into an **in-memory SQLite database**, verifies integrity and foreign keys, inspects the tracker, and simulates the pending migrations.
5. Only seven allowlisted, schema-verified duplicate ALTER TABLE statements may be omitted from the separate generated SQL overlay. All other migration statements are left unchanged. Incompatible schemas or unexpected migration SQL fail closed.
6. Find the generated directory under Documents/PO-Raga-Backups/STAGING-MIGRATION-OVERLAY-<timestamp>. Share **only** PO-Raga-staging-overlay-safe-report.txt.

The original backup, original migration files, production database and live Worker remain unchanged. The generated SQL overlay remains private on your PC, outside the repository. Do not upload its contents or customer data into a chat, GitHub or email.

## Mandatory future staging gates (NOT performed by this tool)

1. Create a **new, isolated Cloudflare D1 staging database** with a unique database ID and independent staging Wrangler configuration. Never use the live D1 or old Menu Studio D1.
2. Design and privately test a D1-compatible restore process for the five oversized SQL statements. Do **not** use the original raw backup with a Wrangler import expecting those statements to work.
3. Restore the data to staging only. Independently compare staging schema and constraints, migration tracker names, critical table counts, foreign keys and representative records to the original backup.
4. Only when the staging database matches the private baseline, configure a **staging-only** Wrangler migrations_dir to the generated overlay. Preview pending migration names. Stop on any discrepancy.
5. Apply to staging only, then check permissions, Menu Studio integration, planning and PO/CCLG calculations, existing data, and rollback/recovery testing.
6. Require an explicit production go/no-go review before any live deployment or production migration.

## Invariants and limitations

- No manual tampering with d1_migrations.
- No dropping existing columns or tables.
- No generic ignoring of duplicate-column errors.
- No automatic remote Wrangler invocation in this patch.
- In-memory SQLite validation alone is insufficient to approve D1 staging.
- The SQL overlay is tailored to a single backup schema; never reuse it against an arbitrary database.
- Cloudflare documentation: https://developers.cloudflare.com/d1/reference/migrations/ and https://developers.cloudflare.com/d1/platform/limits/
