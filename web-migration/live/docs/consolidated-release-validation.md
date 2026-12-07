# Consolidated release — validation and deployment runbook

Status: draft; do not deploy this branch as a finished release. The release includes the changes from PRs 102, 103 and 104. GitHub CI is not a substitute for staging D1 and physical print acceptance.

## 1. Prepare a clean local checkout (Windows PowerShell)

From a parent folder outside the existing working copy:

```powershell
git clone --branch feature/event-print-queue-20261206 https://github.com/arunkumarnkl/PO-Raga.git PO-Raga-Release-QA
cd PO-Raga-Release-QA
git status --short
git rev-parse HEAD
npm ci
npm test
npm run build:unified -- production
```

These commands do not deploy, seed or migrate remote data. Use Node >=22.12.0. If the checkout already exists, do not reset or force push over any local changes. Record the exact tested commit and all three GitHub workflow results. The production build is build-only.

## 2. Cloudflare identity and staging gate

```powershell
npx wrangler whoami
npx wrangler d1 list
```

Confirm the account owns the existing live Worker and the separate staging Worker. In the Cloudflare dashboard, inspect each Worker's actual D1 binding and R2 bucket. Do not infer the production database from its name or the repository template: the production example includes a staging-named database. Preserve the current deployment ID, active configuration, routes, variables, secret names, and database recovery/backup information. Never paste secret values in chat, GitHub, or logs.

Staging uses `wrangler.staging.example.json` as a template for ignored local `wrangler.staging.json`. Its Worker must be ragasaan-po-menu-staging, entry point scripts/menu-staging-worker.mjs, database binding MENU_STAGING_DB, and a verified separate D1 database and R2 bucket. No DB binding, production database, live email credentials, or real supplier recipients. Prepare a separate staging checkout with the exact allowed STAGING_ORIGIN in web-migration/live/public/menu-staging-origin.mjs (the normal production checkout must keep STAGING_ORIGIN empty). Then build with `npm run build:unified -- staging`. Staging build is not a deploy.

Only after verifying the staging binding against the live binding, inspect pending migrations with:
```powershell
npx wrangler d1 migrations list MENU_STAGING_DB --remote --config wrangler.staging.json
```
Review all pending migrations, including 20261206_trusted_device_pin.sql, before applying them to the separate staging database. No production migrations at this step. Use synthetic test records and isolated secret values. AUTH_PIN_SECRET must be independent of AUTH_RATE_SECRET. Do not enable PIN on live until acceptance is signed off.

## 3. Required staging acceptance

- Existing password sign-in and forced password changes, PIN enrolment and leading zero, last account selection, five-attempt lock across concurrent requests and IPs, cookie-bound session, revocation/expiry, privilege elevation, password fallback, no directory enumeration, no secret leakage, CSRF and sensitive-operation checks. Searchable multi-account selection and full trusted-device management still need acceptance.
- Menu Studio 20:65:15 layout, canvas fits each paper format, venue/date typography, gallery text samples, AI artwork, saved revision and approval boundaries.
- Event Sheet and Kitchen use identical final approved food menu and allergen data; amendments cannot replace the released snapshot.
- Both itinerary save directions and full-sheet timing-only saves; concurrent edit rejection; hidden rows, manual notes/finishes, automatic overnight detection; verify persistence by closing, reopening and using a second browser.
- Print Studio external supplier routes only; separate Floor Plan and Full Event Sheet; copy counts; supplier POs, menu format selection, mixed portrait/landscape PDFs and native menu/tray settings. Verify printed dimensions and logos on actual printer/PDF output. Warehouse/staffing remain in relevant pages.
- Verify no actual email, supplier order, customer notification, or warehouse dispatch is issued during QA.

## 4. Production gate

Only after all checks pass, use one reviewed commit containing the full stacked change set. Verify actual production Worker configuration and D1 recovery point. Review and apply only approved pending migrations, keep new PIN capability disabled until approved configuration, deploy via the existing verified production path, smoke-test and verify deployment ID. Do not seed production, force push main, or replace existing binding IDs. If smoke tests fail, restore the previous Worker version; do not assume Worker rollback reverses database migrations. Additive PIN migration must remain compatible with old password-only deployment.

At time of writing: last completed unit run passed 1021/1021; authentication and supplier Word/layout passed; full Chromium still failed at Company Profile save feedback. Correction committed but retest not yet confirmed. Live D1 staging and production access are not available from the GitHub connector.
