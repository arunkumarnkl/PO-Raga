# Event Sheet Setup & Information — field-level routing and sync mapping
**Source:** User-supplied `esheet 1.docx` (2 pages), reviewed 25 November 2026.
**Status:** Approval-ready addition to Event Workspace design. **Specification only; no app/API/D1 implementation or deployment.**
**Related:** `docs/unified-event-workspace-final-specification.md` (one link for Event Sheet and Menu Studio; one combined Menu & Allergen Approval).

## A. Preserve the supplied layout
- **Canvas and print:** retain the recognisable two-column structure, **Setup (location)** | **Note / operational instruction**. First subsection is "Venue & Setup" with location-grouped rows; second is "Information" with an amber/neutral highlighted heading like the source document. The paper view remains A4 paginated with Ragasaan logo, event date/number, version and page numbers.
- **Editor:** every right-hand note cell contains (1) an editable operational note, (2) structured fields (item / quantity / unit / service session / time / location / who provides / status) where applicable, (3) a small **Linked data / Sync** indicator showing owning app and live status, and (4) **Open source record / Review update**. The badges and field editors are hidden in the clean print layout; the approved note, quantity and provider remain visible. Do not print parenthetical instructions from the supplied mockup.
- Editing a field **writes through its authoritative owning module** through a server-authorised, revision-checked operation after appropriate review; do not maintain two independent conflicting copies in Event Sheet. Free-text-only notes remain event-scoped and do not create orders. Any change affecting approved sections generates a proposed revision.
- Every row must preserve a stable row ID + event ID + (optional) venue area ID + session ID + item SKU + source-revision link. Multiple note rows may reference the same supplier/venue item without double-ordering it.
- Use optional item lookup and venue sublocation autocomplete (Park Lane Suites, Ballroom Foyer and Ballroom are *area examples*, not three separately created venues). Rooms/halls under an event are not implicitly global venue masters. Venue profile promotion requires review.

### Example of a screen cell, not the printed note
**Left:** Table setup · Dinner · Ballroom

**Right note cell:**
> 33 × 6-ft round tables, venue chairs. Dinner drinks: passionfruit juice; still water (3); sparkling water (1). Top table arrangements: [editable notes].
>
> **Linked data:** [Venue Profile: chairs provided] [CCLG: tables provided / review] [Drinks PO: Dinner table drinks / linked] [Planning: Dinner tables 33] [Last sync ✓]

User clicks a Linked data chip to inspect the canonical source and preview proposed changes. Unknown/unverified routing displays **Needs routing**, never "Synced".

## B. Cell-by-cell mapping (source and destination)
The **Source document column** preserves the uploaded labels and examples. **Ownership & outbound sync** describes target *domain/data*, **not an existing route name**. Integration endpoints and storage schema are proposed and must be implemented and tested later.

| ID | Supplied setup/info cell | Structured inputs & user-facing content | Canonical owner and sync/route | Rules / review |
|---|---|---|---|---|
| ES-SET-01 | **Park Lane Suites / Drinks Reception** | Arrival-drinks trestle/high-top tables, 8 poseur tables, 4 live-station trestles, 20 chairs for elderly guests, photobooth wall; individual qty, dimensions, position and **Provided by** | Event Sheet venue-area setup → Venue Profile facility availability → CCLG/Furniture/Unit dispatch **only if Ragasaan/supplier provides** | Venue-provided equipment is **not** ordered; supplier/warehouse provision requires item mapping and confirmation. |
| ES-SET-02 | **Ballroom Foyer** | Registration 1 trestle table, 8 poseur tables, photo backdrop wall; location and setup-time note | Event Sheet area setup → Venue/Furniture/CCLG route and event operations checklist | Distinguish foyer qty from reception qty; do not merge unless explicitly the same physical equipment. |
| ES-SET-03 | **Ballroom / Gala Dinner** | Stage 24ft×12ft×2ft via hotel; dancefloor 20ft×20ft via hotel; 33 round 6ft tables with hotel chairs; 4m bar via production, back of room | Event Sheet setup → Venue Profile provided facilities; event table counts → CCLG calculations/venue mise-en-place; production-bar assignment → supplier/operations (not Drinks PO stock by default) | Preserve dimensions and provider. Stage/bar duplicates elsewhere must reference shared setup item, not duplicate quantities. |
| ES-SET-04 | **Table set up / Table drinks** | Per meal/session and hall: table count, table type (regular/top), drink product, unit, **qty per table**, plus 2 replenishment bottles per mapped drink item, placement instruction; example Lunch tropical juice + still water ×3, Dinner passionfruit juice + still water ×3 + 1 sparkling water | Weekly Planning/Event Sheet sessions & table counts → Drinks PO table-drink calculation; CCLG for water jugs/glassware; Venue preparation for table layout | **Confirmed rule:** for each bottle-based drink product and session/hall, required bottles = MAX((number of applicable tables × bottles per table) + 2 replenishment bottles, existing Drinks PO calculated bottle demand). Apply the higher value, never add the two methods together. Separate Top Table allocation is editable. Preview matched SKU, quantities, unit conversions and resulting order before updating PO. |
| ES-SET-05 | **Stage Set up** | Stage dimensions, orientation, location, supplier, time ready | Link to ES-SET-03 venue setup; Supplier/Venue job list if applicable | Reference same physical stage; no second equipment requirement. |
| ES-INFO-01 | **Easel** | 3 easels via hotel, location and setup time | Venue Profile availability + setup checklist; CCLG/warehouse only if not provided | "Via Hotel" marks provider, not a procurement request. |
| ES-INFO-02 | **Photo Booth** | "Foyer area near entrance", supplier/source, dimensions if relevant | Event Sheet setup/location; supplier/venue task; attach setup image optionally | Do not create equipment PO from location-only text. |
| ES-INFO-03 | **Bar / Bar Setup** | Bar location, opening/closing times and **planner-entered drinks choices grouped session-wise**. The source Coke/juice/mixer/water text is only an example; do not preselect these products. Add a compact **Entry Mode: Manual / Package-Based** control. | Event Sheet Bar selection record → Planning event/session/hall and approved print; mapped product entries may later feed Drinks PO calculation/recipe book after review. | **Manual is active/default for now.** Package-Based mode is a future mode requiring configured Admin package rules; it must not guess entitlements or silently order any item. |
| ES-INFO-04 | **Drinks Reception** (within Bar cell) | Planner manually enters the selected mocktails/cocktails, soft drinks, wine/spirits or other drinks under **Reception** with optional timing/location, package label and service note. The supplied Sikanji/Rasam/Paan Mojito/Prosecco entries are examples only. | Event Sheet session-wise Bar choices; mapped item IDs can connect to Drinks PO/Recipe Book on explicit review. | If Alcohol Package applies, planner records chosen drinks manually **until package eligibility rules are configured**. The future Package-Based picker will restrict choices according to approved versioned rules. |
| ES-INFO-05 | **Table Drinks / Coke instruction** (within Bar cell) | Still/sparkling water bottles, passionfruit juice jug and "Coke to be placed just before main course"; service timing and quantity | Same structured session table-drinks lines as ES-SET-04; Drinks PO and event/service timeline; Ops/venue placement note | One canonical demand per item/session/table; do not count repeated note as extra quantity. "Before main course" is service instruction, not independent session. |
| ES-INFO-06 | **Bar Drinks: TBC** | Session-level status **Not selected / Planner entered / Pending review / Approved**; manual rows may remain TBC until planner confirms client choices. | Event Sheet Bar choice list and review queue → optional approved Drinks PO sync. | Manual entry is not proof that a drink is in a package or has been ordered. Pending/TBC must not be represented as a final selection. |
| ES-INFO-07 | **Table Plan: Attached** | Floor/table-plan PDF/image (version, name, upload time, visibility) | Event document library → Floor Plan preview; optionally linked CCLG table-count validation | Attachment alone does not silently change table counts. Show discrepancy to planner. |
| ES-INFO-08 | **Menu card** | Event-type welcome text: "Welcome to the wedding reception of XX & YY"; name fields from Event Identity | Event Sheet Event Identity/Welcome → **Menu Studio Table Menu Card wording and preview** | Sync shared text; approved changes trigger relevant design/version review, not an unverified allergen master update. Menu & Allergens remain **one combined approval**. |
| ES-INFO-09 | **Signage note** | Same editable welcome line, signage location/type/quantity | Event Identity/Welcome template → Signage print layout; Ops/signage task | Single welcome-text source reused in Table Menu Card and signage; separate per-output formatting allowed. |
| ES-INFO-10 | **Accommodation** | "3 rooms booked; check-in 2pm"; guest/booking contact and provider as needed | Event Sheet logistics / optional documents; optional Finance reference only if authorised | Notes only by default; no PO or finance booking created automatically. |
| ES-INFO-11 | **Parking** | "100 tickets reserved"; permit/ticket count, arrival/drop-off instructions | Event Sheet logistics and venue liaison | Venue confirmation status required when used operationally; no automatic purchase. |
| ES-INFO-12 | **Favours** | Handover by named responsible person on event day, quantities/time optional | Event Sheet guest logistics / Ops handover checklist | Do not infer supplier cost or stock without a structured request. |
| ES-INFO-13 | **Place cards** | Yes/No, count, owner, prepared/placed status | Event Sheet setup checklist + optional print/file link | No supplier PO unless explicitly requested. |
| ES-INFO-14 | **Cloak Room** | 1 attendant paid in example; **count**, paid vs complimentary, opening/closing, shift duration/break, provider/agency | Event Sheet Cloakroom → Staffing Planner counts & shifts; Venue Profile Cloakroom availability; Finance ledger/rate reference **only for authorised finance staff** | Hours and paid status determine staffing proposal. Planner must confirm scope before assignment/charge; never auto-bill from note text. |
| ES-INFO-15 | **Chivari chair** | "Venue chairs to be used", actual chair type, qty, provided by | Venue Profile Furniture/chairs → Furniture PO/CCLG planning only if not provided | Preserve supplied spelling as source label; product lookup may standardise "Chiavari chair" when confirmed. |
| ES-INFO-16 | **Venue Contact** | Example "LAURA"; dropdown of venue-profile contacts, role, preferred communication, event override | **Venue Profile → Event Sheet** prefill; planner can **propose Save to venue profile** for a new contact (subject to authorised approval) | Never overwrite global venue contact automatically. Respect event-only vs venue-wide scope. |
| ES-INFO-17 | **Client contact on the day** | Example "BINA AGARWAL"; client-side name, phone/email optional and private | Event Sheet client-contact field → client collaboration/communications as authorised | **Distinct from Ragasaan Planner/Contact on Day** (which is already unified in Weekly Planning). Do not replace internal staff contact. |
| ES-FILE-01 | **Contract sheet PDF** | Upload, classify, preview, version, role visibility and optional acknowledgement | Event folder → private document storage/metadata; Finance/admin reference if permitted | PDF is not publicly exposed through client link unless explicitly allowed; no contract terms inferred from PDF without parsing/review. |


**Full Soft Drinks confirmation:** The **Full Soft Drink Package** always includes *unlimited bar soft drinks AND table juices, still water and sparkling water* for the selected applicable service period. The same field `drinkPackages[session].base = "Soft Drink Package"` routes Full service flags to Drinks PO; the table drinks are not a separate add-on charge merely because they are also entered in Event Sheet. **Table Drinks Only** is distinct and excludes the unlimited bar. Unlimited does not disable normal demand calculations, the per-table plus-two/higher-of rule or review before supplier ordering. The limited-choice Gold/Silver soft brochures are separate variants and do not cap Full service.

## B1. Dual-mode Bar drinks entry — phased design

**Dedicated reference page:** The development branch provides a **Drinks Packages** navigation page with **Soft Drinks** and **Alcohol Drinks** sections. Soft service modes connect to existing event session package flags; Gold/Diamond/Platinum category choice drafts are saved with a catalogue-version reference. Actual approved Event Sheet Bar printing and full product-level Drinks PO mapping remain subsequent integration steps. [Package rule and catalogue reference](./drink-packages-2026-rules.md).


### Mode selector
The Event Sheet **Bar / Drinks** editor will offer two modes for each session (or one mode setting copied across sessions, with an override):

| Mode | Availability | Workflow | Print behaviour |
|---|---|---|---|
| **Manual Entry** | **Default / first implementation** | Planner types or adds the drinks requested by the client, session by session. Optionally link to an existing product/recipe; record free-text name if no match, service note, bar location and package selected. | Approved/confirmed entries print beneath that session's Bar heading. |
| **Package-Based Selection** | **Planned; activate only after Admin defines package catalogues and rules** | Planner chooses an existing package, then picks from the eligible drinks and any configured alcohol/non-alcohol options and limits. Later client self-selection may be enabled by role. | Exactly the same session-wise Bar print layout, independent of entry mode. |

- **For now the planner is the editor for both non-alcohol and alcohol drink choices**, using **Manual Entry**. The client does not get a separate drinks-picker form in this phase; the planner may record what the client has requested. Existing Event Workspace client review/approval flows apply if/when configured, but are not a substitute for the planner's manual entry.
- Show the two modes in the planned interface so the workflow is future-ready; **Package-Based** is labelled "Not configured" and disabled until package rules have been saved and validated by an authorised admin. No placeholder option should imply it works already.
- When an Alcohol Package is set for a session, provide a manual list for selected alcoholic drinks and a visible **Package rules pending** warning until configured. Do **not** auto-assume a wine, beer, spirit, cocktail, brand, alcohol limit or recipe.
- Preserve structured fields with each manual row: \`event_id\`, \`session_id\`, \`hall_id\` or location, \`service_time\`, \`category\`, \`drink_display_name\`, optional \`product_id\`/\`recipe_id\`, optional \`quantity\` and unit, package reference, \`notes\`, source \`planner_manual\`, approval/review status and revision.
- Print a concise **session-wise Bar Setup / Drinks Selections** section: e.g., **Reception — selected drinks: [planner-entered items]**; **Dinner — selected table drinks / bar drinks: [planner-entered items]**. Keep stock quantities and internal prices out of client-visible print unless expressly authorised.
- **Sync boundary:** Manual text is initially authoritative for Event Sheet display, not for PO quantity or package eligibility. When an exact product/recipe match is reviewed, route that selection to the existing Drinks PO workflow and mark the linked PO **Needs review**; never directly create, increase or issue a supplier order from a text note. Continue to prevent double demand where the same drink is described in Table Setup and Bar.
- **Mode switching:** Do not delete manual entries when switching to Package-Based after launch. Show a preview of proposed conversions, flag items outside rules as **Needs mapping / outside package**, and retain prior revisions for audit. Return to Manual mode without destroying approved selections.
- **Rule administration (separate future task):** Define packages, session applicability, allowed categories/products, alcoholic selections, drink-count limits, default mixers/soft drinks, recipe selection, guest-count calculations, product variants, provider/source, rounding and validation. Keep Admin package rules editable and versioned.
- Session-wise Bar choices do **not** change the separate **Menu & Allergens combined approval** arrangement. Use the Event Sheet Bar/Service section's own review status; there is no second link for bar choices.

### Confirmed table-drinks formula and worked example
Use quantity **in individual bottles** when the selected product is a bottle item:

`required_bottles = max((applicable_table_count × bottles_per_table) + 2, drinks_po_calculated_bottles)`

- Scope: calculate per **product SKU × meal session × delivery hall/table group**. Two spare bottles are treated as a fixed replenishment buffer for that allocation, **not two bottles per table**. If a source notes the same requirement twice (e.g., Bar Setup and Table Setup), keep one canonical Drinks PO line.
- Example: Dinner, 33 ordinary tables, 3 still-water bottles per table ⇒ 33 × 3 + 2 = **101 bottles**. If the existing Drinks PO formula proposes 108, required demand is **108**, not 209. If it proposes 90, required demand is **101**. A 1-bottle-per-table sparkling-water line gives 33 × 1 + 2 = **35 bottles**, before comparison against its own calculated demand.
- Top Table: assign a separate table count/quantity as instructed, with the same source-of-truth safeguards; avoid counting Top Table twice in ordinary table count. Where order is in cases or cartons, perform the higher-of comparison on compatible demand units, then apply the existing location-specific case-rounding policy once, as part of PO calculation.
- For juice jugs and other non-bottle units, require conversion to actual serving/product units and apply a properly configured replenishment unit; do **not** automatically add two bottles to a jug quantity.
- If no valid existing formula value is available, use the confirmed per-table basis plus buffer, but mark the formula source as unavailable and request review rather than treating it as independently confirmed.
- Every generated order/preview should display the **per-table subtotal**, **replenishment +2**, **existing formula demand**, **selected higher demand**, **unit conversion**, and **final rounded order quantity**, with editable, audited overrides.

## C. Required timeline (source document page 2)
**All required before status = Finalised / Released**, with per-session and course validation; a saved draft may remain incomplete.

| ID | Mandatory input | Owning data | Downstream dependency |
|---|---|---|---|
| ES-TIME-01 | **Venue access time** (date/time and hall if multiple) | Event Sheet / venue logistics | Supplier arrival, setup, transport/warehouse dispatch and staffing first shift |
| ES-TIME-02 | **Meal-wise and course-wise open/closing times** | Event Sheet canonical session/course schedule | Menu Studio course timing, Staffing suggested shifts, Kitchen run sheet and meal service tasks |
| ES-TIME-03 | **Bar opening + closing times** | Event Sheet bar/timeline per hall/service | Drinks PO bar service, Staffing, Ops run sheet |
| ES-TIME-04 | **Bar last orders + bar close** with **at least 15-minute gap** | Event Sheet timeline | Staffing closing shifts and Kitchen/Ops timetable; block finalisation on invalid gap, with admin-controlled override reason if policy allows |
| ES-TIME-05 | **Event finish / Carriage time** | Event Sheet timeline | Staffing late closing/clean-down, venue handover and transport timing |

**Time logic:** Store ISO local event date + 24h clock with Europe/London timezone handling and midnight rollover; compare true instants across overnight events. Check access ≤ setup/service; meal/course start ≤ end; bar close minus last orders ≥ 15 minutes (confirmed minimum, not necessarily exactly 15 minutes); event finish ≥ final service/bar close (with configured clean-down buffers for staffing). Do not conflate **guest carriages** and **staff closing finish**; closing staff may work beyond guest departure. Show blocking missing-field list in canvas and section approval.

### Approval and status behaviour
- Draft: incomplete timeline allowed, flagged Missing required fields.
- Planner Completed / client share: may be shared for review while incomplete only if user policy permits; **Finalised / Released** blocks on the above mandatory information, plus required section approvals and allergen verification.
- Changing access, food course/service, bar last orders/close or carriages after finalisation invalidates relevant timeline/Staffing/Drinks PO snapshots and issues a targeted review alert. Do not change already-issued PO quantities silently.

## D. UI field contract and sync mechanics — proposed, not live code
Suggested event-scoped cell model (names are provisional; never claim existing API compatibility):
```json
{
  "event_id": "event-id",
  "section": "venue_setup",
  "cell_id": "ES-SET-04",
  "area_id": "ballroom",
  "session_id": "dinner-session-id",
  "display_label": "Table set up",
  "note": "Passionfruit juice, still and sparkling water",
  "structured": {
    "item_id": "mapped-product-id",
    "quantity": 3,
    "unit": "bottle",
    "quantity_basis": "per_table",
    "provided_by": "ragasaan",
    "placement_time": "before_main_course"
  },
  "linked_sources": [
    {"domain": "weekly_planning", "field": "dinner_table_count", "source_revision": 8},
    {"domain": "drinks_po", "field": "dinner_table_drink_line", "source_revision": 4}
  ],
  "sync_status": "review_required"
}
```
- **Authority direction:** The cell acts as an editor/projection. Read canonical values on opening; after approval update owners via validated writes (e.g. venue profile, event session plan, Drinks PO, CCLG, Staffing, Menu Studio) with revision stamps. A source changes out of band → cell displays **Changed upstream / Review** rather than being overwritten silently.
- **Three states visible within cell:** Linked/Synced; Pending review (shows change diff); Needs mapping/error (no speculative calculation). Keep source owner, last synced revision and quick navigation visible on-screen; hide system markers in print.
- **Duplicate prevention:** stable product IDs + event/date + meal/session + hall + table-group + quantity basis. An item repeated in Bar notes, Table setup and Drinks PO is one order source with multiple referencing notes; do not add demand repeatedly.
- **Provenance:** Each cell stores structured value vs original note, editor/role/time, source and destination IDs, version, validation status and approval history. Dynamic section values are included in Event Workspace section approvals.
- **Permissions:** Client may propose edits to client-visible notes/table plan/menus; cannot change supplier cost, staff wages, verified allergens, venue master contacts or dispatch routing. Authorised planner and Ops/Finance approve their respective changes.
- **Export:** A4 printed Event Sheet shows the original two-column operational notes, location, quantity, status if needed and company logo. Source chips, editing controls and internal-only data are excluded. Selectively print an internal Operations version with supplier/provider routing, and a client-safe version without internal finance, staffing rates or private phone data.
- **No silent stock/order mutation:** Mark a linked PO `Needs review` if approved upstream quantity changes; PO rebuild/supplier confirmation remains an explicit workflow.

## E. Items requiring clarification / recommended defaults
1. **RESOLVED — Table drinks “×3”:** quantities are **per table**, plus **2 bottles for replenishment**, compared against existing calculated demand; **use whichever total is higher**. Proposed scope of the two replenishment bottles: **per drink SKU per meal session and hall/table allocation**, not two extra bottles on every individual table. Confirm that scope only if the intended replenishment arrangement differs. Separate Top Table quantities remain editable. A non-bottle unit (e.g., jug) must be converted using an explicit product/unit definition before comparison.
2. **Provider mapping:** Does “via Hotel / via Production / via Ragasaan” always mean venue-owned / external supplier / internal warehouse? **Recommended:** `Provided by` selectable Venue, Warehouse, Supplier, Client or Production; no PO unless a costed supply source is selected. Never infer external provider charges solely from a note.
3. **RESOLVED — Bar last orders:** must be **at least 15 minutes before bar closing**; a longer gap is valid. Validation uses actual local event date/time with overnight rollover and blocks finalisation if the gap is shorter. No equality requirement.
4. **Venue contacts:** Should planner-submitted new venue contacts require OPM approval to become shared defaults? **Recommended:** yes; otherwise save only to this event.
5. **Contract PDF client visibility:** Should uploaded contracts be visible to clients by default? **Recommended:** no, internal by default with explicit share toggle.

## F. Verification checklist
- [ ] All 22 source table rows, including headings/blank spacer, map to correct Event Sheet sections and no source notes are lost.
- [ ] Source sample venue areas, tables, bar items, room/parking/favours, contacts and cloakroom details render as editable sections; print displays a clean two-column sheet.
- [ ] Editing an inline linked cell routes only to its canonical owning module after preview/review; status badge identifies correct source and revision.
- [ ] Venue-provided stage/tables/chairs/easels do not automatically create supplier orders; “via production” can be assigned without inventing stock ownership.
- [ ] Bar has **Manual Entry** and future **Package-Based Selection** modes; Manual is default and planner-editable now; Package-Based remains unavailable until authorised, versioned package rules exist.
- [ ] Manual planner-entered drinks display in the Bar section under the correct session, location and timing; alcohol-package manual entries never imply pre-approved items or entitlements.
- [ ] Manual free-text drinks do not automatically create PO quantities; mapped/reviewed products use the existing Drinks PO rules, and repeated Bar/Table Setup notes do not double count.
- [ ] Switching entry mode later preserves manual entries, shows a reviewable mapping diff and produces the same session-wise print layout.
- [ ] Drinks reception, bar and table drinks use same SKU and session IDs; no double counting from note repetitions.
- [ ] Each bottle-based table-drink SKU/session/hall is calculated as MAX(tables × bottles/table + 2 replenishment bottles, existing formula demand in bottles); no double counting; correct per-location case rounding after the demand comparison. Other units require an explicit conversion/mapping before the formula applies. Separate Top Table allocations remain editable; CCLG and Drinks PO update through their existing rule engines.
- [ ] Venue contact uses event override vs approved venue profile; client contact remains separate from planner contact.
- [ ] Cloakroom paid/comp and shift hours sync Staffing; Finance and client views stay segregated.
- [ ] Contract PDF storage, versioning and preview follow event folder permissions.
- [ ] Missing venue access, meal/course times, bar open/close/last orders and carriages block final release; **bar close − last orders ≥ 15 minutes** is validated across midnight.
- [ ] Menu-card welcome text and signage reuse Event Identity; menu/allergen composite approval remains one approval process.
- [ ] Staging permissions, D1 revision conflict, supplier routing, menu/PO print differences and review notifications pass.
- [ ] No deploy, merge or live D1 change until separate approval.


## G. Floor Plan Studio — table/seat dietary requirements and printing

- In Event Sheet → Floor Plan Studio, provide a dedicated **Dietary Requirements & Labels** tab alongside the live drag/move canvas. Each table has an editable, unique visible table number (automatic numbering available), and individually numbered seats. Moving/rotating a table preserves its stable table/seat IDs and assignments. Duplicating a table creates a new number and empty guest/dietary assignments.
- Select a table or individual seat on the canvas, or edit in a compact table-wise grid. Support table-wide requirements and seat-specific requirements; optional guest name, meal session, dietary category (vegetarian, vegan, religious/special meals, etc.), separately recorded allergy/allergen details and free-text instructions. Allow multiple requirements for one seat. Use the Menu Studio dietary/allergen master where applicable; guest requirements are not inferred from dish allergen metadata.
- Show a live count of affected seats on each table; distinguish whole-table instructions from individual-seat exceptions. Filter by hall, meal, table number and requirement. Avoid double counting overlapping whole-table and seat records. Unassigned seating requirements remain visible and flagged for review, rather than being discarded. A missing requirement is not a confirmed absence of allergies.
- Dedicated print controls: **Print Dietary Report** (A4, hall/session and table/seat order, table number, seat number, guest name optionally, dietary requirement, allergy details, instructions, totals by dietary type and affected guest count); **Print Dietary Labels** (table number and seat number where applicable, dietary requirement and allergy instructions; individual labels for special meals/seats or one table-level instruction label); **Print Table Numbers** (number/name only, separate from sensitive dietary information); **Print Floor Plan** (existing dedicated A4 page, table numbers and optionally non-sensitive requirement counts). Allow preview and selection of hall/session, tables and labels before printing. Reports and internal labels carry event reference, date, hall/session, revision and draft/approved status. Default to omitting guest names on printed labels.
- Use the same event and seating records for Kitchen and Operations dietary reports, with planner review and combined client/planner approval before final operational release. Seat edits after approval flag the affected section for re-review. Limit detailed allergy/guest data to authorised users and internal operational prints; no personal medical details on public-facing table-number signage. Do not claim a requested special meal is allergen-safe based solely on a dietary category; kitchen must review and confirm suitability against the approved Menu Studio allergen data.
- Validate unique table numbers per hall/layout, valid seat numbers, correct meal/session allocation, capacity mismatches and duplicate assignments. Flag deleting a table or seat with requirements and require reassignment or explicit removal. Test drag/rotate/renumber retention, multi-hall and multi-session isolation, whole-table plus seat exceptions, report totals, print pagination and permissions. No live deployment or database migration in this documentation PR.
