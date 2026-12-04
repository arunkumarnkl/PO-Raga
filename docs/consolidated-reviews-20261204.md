# Consolidated reviews — 4 December 2026
Baseline: 7bc9b86bab16e9d0d8b5d9175526f384e29864e4. This is release scope, not evidence of completed implementation.

## Event Sheet
- Merge Overview and Event Details; active tab only; compact inline searchable inputs, multi-column layouts, borderless tables, accessible theme contrast; remove repeated settings shortcuts. Move reuse/duplicate and venue templates above event title.
- Itinerary: link courses and pickup/service times to menu; reception starts bar, no duplicate opening input, add last orders; detect overnight rollover and request confirmation for ambiguity; 12-hour display across UI/prints/emails. Remove general Event Arrival / Start input, preserve historical records.
- Hall setup: bold centred location headers, meal-wise columns, blank instruction boxes. Bar setup displays confirmed drinks/table drinks and accepts setup instructions only.
- Event Details owns meal session and package selection; one alcohol tier, meal applicability, soft drinks included where alcohol applies. Drinks Selection adjacent to Food Menu; relevant selections only, no duplicated package summary, save draft/save; synchronise confirmed selections with bar and draft PO.
- Food Menu: original full Menu Studio editor, active meal/course templates, inline search/add/remove and allergen editing, one input and one live read-only output. Preserve approved two-column allergen output and seven formats. Meal-specific special chef/dietary notes in input and summary. Subtabs: Menu & Allergens, Menu & Label Print Studio, Client Menu & Tasting.
- Kitchen additional items: zone/item/qty/hall/add inline, no meal input. Floor plans: session/hall rows with file actions, no reference inputs or local print; preserve combined document.
- Autosave partial sections, remove section release/approval/reopen/locks; editable subject to existing permissions; overall completion percentage only, white/yellow/green tab status; exclude finance and non-applicable sections. Retain final client/planner approval. Warn for affected staffing, issued PO, printed warehouse/kitchen documents; preserve originals and flag revision/reprint; in-app notifications only. 100% requirement before operational document generation: preparation vs final issue distinction still to be verified before changing release gates.

## Products and suppliers
- Three actual masters: Soft Beverages, Alcohol, CCLG. Preserve IDs/relationships; group variants, supplier-specific Y/N availability, prices, pack quantity and supplier SKU. Dynamic supplier eligibility (Champers/Timesavers/Savemore drinks; Capital H/Celebration/Windsor CCLG as named examples); no irrelevant columns. CCLG includes equipment/linen/furniture/ice subject to classification review.
- Pending matching workspace; no live changes until batch save. Match/new variant/new product/ignore/review, inline and batch edits, draft persistence, validate price changes and conflicts; preserve issued POs; Excel import/export per master.
- Isolated migration rehearsal, count and ID reconciliation; no destructive deletion of ambiguous product records or conversion of missing prices to zero.

## Staffing, formula settings and email
- Separate chefs and kitchen porters from floor agencies; individual event rows; single/double shift rates independently configurable; finance integration; preserve historical hourly records. Optional operational reporting times not used for pay, subject to prior unresolved clarification.
- Unified Admin visual calculation settings for Staffing, Drinks PO, CCLG/Linen/Furniture/Ice and Drinks Packages; editable steps, category/table explanations (inputs, formula, reason, result); live simulation via same engine; compare/version changes; preserve manual overrides and history. Do not invent unconfirmed thresholds.
- Filter admin Cocktail/Mocktail package mappings to their actual categories; retain existing mismatches for review.
- Admin-only individual Reply-To/signature; sender user for supplier/staffing, assigned planner for client; fallback, authorised override, existing CC, event sent history and preview before send. Outgoing only; no inbox.

## Menu Card and client portal
- Rename Recipe Book to Menu Card; read-only food, cocktail, mocktail and drinks package cards; no internal recipe quantities/costs/edit controls. Food Menu Master and cocktail/mocktail recipe data in Admin. Print Studio separate with temporary menu creation. No Basic Studio/archive viewer within Menu Card.
- Complete original Menu Studio code/assets integration in PO-Raga Event Sheet, Print Studio and unified Client Portal; not a simplified substitute. Preserve exact original output, all seven formats, Word/PDF, templates, personalisation; retain original service until parity proven.
- Full URL and numeric code with copy controls, secure random 6 digits, attempt limits, regeneration and expiry; actual client-facing read-only planner preview. One event link for new events.
- Match historical menus to planning events; back up, verify unmatched records have no active dependencies/links, then delete only verified unmatched event records. Do not delete master/template/recipe/allergen records.

## Release gates
- Node 22 npm ci, npm test, npm run build:unified -- production; validate real browser workflows and output parity with original service. Isolated staging D1/R2, verified private backup and migration plan, production dry-run and exact version verification. No automatic production deployment. Keep main and live unchanged until validated; retain rollback.
