# CCLG product master reconciliation — review only
**Source:** repository `database/ingredients.json` and `web-migration/live/public/cclg-rules.mjs` on the Furniture routing fix branch (21 November 2026).

**Decisions updated from the user's review (21 November 2026).** This document records approved links, items to keep separate, and a review-pending item; it is **not a database migration**. Do not delete any product, change any ID/SKU, combine sizes, or update stock until the live D1 product master is checked. All approved links should become data-driven aliases/references to existing Products records, not duplicate product rows or code-level hard-coded SKUs.

Counts: 59 CCLG rows; 11 existing links awaiting D1 verification; of the 11 reviewed candidates, **7 approved links and 4 keep separate**; 1 duplicate PO reference; 36 previously proposed new product records. The four keep-separate decisions will require checking for distinct products in live D1 before creating any missing records.

| CCLG ID | PO category | CCLG item | Existing master candidate | Proposal | Note |
| --- | --- | --- | --- | --- | --- |
| C100b | Crockery | Remikens/Dessert Bowl | Ramekins (SKU 360003) | Approved link | User confirmed same physical product; preserve Ramekins SKU 360003 and CCLG reference. |
| C100c | Crockery | Condiment Bowl - Chutney | Bowls (SKU 360004) | Keep separate | User confirmed Chutney Condiment Bowl is a distinct physical product; do not link to Bowls SKU 360004. Check live D1 before creating a new product SKU. |
| C100a | Crockery | Chutney Platter With 2bowl Set |  | New product | No exact existing product in repository snapshot |
| C101 | Crockery | 6' Plates |  | New product | No exact existing product in repository snapshot |
| C102 | Crockery | 8' Starter Plate |  | New product | No exact existing product in repository snapshot |
| C103 | Crockery | 11' Dinner Plates |  | New product | No exact existing product in repository snapshot |
| C104 | Crockery | 9' Dessert Plates |  | New product | No exact existing product in repository snapshot |
| C105 | Crockery | Charger Plate |  | New product | No exact existing product in repository snapshot |
| C110s | Cutlery | Forks Starter |  | New product | No exact existing product in repository snapshot |
| C111s | Cutlery | Forks Main |  | New product | No exact existing product in repository snapshot |
| C112s | Cutlery | Forks Dessert |  | New product | No exact existing product in repository snapshot |
| C113s | Cutlery | Knives Starter |  | New product | No exact existing product in repository snapshot |
| C114s | Cutlery | Knives Main |  | New product | No exact existing product in repository snapshot |
| C115s | Cutlery | Spoon Main |  | New product | No exact existing product in repository snapshot |
| C116s | Cutlery | Spoon Dessert |  | New product | No exact existing product in repository snapshot |
| C117s | Cutlery | Teaspoon |  | New product | No exact existing product in repository snapshot |
| G100 | Glass Ware | Hi-Ball/Slim-Jim Glasses | SlimJim Glass (40) (SKU 180005) | Approved link | User confirmed SlimJim Glass SKU 180005; preserve existing 40-per-rack quantity. |
| G101 | Glass Ware | White Wine Glasses | Wine Glass (15) (SKU 180003) | Keep separate | White Wine Glasses require their own product; do not link generic Wine Glass SKU 180003. |
| G102 | Glass Ware | Red Wine Glasses | Wine Glass (15) (SKU 180003) | Keep separate | Red Wine Glasses require their own product; do not link generic Wine Glass SKU 180003. |
| G103 | Glass Ware | Champagne Glasses | Champagne Glass (33) (SKU 180006) | Link existing |  |
| G104 | Glass Ware | Cocktail/Lassi Glass | Cocktail glasses (SKU 180009) | Approved link | User confirmed Cocktail Glasses SKU 180009; retain recorded pack size. |
| G105 | Glass Ware | Coupe Glass |  | New product | No exact existing product in repository snapshot |
| G106 | Glass Ware | Rock Glass | Whisky Tumbler (15) (SKU 180001) | Approved link | User confirmed Whisky Tumbler SKU 180001; G111 also refers to this product; avoid duplicate master SKU and review quantity consolidation by hall/session. |
| G107 | Glass Ware | Moscow Mule Glass |  | New product | No exact existing product in repository snapshot |
| G108 | Glass Ware | Hurricane Glass | Hurricane Glass (15) (SKU 180008) | Link existing |  |
| G109 | Glass Ware | Sling Glass |  | New product | No exact existing product in repository snapshot |
| G110 | Glass Ware | Martini Glasses | Martini Glass (12) (SKU 180002) | Link existing |  |
| G111 | Glass Ware | Whiskey Glasses | Whisky Tumbler (15) (SKU 180001) | Link existing |  |
| G112 | Glass Ware | Shot Glasses | Shot Glass 50pc (SKU 180007) | Link existing |  |
| G113 | Glass Ware | Pint Glass - For Draught Beer |  | New product | No exact existing product in repository snapshot |
| SG10 | Service Gears | Water Jugs | Water jugs (SKU 360005) | Link existing |  |
| SG11 | Service Gears | Small Bar Trays | Trays (SKU 360006) | Approved link | User confirmed Trays SKU 360006; retain CCLG Small Bar Trays label as alias. |
| SG12 | Service Gears | Ice Bucket |  | New product | No exact existing product in repository snapshot |
| SG13 | Service Gears | Wine Bucket |  | New product | No exact existing product in repository snapshot |
| SG14 | Service Gears | Table Number  Stand |  | New product | No exact existing product in repository snapshot |
| SG15 | Service Gears | Table Numbers | Table numbers (SKU 360008) | Link existing |  |
| SG16 | Service Gears | Bottle Bin With Wheels |  | New product | No exact existing product in repository snapshot |
| SG17 | Coffee/Tea | Teacups |  | New product | No exact existing product in repository snapshot |
| SG18 | Coffee/Tea | Sauces |  | New product | No exact existing product in repository snapshot |
| C117S | Coffee/Tea | Teaspoon | CCLG C117s | Shared reference | Same teaspoon product used in a different PO section |
| SG19 | Coffee/Tea | Tea Pots/Flask | Tea / coffee flasks (SKU 360009) | Approved link | User confirmed Tea / Coffee Flasks SKU 360009; retain CCLG display name. |
| SG20 | Coffee/Tea | Hot Water Urns | Hot water urn (SKU 360010) | Link existing |  |
| SG21 | Coffee/Tea | Tea Coffee Urn | Hot water urn (SKU 360010) | Keep separate | Tea Coffee Urn is distinct from Hot Water Urn SKU 360010; create a separate product after live D1 check. |
| SG22 | Coffee/Tea | Milk Jug |  | New product | No exact existing product in repository snapshot |
| IC10 | Ice | Ice bags |  | New product | No exact existing product in repository snapshot |
| FR10 | Furniture | Druggets |  | New product | No exact existing product in repository snapshot |
| FR11 | Furniture | Floor Mate |  | New product | No exact existing product in repository snapshot |
| FR12 | Furniture | Table 6" |  | New product | No exact existing product in repository snapshot |
| FR13 | Furniture | Trestle Table |  | New product | No exact existing product in repository snapshot |
| FR14 | Furniture | Chivari Chairs |  | New product | No exact existing product in repository snapshot |
| LN10 | Linen | 132' Round |  | New product | No exact existing product in repository snapshot |
| LN11 | Linen | 90' X 90' |  | New product | No exact existing product in repository snapshot |
| LN12 | Linen | 90’ X 144’ |  | New product | No exact existing product in repository snapshot |
| LN13 | Linen | Napkin |  | New product | No exact existing product in repository snapshot |
| THALI | Warehouse | Steel thali | Thali (SKU 360001) | Approved link | User confirmed Thali SKU 360001; keep material/colour/type as product variety rather than changing SKU automatically. |
| KATORI | Warehouse | Katori | Katori (SKU 360002) | Link existing |  |
| WHITE | Warehouse | White bowls | White bowls (SKU 360011) | Link existing |  |
| COLOUR | Warehouse | Coloured bowls | Coloured bowls (SKU 360012) | Link existing |  |
| BOWLTS | Warehouse | Bowl-food teaspoons |  | New product | No exact existing product in repository snapshot |

## Key rules for any eventual approved merge
- Retain the existing product ID/SKU for approved matches, preserving stock, location, supplier, crate size, and price.
- Store CCLG row ID as an alias or relation to master product; do not remove the PO catalogue row or formulas.
- Keep category-specific item variations separate when product specification, capacity, size, finish, or pack differs.
- Keep `C117s` and `C117S` as distinct PO display references but point them at a single teaspoon product if confirmed.
- Warehouse additions include `Chivari Chairs`, but this version-controlled ingredients snapshot does **not** contain that product. Recheck live D1 before proposing a new SKU.
- Glassware crates must retain their known pack multiples; never turn a crate size into 1 through a name merge.
- The exact source data has old names, including `Remikens`, `Sauces`, `Floor Mate`, and `Table 6"`. Fix display names only after reviewing the intended physical items.

## User-reviewed decisions (21 November 2026)
- **Approved links (7):** C100b → 360003, G100 → 180005, G104 → 180009, G106 → 180001, SG11 → 360006, SG19 → 360009, THALI → 360001.
- **Keep separate (4):** C100c Chutney Condiment Bowl must not use generic Bowls SKU 360004; G101 White Wine Glasses and G102 Red Wine Glasses must not use generic Wine Glass SKU 180003; SG21 Tea Coffee Urn must not use Hot Water Urn SKU 360010.
- **Pending review (0):** All 11 candidate matching decisions have been supplied.

**Implementation rule:** the seven approved links are **one master product referenced by CCLG PO aliases**. Preserve original CCLG row identifiers and formula rules; do not sum or de-duplicate requirements from different rows until hall/session reuse logic is verified. G106 and G111 both reference Whisky Tumbler SKU 180001, so supplier PO consolidation must not unintentionally double-count. Use actual `case size`/pack quantity from Products. No D1 write or deployment has happened for these decisions.
