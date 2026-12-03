# Platform-wide borderless editable table design — approval preview specification

**Status:** Design proposal / preview shown in conversation / awaiting sign-off. **No global CSS implementation or production deployment.**

## Goal
Make each editable table cell look like **one clean spreadsheet cell**, not a bordered form control inside another bordered table cell. Preserve clear gridlines, dense but legible operational tables and black text on white/neutral background.

## Applies to
1. Weekly Planning Sheet and month/week event grid; Event Sheet setup/schedule/approval data tables.
2. Drinks PO calculations and session/product quantities, alcohol and table-drink selections, supplier routing.
3. CCLG PO, Linen PO, Furniture PO and Ice PO tables, supplier and hall routing.
4. Staffing Planner shifts, opening/closing/break duration and counts.
5. Warehouse Dispatch (Blue, Purple and Green zones), stock and loading lists.
6. Products, recipe ingredients, ingredient batch editing and package catalogue tables.
7. Admin calculations/matrices, venue profiles, contacts, vendor and permission grids.
8. In-app review/progress tables (including Operations' Out-of-Menu Requests queue).
9. **Menu Studio** dish/allergen master grids, menu course/session editor tables and print-format admin tables, once its separate repository/frontend is audited and reconciled with the unified Event Workspace. Menu Studio’s printed menu designs themselves should remain unchanged.

## Visual contract
- **Table cells:** 1px light grey gridline (`#D6D9DE`), white background, 4–6px horizontal cell padding, 2–4px vertical padding, text primarily `#111`.
- **Editable text/numeric/select controls:** inside `td` only, no visible input border, white or transparent background, no independent shadow/radius, `width:100%;max-width:100%;min-width:0;box-sizing:border-box;`, 28px desktop control min-height. No intrinsic 52px numeric-input width forcing misalignment.
- **Row height:** 30–34px in compact desktop tables unless a row contains descriptive multi-line notes; `38–44px` touch targets at narrow breakpoints.
- **Numbers:** align right; use tabular numerals for calculations; dash for non-applicable values; calculated read-only values visually differentiated from user-entered overrides.
- **Text and dropdowns:** left align, keep a small down-arrow within the cell for selects, prevent labels/chevrons from overlapping the grid border; show truncation/tooltip for long text while permitting full value access on focus.
- **Cell focus:** do not remove keyboard focus cues. Apply an **inset 2px focus ring to the active `td`** (e.g. `td:focus-within{box-shadow:inset 0 0 0 2px #2468C7}`). A faint hover shade can indicate editability. Validation errors need icon+text, not only red styling.
- **Edited cells:** display a small `Edited` status or indicator where important, without adding oversized badges in dense grids.
- **Read-only/computed cells:** preserve transparent styling but use non-interactive text elements, not disabled blank input boxes. Never hide warnings or formula notes that explain demand.
- **Totals, sticky headers, day groupings:** preserve grouping/frozen column logic. Resize handles remain accessible without overlaying input affordances. Use table row highlighting without strong background fills.
- **Print/PDF:** existing print layouts are unchanged; editable controls and focus/hover indicators never appear in exports. Do not confuse this with removing printed table grid lines.
- **Scope restriction:** external forms, login/password, modal confirmation, file-upload controls, checkboxes, standalone buttons and textarea blocks outside data tables keep their existing accessible borders. Do not apply a blanket `input{border:0}` across the site.

## Proposed CSS implementation strategy (after approval only)
- Introduce `.raga-editable-grid` as a shared table class for the PO and planning stylesheets. Add to all editable grids, not to immutable print-only tables.
- Target `td > input:not([type=checkbox]):not([type=radio]):not([type=file])`, `td > select`, and direct editable descendants with explicit scoped selectors. Handle custom wrapper controls with `.raga-cell-input`.
- Replace old per-table fixed number widths and input borders with cell-aware sizing while preserving sensible `colgroup` widths for important columns.
- Audit and reconcile conflicting styles in `public/style.css` (notably `.po-unified-table td input[type=number]`) and `public/planning.css` (global input/select borders, `.venue-grid`, `#cclg-work`, stock grids); maintain focus style precedence.
- Stage and test each view: Planning, Event Sheet, Drinks PO, CCLG/Linen/Furniture/Ice, Staffing, Products, Warehouse Dispatch, Recipe Book, Admin matrices and **Menu Studio**. Menu Studio currently has a separate repository/frontend, so do not assume PO-Raga CSS reaches it; apply the same design tokens in its own editable tables only after source and print audits. Require regression screenshots at 1440px desktop, 1024px tablet and 390px mobile.
- In a staging environment test tab navigation and keyboard edit, numeric input/scroll behaviour, long product names, dropdown overflow near sticky headers, frozen columns, validation, editable overrides, print/PDF alignment and colour contrast.
- Do not deploy any style until a consolidated before/after sign-off and explicit production approval. Existing draft purchase orders and source records must remain intact.

## Acceptance conditions
- No double-border appearance in any in-scope editable table.
- Inputs stay completely within the cell boundaries, including selects and number-spinner affordances where supported.
- Entire cell is discernibly editable on focus; numeric values align with column headers and other numbers.
- No text clipping or overlap at typical resolutions, on zoom (125/150/200%), or with long descriptions.
- Keyboard navigation and screen-reader labels still work.
- Calculation and print output remain exactly the same as before CSS changes.
- No changes to D1, POs, approved documents, master data or business calculations from a cosmetic migration.

**Implementation status:** This document is a design acceptance plan only. No global table input CSS has been applied.
