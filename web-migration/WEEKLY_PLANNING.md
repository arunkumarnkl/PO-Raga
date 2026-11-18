# Ragasaan Weekly Planning

Open **Planning Sheet** from the authenticated purchase-order workspace. The planning
period is independent of the event date. Moving an event does not change its date or
delete or recalculate a previously saved PO. The week starts empty where the D1
schema has no planning data yet. No fake users, venues, orders or stock are seeded.

## Roles

- Existing **Admin** accounts have Operations Manager access.
- In **Planning access**, an Operations Manager can give an existing Standard account
  **Director** access (edit the planning sheet only) or **Planner** access (view the
  planning sheet only). Removing this restriction restores the existing PO permissions.
- Standard accounts without an explicit planning-only assignment retain their existing
  PO permissions and can view the planning sheet. Bartenders have no planning access.
- A shared period link still requires sign-in.

## Process

1. Choose or create a planning period. Enter events and session headcounts manually.
   As an option, an Operations Manager can review a booking sheet import, match venues
   and planners, then individually skip, add or merge its rows. New venues must first
   be created in the existing PO venue master.
2. Use the staffing, facility, linen, ice and CCLG cells to record what is required or
   assigned. The plan keeps the Friday staffing, Monday drinks and Tuesday Unit
   milestones visible. The in-app overdue labels do not send emails to suppliers.
3. Choose **Drinks Pkg**, set the package per session and select **Save packages & open
   Build PO**. The builder opens with the event number, date, venue, halls, contact, meal
   headcounts and package selections filled in. For a linked PO with updated planning
   details, it loads those details for review without discarding PO items or quantity
   overrides. **Open saved PO as-is** shows the saved draft. **Save packages only**
   stays on the planning sheet. Nothing is written to the PO until **Preview & Save**.
4. **Stock & orders** compiles quantities from saved POs and Unit extras. Missing stock
   counts are distinct from zero. Stock is committed once in event-date order by
   product and purchase unit. Route selected product lines or the whole PO using the
   existing builder and save. The warehouse shortage list can be printed.
5. In the event's **Drinks Pkg** cell, confirm the saved PO revision for Unit dispatch.
   In **From Unit**, prepare and print the weekly matrix or event-by-event pages.
   Add CCLG from Unit or manual accessories on the event. Mark printed after confirming
   the physical or PDF print. Updated PO revisions invalidate earlier confirmations.
6. **Build PO** also prints a weekly internal copy of saved Drinks POs. Existing **Stored
   POs** supports navigating by date and venue, including supplier Word downloads.

Existing venue records can be linked to availability, hire type, hall and tier profiles.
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
