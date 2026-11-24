# Ragasaan Operations Studio — Integration & Release Gate (23 Nov 2026)

## Branches and source of truth
- **Integration draft:** `feature/unified-ops-dispatch-finance-20261123` → PR #81, base `feat/merge-menu-studio-foundation-20261121` (PR #79).
- Staging foundation is chained through PR #78, #70 and #69. These are **not interchangeable with main**. Do not push a stale main build to production.
- Older PR #80 was based on main; this branch ports only the new Thali variant/Katori logic on top of the newer foundation. Do not cherry-pick PR #80 wholesale.
- The original Menu Studio print engine and two-column A4 Allergen Summary must not be replaced.

## Implemented (review branch; not automatically live)
- Shared event source IDs from Weekly Planning; Event Sheet draft with menu/course service timings and personalisation; dual signoff records and audit.
- Warehouse Dispatch UI: Blue Zone links back to existing operations; Green 195 / Purple 98 records from original packing sheet and three added Thali variants. Session quantities, weekly totals, A3 porter PAPER checks, missing-preparation review. No automated kitchen quantity formulas.
- Kitchen Team filtered event/menu view, final-event access safeguard.
- Draft-only Venue Mis-en-place (Full Hire) computed using current CCLG rules and routing, editable by Planner.
- Planner Post-contract Extras; Finance accepted extras, cost/sale and append-only ledger, receivables/payables and original contract fields.
- Admin routing rules; Full Hire required Martini/Whisky, Sofitel T5 Trays/Jugs/Ramekins exceptions; existing no-auto-order rules remain.
- Thali type Steel / Compartment / EPNS / Copper; Compartment 2 Katoris by default (editable). No duplicate SKU seeding.

## Intentionally NOT enabled
- Production Cloudflare/remote D1 deployment.
- Automated client portal acceptance; client evidence is manually entered by authorised Admin/Finance and is auditable, not equivalent to verified client login.
- Venue email sending, attachment archives or automatic reminders. No email is sent merely by saving a draft.
- Migration of all Menu Studio Pro design/print code; legacy print templates remain as-is.
- Automated kitchen Green/Purple demand formula calculation.
- Separate compliance document vault, floor-plan drag-drop creator and all third-party supplier reminders.
- Automatic conversion of extras into invoices or staff/PO quantities without reconciliation.

## Deployment gate
1. Resolve failing GitHub Action jobs on PR #81 (web-migration, auth security, supplier Word export). Job summaries show failures; logs could not be retrieved via connector.
2. Re-run `npm ci`, `npm test` and targeted `node --check` for `web-migration/live/ops-core.mjs`, `web-migration/live/public/operations-workspaces.mjs`, `web-migration/live/public/cclg-engine.mjs`, `web-migration/live/worker.mjs`.
3. Preview the generated Worker asset map after `npm run build`, verifying `operations-workspaces.mjs` and `.css` are embedded and accessible.
4. Apply D1 migration 0019 to an isolated STAGING database. Confirm all 293 kitchen items and correct permissions; do not auto-seed or overwrite existing Products SKUs.
5. Validate no cross-event information leaks (assigned Planner only), Kitchen final-only access, Finance ledger roles, ID uniqueness, and concurrent revision conflicts.
6. Browser smoke: open Dispatch, change per-session quantity, verify total, print each A3 zone, check paper boxes blank; verify Blue unchanged; CCLG Thali variety and venue routing; import Event Sheet without re-entering known values; Finance accepted extras and outstanding ledger.
7. Validate Full Hire venue Mis-en-place contents and deliberate no-send state; confirm Menu Studio A4 two-column allergen summary unchanged.
8. Create an independent D1 backup and record the current live Worker deployment ID before production promotion.
9. Only after all gates pass: deploy from the reviewed integration branch to the existing Worker with its exact existing D1 binding and secrets. Do not migrate against the old Menu Studio D1, and do not run the master-seed command against an existing live database.
10. If a regression occurs, roll back the Worker deployment first; D1 migrations are additive and cannot be reversed by reverting Worker code alone. Keep backups.

## Operational notes
- The Green/Purple printout checkbox is a blank mark for Porters to use with a pen; **the app does not collect a digital Porter tick**.
- Finance Post-contract Extras must not overwrite the original contract; revised value counts **accepted** additional sales only.
- Event Sheet and PO updates on an approved revision need a controlled amendment; no silent client approval or new supplier PO.

## Grouped application navigation (23 Nov 2026)
- Main sidebar/dashboard now expose **Purchase Orders**, **Staffing**, **Menu & Recipe Book** instead of separate PO/Menu links.
- Purchase Orders shows contextual tabs: Drinks, CCLG, Linen, Furniture, Ice, Saved POs. Saved POs retains its existing type selector, folders and preview.
- Staffing remains one existing Staff view in Planning, reached by one navigation entry.
- Menu & Recipe Book tabs: Menu Studio, Food Recipes/Menu Cards, Drinks Recipes. Both recipe views retain their existing master-data APIs and permissions.
- Returning to the Drinks tab resumes the current form, rather than resetting it. Use **+ New Drinks PO** to start a new order (confirmation on unsaved edits).
- No existing saved PO records, IDs, formulas, allergen print templates or D1 tables were changed for navigation consolidation.
- Static grouped-navigation regression checks added. Full browser smoke and npm tests still required before production promotion.

## Warehouse-to-Blue Zone routing (24 November 2026)
- Saved warehouse-sourced Drinks PO lines (Unit / Warehouse-ALC), including editable saved Drafts, now enter the existing event-wise Blue Zone weekly allocation. External supplier lines are excluded.
- Warehouse-sourced CCLG (and shared Linen, Furniture, Ice) saved deliveries continue to feed the same Blue Zone, with item/variety/hall/quantity still visible in the CCLG PO review.
- Drinks PO live table retains Warehouse items under **Warehouse → Blue Zone Dispatch**; saved PO preview retains them. No dedicated Warehouse Word/export or PO email; server also rejects these requests.
- Supplier Word/email for non-Warehouse sources is retained. **CCLG** print documents and mail drafts exclude Warehouse sources; Linen, Furniture and Ice retain their existing Word/email routes because this change was requested specifically for Drinks and CCLG.
- Blue Zone preparation and printing still require explicit Operations review; inclusion of a saved draft is not equivalent to approval or dispatch.
- No new D1 migration is needed for this particular routing change; it uses existing linked Planning/PO data. Do not apply unrelated incomplete migrations simply to receive the routing change.
- Manual QA required: warehouse-only Drinks and CCLG; mixed warehouse/supplier; save/revise & linked event; Blue Zone event/weekly quantities; stock shortages, CCLG hall routing; Saved POs; supplier Word/email; Blue print.
- Sage Green was made the default for previously unset Appearance settings. Existing Admin-saved themes remain in effect until explicitly changed in Master Settings → Appearance.

## Event Sheet visible navigation (24 November 2026)
- Fixed Operations Dashboard filter that hid **Event Sheet** when loading or returning to the Dashboard.
- Event Sheet now has a role-gated sidebar entry and a Dashboard card for Admin/assigned Planners.
- Weekly Planning → event details offers **Open Event Sheet**, preserving the selected event ID in a scoped deep link; an unavailable event displays a clear access message.
- When local Planning contains no event records, Event Sheet explains how to create or assign one.
- Added source regression test `web-migration/live/tests/event-sheet-navigation.test.mjs`. JavaScript syntax and source navigation checks pass; npm tests and live Edge browser checks remain required.
- The page depends on D1 tables (including `ops_event_sheet`). The local launcher runs local migrations; an old or uninitialised local database may still show errors. **Do not run remote D1 migrations just to make the navigation visible.**
- No deployment to the live Cloudflare Worker is implied by this change.

## Finance dashboard navigation (24 November 2026)
- Finance workspace remains accessible from the Operations sidebar when a user has Admin/Finance privileges.
- Dashboard now contains a role-gated **Finance** tile, rather than relying on the sidebar alone.
- Deep link `/?workspace=finance` opens the same Finance workspace after login, only if the user is authorized.
- Planner and Kitchen roles do not receive Finance dashboard/ledger/contract access. API Finance access remains restricted to server-side OPM/Finance roles.
- Added `web-migration/live/tests/finance-navigation.test.mjs`. Source/syntax checks pass; actual `npm.cmd test`, D1 migration and Edge smoke tests remain outstanding.
- An empty or uninitialised local D1 may show no events or a missing-table error. Do not promote changes to production D1 solely to correct navigation.

## CCLG session-column live calculation (24 November 2026)
- CCLG Step 3 (Edit quantities) displays separate editable columns for **every event session** in Planning order, including Breakfast, Lunch, Reception, Dinner, Hi Tea and Late Night Snack when present.
- Column layout: **Item | Product / variety | Route | [one column per session] | Required total | Order qty | Reuse**. Dynamic category row spans and horizontal scrolling keep the editor compact, with the item column sticky.
- Blank meal input uses the original formula/Drinks-linked suggestion; an explicit **0** is a valid override. Changes recalculate all required and order totals **immediately without replacing the focused field**.
- **Required total** sums raw per-session requirements; **Order qty** retains same-hall reuse, different-hall allocations, SKU-specific glass crate rounding and existing CCLG formulas. Added item/variety rows use the same meal columns.
- Existing CCLG drafts and saved order records keep the existing `sessions[].qty` data structure. No D1 schema migration or supplier Word/PDF template changes were introduced. Linen, Furniture and Ice retain their existing single-session controls.
- Added `web-migration/live/tests/cclg-meal-columns.test.mjs`. In-session runtime checks passed for four-session edits, saved values, two-hall reuse, 12-per-crate rounding, zero override, additional variety rows and unchanged Linen layout.
- Run `npm.cmd test` and inspect CCLG Step 3 with many sessions and mobile horizontal scrolling before production deployment.

## Yellow Zone release checks (new)

- [ ] Run local D1 migrations including 0025 and 0027 on a **staging** D1 database; verify historical KPR-0079, KPR-0082 and KPR-0090 quantities appear in Yellow without deleting old Purple rows.
- [ ] Verify category separation in Warehouse Dispatch: Purple → Green → Yellow → Blue; Yellow owns Warehouse CCLG/service equipment, tea/coffee/creams, canapé service accessories and glassware. Blue retains drinks and garnishes.
- [ ] Confirm Kitchen role sees only authorised final Event Sheet events and can enter blanks, explicit zero and whole quantity values. Check name/SKU immutability for existing Products.
- [ ] Confirm new Kitchen-added Yellow custom items are visible in the separate Kitchen input page; handover status is visible to Operations.
- [ ] Check saved PO Yellow quantities and Kitchen input remain separately labelled and are **not summed automatically** for overlapping items; verify hall-specific CCLG delivery and stock shortage logic are unchanged.
- [ ] Compare legacy Blue printout and Yellow A3 review by the same event/week; ensure moved categories are not duplicated. Yellow output is review-draft only until the release finalisation workflow has passed.
- [ ] Run `npm test` locally and test all zone tabs and A3 preview in Edge before merging to production. Backup production D1 before applying any migrations there.
