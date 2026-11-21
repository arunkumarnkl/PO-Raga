# Ragasaan Operations Studio — approved dashboard design system

**Status:** implemented in the review branch; no production cutover until Menu Studio migration is complete and CI passes.

## Single experience

- Signed-in users land on the **Operations Dashboard**. The legacy top ribbon is kept in the DOM as the internal action target while the visually unified sidebar takes over navigation.
- Use **one fixed sidebar**, one page header and a consistent dark navy / warm-gold palette for Dashboard, Planning, Drinks PO, CCLG, Linen, Furniture, Ice, Staffing, Reports, Unit & Stock and Master Settings.
- The sidebar/module visibility is driven by the current PO-Raga `can()` permission matrix. Hidden navigation is *not* the security boundary; every D1 API retains its backend authorization checks.
- The Menu Studio module is **not a link to another Worker**. The full legacy designer and event data remain in migration; its unified Master Settings dish/configuration editor has been staged.
- Client invitation links remain on the original Security Worker until new event-scoped invitation validation is tested.

## Theme tokens

Main theme stylesheet: `web-migration/live/public/operations-theme.css`

| Token | Value | Usage |
|---|---|---|
| `--ops-bg` | `#0b1221` | Overall workspace |
| `--ops-sidebar` | `#121d30` | Fixed module navigation |
| `--ops-surface` | `#152033` | Cards and panels |
| `--ops-surface-2` | `#1b283d` | Elevated panels |
| `--ops-line` | `#304057` | Form/table borders |
| `--ops-gold` | `#f2c96e` | Selected nav, icons, primary emphasis |
| `--ops-text` | `#f5f6f9` | Body copy |
| `--ops-muted` | `#b4c0d2` | Secondary copy |

**Contrast:** Keep text legible against dark backgrounds; do not reuse old purple light-mode labels when they become low-contrast. Preserve printable white backgrounds in `@media print`, especially the PO and Planning print layouts.

## Compact control density (approved)

The entire signed-in web app uses **one density system** in `operations-theme.css`, not separate oversized inputs per app:

| Control | Desktop target | Notes |
|---|---|---|
| Form inputs / selects | 29px tall | 12px text, 3px × 7px padding, compact labels |
| Standard buttons | 29px minimum | Clear text, consistent spacing |
| Dense table inputs | 26px tall | For inline Products, supplier routing and PO quantities |
| Checkboxes / radios | 15px square | Horizontal planning types, not tall stacked fieldsets |
| Table body | 11px text | 4px × 7px cell padding |
| Compact textareas | 50px minimum | Multi-line content still grows naturally |
| Advanced Menu Studio config editor | 125px minimum | Only visible when intentionally expanded |
| Mobile / touch inputs | 32–36px tall | Preserve accessibility and reliable tapping |

**Density safeguards:** Never hide validation messages, cut off ingredient/product names, remove units, shrink the print/PDF templates or break form labels. Inputs in supplier/warehouse views use responsive stacking where width is insufficient. Reuse `--ops-control-h`, `--ops-control-font`, `--ops-table-y`, `--ops-table-x` for future modules. Do not add standalone large control CSS to each section.

## Dashboard controls and real data

- KPI Events This Week and upcoming event rows come from authenticated `GET /api/planning`, which already filters planners to allotted events.
- Pending PO count/recent saved orders come from authenticated `GET /api/po/orders`, which respects ownership/assignments.
- Menu approval count comes from `GET /api/menu/admin/overview` **only after a committed menu data import**, otherwise the dashboard displays an unavailable marker instead of a fake zero.
- Staffing KPI is only shown when event staffing status fields are populated. No guessed percentages or fake health summaries.
- Date/venue/search filtering works on the already-authorised records, never over a global unfiltered events array.
- The dashboard concept image has illustrative event names/counts only; these values are not code constants.

## Modules and structure

- `operations-dashboard.mjs`: filters, accessible KPIs, navigation and recent activity, no backend writes.
- `operations-theme.css`: presentation. Fixed sidebar on desktop; bottom nav on mobile. Supplier/unit PO groups stack when the sidebar leaves insufficient width, preventing product-name clipping.
- `admin-menu-ui.mjs`: Menu Studio master editor (dishes, Contains, May contain, dietary labels), configuration forms and role-permissions entry.
- `menu-admin.mjs`: backend permission+CSRF gate, revisions and audit history for Menu Studio master edits, using the existing PO session.
- `permissions.mjs`: Menu Studio event menus, master dishes, templates, client designs and global admin feature keys.
- Existing Planning/PO files retain their business calculations and master data sources.

## Non-regression requirements

1. Preserve role/assigned-event scope. A planner must never see another planner's event, menu or order in dashboard counts or drill-down views.
2. Preserve original PO forms, saved drafts, Word output, CCLG crate quantities and stock availability.
3. Do not reintroduce old separate Menu Studio login prompts through a cross-Worker iframe or redirect.
4. Do not create hard-coded Products or dish lists; Menu Studio and PO master data remain database-backed.
5. No production deploy, D1 table deletion, D1 seed, legacy Worker retirement or client-link redirection before migration parity and browser regression approval.
