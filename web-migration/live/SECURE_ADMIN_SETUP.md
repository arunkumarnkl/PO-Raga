# Ragasaan PO — Secure Admin setup (LIVE MIGRATION BRANCH, STAGING ONLY)

## Implemented
- One-time administrator creation at `POST /api/setup/admin` requiring a 32+ character **Cloudflare Worker secret** `ADMIN_SETUP_KEY`. No default username or password is provided. Admin registration is locked by D1's unique singleton after the first success.
- 14–128 character passwords; random salt + PBKDF2-SHA256 (310,000 iterations). Existing 260,000 iteration hashes can be verified and upgraded on password change.
- D1-backed session table storing only a SHA-256 hash of the browser session token; Secure/HttpOnly/SameSite=Strict cookie scoped to `/api`; session expiry 8 hours.
- Origin checking for all mutations, session-specific CSRF token on authenticated writes; Admin permission checks **in the Worker**, not just frontend.
- 6 failed logins per 15-minute IP + username bucket, hashed with a configured secret.
- Admin can create Standard user, Bartenders and Admin accounts, change roles, reset others' passwords; all newly created accounts must change their temporary password at first login.
- Account password changes revoke all sessions; changing another user's role or resetting their password revokes their sessions.
- D1 event audit log for account operations; no passwords/tokens recorded in audit table.
- Staging-only setup/login/Admin UI with static security headers.
- Unit/integration-style tests for password hashing, initial setup, login, CSRF, roles and forced password reset.

## Not yet live
**This is not the full Ragasaan PO app.** No real ingredient/recipe/customer data is served; calculations, saved PO, supplier profiles, images and production DOCX exports are not integrated. Cloudflare D1 resources and credentials must be provisioned by the account owner before any staging deployment. Do NOT point the production PO hostname at this Worker or retire Streamlit.

## Simplified GitHub Actions staging setup (recommended; do not share secret values)
1. Create a **NEW empty** Cloudflare D1 database named `ragasaan-po-live-staging`. Do not point this migration at any existing Menu Studio database.
2. In repository **Settings → Secrets and variables → Actions**, retain the existing `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`, and add three new repository secrets:
   - `RAGASAAN_D1_STAGING_ID` = the D1 database UUID from Cloudflare.
   - `RAGASAAN_ADMIN_SETUP_KEY` = new independent random secret of at least 32 characters.
   - `RAGASAAN_AUTH_RATE_SECRET` = a **different** independent random secret of at least 32 characters.
3. To generate each independent secret locally, use `python -c "import secrets; print(secrets.token_urlsafe(48))"`. Do not reuse the Cloudflare API token as a setup secret.
4. The Cloudflare API token must be permitted to deploy a new Workers script and apply D1 migrations. Depending on token type, this may require Workers product Admin plus D1 Edit/Write permissions. Keep its scope to your selected account. See the Cloudflare permissions guide.
5. After PR review, the workflow `.github/workflows/deploy-po-auth-staging.yml` can be run manually from the **main branch** (after merging). Enter exactly `STAGING_ONLY` in the required confirmation field. It runs tests, applies only the new staging D1 migration, deploys the **ragasaan-po-live-staging** Worker and installs the two Worker secrets.
6. The deployment creates a **separate staging website**, not a replacement for either the current Streamlit app or the Cloudflare wizard preview. Open the site and register the first Admin using the one-time setup key. After success, remove/rotate the setup key and keep the rate-limit secret stable.

The manual workflow is **not run automatically** and is not available as a main-branch Actions workflow until it is merged. The code and tests are in a draft PR at this stage.

## Alternative local Wrangler staging configuration (do not share secret values)
1. In Cloudflare, create a new D1 database called `ragasaan-po-live-staging`. Keep its database ID private to your administration workflow.
2. Copy `web-migration/wrangler.live.example.toml` to a LOCAL, non-committed `web-migration/wrangler.live.toml` and replace `REPLACE_WITH_CREATED_D1_DATABASE_ID` with the new D1 ID.
3. Generate independent long secrets using a trusted local terminal, e.g. `python -c "import secrets; print(secrets.token_urlsafe(48))"`. Store them with Cloudflare Wrangler secrets under **ADMIN_SETUP_KEY** and **AUTH_RATE_SECRET**. **Never add them to repository code, commits, GitHub issues or chat.** Do not reuse the Cloudflare API token.
4. From `web-migration/`, run `npx wrangler d1 migrations apply ragasaan-po-live-staging --remote --config wrangler.live.toml` only after confirming the database is an empty STAGING database. Wrangler applies remote migrations transactionally and creates a backup. Do not apply this to another D1 database.
5. Run `npm test`, then deploy the Worker using `npx wrangler deploy --config wrangler.live.toml` after verifying bindings and secrets. The worker name is intentionally `ragasaan-po-live-staging`, not the production Worker.
6. Open the staging URL, create the first administrator by entering the one-time setup key, your chosen username and a strong password. The key must not be logged or persisted in the browser.
7. After first Admin creation, remove or rotate **ADMIN_SETUP_KEY** in Cloudflare. Further bootstrap attempts will still be rejected because the D1 singleton is already set. Keep **AUTH_RATE_SECRET** stable to preserve rate-limit buckets.
8. Test sign-in, sign-out, wrong password throttling, creating Standard/Bartender accounts, forced temporary-password changes, CSRF rejection and server-side Admin restrictions before any wider rollout.

## Production cutover blockers
- Full parity with legacy `po_logic.py`, `po_v2_logic.py`, `po_v3_logic.py`, `po_v34_features.py`, `po_v35_features.py` using the current master datasets and guest-band matrix.
- Secure D1 import of all master tables with backups; initial `database/users.json` has ONLY a header row and no users. Accounts must be provisioned in the new secure auth database.
- Venue/supplier contacts, recipe images/company logo, saved PO with unique number and revision trail, session-wise quantity overrides, live supplier assignments, VAT, and complete production DOCX exports.
- Worker-level authorization for every future recipe, PO and Admin master-data API. Static browser files MUST never contain the private GitHub data tables, API token, or password hashes.
- Staging browser/security/accessibility tests; production permissions review, MFA/Cloudflare Access assessment, rollback plan, owner acceptance.

## Useful API
`GET /api/setup/status`: whether Admin is configured.
`POST /api/setup/admin`: one-time bootstrap; `X-Admin-Setup-Key` header, JSON username/password.
`POST /api/auth/login`: session cookie + CSRF return.
`GET /api/auth/me`: current username/role/reset flag + CSRF.
`POST /api/auth/password`: old/new password; requires CSRF.
`POST /api/auth/logout`: invalidates session; requires CSRF.
`GET /api/admin/users`: Admin only.
`POST /api/admin/users`: Admin, CSRF; create account with initial reset.
`PATCH /api/admin/users/:id`: Admin, CSRF; update role, revoke target sessions.
`POST /api/admin/users/:id/reset-password`: Admin, CSRF; set reset flag and revoke target sessions.

The existing Cloudflare `ragasaan-po-wizard-preview` deployment is deliberately separate and unchanged by this branch.
