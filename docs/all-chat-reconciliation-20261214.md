# All-chat reconciliation — 2026-12-14

Status: INTEGRATION ONLY — NOT RELEASE READY. Production is not modified by this branch.

Protected production baseline: 9385d2d6cf5601ed456ece19c660bf0ca7e75ef7 (user-confirmed live acceptance).
Preserve all 19 commits after 428c213b, including visible Drinks package selector, independent menu renderer/summary, and three-box Event Details with Office requirements and free-text notes.

## Source branches to reconcile
- integration/event-client-portal-consolidated-20261214: 23 commits on the other side of 428c213b; conflict-prone paths: public/drinks-package-ui.mjs and public/operations-workspaces.mjs. Includes session defaults, mixer formats, and mixer upgrade draft migration. Acceptance evidence in mixer draft is not proof of Finance posting or PO substitution.
- fix/staging-beverage-session-20261213: 56 commits on the other side of 19534790; overlaps Drinks API, client review, ops core, Drinks UI, Event Sheet, Planning Method, Planning and weekly planning; includes alcohol service/PO, shared soft scope, venue ice/charging, CCLG/Staff Profiles UI.
- integration/event-client-portal-20261213 and fix/drinks-commercial-reconciliation-20261213: compare unique changes; avoid applying duplicates.
- fix/consolidated-ui-20261207 (PR 108), integration/consolidated-event-mapping-20261207 (PR 107), integration/event-planning-release-20261206 (PR 106): verify residual requirements against newer implementation; all changed paths overlap later work. Do not revert newer code.
- PRs 101,102,103,104,109,111,115,116,117: source head ancestry already included in production baseline (not proof of individual functional acceptance).

## Staged foundation
Exact missing pure policy modules drinks-alcohol-service-policy.mjs, ice-charge-policy.mjs and drinks-shared-soft-scope.mjs with corresponding focused tests copied from fix/staging-beverage-session-20261213. No operational wiring or migration yet for these three modules.

First functional change: Planner discount approval in the existing atomic commercial draft path. Server checks authenticated Planner event ownership and eventSheets edit permission; lower-level authorisation defaults to denying unverified Planner changes. Quote UI includes package and separate wine discount controls; percentage and fixed amounts, persisted prior values and explicit reason on change. Existing provisional/confirmed lifecycle and Finance payment authority unchanged. New regression file: all-chat-planner-discount.test.mjs.

Stage 1 browser smoke test reported passed. Full regression totals not yet separately confirmed.

Stage 2 source changes: shared soft/mixer quotation, commercial draft identity, historic split-scope guard, client quote stale-context guard and provisional cancellation handling. Existing shared alcohol maximum-PAX rule retained, separate Dinner wine PAX retained. Added forward migration 20261214_shared_soft_commercial_pax.sql to update canonical PAX view without backfill; existing Finance projection/payment/PAX triggers retained. Added all-chat-shared-commercial.test.mjs for shared pricing, override, legacy scope guard, client quote and isolated SQLite view migration. Validation pending. The new soft/mixer package catalogue and actual PO/OPS selection/routing are not yet enabled; next stage must integrate those with the alcohol service policy and mixer workflows.

Do not deploy candidate before all remaining release gates. No production database migration applied.

## Binding requirements
- Event-wide alcohol responsibility with product overrides; client-provided alcohol not ordered by Ragasaan. Drinks service inclusions remain in applicable packages. Preserve existing warehouse/UNIT routing for garnish and equipment.
- Shared Reception/Dinner scope; single charge, difference-only upgrades, no duplicate charge; PAX sync with authorised override.
- Regular mixers included when required; Canned/Glass Btl priced and product-mapped; retain regular products and no additional posting until acceptance/approval.
- Ice venue availability warnings; manual quantity and routing, cubed/crushed separately, planner decides charge. Client sees aggregate unlimited ice charges including delivery only.
- Client portal secure link only, versioned updates on same link, max-only meal selection, add-ons only, unpriced requests blocked, section and final approvals, planner release after validation; payment display only, planner submits and Finance confirms.
- Keep latest gold UI, auto-hide navigation, data-driven suppliers, one authoritative implementation per workflow. Preserve historical approvals and records; supersede only obsolete presentation/instructions.

## Owner-approved binding decisions — 2026-12-14
1. Authorised Planner can approve discounts directly. Enforce server-side event-scoped authorisation; preserve audit history, revisions and historic receipts; Finance retains payment confirmation.
2. Shared Reception/Dinner charge once at higher PAX, with authorised override. Retain both actual session guest counts and audit the override.
3. Planner decides whether client reconfirmation is required. Record decision and reason on revision; never manufacture client acceptance or mark an unaccepted increased charge as paid. Keep same secure link and preserve prior acceptance evidence.
4. Automatically sync additional requirements to warehouse and draft POs, with stable source identity and no duplicate quantities. Approved supplier POs require explicit amendment/reissue; preserve historical orders.
5. Do not restore superseded layout or duplicate controls. Latest verified Event Sheet layout is authoritative.
Owner approved consolidation, code cleanup, full validation and deployment stages. No further approval needed for these four decisions.

## Release gates
Review every unique diff, resolve shared API/renderer conflicts with current source as authority, update stale assertions while retaining stronger behavioural tests. Keep new helper modules wired once and remove obsolete call paths only after checking references. Check all prior approved module requirements, including full Client Portal settings and supplier details; confirm Finance charge/receipt and PAX projection, approval and refunds; add PO/ice/warehouse routing regression tests. Test syntax, full regression, browser interactions, print output, role access and migration dry-run; validate in isolated staging with real representative event fixtures. Production database backup and explicit migration review before deployment. Never deploy this incomplete candidate. No rollback or data writes performed during this audit.

## Stage 3A checkpoint
Stage 2: user reported 1199/1199 regression pass and browser production acceptance checks (Event Sheet, Kitchen tiles, Mise en Place, Blue-only UNIT Prep). Stage 3A: reconciled po-engine, po-package-policy, public/event-beverages and public/drinks-package-master from staging beverage source after confirming each candidate blob was unchanged from their common ancestor; adapted overlapping drinks-package-api manually to retain new commercial quote/discount/shared scope code. Added focused alcohol procurement routing tests. Soft Drinks + Mixers catalogue identity defaults disabled, policy drafts guarded against client sharing, commercial posting or approval until the remaining UI, portal, Finance and routing adapters are integrated. Do not deploy. Tests not yet executed at this checkpoint. Premium mixer upgrades and PO UI still pending.

## Stage 3B checkpoint
Stage 3A: user confirmed production acceptance checks and Live Split browser smoke test passed; separate 3A regression totals not supplied. Stage 3B: merged master session defaults, soft drink formats, configurable juice cap, automatic regular mixers for alcohol, Admin premium mappings, focused regression coverage and a read-only server quotation with Planner controls. Preserved candidate's soft-mixer service identity, existing Planner discounts, latest Event Sheet mirror visibility and office layout. Premium mixer save/accept/cancel explicitly fail closed; no premium charge, stock substitution, or upgrade draft migration added at this stage. Actual configured product mappings/prices require event/master verification. Still pending: complete alcohol service Planner/portal approval and procurement controls, premium upgrade acceptance/Finance/PO integration, remaining all-chat scope. Run full regression and browser tests before proceeding. Production unchanged.

## Stage 3C checkpoint — persisted mixer quotations
Stage 3B: user confirmed 1219/1219 regression tests passed and Live Split browser smoke/production acceptance checks passed at 0d5e5086. Stage 3C: reconciled the separate premium mixer draft lifecycle, revision-checked Planner quote saving, recorded offline client acceptance and cancellation, immutable history, and guarded provisional Finance projection. Added forward migration 20261214_mixer_upgrade_drafts.sql, exclusion from unmanaged extra linking, and lifecycle SQLite regression coverage. Preserved existing Event Sheet corrections, commercial discounts and shared PAX. Client acceptance alone does not activate the premium format, permit collection, or substitute stock; activation, PO replacement, final approval/receipt lifecycle and alcohol-service controls remain pending. Candidate tests have not been run at this checkpoint. Do not deploy or apply migrations remotely. Production unchanged.

## Stage 3D — Planner service configuration checkpoint
Stage 3C regression: user confirmed 1220/1220 passed. Browser acceptance was reported at the previous checkpoint; current revision browser run remains to be confirmed. Connected the existing event-wide alcohol service editor to the consolidated Drinks UI and server-side event-scoped Planner permission. Draft supports default supply, product overrides, early session exceptions and master/custom recipe allowance. Custom editors are moved, not duplicated. Added editor round-trip regression. Mutually exclusive unfinished premium mixer and alcohol service configurations are guarded in both API and UI. Service configuration remains draft-only; no approval, Finance posting or client publication permitted. Premium mixer activation and PO substitution NOT completed: procurement quantities rely on meal rules, recipe bottle sizes, packaging and supplier routing; product ID replacement alone is insufficient. Preserve approved POs and require correct recalculation before allowing final activation. Next validate current checkpoint, then reconcile these remaining operational and client approval adapters. No migration or deployment performed.
