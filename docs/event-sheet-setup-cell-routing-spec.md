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
| ES-INFO-03 | **Bar / Bar Setup** | Reception near entrance steps; main bar middle of hall; structured Drinks/Mixers inventory: Coke, Diet Coke, Lemonade, tropical/passion/cranberry juice, soda, tonic, ginger ale, still/sparkling water | Drinks PO ingredient/product master + meal/session service and venue/hall routing; Event Sheet bar-location/production setup | Each item needs SKU/product match, qty/guest formula and source. **A text list alone is not a purchase order.** |
| ES-INFO-04 | **Drinks Reception** (within Bar cell) | Sikanji, Rasam, Paan Mojito, Prosecco; reception service and timing | Drinks PO Cocktail/Mocktail/Alcohol/recipe book and reception package → PO demand; Event Sheet reception timeline | Recipe components, glassware and garnishes follow existing calculation rules, not free-text heuristics. |
| ES-INFO-05 | **Table Drinks / Coke instruction** (within Bar cell) | Still/sparkling water bottles, passionfruit juice jug and "Coke to be placed just before main course"; service timing and quantity | Same structured session table-drinks lines as ES-SET-04; Drinks PO and event/service timeline; Ops/venue placement note | One canonical demand per item/session/table; do not count repeated note as extra quantity. "Before main course" is service instruction, not independent session. |
| ES-INFO-06 | **Bar Drinks: TBC** | Pending bar selection, assignee, due time and review flag | Event Sheet task status + Drinks PO input only after explicit selection | TBC is incomplete; do not assume an alcohol package or add products. |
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
- [ ] Drinks reception, bar and table drinks use same SKU and session IDs; no double counting from note repetitions.
- [ ] Each bottle-based table-drink SKU/session/hall is calculated as MAX(tables × bottles/table + 2 replenishment bottles, existing formula demand in bottles); no double counting; correct per-location case rounding after the demand comparison. Other units require an explicit conversion/mapping before the formula applies. Separate Top Table allocations remain editable; CCLG and Drinks PO update through their existing rule engines.
- [ ] Venue contact uses event override vs approved venue profile; client contact remains separate from planner contact.
- [ ] Cloakroom paid/comp and shift hours sync Staffing; Finance and client views stay segregated.
- [ ] Contract PDF storage, versioning and preview follow event folder permissions.
- [ ] Missing venue access, meal/course times, bar open/close/last orders and carriages block final release; **bar close − last orders ≥ 15 minutes** is validated across midnight.
- [ ] Menu-card welcome text and signage reuse Event Identity; menu/allergen composite approval remains one approval process.
- [ ] Staging permissions, D1 revision conflict, supplier routing, menu/PO print differences and review notifications pass.
- [ ] No deploy, merge or live D1 change until separate approval.
