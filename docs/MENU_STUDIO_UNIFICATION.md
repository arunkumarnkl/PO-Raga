# Menu Studio → PO-Raga — unified application migration

**Status: staged foundation only — not merged, not deployed, not migrated.**

## Authoritative destination
- Destination repository: `arunkumarnkl/PO-Raga`.
- Preserve the *existing* live PO-Raga Cloudflare Worker and D1 database. The root `wrangler.toml` is for local development, not production.
- Preserve the existing PO authentication, session cookies, role policies, Weekly Planning event assignments, POs, supplier masters and audit trail.
- Menu Studio becomes a fully integrated module of this Worker, **not an iframe or an external linked application**.
- Do not introduce a third production repository, a new D1 database, or shared credentials in frontend code.

## Source systems (read-only until verification)
- Menu Studio repository: `arunkumarnkl/Menustudio`.
- Static frontend Worker: `menustudio` (`menustudio.arunkumarnkl.workers.dev`).
- Separate authenticated Security API Worker: `ragasaan-security-api`.
- Source D1: `ragasaan-menu-db`.
- The source's `security/fixtures/production-schema-20261110.sql` is a *historic screenshot transcription*, **not** proof of the live schema. Inspect live D1 tables and columns before exporting, backfilling, or turning off services.
- The Menu Studio source includes public static assets, a dedicated security client, all menu print layouts, allergen/dietary features, client invitations and D1-backed events.
- Do not copy legacy `users`, password hashes, `auth_sessions`, admin tokens, or secrets into PO-Raga.

## Implementation stages
1. **Inventory/backup:** capture exact deployed Worker and git commit for each system; export both D1 databases; take Cloudflare Time Travel bookmarks; confirm legacy counts, foreign keys, storage of themes/borders/QR and client invitation expiry/revocation.
2. **Additive PO schema:** apply `0019_menu_studio_foundation.sql` to a test D1 copy first. This stage creates `ms_*` namespaced tables and does not change existing PO tables.
3. **Identity mapping:** map historical Menu Studio users to authenticated `auth_users.id` only with manual verification. Store mappings in `ms_user_mappings`. Never automatically equate email/name or transfer password hashes. Resolve Chef role explicitly.
4. **Event reconciliation:** retain original Menu Studio event ID and `event_json`. Map `ms_events.planning_event_id` to a verified Weekly Planning event ID, never by venue/date alone. Keep unmatched historical events admin-only until reconciled.
5. **One API and permissions:** implement PO-authenticated routes for menus, print settings, allergen master access, client invitations and design approvals. Validate authorization on every request. Planners can only read/write menu records whose mapped Planning event they are allotted; admin handles unmapped events. An invitation token grants access to its own event design, never to staff menus, operations, or other client events.
6. **Full UI integration:** bring over Menu Studio frontend, Basic/Pro, themes, A4/A8/fold tags/table menu, allergen/dietary summary, graphics, client preview, all static assets and PDF/print into the PO-Raga build. Replace legacy cross-origin security API calls with unified authenticated routes. Match existing Planning navigation/theme and shared event details. **Do not launch a tab pointing to the old Worker**.
7. **Client-link continuity:** preserve old host/client links until the replacement route validates hashed tokens and permissions; change old client URLs to a compatible transition/redirect only after verified. Do not expose raw invitation tokens in exports or logs.
8. **Parity/release:** verify role/assignment isolation, Menu Studio print/PDF output, client approvals, legacy event counts, allergens, PO/CCLG/staffing behaviour and all tests. Compare source/destination row counts and event JSON checksums. Merge and deploy only after these gates. Keep source Worker and D1 as rollback/read-only before retirement.

## Data mapping

| Source Menu Studio table | Target | Migration rule |
|---|---|---|
| `users` | `ms_user_mappings` → `auth_users` | Verified identity relationship only; no password/session import |
| `events` | `ms_events` | Preserve ID, raw event JSON, status, dates and historical owner; link Planning ID only once validated |
| `client_links` | `ms_client_links` | Preserve hashes, expiry/revocation and event scope; keep source service until client API parity |
| `design_submissions` | `ms_design_submissions` | Preserve history, revisions and review status; remap reviewer to PO user only when verified |
| `app_settings` | `ms_settings` | Namespaced settings; never overwrite PO settings |
| `audit_log` | `ms_audit_log` | Preserve legacy audit separately; review actor identity mapping |
| Additional live tables | Not yet defined | Inventory first; create additive migration before moving these |

## Access / visibility invariants
- All menu records are private by default. There is no unauthenticated event browse/search.
- PO role policies and server authorization are the single staff access authority; do not rely on hidden UI buttons.
- Planner event visibility must respect assigned Planner/owner IDs from Planning. Editing a menu must require `edit` permission, not just `view`.
- Admin Settings and account management remain Admin-only.
- Clients access one specific design through a short-lived, revocable invitation; unauthenticated clients never receive PO, staffing, allergen administration or other-event data.
- A legacy Menu Studio user with no verified PO account mapping is not silently provisioned as staff.
- No hardcoded product/menu items: the existing Menu Studio master/allergen data and PO Products remain database-driven and separately permissioned.

## Rollback conditions
Do not disable either legacy Worker or delete/archive the live source D1 until the combined PO-Raga Worker is tested with migrated data and approved. A GitHub merge does not by itself migrate D1; a D1 migration does not by itself migrate records or client login. Never silently seed production.
