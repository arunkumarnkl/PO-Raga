# Menu Studio complete integration — local-first acceptance gates

## Current state (source inspection on 25 November 2026)

The PO-Raga Menu workspace currently renders imported/historical menu data as read-only text through `operations-menu-archive.mjs`; it does not include the working 423 KB menu builder / preview / print engine.

The original Menu Studio frontend contains **25 exact static build assets** from `arunkumarnkl/Menustudio` (`main`, commit `63943faf6744b8e7794340fe5209d193d63a1183`). They are copied bit-for-bit into `integrations/menu-studio-original` as a migration snapshot and intentionally **not served**, bundled or deployed.

The separate `ragasaan-security-api` Worker and `ragasaan-menu-db` D1 own original Menu Studio authentication, cloud event save/reload, client links and master publishing. Its original `security-app.js` calls that API directly using its own bearer token in sessionStorage. PO-Raga uses its own authenticated cookie and different D1. No one-to-one unified session can be claimed without an adapter + role review.

## UX target

- Dedicated **Products** sidebar tab. Inside: **Catalogue & Availability** and **Smart Routing** (Admin-only); existing product IDs, source selection, warehouse availability and purchase calculations unchanged.
- Dedicated **Menu Studio** workspace: **Event Details**, **Quick Menus / Pro Builder**, **Special Requests**, **Styling & Graphics**, **Print Studio**, **Event Allergen Summary**. Preserve the source's original layout / CSS and live renderer as the reference implementation, not a new text-only substitute.
- Show the original **seven formats**: A4 Menu, Live Station A4, Table Menu Card, A8 Tags, FoldTags, A6 Tags, Canapé Labels. Preserve combined print/PDF, accurate page overflow, logos/QR and per-page sizing rules.
- Integrate admin master dish management, allergens, may-contain, dietary / V-VG, event-level editing, Excel import review and AI border/design gallery with existing role permissions. Preserve any client design approvals and event versions.

## Migration phases

1. **Source parity preservation**: SHA-check all 25 assets; capture original page tab/format contracts; compare with current PO-Raga API. **Done: source snapshot committed to development branch; not a running integration.**
2. **Isolated Designer frontend**: make original full renderer load under PO-Raga **local-only** environment. Avoid static asset collisions; use relative asset base with original index, CSS and JS intact. Do not serve unfinished UI from production.
3. **Authentication adapter**: remove dependence on separate Menu Studio login by implementing compatible endpoints against PO-Raga's existing session, CSRF and server-side `menuEvents/menuMaster/menuTemplates/menuClients/menuAdmin` permissions. Verify Admin / assigned Planner / Client / Kitchen role differences and client tokens. Do not weaken original Security API or proxy bearer credentials into client JS.
4. **D1 reconciliation**: back up both D1 databases; map original event IDs, assigned Planning events, saved menus, master dishes, themes and client approvals with preview/audit. Maintain original records and ID mapping; avoid automatic destructive migration or seed/re-import to live.
5. **Functional parity**: compare Basic/Pro builder, sessions/courses, dish instant search, allergens + may-contain, dietary logos, events, meal defaults, design gallery, client approval and Word-free print/PDF against original service using representative event fixtures.
6. **Print parity**: browser screenshot/PDF tests for all seven layouts, A4 Event Allergen & Dietary Summary, wedding/table card QR/logo and multi-page overflow. Preserve preview/print/PDF alignment, copies per format, and original event-only preprint edits. Reconcile page settings with published original.
7. **Local UAT and staged validation**: `npm test` and direct browser testing across Admin / Planner / Kitchen / Client permissions, before any production consideration. Keep original Menu Studio deployed and fully functional until explicit release approval.

## Release safety

- No production Cloudflare or D1 mutation from this work.
- Do not merge snapshot files into the existing Worker runtime or change API login just to make a UI appear complete.
- A link to the original designer is a **temporary operating path**, not an integrated replacement.
- Never mark full Menu Studio complete until both browser parity and authenticated event save/reload / approval / print gates pass.
