# Unified release runbook
Baseline: v2026.11.26; verified source commit 0f95685550e01945081f3416e6589e93faa7a56b.
This change builds both public assets and Menu Studio assets from source. It does not deploy, import masters, or migrate a database. Keep the old scheduled master publishing workflow disabled until reconciled. Disable separate automatic Cloudflare Git deployments.

## Local and CI validation
Fresh checkout with `git clone --config core.autocrlf=false ...`. Develop on a new feature branch from main. Use Node 22 and the pinned lockfile: `npm ci`, `npm test`, `npm run build:unified -- production`. CI is read-only and has no Cloudflare secrets. If Actions minutes are unavailable, run the same checks locally. Require review before merging.

## Isolated staging
Use a fresh separate checkout named exactly PO-Raga-Menu-Staging-Candidate. Run npm ci and npm test **before** compiling the staging origin.
Copy wrangler.staging.example.json to ignored wrangler.staging.json. Run:
```
node scripts/prepare-menu-staging.mjs https://ragasaan-po-menu-staging.arunkumarnkl.workers.dev
npm run build:unified -- staging
npx wrangler deploy --config wrangler.staging.json --dry-run
```
Verify the exact staging Worker, MENU_STAGING_DB and staging R2 bucket. Do not bind production D1 or R2. Check staging credentials separately; never copy real user data or tokens to staging. After approval, deploy explicitly with --keep-vars and no --dry-run. Use controlled test events. Confirm staging proof watermark, print formats, permissions, logo/artwork persistence and client link revocation. Never run production migrations from staging. Discard the staging checkout after testing; do not commit the compiled staging origin.

## Production release
Use a separate clean checkout of the exact reviewed commit, not the staging checkout. Run npm ci, npm test and npm run build:unified -- production. Copy wrangler.production.example.toml to ignored wrangler.production.toml. The production D1 name contains "staging" historically; the UUID is authoritative. Verify Worker, D1 ID, R2 bucket, all feature flags, private R2 access, current Worker version, and the existing Cloudflare secret names (not values). Check migration status read-only. If a new migration is needed, stop for a separately reviewed backup and migration plan; never run seed or legacy migration scripts automatically. Make a fresh private D1 backup and verify it. Include R2 assets and secret recovery in private recovery plan. Do not upload backup SQL or signed export URLs.
Run:
```
npx wrangler deploy --config wrangler.production.toml --keep-vars --dry-run
```
Verify exact bindings and dry-run output. Only after staging acceptance, fresh backup, explicit user approval and verification that the expected production version has not changed: repeat the exact command without --dry-run. Verify live login, Planning/PO/Staffing, Menu Studio and all seven formats, print approval gating, client access and image persistence. Record commit, Worker version, backup and acceptance checks. Roll back to the previous Worker version if necessary; a Worker rollback does not restore D1 or R2.

## Private data
Never commit real secrets, .env files, production configuration copies, generated assets, D1 exports, or event-specific images. The tracked templates contain resource identifiers, not credentials. Preserve the historical master snapshots for separate audit; do not seed them into live D1. No production deployment on main pushes.
