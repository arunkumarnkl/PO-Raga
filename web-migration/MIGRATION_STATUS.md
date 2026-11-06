# Ragasaan PO: Cloudflare conversion (draft — not deployable)

## Safety and scope
- Original Streamlit Python application is untouched on main.
- This branch contains a responsive *preview* and selected pure calculation functions, **not a working replacement**.
- No GitHub token, user database, real inventory data, or production password is embedded in the frontend.
- The source repository was observed as **public** on 2026-11-06. Audit committed history, rotate any exposed credentials, and move private data to a protected store before rollout. A repository name ending in "private" does not make it private.
- Do not publish this preview at the existing production hostname or connect it to a real purchasing workflow.

## Required parity gates before launch
1. Port and test **every** PO_Rules expression and quantity basis, with strict expression parser rather than eval; breakfast/lunch/dinner, package selection, small water, table juice and quantity overrides.
2. Alcohol guides (guest bands, service splits, manual overrides, beer 24/case, wine six-bottle guide -> bottle PO) against the Python engine with identical fixtures.
3. Ingredient mappings, source overrides, case factors, yield, garnish, glassware, pricing, VAT, exact rounding, source grouping and per-meal edits.
4. Secure Workers API: server-side sessions, CSRF protection, role gating for Admin/User/Bartender, PBKDF2 legacy password verification/migration, password reset. **Never** move live users.json or secrets into static assets.
5. Protected D1 schema, import/export with backup and dry-run validation, migration rollback, conflict resolution and transactional writes; consider R2 for recipe images/logo.
6. Word DOCX export parity (category headings, supplier/contact, inventory and two-column meal breakdown) checked with rendered output.
7. Browser acceptance testing, security review and production decision. Only then deploy Cloudflare Worker and switch URLs.

## Current preview
- Open web-migration/index.html via a local static server. Run `cd web-migration && npm test` for pure-calculation unit tests.
- Preview uses exclusively *synthetic* data and disables auth, real database edits, recipe access and Word export pending backend integration.
- This must remain a **draft PR** until all above gates pass.
