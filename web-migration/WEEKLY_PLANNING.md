# Ragasaan Weekly Planning

Open **Planning Sheet** from the authenticated purchase-order workspace. The planning
period is independent of the event date. Moving an event does not change its date or
delete or recalculate a previously saved PO. The week starts empty where the D1
schema has no planning data yet. No fake users, venues, orders or stock are seeded.
Both views share one workspace, login and appearance setting. Planning, stock,
dispatch, staffing agencies and venue facilities are linked directly from the PO
workspace. The PO builder, saved orders, recipes and Admin remain in the same app.

## Roles

- Existing **Admin** accounts have Operations Manager access.
- In **Planning access**, an Operations Manager can give an existing Standard account
  **Director** access (edit the planning sheet only) or **Planner** access (view the
  planning sheet only). Removing this restriction restores the existing PO permissions.
- Standard accounts without an explicit planning-only assignment retain their existing
  PO permissions and can view the planning sheet. Bartenders have no planning access.
- A shared period link still requires sign-in.

## Process

1. Choose or create a planning period. Automatic cycles normally end on Sunday.
   A following Monday with an event can be included, moving the next cycle's start
   to Tuesday. Editing a range moves the next cycle's start to the following day.
   Explicit dates and moving individual events are still supported.
   Enter events manually or review an Excel import row by row. Rows default to Skip.
   Approved rows can be assigned by event date, added or matched to existing events.
   Correct missing information before approval. Manage new venues in the PO venue master.
2. Use the staffing, facility, linen, ice and CCLG cells to record what is required or
   assigned. The plan keeps the Friday staffing, Monday drinks and Tuesday Unit
   milestones visible. The in-app overdue labels do not send emails to suppliers.
3. Choose **Drinks Pkg**, set the package per session and select **Save packages & open
   Build PO**. The builder opens with the event number, date, venue, halls, contact, meal
   headcounts and package selections filled in. For a linked PO with updated planning
   details, it loads those details for review without discarding PO items or quantity
   overrides. **Open saved PO as-is** shows the saved draft. **Save packages only**
   stays on the planning sheet. Opening the builder does not overwrite a saved PO.
   The linked planning status updates after saving. To return without opening the
   exports, use **Save & return to Planning**. Generating all listed Word documents
   returns to the planning period as well. Generation does not mark an order sent.
4. **Stock & orders** puts each linked, saved PO in its event column. Count the
   warehouse stock in the listed units, then choose **Find warehouse matches** for
   whole-event and category suggestions. Recommendations reserve stock already
   allocated to other events. An uncounted item does not increase the suggested coverage.
   Select **Allocate** under the event or review a suggested allocation. Enter the
   whole warehouse packs and choose the direct destination for the remainder.
   **Save allocation to PO** saves a new revision without changing its demand totals.
   Incompatible pack or hall splits must be reviewed, so nothing is silently rounded.
   Use **Create PO**, **Open PO** or **Print PO** from the event column. The quick
   print uses the saved revision. Use Build PO for supplier-ready Word documents.
   Garnishes stay on the Unit packing list, but not on **Order to Unit · shortages**.
   Print **Alcohol inventory** separately.

5. In the event's **Drinks Pkg** cell, confirm the saved PO revision for Unit dispatch.
   In **From Unit**, prepare and print the weekly matrix or event-by-event pages.
   Add CCLG from Unit or manual accessories on the event. Mark printed after confirming
   the physical or PDF print. Updated PO revisions invalidate earlier confirmations.
6. **Build PO** also prints a weekly internal copy of saved Drinks POs. Existing **Stored
   POs** supports navigating by date and venue, including supplier Word downloads.

Manage staffing agencies, their roles, staff contacts and rates under **Staffing Agency**.
The assigned agency and role counts show against each event. The staffing calculator
keeps the calculation and saved inputs visible after saving.

Existing venues can be edited inline in the facility grid, or by applying changes to
a column across selected venues. Selecting Dry Hire defaults the facilities to
Not provided. Add any confirmed exceptions afterwards.
Find them from **Admin Settings → Vendors & Venues** or **Planning → Venues**.
**Ingredients Master → Review missing Blue Zone items** previews names and pack sizes
before adding reference products not already matched. Existing ingredients and prices
are not overwritten.

CCLG, linen, ice and staffing are linked planning tasks. They do not yet issue
standalone supplier POs. There is no direct CaterSOFT sign-in integration.

## Deployment

The existing internal live GitHub workflow applies the additive 0009 D1 migration
before loading the Worker. Use the repository's normal test and deployment flow.
Rollback to the previous Worker is compatible with the additive tables.
