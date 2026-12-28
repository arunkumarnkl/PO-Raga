# Event Sheet ↔ Menu Studio: finalised menu and allergen integration

Status: **Specification only — implementation and tests pending. Do not deploy.**

## Approved decision
For each meal in the Event Sheet's dedicated A4 menu section show **both** (1) dish-wise allergen and dietary details and (2) a consolidated meal-wise allergen summary. Event Sheet owns session scheduling and the output section; Menu Studio remains source of truth for dishes, approved allergens, dietary classifications, menu finalisation, and all menu print formats.

## Existing source audit (2026-11-25)
- `web-migration/live/worker.mjs` routes `/api/planning/*` to `weekly-planning.mjs`.
- `weekly-planning.mjs` persists weekly planning events in `weekly_planning_state`.
- `web-migration/live/public/index.html` currently links to the separate Menu Studio Worker. This does **not** constitute shared authentication or an integrated menu editor.
- Do not remove the menu link until an authenticated in-app workflow is implemented and verified. Do not delete existing Menu Studio data, routes, or print functions.

## Data contract (proposed; implementation pending)
Identity: `event_id`, `session_id`, `menu_id`, `menu_version`, `approved_at`, `approved_by`, `content_hash`.
Session input from Event Sheet: date, venue, hall, meal type, scheduled start, guest count, serving style, optional station/course.
Menu output from Menu Studio: ordered dishes with immutable dish identifier and display name; course/station; dietary status (V, VG, unspecified); confirmed allergens; separately labelled may-contain allergens; approved special requests; display order.
Allergen output: (a) per-dish allergen and may-contain text, (b) deduplicated consolidated **contains** allergens by session with dish references, and (c) separately deduplicated **may contain** allergens by session with dish references. Never merge 'may contain' into confirmed 'contains'. If a dish lacks reviewed allergen data, show **Unverified** and block its allergen section from being represented as complete.
Do not infer allergen absence from empty data, or infer allergen claims from dish names.

## Workflow and UI
1. Event Sheet session planning creates/updates stable event and session references.
2. Open Menu Studio from the selected session, prefilled with planning context. Planning values should not be re-entered unless explicitly overridden with audit metadata.
3. Menu work proceeds through Draft → Pending Approval → Finalised. Only an explicitly approved immutable version can be published to the Event Sheet.
4. A4 section per meal: header (event/date/meal/session/venue/hall/service/guest count), dish-wise table, distinct consolidated contains / may-contain summary, warnings and approval/version metadata; page breaks and repeat headings on overflow.
5. Do not automatically overwrite a finalised snapshot with edits. Changes produce a new draft/revision; show **Update available / Needs review** until the new version is approved and explicitly synchronised.
6. Remove **duplicate Event Summary and duplicate Allergen Summary pages** from the Menu Studio navigation **only after** equivalent Event Sheet outputs are implemented and confirmed. Preserve allergen master/database, print editor, admin tools, standard menu print formats and saved records.
7. Access: only users allocated to the event can see the event/menu through Event Sheet, except authorised Admin/OPM; Menu Studio's existing client design-only role must not gain allergen editing or planning access. Server-side checks, no trust in client-supplied IDs.
8. On missing/deleted sessions, conflicts, mismatched hall/date or stale menu version, show a warning and do not silently republish. Existing menu snapshot remains recoverable.

## Engineering constraints
- Integration must run under the PO-Raga authenticated workspace with verified authorisation boundaries. Do not expose internal session or allergen information via unauthenticated cross-Worker endpoints.
- Prefer a shared database/API boundary with explicit versioned snapshots; never clone/seed/overwrite production D1 as part of development. Plan migration, backup, compatibility, and rollback first.
- Reuse existing Event Sheet event IDs rather than creating duplicate records. Keep print output deterministic for the same approved menu version.
- Event Sheet A4 menu section and Menu Studio printed menus must remain internally consistent for the same version; legacy historical records remain readable.

## Required verification before merge/deployment
- [ ] Identify actual current Menu Studio source branch/production commit and D1 schema; compare with PO-Raga current branch.
- [ ] Implement authenticated linked-event/menu APIs, safe migrations, and dedicated A4 print section.
- [ ] Test all meal sessions, serving styles, stations, 0/1/multiple menus per session, large dish sets and pagination.
- [ ] Test contains vs may-contain, V/VG, unknown/unreviewed allergens and consolidation with dish references.
- [ ] Test approvals, revisions, synchronisation, rejection and stale/conflicting version handling.
- [ ] Test assigned-planner permissions, client access, admin permissions, cross-event access denial.
- [ ] Verify Menu Studio navigation cleanup does not remove or corrupt the allergen database, saved menus, or print formats.
- [ ] Run automated tests and browser print/PDF comparison in a non-production environment.
- [ ] Create migration backup and rollback rehearsal; compare source/deployment versions.
- [ ] Explicitly approve production deployment in a later step.

This branch is a reviewed specification staging point, **not an implemented feature**.
