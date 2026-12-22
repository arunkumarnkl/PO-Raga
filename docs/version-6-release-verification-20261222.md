# Version 6 continuation – 22 December 2026

Scope reconciled against the supplied Version 6 requirements (21 December). Continue on
`fix/ver6-food-cards-20261221` / PR #126, not a second release branch. No
production deployment, data migration, master import, or production record edits
are included in this change.

## Continuation changes

- Calculation settings: collapse the shared explanation so the actual individual
  editable tables remain in view. Explain the configured minimum floor staff and
  the complete bar-band/step calculation accurately.
- Dispatch: the Blue, Yellow, Purple and Green weekly headings use the same
  event number, venue short code and day/month with eight slots. Explicit zero
  is distinct from unentered quantity. Keep page/weekly total meanings and
  existing PO/source identities. Blue and Yellow category add buttons move the
  existing revisioned editor rather than mount duplicate editors. Existing
  Purple/Green category editors remain authoritative.
- Staff Profiles: load compact table styles from the trusted static stylesheet,
  preserve the mobile card layout, and bound scrolling for frozen headings.
  Dispatch item names and IDs stay visible when horizontally scrolling.
- Permanent Custom Alcohol and Custom Soft Drinks entries in the package menu
  open the event configuration. The assigned Planner creates an event-only
  Custom Alcohol offer from
  an existing mapped tier, chooses the permitted item pool and selection count
  for each category, and enters estimated cost and selling price. Regular mixers
  remain included; only fully mapped existing premium mixer upgrades are
  available. The offer is saved privately on the revisioned package request, not
  in the global master. Client selections can be reviewed in the managed editor;
  no receipt silently replaces the approved commercial record. The final
  selections and pricing are bound to the commercial review fingerprint;
  classification, verified client acceptance and explicit Planner price
  confirmation precede approval. Approved snapshots continue to drive the
  existing linked PO policy. Changes to already approved or commercially
  committed offers need the amendment workflow; no replacement of issued POs
  is authorised by creating a custom offer.
- Custom Soft Drinks follows the same workflow, with an independent definition
  in the same event, choice and recipe-count limits, the selected meal, cost and
  selling price, and None/Regular/Canned/Glass Btl mixer format when the catalogue
  contains an explicit product mapping. Configured soft packages can be used in
  eligible meals in that event. Planner review and client acceptance are required
  before approval; existing administrator-managed reusable packages are retained.
  Both definitions stay private to the event and reserved event identifiers cannot
  be written into the shared package master.

## Regression coverage in this branch

| Requirement area | Representative checks |
|---|---|
| HTTP 503 and linked removal safety | service-unavailable, event-sheet-lifecycle |
| Food cards, allergen/MC and course styling, Event Sheet preview | live-split-browser, menu-allergen-revisions |
| Arrival timings, itinerary and counter options | itinerary-spans, itinerary-menu-sync, live-station-counters, live-split-browser |
| Existing packages and PO sync | arrival-tiers, standard-mixers, named-package-po-integration, drinks-package-picker, staging-package-po-refresh |
| Custom alcohol and soft private scope, mapped mixers, exact limits, ownership, optimistic revision, pricing fingerprint, linked PO | event-custom-alcohol, event-custom-soft, named-package-po-integration, resource-product-browser |
| Weekly packing/inline edits and Office requirements | zone-week-page, warehouse-blue-zone-routing, yellow-zone, all-chat-office-warehouse, live-split-browser |
| Staff and Resource, catalogue, venue, weekly planning/reporting | staff-formula-matrix, staff-profile-rates, staff-directory-duplicates, resource-product-browser, venue-inline-profile, five-week-planning, planning-report |
| CCLG formula and variants, van/driver alignment, Finance | cclg-formula-matrix, thali-service-mapping, van-schedule-model, finance-navigation, finance-operational |

## Release gates

- All GitHub PR checks must pass on the exact new commit, not only its parent.
- Verify the changed Planner -> client -> final price confirmation -> approved
  Event Sheet -> Finance -> linked PO workflow on staging with synthetic events.
  Production HTTP 503 recurrence cannot be certified from local fixtures.
- Do not deploy on the basis of the automated suite alone.
- The Ragasaan Team contacts and agency/staff profiles retain separate record
  identities under the consolidated Staff Profiles navigation. Any actual
  identity merge requires a separate data review. PR #118's venue identity
  repair scripts are separate from this interface release and were not run.

## Dispatch compact-layout continuation
- Shared fixed-width screen columns for Blue, Yellow, Purple and Green event
  and weekly views (item 180 px, unit 76 px, event/session 144 px). Empty weekly
  slots retain the same width; long item names show their full name on hover.
  Combined Mise en Place and legacy transferred-record screens use the same
  geometry. Existing A3 print layouts remain separate.
- Cell-level stock, overlap and missing-quantity warnings use high-contrast
  icons with descriptive accessible labels. Multi-item review notices collapse
  into short expandable summaries; manual adjustment reset actions and all
  blocking preparation/print checks remain intact.
- QA account `qa-v6-planner-20261222`: use isolated staging only, Planner
  **Planning + Purchase Orders** (the existing Standard user policy), not the
  restricted Planning-only profile. Confirm assigned synthetic event and own
  PO scope, then revoke the temporary account after QA. Do not commit login
  credentials or change the shared role policy. Account provisioning and
  authenticated staging acceptance are separate release gates.

## Three-line dispatch event headers
Blue, Yellow, Purple, Green, combined Mise en Place, Finance weekly additions
and transferred manual records share a stacked event number / full venue
name / day-month heading. Screen columns retain the previous fixed widths
and long venue names have full-title hover text. Printed headings can wrap
long venues while retaining the three-field order. Existing pagination and
quantities are unchanged.

## Planner QA follow-up (draft PR #127)

- Current saved Drinks PO table counts are shown separately from a complete
  seating layout and saved CCLG values. A complete seating layout still takes
  precedence; explicit application is required when changing saved quantities.
  Current, stale, cancelled, missing and zero linked warehouse glass demand are
  distinguished without substituting quantities from a stale PO.
- CCLG exposes the full editable delivery address and a planning-arrival delivery
  suggestion for explicit application; supplier-confirmed logistics take priority.
  No invented time or automatic change to an existing PO. Overnight pickup
  retains the existing recorded carriages/finish calculation.
- Duplicate-category warnings cover positive Linen and Furniture deliveries
  between standalone category orders and CCLG; Ice stays separate.
- Compact warning details, stacked event identity, screen-only table sizing
  and numeric editing are shared across the applicable category PO wizards.
- The fixed eight-column dispatch-slot behaviour is retained per this document;
  removing unused placeholders would be a separate behaviour change.
- Regression: 55 focused local tests passed before the final desktop CSS adjustment.
  Full build, cross-module browser and authenticated save acceptance still required;
  previous broad local run reported eight failures with missing dependencies/assets.
  No production, cloud data or supplier dispatch changes.
