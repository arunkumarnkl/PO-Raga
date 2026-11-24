# PO-Raga — manual Windows deployment gate (23 November 2026)

**DO NOT publish this branch to production as a "final" release until the three blockers below are completed and tested.**

1. **Yellow / Blue allocation split:** Yellow Zone's Kitchen item and quantity APIs, weekly read-only PO matrix and historical migration are staged. Validate migration 0025 + 0027 and verify moved service-equipment quantities are absent from the legacy Blue print, while Drinks/Bar allocations are unchanged. Do not finalise Yellow until PO/Kitchen overlapping items have an approved reconciliation.
2. **Staffing approval and override audit:** session-wise override confirmation is not verified. Requirement: any +/-1 headcount versus the suggested staff count must warn; more than +/-5% planned labour hours within any session requires approval and audit.
3. **End-to-end Edge QA:** auth, planner scopes, Finance, Staffing, Kitchen, Products batch save, Event Sheet creation/duplicate warning, Yellow/Purple/Green/Blue category print, Menu Studio original two-column allergen PDF and plain white/black contrast have not all passed.
4. **Migration and database safety:** stage/apply and inspect migrations 0019-0029 against a cloned/staging D1 database, then separately back up production D1. Migration 0029 intentionally resets saved workspace theme selections to plain white/black; it changes no operational records.
5. **Cloudflare access:** production `wrangler.production.toml` is intentionally untracked. Verify the existing Worker name, D1 name/ID and secrets in your local file. GitHub connection alone cannot deploy to your Cloudflare account.

## Branch
Download [feature/unified-ops-dispatch-finance-20261123](https://github.com/arunkumarnkl/PO-Raga/tree/feature/unified-ops-dispatch-finance-20261123) directly (Code > Download ZIP after selecting branch). Do not download main or merge draft PR #81 to deploy it.

## Local (Windows PowerShell)
In a **freshly extracted repo folder**, verify package.json exists and run:

```powershell
node -v
npm.cmd ci
npm.cmd run build
npm.cmd test
npm.cmd run local
```

Local URL: http://127.0.0.1:8787 . Ctrl+C stops the local Worker. Each fresh ZIP folder has a separate local .wrangler DB unless copied deliberately. No remote DB is affected by local mode.

## Production configuration (ONLY after release blockers and local QA pass)
Use the existing Cloudflare account and **the existing production Worker/D1 binding**. Do not guess the D1 ID, use the dummy local UUID, or create a new production Worker with a different name.

```powershell
npx.cmd wrangler whoami
# If not logged in:
npx.cmd wrangler login
if (!(Test-Path .\wrangler.production.toml)) {
  Copy-Item .\wrangler.production.example.toml .\wrangler.production.toml
}
notepad .\wrangler.production.toml
```

Edit name, database_name, database_id so they match the existing Cloudflare Worker and D1 database. Preserve the exact DB binding and existing secrets. The example placeholders are invalid; do not proceed if any remain.

## Read-only remote verification
```powershell
npx.cmd wrangler d1 migrations list DB --remote --config .\wrangler.production.toml
npx.cmd wrangler deployments list --config .\wrangler.production.toml
```

Review every pending migration including 0019-0029, particularly historical Kitchen item migration 0027, instructional settings 0028, and plain-theme default 0029. Do not apply to production until staging is verified. Avoid running production seed commands.

## Backup remote database before any migration
```powershell
$backup = Join-Path $env:USERPROFILE ("PO-Raga-D1-backup-{0}.sql" -f (Get-Date -Format "yyyyMMdd-HHmmss"))
npx.cmd wrangler d1 export DB --remote --config .\wrangler.production.toml --output $backup
Get-Item $backup | Select-Object FullName,Length
```

For `d1 export`, if Wrangler requires the **database name** instead of the `DB` binding, replace `DB` with the exact `database_name` from `wrangler.production.toml`.
Keep SQL backups out of GitHub and any shared folder.

## Production promotion — do not execute prematurely
After a separate staging database migration, browser QA, successful npm tests, remote backup, and approved release:

```powershell
npm.cmd run db:migrate:cloud
npm.cmd run deploy
```

Both commands use `wrangler.production.toml`. `npm.cmd run deploy` replaces the live Worker version at 100% traffic. Do not run `npm.cmd run db:seed:cloud` against an existing live database.

Cloudflare rollback reverts Worker code but **does not reverse D1 migration/data changes**. Retain the D1 SQL backup and the previous Worker deployment ID.

## Local automated preflight — 24 November 2026

- [x] Windows local preflight uploaded by operator: `npm ci`, `npm run build`, then full `npm test` **251 passed / 0 failed / 0 skipped**. Full output reports embedded public UI bundle and no dependency vulnerabilities.
- [x] Former test-path failure and stale Sage-default assertion are corrected; the rerun confirms both passing.
- [ ] This pass is **not** a Cloudflare staging D1 validation or Edge end-to-end test.
- [ ] Stage migrations 0019–0029 against a separate D1 database or verified staging clone, confirm the Yellow/Blue allocation split and compare original Menu Studio printing.
- [ ] Verify staff override approval warnings and check printed dispatch/event headers in Edge.
- [ ] Back up the production D1 and record the previous Worker deployment before any production promotion.



## Cloudflare read-only inventory — 24 November 2026

The user completed the non-deploying Cloudflare checker and supplied the report. **No production D1 write or Worker deployment was run**.

- [x] Wrangler can list deployments for Worker `ragasaan-po-live`.
- [x] Private SQL export completed successfully (approximately 7.16 MB); keep it offline and private.
- [ ] **STOP:** the supplied production Wrangler configuration points to a D1 database named `ragasaan-po-live-staging`, despite targeting Worker `ragasaan-po-live`. Confirm actual Worker D1 binding in the Cloudflare dashboard by exact database ID; do not assume it is a staging-only database because of its name.
- [ ] **STOP:** the reported pending migrations start at `0006_auth_user_deletions.sql` and continue through `0026_admin_extra_record_lifecycle.sql`, with approximately 26 filenames listed. Because existing tables can already exist outside the migration tracker, never apply these blindly.
- [ ] **Local ZIP refresh required:** the report does NOT list the latest GitHub migration files `0027_yellow_zone_relabel.sql`, `0028_warehouse_zone_guidance.sql`, `0029_plain_white_black_default.sql`. Confirm the local extracted `web-migration/live/migrations` folder contains all three before a separate staging rehearsal.
- [ ] Do not use `wrangler.production.toml` for testing migrations. Clone a **private staging D1** database using an explicitly separate config/ID and rehearse the full pending migration list there.
- [ ] Verify staging table content and preserve existing menu records, events, auth users, product masters, PO history, and role assignments.
- [ ] Cloudflare D1 export reports may contain a short-lived signed download URL and private account identifiers; never share such reports unredacted, and never upload database SQL backups.
