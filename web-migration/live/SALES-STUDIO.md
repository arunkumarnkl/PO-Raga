# Event proposals on staging

Apply migrations/20261223_sales_proposals.sql before migrations/20261223c_sales_studio.sql to the proposal staging database. Both scripts are idempotent. Rebuild embedded assets with the existing staging build. Keep the existing Sales, client review, D1 and private R2 bindings. No production routing or Stripe live keys are used.

Open **Admin → Company → Event proposal settings**, or **Event proposals → Settings · Event proposals**. Enter approved contract wording and payment conditions before issuing invitations. Set percentages, calendar offsets and the invitation lifetime. The booking milestone defaults to the date the plan is calculated. Past milestones are moved to that day. Recalculate after changing dates or prices and review the actual amounts before sharing. Admin updates leave existing proposal terms intact. Sales can edit individual unsigned drafts.

The booking URL should point to a managed appointment calendar. Leaving it blank hides the link. Social profiles use HTTPS. English and Hindi navigation are included. Admins can add or edit translated labels. Review all wording before client use. Legal terms, individual messages and catalogue data remain in their supplied language.

Choose media approved for the client. Only company introductions and matching venue media are suggested automatically. Review the order and hide unwanted clips before sharing. Personal welcomes require manual selection. The document centre prints the signed revision from the original signature record. Pro forma invoices and receipt previews are staging documents.

## Reminders

Sending defaults to off. A staging Cron Trigger (for example, hourly at minute 5), connected Gmail account, MENU_STAGING_ENABLED=yes, matching staging origin, MENU_CLIENT_REVIEW_ENABLED=yes, SALES_REMINDERS=yes and the admin email switch are all needed. Use controlled test addresses on staging. Settings apply to current invitations. Grant send access only once approved. No catch-up sends run for prior calendar days. Monitor the Sales history for failed or pending attempts. Submitted means Gmail accepted the request. It does not guarantee inbox delivery. Review ambiguous attempts manually before any resend.

Share a fresh invitation for older cases. Existing links expire after their original validity period. Reminder links include the invitation token and never the separate access code. A revoked or expired invitation stops sends. Once daily per case and campaign, reminders use UK calendar dates. Payment notices require a signature and use the next unpaid instalment, including accepted add-ons. Menu and package reminders stop on the first corresponding submission. Guest count submission records a request for Sales review and does not change agreed quantities. Pause or suppress individual campaigns and edit deadlines in the Sales workspace.

Engagement history records the first occurrence per action per UK day. Disabling activity stops new entries. Existing records are retained. Review retention and client-facing notices before any rollout.

## Meal attendance

Confirm each meal separately in Guest numbers. The same guest can attend multiple meals, so counts are never added into a headcount for the event. Each submission appears in Sales review with differences from the proposal. Sending choices and counts together creates two review entries in one revision. Sales can reply to each entry separately.

The latest complete submission stops guest reminders. Changes to the event date, venue ID, meal names, order, meal halls or agreed quantities in an unsigned draft require fresh confirmation. Earlier submissions remain in the review history. Signed copies retain the counts submitted at signing. Planning continues to use agreed quantities until staff update them separately.
