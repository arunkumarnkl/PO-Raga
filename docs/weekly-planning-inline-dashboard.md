# Weekly Planning: inline Add Event + on-screen dashboard

**Status:** Development branch only. Do not deploy or merge until browser, end-to-end and regression tests pass.

## Compact Add Event

- Manual venue name with datalist suggestions; unknown names may be saved as one-off, event-linked venues with optional location. Avoid duplicate known names/addresses; keep the location in PO delivery details.
- One Planner / Contact on Day selector. The contact name and phone are derived from the existing planner master record, but the phone is not entered in the Add Event form. The shared event record remains the source for PO, staffing and Event Sheet.
- No Event Name or Bride/Groom fields in manual Add Event. Word Event Sheet extraction may populate them, subject to approval on import.
- Breakfast, Lunch, Reception and Dinner guest fields shown by default, each optional. Reception initially follows Dinner count unless Reception is edited separately. Extra sessions remain addable.
- Optional Breakfast + Lunch, Reception and Dinner drinks package inputs (with reception/dinner alcohol switches); optional CCLG booking requirement/status.
- The combined Add / Import workflow and Word merge preview appear inline instead of taking over the screen with a modal.
- All event inputs persist to the canonical planning record, with new event versioning and existing revision/CSRF/role checks.

## Dashboard / print separation

- Screen: KPI strip, planning-week lanes, compact event cards with meal breakdown, planner, staffing, Drinks and CCLG status and event actions.
- Monthly view: group by existing *planning periods*, respecting custom cycles and showing events assigned to each period.
- Event cards may be dragged between existing periods by Operations Managers only. Confirmation states clearly that the **event date is unchanged** and linked dispatch/PO records may require review. A Move action is available to keyboard users.
- Week shift controls use accessible SVG chevron icons instead of text labels.
- The existing detailed planning grid is retained in the DOM as the source for the current print formatting; it is hidden on screen.
- No change to Cloudflare/D1 schema or production deployment.

## Important integration boundaries

- PO-Raga's shared Event Sheet and PO routes can use new venue/meal/package/contact data.
- The separate Menu Studio receives an expanded one-way planning handoff payload but is **not** yet fully integrated. Full Menu Studio synchronisation remains subject to its own implementation and review.
- Existing events are not mass-migrated or overwritten; the linked Planner / Contact convention applies to newly created or subsequently edited records.
- Planner drag and cross-week edit permissions remain server-restricted.

## Required before release

- [ ] Run the complete `npm test` suite from the checked-out feature branch.
- [ ] Browser test Add Event / inline import and all permission tiers, including first-time planner creation and unknown venues.
- [ ] Verify Save, Refresh, linked Drinks PO, linked CCLG and Staffing details against staging D1.
- [ ] Verify existing venue address is not replaced or duplicated, and created one-off venue travels into a PO.
- [ ] Verify meal defaults and reception override across edits, import, save and reload.
- [ ] Test month drag/drop, keyboard Move, custom planning periods, rollback after failed save, and revision conflicts.
- [ ] Compare print/PDF for weekly and monthly views against current production.
- [ ] Rebase/reconcile with the separate compact title/left-ribbon PR #85 and previous integration PR #86.
- [ ] Require explicit production deployment approval after successful verification.
