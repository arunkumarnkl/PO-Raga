# Ragasaan PO Cloudflare migration — Draft PR #1 (NOT DEPLOYABLE)

## New four-step UI prototype
1. **Event Details:** venue, date, contact, selected meal sessions and guest counts, packages.
2. **Drinks & Alcohol:** searchable demo recipe and product catalog; add/remove rows instead of 20 empty inputs.
3. **Review Quantities:** consolidated demo supplier table, calculated vs edited quantity, source selector and running totals.
4. **Generate PO:** sample supplier-grouped preview, delivery details, print preview and **SAMPLE-only Word DOCX** download.

- The UI is colourful, compact and mobile responsive. Pure JS tests cover preferences, validation, quantity/source overrides, sample recipe yield, and ZIP/DOCX structure.
- Example preferences (venue, package choices, source overrides and supplier mapping) are remembered **locally in that browser**, without saving event names or personal contacts. They are **not authenticated, synced between devices or suitable for production data**. Production implementation must use user-scoped D1 defaults.
- The saved supplier names are demo mappings. Backend supplier profiles, live access control and source validation are still missing.
- The current demonstration calculation is deliberately **not** your actual PO guide. The sample DOCX is **not** the complete supplier-facing Word export.

## Security
- Repository visibility was re-checked and confirmed **private** after the initial scaffold.
- Application tokens and user records must never be moved into the static browser bundle.
- Existing Streamlit application is unchanged. Migration work stays on `feature/cloudflare-po-migration`; draft PR remains unmerged.
- The repo was previously public. Audit commit history and rotate credentials if any secrets were ever exposed.

## Outstanding release blockers
1. Complete full Python-to-JavaScript **parity** for quantity_basis, PO_Rules formulas, meal splits, table juice, small water, packages, alcohol matrix/guest bands/service periods, manual overrides and exclusions. Test equivalence with the Python code using representative master data and edge cases.
2. Implement Cloudflare Workers **server-side auth** with Admin/User/Bartender permissions, authorization on every API route, session protection, CSRF and rate limiting.
3. Implement protected **D1** schema, transactional master data import/export, supplier profiles, per-user settings, versioned backups and write conflict handling; use R2/appropriate secure assets for logo and recipe images.
4. Implement all existing Recipe Book, Admin maintenance, source-specific order pages, inventory, meal breakdown, costs/VAT and supplier contact details.
5. Produce complete Word export with the original document's layout and stock-count sheets, then **render and compare** against the original Python DOCX on identical fixtures (including logos and multipage cases).
6. Complete browser accessibility, mobile, authenticated write, concurrency, security and production deployment tests; secure final approval before merge/deployment.

## Testing
Run `cd web-migration && npm test`. CI: `.github/workflows/web-migration-tests.yml`.

**DO NOT MERGE OR DEPLOY until all release blockers and acceptance tests are resolved.**
