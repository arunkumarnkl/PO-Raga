# Raga Hub

The Hub is an additive workspace on the existing Operations Studio dashboard. It uses the current sign-in, permission checks and existing module navigation. It does not replace the PO, planning, staffing, finance, menu or drinks engines.

## Scope

The enquiry register records client details, proposal status, a manually entered proposal amount, marketing consent evidence and an optional link to an existing planning event. An accepted, unlinked record can create a draft Planning event and Event Sheet after the user reviews the date, venue and sessions. Conversion uses the existing Planning validation and a guarded transaction to link the records. Existing events can also be linked manually. The register does not issue invoices, send proposals, or generate priced proposal documents. Tasting and client collaboration remain in the existing Event Sheet.

The takeaway register tracks collection details, item quantities, manually entered unit prices, calculated totals and payment status. Payment status is recorded manually and does not initiate payments or create invoices. Prices and totals have no automatic VAT adjustment.

Admin/OPM and GM accounts with Planning access can view the register. Planners with Planning access see their own records and only their authorised events. Writing requires Planning edit permission and CSRF validation. Other roles cannot access the API. The existing role policies govern the destination modules.

## Installation and verification

1. Use a clean checkout of the feature branch with Node 22 or later. Run `npm ci`, `npm test` and `npm run build:unified -- production`. These commands build and test locally.
2. For a fresh local test database, apply the existing migrations in repository order, including `20261229_hub_register.sql` and `20261229b_hub_workflows.sql`. For an existing database, verify its migration history first. The new migrations create Hub tables, indexes and a conversion guard trigger. They do not alter existing tables.
3. Test sign-in, role isolation, concurrent edits, mobile layout, existing module navigation and the existing calculation and export suites using synthetic records.
4. Before any production release, verify the exact Worker and D1 bindings, take and verify a private D1 backup and preserve R2 assets and secret recovery. Review migration status and use the existing guarded release runbook. No deployment, migration, seeding or data import is performed by this change.

Do not copy live customer data into test environments. Existing records are not automatically copied into the new register. Reconcile any existing CRM or proposal records before entering them to avoid duplication. A production release needs a reviewed retention and consent process for the new personal data.
