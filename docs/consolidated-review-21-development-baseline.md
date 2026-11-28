# Consolidated reviews 01–21: protected development baseline

Main reference: e6229401e85e606f90b86fac94de9385f7431a86
Phase 2 parent: a900027b9d8b53872773b260525292534e7bf65b
Development: development/event-sheet-review-21
Status: development only; no production deployment or remote D1 migration authorised.

## Approved requirements ledger
01 Event Sheet full-width workspace, compact section navigation.
02 Merge event information and meals; hide duplicate event number/title/contact inputs; auto activities; B/L/R/D; grouped independent soft and alcohol packages; compact event controls.
03 Access Time, separate meal/activity timing, mandatory meal start/finish, optional course times, chronological run sheet, Responsible Person blank with team/manual options; one completion.
04 Hall/meal instructions and reusable templates; editable master activities; seating only in Floor Plan; single completion; venue/client/operations visibility as permitted.
05 Separate native Menu Studio workspace; fix saving; keep exact summary and print renderer; Confirm Allergens & Complete all meals; verify full menu on edits; event-specific allergens with separately authorised master changes.
06 Grouped package eligibility plus manual items, default selectable drinks, correct cocktail options; immediate saved draft PO; selected table/bar items only; one section confirmation; latest saved client view with status.
07 Staffing read-only summary, report time = arrival and briefing starts immediately, fixed 30 min; each arrival group; Finance reviews briefing terms; agency email report/finish only.
08 Event-wide plus meal-specific Chef/Dietary notes from Meal/Course Setup; one common welcome note; auto client names; optional logo 20 x 20 mm max, preserve aspect ratio; table menu default, optional other formats; client/planner editing subject to approval.
09 Uploaded original and optional background; hall/session reusable independent plans; fit view; table allocation required where applicable, seat and name optional; dietary text on affected tables; preserve unallocated records on table deletion; combined floor/dietary document; planner/client subject to approval.
10 Editable serving-style structures, optional course start/finish, searchable master dishes, event-specific custom dishes only; duplicate independently; protect manual and issued PO values; planner controls setup, client dishes; use Food Menu completion.
11 UNIT List, combined Yellow/Purple selection, additive default or authorised total override; optional hall/session; event-specific manual items with zone; two-way manual rows; printed dispatch changes require warehouse approval; internal only; auto-save/status.
12 Modern Department Colour default, retain three templates; automatic department filtering; PDF and editable Word; draft watermark/status; first-page full logo and compact repeated header; omit empty sections; approved revisions separate from draft; native Menu Studio prints unchanged.
13 Final client and assigned planner approval, automatic release after both and applicable checks; evidenced external acceptance; full reapproval for any approved Event Sheet content change; secure links and in-app/email; no mandatory department acknowledgement; prior released version retained; no Admin verification.
14 Finance: net unit x quantity, master selling price override; planner submits and Finance approves/posts; external invoice references, reusable payment schedule with adjustments; client approved charges/schedule/statement; no financial hold; authorised internal profitability; routine ledger changes do not invalidate Event Sheet; in-app and configurable email.
15 System default, Light/Dark/System, Admin defaults and user overrides; Inter/system 13px, compact or comfortable; alternating theme-aware rows; borderless focus/validation; independent collapsible navigation; Navy default configurable accent; desktop/responsive; theme all Menu Studio controls, preserve print output.
16 Shared immediate two-way timings; protected manual shifts; independent per-session bar open/close; confirm suggested overnight rollover; block invalid data, warn operational conflicts; chronological course times; in-app revision/manual reissue; move relative dates and flag fixed bookings; cross-user refresh/conflict protection.
17 Compact session summary and one editable shift grid; master opening/closing/break with per-shift overrides; + shift and Add Role; remove duplicate calculation inputs but retain collapsible details; consolidate staff reuse and concurrent coverage; multi-agency per shift; separate preview and authorised send; automatic status; separate planned/actual Finance hours.
18 Monthly detailed table, operational week/day grouping, B/L/R/D separately, inline PAX row; Date/Event No/Venue and heading freeze; direct event/PO/staff links; automatic status; inline add/import preview; restore filters/scroll; A4 landscape PDF/Word/Excel; move/drag with revision warnings.
19 Full-page inline/batch assignment, venue/package filters; event manager, staff agencies, supplier and authorised planner reassignment; default unassigned only; role/shift or unplanned default; block manager overlap, warn travel; preserve routing; preview eligible/skip conflicts; skip issued orders; granular role permissions.
20 My Tasks + dashboard, assigned planner only, Finance extras, management authorised read-only overview; automatic applicable tasks plus custom tasks, configurable deadlines/event adjustments; linked completion and manual external confirmations; role/user overrides with strict event scope; transfer pending tasks/access; in-app/email; management overdue overview. Recommended defaults accepted via proceed.
21 Compact Venue Profiles, optional hall facility overrides; hide Thali/Katori/Trolley columns preserving source data; existing routing with authorised event overrides; automatically register valid new manual venues with duplicate checks and unknown facility flags; archive unused venues; draft recalculation, issued protected; auto-save/audit.

## Phase 00 evidence and gaps
- Phase 2 is 49 commits ahead, 0 behind main at the pinned comparison. Batch assign branch is behind main; zone UAT branch equals main.
- Checked branch deployment workflow triggers; new branch is not a target. Retired live workflow does not deploy.
- Root wrangler.toml is local-only with dummy D1; production runtime config is ignored. Production example references a D1 name ending in staging: do not assume isolation. Confirm actual Worker, D1 and R2 bindings locally before remote work.
- D1 migration inventory includes overlapping numeric prefixes 0019 and 0020 with distinct filenames; preserve exact applied history, do not rename/reorder existing migrations. The 20261128 receipt migration is additive and covers GREEN/PURPLE, not the approved Yellow/Purple UNIT workflow by itself.
- Weekly Planning state already has revisioned payload; ops_event_sheet, finance, routing, document refs and audit exist. Extend them after mapping, not with destructive replacements. Existing section release fingerprints must be reconciled with final revision approvals. Appearance table restricts legacy themes; preserve per-scope data and introduce compatible preference storage.
- Planning embed guard 320000 characters; measured base 317043, after venue projection 317574. Avoid disabling guard or blindly expanding cap. Move new functionality to separately embedded modules as appropriate and verify Worker compressed size.
- Production Cloudflare commit, actual D1 applied history and private backups not verified here. No remote commands executed. Full npm test and browser UAT not run.
- First implementation: Review 21 visible venue and batch-edit column projection only; legacy data and calculation functions retained. Four isolated projection fixtures passed in connector JavaScript; repository regression tests added, full suite pending.

## Release gates
1. Verify deployed production SHA/version and actual bindings using read-only Cloudflare metadata; maintain private backup and test restore separately. No secrets, real customer records, database export or credentials in Git.
2. Run baseline local build/tests and compare branch results; inspect full applied migration history and reconcile in isolated staging; test notification isolation.
3. Shared foundation (permissions, appearance, timings, revision), then planning/venue, Event Sheet/menu, floor/dietary, staffing/PO/UNIT/batch, finance, approvals/tasks/print. Preserve all prior Phase 2 work and existing working calculations.
4. Test all 21 requirements, issued snapshots, manual overrides, concurrency, access and exports, duplicate prevention, offline/failed saves, overnight hours, all seven menu prints and prior production acceptance. Retain prior approved revision until new release; warehouse approval for printed dispatch. No duplicate email/PO issue.
5. No main merge, remote migration or production deployment until final UAT and explicit release approval. Record code/database rollback compatibility; manual local PowerShell/Wrangler path retained.

Every review remains open for implementation/acceptance until supported by tests and UAT; this file is not a completion certificate.

## Baseline reconciliation — 28 November 2026
Main advanced to `26af5e6f5a12b92285362d2a0756e4b875c41755` (Phase 2 plus staffing hotfix). Latest deployment SAFE report records Worker `ed80bff9-1453-4602-88fa-043ca6f04387`, deployed without another SQL migration, awaiting live staffing acceptance. Phase 2 SAFE deployment report records the dispatch receipt migration applied. These records supersede the initial baseline; independent read-only verification and local full regression are still required. Reconcile on development only: preserve main's complete tree plus the isolated venue display projection, baseline document and regression test. Planning embedded source characters 328252 before / 328783 after, within the current main cap 330000. No changes to production, main or remote D1 from this reconciliation.
