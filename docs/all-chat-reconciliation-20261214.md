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
Exact missing pure policy modules drinks-alcohol-service-policy.mjs and ice-charge-policy.mjs and their two corresponding focused tests copied from fix/staging-beverage-session-20261213. No operational wiring or migration yet. Tests not executed on this branch.

## Binding requirements
- Event-wide alcohol responsibility with product overrides; client-provided alcohol not ordered by Ragasaan. Drinks service inclusions remain in applicable packages. Preserve existing warehouse/UNIT routing for garnish and equipment.
- Shared Reception/Dinner scope; single charge, difference-only upgrades, no duplicate charge; PAX sync with authorised override.
- Regular mixers included when required; Canned/Glass Btl priced and product-mapped; retain regular products and no additional posting until acceptance/approval.
- Ice venue availability warnings; manual quantity and routing, cubed/crushed separately, planner decides charge. Client sees aggregate unlimited ice charges including delivery only.
- Client portal secure link only, versioned updates on same link, max-only meal selection, add-ons only, unpriced requests blocked, section and final approvals, planner release after validation; payment display only, planner submits and Finance confirms.
- Keep latest gold UI, auto-hide navigation, data-driven suppliers, one authoritative implementation per workflow. Preserve historical approvals and records; supersede only obsolete presentation/instructions.

## Decisions requiring owner confirmation
1. Dec 11 Finance/OPM-only drinks discounts vs Dec 13 planner-authorised portal discounts. Suggested: authorised planner can set pre-release quotation override/discount; Finance/OPM approves financial discount before posting; no change to historic receipts. Confirm authority.
2. Shared Reception/Dinner billable PAX when counts differ: staged source proposes max PAX + review flag, not sum. Confirm default and override.
3. Planner amendment without client reconfirmation vs versioned approval and premium upgrades: suggested internal/no-charge edits preserve client acceptance; increased charges or material package/dish changes require affected section reconfirmation on same link. Confirm.
4. Additional requirements: suggested automatic warehouse/draft PO adjustment with deduplication; approved supplier order requires explicit amendment/reissue; confirm.
5. Older rules that are unambiguously superseded must not be restored (package item list/actions in Event Details, duplicate menu views, separate full-width Office requirements, old theme/density controls). 

## Release gates
Review every unique diff, resolve shared API/renderer conflicts with current source as authority, update stale assertions while retaining stronger behavioural tests. Keep new helper modules wired once and remove obsolete call paths only after checking references. Check all prior approved module requirements, including full Client Portal settings and supplier details; confirm Finance charge/receipt and PAX projection, approval and refunds; add PO/ice/warehouse routing regression tests. Test syntax, full regression, browser interactions, print output, role access and migration dry-run; validate in isolated staging with real representative event fixtures. Production database backup and explicit migration review before deployment. Never deploy this incomplete candidate. No rollback or data writes performed during this audit.
