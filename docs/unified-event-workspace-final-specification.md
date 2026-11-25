# FINAL IMPLEMENTATION SPECIFICATION — Unified Event Workspace + Menu Studio
**Project:** PO-Raga / Ragasaan Operations
**Status:** Approval-ready design. **No application implementation, merge or deployment authorised.**
**Decisions approved:** Client may propose edits in permitted sections and planner must review; both parties approve agreed sections and planner controls operational release; optional combined PO for linked days; generated + uploaded files; one secure client link with optional verification and post-event expiry; instant in-app alerts plus important email summaries.
**Additional approved requirements:** **One link and one view for BOTH Event Sheet and Menu Studio**, and **ONE combined Menu & Allergen Approval** rather than separate menu and allergen approvals.

## 0. Source audit and migration constraint
- The current PO-Raga development branch is \`feature/weekly-planning-inline-dashboard\`, currently dependent on draft PR #86; shared planning events live in the \`weekly_planning_state\` D1 payload and are linked to saved POs and staffing.
- The Menu Studio repository \`arunkumarnkl/Menustudio\` is separate, deployed as a \`menustudio\` frontend Worker. Its README identifies \`ragasaan-security-api\` and \`ragasaan-menu-db\` as a separate security backend and D1 database. It has existing menu/allergen records, client design access and print formats.
- Existing PO-Raga code uses a separate Menu Studio URL and a handoff message. **It is not already one authenticated workspace.**
- Audit the live deployed commits, all Menu Studio Worker/security code and D1 schemas, and latest local changes before any migration. Do not overwrite or re-seed live D1 databases.

## 1. Information architecture
**One event identity, one workspace and one client share link.**

### Staff navigation
\`Weekly Planning → Event Sheet dashboard → Select Event → Event Workspace\`.
Staff use PO-Raga's existing authenticated shell and per-event allocation permissions. No second Menu Studio sign-in or new browser window.

### One client link
The planner shares ONE unique event workspace URL. It opens Event Sheet and Menu Studio together (same page layout and origin) with internal navigation for Overview, Event Sheet, Menu Studio, Files/Print and Review & Approval. Do not generate separate Event Sheet and Menu Studio links. The same link remains valid until the event's actual scheduled finish (with configurable revocation/extension). An optional verification step can require a one-time code sent to the intended client's verified email address. Internal staff may instead reach the exact same workspace through their normal signed-in event route; these are different authentication methods for one logical workspace, not different applications.

Suggested paths are implementation choices (not established production URLs):
- \`/events/:event_id/workspace\` — authenticated staff entry.
- \`/e/:opaque_invitation\` — single client invitation entry. After verification, issue a scoped, HttpOnly, SameSite session; do not expose the token to JavaScript after exchange.
- \`/api/events/:event_id/workspace/...\` — same-origin authenticated data, menu, approval and artifact APIs.
Do not embed an externally authenticated Menu Studio iframe or pass a Menu Studio session token between apps.

### Visual layout
On desktop: compact left section ribbon (22–25%), central document/canvas preview (~55–60%), context/edit/status panel (~18–23%). On smaller screens collapse controls into an accordion and retain a full-width preview. One shared company logo, typography, spacing, print controls and accessibility behaviour; black text on white/light background by default.

## 2. First page: planner Event Sheet dashboard
- Show ONLY events the signed-in user is authorised to view.
- Month / week / date selector, planner/venue/type/status filters, search, event number, date.
- Events listed **one per row, sorted event date first, then event number using natural numeric ordering**; day groups are visually highlighted. Linked multi-day events display a group indicator without changing their dates or Event IDs.
- Default compact spreadsheet-style status view; optional document/block view for a selected event. Both navigate to the SAME workspace.
- One row includes: Date, Event No, Venue, Event Type, Planner, Guest Nos by meal, milestone completion, sections needing review, last update, Open.
- Status columns: Venue Visit, Food Tasting, Suppliers, Itinerary/Timelines, Guest Numbers, Menu/Allergens, Extras, Finance/Files, Staffing, POs. Status choices: Not started, In progress, Waiting on client, Pending planner review, Approved, Not required, Needs re-review. Show overdue items and missing required fields.
- Progress percent only reflects the configured required, applicable milestones. Not-required milestones are excluded; no invented completion figures.
- Operational document group per event: Event Sheet agenda, Menu/Allergens, Floor Plan, Staffing, Drinks PO, CCLG/Linen/Furniture/Ice PO, Finance Ledger, Other attachments; only the role-permitted items are visible.
- Use neutral black/white canvas with restrained status colors (green completed, amber review, red blocker, grey not started) with visible text and icons as redundant cues, never color alone.

## 3. Selected event: editable A4 canvas
- Canvas is the live paginated preview of the Event Sheet; section ribbon scrolls to editable sections, without moving users into unrelated forms.
- Section structure: Cover/Overview; Event Identity & Welcome; Venue & Halls; Guest Counts; Event Timeline & Itinerary; Suppliers/Service; Session Menus & Special Requests; Allergens & Dietary; Extras; Floor Plan; Linked Event Days; Documents/POs/Finance; Review/Approvals.
- Prefill source values from Weekly Planning/PO-Raga including event number, date, venue, planner/contact, hall, session guest counts, package choices, CCLG requirements, arrival times. **Single source of truth:** editing an authoritative value updates its owning record through validated APIs, rather than making parallel conflicting copies.
- **Confirmed Full Soft Drink Package:** Unlimited bar soft drinks **plus table juice, still water and sparkling water** for the applicable session. Table-only remains a separate mode; unlimited describes service entitlement, not procurement quantities. Preserve existing Drinks PO guest/table calculations, including the confirmed per-table +2/higher-of rule, and do not apply the limited-choice 2024 Gold/Silver soft brochure limits to Full. See the linked package rules appendix.
- A dedicated **Drinks Packages** workspace page separates **Soft Drinks** service modes from **Alcohol Drinks** tier options (Gold/Diamond/Platinum), with a link to the chosen event/session. Initial development stores planner selections as catalogue-versioned drafts; future Admin-published package rules, client selection and actual Event Sheet/PO application require separate verification and approval.
- **Bar / Drinks selection is dual-mode by design:** **Manual Entry** (planner-entered, session-wise; default for initial implementation), or **Package-Based Selection** (future, enabled only after Admin defines versioned drink-package/catalogue rules). Manual entries print under each session's Bar section once reviewed; unsynchronised free-text entries are not PO orders. Alcohol-package selections are also manually entered by the planner for now, without inventing or bypassing package eligibility rules. The detailed data/print mapping is in [Event Sheet cell routing appendix](./event-sheet-setup-cell-routing-spec.md).
- Inline edit within the selected canvas section with Save / Cancel / Propose change, a compact field layout, live preview and a visible version/change indicator. Distinguish unsubmitted draft changes from approved snapshots.
- A4 paper preview uses company logo, page numbering, date and Event No; controlled page breaks, repeated section headers, consistent output across browser print/PDF. Never truncate text, overlap fields or silently resize up to fill whitespace.
- On final release, generate an immutable read-only operational snapshot for Ops and Kitchen. Planning updates that affect released content must trigger re-review; prior versions remain available.
- **Uploaded Event Sheet setup/info design:** preserve the two-column *Setup (location)* | *Note* sections with room-specific arrangements, a highlighted Information block, inline per-cell **Linked data / Sync** badges and reviewer controls. Use the reviewed attachment mapping in [Event Sheet cell routing and sync appendix](./event-sheet-setup-cell-routing-spec.md). These mapping badges are for on-screen editing; clean print/PDF shows approved operational notes, not implementation instructions.

## 4. Event type and welcome templates
- Event types configurable in Admin: Wedding Reception, Wedding Ceremony, Sangeet, Mehndi, Corporate, Birthday, Anniversary, Private Function, Other.
- Wedding: Bride Name, Groom Name, optional couple logo and "Welcome to the wedding reception of [Bride] & [Groom]".
- Sangeet: family/couple names and "Welcome to the Sangeet celebration of [Names]".
- Corporate: Company, event title, host, and "Welcome to [Company] — [Event Title]".
- Other: custom host/event title and freely editable message.
- Suggested welcome messages are editable drafts, not mandatory statements. No bride/groom fields in the compact Weekly Planning Add Event form; collect them inside Event Workspace/Event Sheet.
- Conditional inputs should not delete hidden values without user confirmation if the event type changes. Approved versions retain prior language.

## 5. Menu Studio within the SAME workspace
- The Event Sheet owns event, session, hall, guest count, timing, service style, courses/stations and special requests. Menu Studio owns dish selection, order, approved dish allergen/dietary data, presentation and print formats. Both share canonical \`event_id\` and \`session_id\`.
- Within Event Workspace, the Menu Studio view is an integrated module with the same session and access rules. A user selects Breakfast, Lunch, Reception, Dinner, Hi Tea, Late Night Snack, or configured sessions; service style (Buffet, Plated, Stations, Bowl Food, etc.), course, timing, station, dietary instructions, special requests.
- Client may propose changes only to the configured menu text/content, choices and design fields; not allergen master records, unrelated events, production routing or role settings.
- Printing retains existing supported menu types: A4 Menu, Live Station, Table Menu Card, Fold Tags, A8/Canapé Labels and other active formats.
- On combined **Menu & Allergen Approval**, Event Sheet receives a **single versioned A4 menu and allergen package**: (1) the meal/course-wise menu, with each dish’s dietary mark, confirmed Contains and separately labelled May contain; (2) a consolidated **meal-wise** Contains and May contain summary with dish references. Do not deduce allergen absence from missing values; unverified data must block combined approval.
- Only after this integrated Event Sheet equivalent is verified, remove duplicate legacy Event Summary/Allergen Summary navigation from Menu Studio. Preserve original allergen database, historical prints, admin master tools and pre-print editor.
- The single event client link grants both Event Sheet and Menu Studio access in the **same view**. Menu edits, dish substitutions, dietary information and allergen declarations use **one combined Menu & Allergen Approval section** and one shared review queue. There is no second allergen approval button or independent menu-approval state.

## 6. Section-wise approvals, final release and audit
Approval is **versioned per section**. Required signatories are configurable; the planned defaults are:

| Section | Planner approval | Client approval | Operations release note |
|---|---|---|---|
| Event identity & welcome | Yes | Yes | Shared |
| Guest numbers | Yes | Yes | Recalculate if edited |
| Timeline / itinerary | Yes | Yes | Recheck staffing / deliveries |
| **Menu & Allergens (combined)** | **Yes — verify menu and all allergens together** | **Yes — approve menu and acknowledge displayed allergen details in one action** | **One approved version for menu, dietary, Contains and May contain; block release until verified** |
| Extras | Yes | Yes when charge/service impacts client | May trigger PO revision |
| Venue visit and internal supplier routing | Yes | Not required by default | Internal |
| Food tasting / client selections | Yes | Yes | Shared |
| Floor plan | Yes | Yes when customer-facing | Hall/service dependency |
| Finance ledger, staffing costs, internal POs | Internal authorised role | Not required | Hidden from client by default |

Per-section states: Draft → Submitted for review → Changes requested (if any) → Approved by required signatories → Locked as approved version. A changed section creates a new candidate revision and leaves the prior approved revision intact. It may show **Needs re-approval**, never silently overwrite an approved artifact.

### Combined Menu & Allergen approval contract (one section, one action)
- Display a combined review preview organised by **meal session → serving style/course → dish**, showing each dish’s description, special requests, dietary label, **Contains** and **May contain**; at the bottom of each meal include a consolidated allergen summary. A menu can have multiple meals, but the event's current combined menu package carries **one version ID and one sign-off state**.
- **Client:** one button, **"Approve Menu & Allergens"**, approves the current combined menu presentation and acknowledges the displayed allergen information. The client may propose menu changes but may **not** edit verified allergen master data, assign allergen safety certification, or bypass an unresolved allergen flag.
- **Planner/authorised allergen reviewer:** verifies dish-to-database mapping, missing/ambiguous allergen data, dietary markings, substitutions and special requests, then uses **"Approve Menu & Allergens"** for that same version. Where mandatory verification is outstanding, show **Needs Allergen Review**, disable final combined approval and identify the affected dish/session.
- The section reaches **Approved** only after both required decisions are recorded against the **exact same composite snapshot hash/version**. Client acknowledgement is not a substitute for allergen verification or a guarantee of allergen-free preparation.
- Any change to a dish, menu sequence, serving style, course, dietary flag, Contains, May contain or relevant special request creates a **new composite version** and marks the combined section **Needs re-approval**, even when only one subfield changed. Preserve historical signed versions and distinguish the current candidate from the last approved print.
- If different authorised roles enter the approvals in either order, show the remaining approver clearly. Do not split into independent Menu and Allergen approval buttons, statuses, notifications or client links.
- Generate menu prints, the dish-wise A4 summary and the consolidated meal-wise allergen summary from **the same approved composite version**, with matching version/date markers. Operations/Kitchen see the approved snapshot only, not unapproved changes.

Overall states: In Progress → Planner Completed (generates/activates unique client link) → Client Review → Section approvals complete → Planner Finalised / Released. Client can propose changes; planner accepts/rejects with change comparison. **Only authorised planners/OPM can release to Ops/Kitchen.** All required applicable sections must have current approvals; all critical allergen data must be verified; unresolved conflicts and missing mandatory data block release.

Every change/approval record includes actor identity (or verified client identity), role, event, section, version, before/after diff, UTC timestamp, decision and optional reason. Use idempotency/revision controls against simultaneous edits.

## 7. Client collaboration and one-link security
- One opaque, unpredictable, high-entropy invitation token per event (or linked-event group if explicitly shared), token hash only in D1, scoped to permitted sections/actions, with enable/disable, expiry, resend and revoke.
- Link generated after planner selects Completed and confirms the client identity/recipient. It is **one link for both Event Sheet and Menu Studio**. Subsequent reminder messages reuse it until revoked/expired.
- Optional email verification: configurable per link; when enabled, send one-time code to a verified destination and require it before editing, approving or printing. Rate-limit attempts, expire codes and rotate session after verification. Do not send signed edit payloads in the URL.
- Permit client View/Print of approved client-visible documents; drafts and pending edits clearly marked as such. Financial ledger, internal staffing calculations, supplier prices and contact details hidden unless independently permitted.
- Token expires at the actual end of the last event day in a linked group in Europe/London time; extensions must be explicit and audited. A planner may revoke immediately. Internal historical audit access remains after expiry.
- Security: SameSite/HttpOnly/Secure cookies, CSRF protection, server-side access scope, strict cross-origin policy, upload checks, no secrets in browser scripts, bounded token enumeration, referrer protection and access logging.

## 8. Linked multi-day events and combined supplier PO
- Use \`event_group_id\` to associate events such as Day 1 Sangeet and Day 2 Wedding; each day keeps its original \`event_id\`, date, sessions, menu, staffing, approvals and operational documents.
- One group selector shows two or more days side by side, with common guest/contact data explicitly *linked* (not automatically overwritten).
- Optional **Combined Supplier PO** by supplier. Lines contain Product, Unit, Day 1 Qty, Day 2 Qty, Total, Source, Delivery date/time, Hall, Unload/Transport details. Each allocation retains event/day ID, supplier and routing source.
- Combined PO totals are calculated from independent, separately rounded/validated daily allocations. No duplicate warehouse shortage deductions, cross-day stock assumptions or hidden movement of equipment.
- Changes to day-specific inputs invalidate only affected allocations and send revision notifications. Dispatch/transport documents retain per-day breakdown and each delivery time. Printing can show consolidated supplier total and day-wise operational sheets.
- Do not force all PO types into combined mode: user chooses per supplier/order and may continue separate POs.

## 9. Files, print and Finance
- Unified document library per event/group with document tiles/list: generated application documents and uploaded PDF, DOCX, XLSX and images.
- For each artifact record: event/group ID, document type, title, visibility, uploader/creator, version, MIME/size, storage key or source record reference, updated time, print permissions, approval status.
- Generated docs remain tied to immutable source revisions, not just cached filenames. Originals are never silently replaced.
- Recommend Cloudflare R2 for private binary uploads with D1 metadata and signed, time-limited access, **subject to checking available storage bindings, quotas and file scanning**. Do not store large binaries directly in D1 or place private PDFs in public assets.
- Finance ledger remains a role-restricted document/section, not accessible to client by default; require Finance/OPM permission for detailed amounts.
- File print: preview → print/download with watermark (Draft, In Review, Approved) where appropriate, company logo and page/version identifiers. Client print only includes authorised sections.

## 10. Alerts and notifications
- In-app alert immediately for each proposed edit, comment, requested approval, rejection, finalisation, revoked link and relevant dependency change.
- Email summary for important changes (e.g. requested approval, menu/guest-count changes, final release or approaching milestone), configurable template and recipient routing. Prevent email on every keystroke, group rapid minor changes.
- Reuse existing configured email transport where authorised, but implement a separate versioned Event Workspace notification queue/outbox. Record queued/sent/failed status, idempotency key, retries, and actor/event/section link. Sending must not be called "successful" until provider acknowledgement.
- Client sees only client-relevant notifications. Ops/Kitchen alerted on final release or re-release of an operational section.

## 11. Engineering blueprint (proposed; subject to source/data audit)
Keep \`weekly_planning_state.events[*].id\` as the canonical planning event identifier and existing PO links. Add new, versioned workspace persistence rather than duplicating the entire planning event in another mutable master.

Suggested D1 tables (names provisional):
- \`event_workspace_groups\`, \`event_workspace_group_members\`: linked multi-day relationships.
- \`event_workspace_sections\`, \`event_section_revisions\`, \`event_section_approvals\`, \`event_review_requests\`: section edit/approval snapshots.
- \`event_client_invitations\`, \`event_client_sessions\`: scope, hashed invite tokens, expiry, email verification and revocation.
- \`event_artifacts\`, \`event_artifact_versions\`: metadata for generated and uploaded documents.
- \`event_status_milestones\`, \`event_activity_log\`, \`event_notification_outbox\`: progress/audit/alerts.
- \`event_menu_bindings\`, \`event_menu_snapshots\`: map PO-Raga event/session IDs to existing Menu Studio IDs and immutable approved menu/allergen versions.
- \`event_group_po_headers\`, \`event_group_po_allocations\`: supplier combined order lines referencing the original per-day event and delivery allocations.

Menus should be accessed through a single authenticated, server-authorised integration. Choose phased API adapter or migration after examining Menu Studio's \`ragasaan-menu-db\` schema and security API; keep a reversible mapping from old IDs. Do not assume two existing databases can be merged without mapping legacy records and testing exports.

## 12. Implementation stages and release gates
1. **Discovery / baseline:** inventory production, local, GitHub and staging revisions, both databases, account roles, menu record IDs, PDFs, allergens, current email/storage infrastructure and backup/restore. Record actual source-of-truth conflicts.
2. **Read-only shell:** launch internal development Event Workspace with linked sections and one shared client-facing UI mock, but no write actions; demonstrate same-link navigation and permissions.
3. **Event Sheet canvas and milestone data:** connect canonical event fields, dynamic templates, status dashboard, company branding, print preview and files metadata.
4. **Menu Studio integration:** adapt existing builder to shared session and event identity; preserve supported prints and checked allergens; validate new A4 dish-wise and meal-wise summaries.
5. **Client session and approvals:** one scoped invitation link, optional verification, client-proposed changes, side-by-side planner diff, dual approval rules, section locks and final release.
6. **Linked events and combined PO:** opt-in group relations, per-day order allocation, delivery/transport and safe totals.
7. **Notifications and documents:** private binary storage, previews, outbox, retry/idempotency and financial permissions.
8. **Verification and controlled cutover:** staging D1 migration and restore rehearsal, automated/browser/PDF tests, permission penetration tests, sign-off, backout plan, **explicit separate production deployment approval**.

## 13. Acceptance criteria — approval and testing
- [ ] One client invitation opens **both Event Sheet and Menu Studio** without second login/link, redirect or cross-origin security token.
- [ ] Assigned planners see only their own events; clients cannot inspect other events, company financials, staffing wages or supplier costs.
- [ ] Dashboard month/date grouping sorts by actual date, then natural Event No, and highlights each day.
- [ ] Opening event shows a company-branded, paginated A4 canvas with section navigation, editable details and non-overlapping print/PDF output.
- [ ] Guest/session/menu/venue/planner fields prefill across app; changing a reviewed field updates connected flows without duplication.
- [ ] Wedding/Sangeet/Corporate dynamic input appears with editable welcome note.
- [ ] The supplied two-column Venue/Setup and Information design is present, with stage/ballroom arrangements, table- and bar-drinks, signage/menu card, parking/accommodation/favours, cloakroom, client/venue contacts, floor plan and private contract PDF upload; user-visible linked-data badges show canonical source/target and review state.
- [ ] Session-wise Bar print shows the planner's reviewed manual drink choices; the dual-mode control defaults to **Manual Entry**, while **Package-Based Selection** remains disabled until approved rules are configured. Manual drink names do not automatically generate purchase orders, and switching modes later preserves existing selections.
- [ ] Mandatory timeline fields (venue access, meal/course service start and finish, bar open/close and last orders **at least 15 minutes before bar closing**, final carriages) are complete before operational finalisation; validation handles overnight service and closing shifts.
- [ ] Drinks PO table beverage calculations compare **per-table bottles × tables + 2 replenishment bottles** against the same SKU/session/hall formula demand, select whichever is higher, and round to purchase units only after unit-consistent comparison (no double-counting).
- [ ] Breakfast/Lunch/Reception/Dinner and other sessions support style, course, timing and special requests.
- [ ] Client menu edits create reviewable proposals; allergen master cannot be modified by client.
- [ ] **Only one Menu & Allergen Approval section and one approval button per actor** are shown. The client approves the menu and acknowledges the visible allergen details together; a trained/authorised reviewer verifies allergens before the planner’s combined approval. Both decisions reference the same composite version.
- [ ] Contains vs May contain remain separate, with approved per-dish **and** consolidated meal-wise summaries in the **same versioned approval package**. A change to either menu or allergen data invalidates the combined current approval, requiring re-review.
- [ ] Section approvals identify both signatories, version, role and timestamp; changes reopen only affected sections.
- [ ] Planner Completed enables the single link; planner Finalised alone releases operational snapshots to Kitchen/Ops after required approvals.
- [ ] Same client link lasts through the event finish, then expires; revocation and optional email verification work.
- [ ] Linked events keep independent dates/IDs and optional combined supplier POs show quantities, routing and deliveries per day without duplicate demand.
- [ ] Uploaded PDF/DOCX/XLSX/images and generated documents are permissioned, versioned and printable; print visibility differs correctly by role.
- [ ] Immediate in-app and important-email alerts work; retries do not create duplicate notifications.
- [ ] Old menu records, saved POs, finance files, print formats, and D1 data remain intact through reversible migration.
- [ ] Offline/failed saves, simultaneous edits, stale approvals and out-of-date menu snapshots fail safely with a review warning.
- [ ] End-to-end test suite, staging database restore and print/PDF comparison pass.
- [ ] PO-Raga PR #85 (header), #86 (staffing/event import), #87 (dashboard), and #84 (allergen spec) are reconciled before implementation merge; do not force-merge conflicting branches.
- [ ] A separate human approval explicitly authorises production deployment.

## Reference: Uploaded Event Sheet mapping
The approved Event Workspace design is supplemented by [`docs/event-sheet-setup-cell-routing-spec.md`](./event-sheet-setup-cell-routing-spec.md), derived from the user's `esheet 1.docx`. It defines each location/setup and information note cell, field-level routing, source-of-truth, print behaviour, and mandatory timeline inputs. **Confirmed:** bottle-based table drinks use the higher of (tables × bottles per table + 2 replenishment bottles) or the existing Drinks PO calculated demand for the same product/session/hall; bar last orders must be at least 15 minutes before closing. Provider/venue contact permissions and document visibility remain configurable as detailed in the appendix. This appendix is **not an implemented route, UI screen or D1 migration**.

## 14. Sign-off record
**Approved functional decisions:** Six choices supplied by the product owner, plus the single-link Event Sheet/Menu Studio requirement and the combined Menu & Allergen Approval requirement. This document finalises the **design specification**, not the software implementation.
**Status:** Awaiting approval of this final design specification before coding. No production deployment, D1 migration, existing PR merge or user-facing link issuance is authorised.
