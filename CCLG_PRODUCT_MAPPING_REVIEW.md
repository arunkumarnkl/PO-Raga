# CCLG product master reconciliation — review only
**Source:** repository `database/ingredients.json` and `web-migration/live/public/cclg-rules.mjs` on the Furniture routing fix branch (21 November 2026).

**This is a proposed cross-reference, not a database migration.** Do not delete any product, change any ID/SKU, combine sizes, or update stock until the live D1 product master is checked and the item-by-item reconciliation is approved.

Counts: 59 CCLG rows; 11 linked existing; 11 candidates requiring review; 1 duplicate PO reference; 36 proposed new product records.

| CCLG ID | PO category | CCLG item | Existing master candidate | Proposal | Note |
| --- | --- | --- | --- | --- | --- |
| C100b | Crockery | Remikens/Dessert Bowl | Ramekins (SKU 360003) | Review match | Ramekins may not be the same as dessert bowls |
| C100c | Crockery | Condiment Bowl - Chutney | Bowls (SKU 360004) | Review match | Generic bowls may differ from chutney condiment bowls |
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
| G100 | Glass Ware | Hi-Ball/Slim-Jim Glasses | SlimJim Glass (40) (SKU 180005) | Review match | Hi-ball/Slim-Jim variants and crate size |
| G101 | Glass Ware | White Wine Glasses | Wine Glass (15) (SKU 180003) | Review match | White-wine vs generic wine glass, verify glass type |
| G102 | Glass Ware | Red Wine Glasses | Wine Glass (15) (SKU 180003) | Review match | Red-wine vs generic wine glass, verify glass type |
| G103 | Glass Ware | Champagne Glasses | Champagne Glass (33) (SKU 180006) | Link existing |  |
| G104 | Glass Ware | Cocktail/Lassi Glass | Cocktail glasses (SKU 180009) | Review match | Cocktail and Lassi glasses may differ |
| G105 | Glass Ware | Coupe Glass |  | New product | No exact existing product in repository snapshot |
| G106 | Glass Ware | Rock Glass | Whisky Tumbler (15) (SKU 180001) | Review match | Rock glass versus whisky tumbler |
| G107 | Glass Ware | Moscow Mule Glass |  | New product | No exact existing product in repository snapshot |
| G108 | Glass Ware | Hurricane Glass | Hurricane Glass (15) (SKU 180008) | Link existing |  |
| G109 | Glass Ware | Sling Glass |  | New product | No exact existing product in repository snapshot |
| G110 | Glass Ware | Martini Glasses | Martini Glass (12) (SKU 180002) | Link existing |  |
| G111 | Glass Ware | Whiskey Glasses | Whisky Tumbler (15) (SKU 180001) | Link existing |  |
| G112 | Glass Ware | Shot Glasses | Shot Glass 50pc (SKU 180007) | Link existing |  |
| G113 | Glass Ware | Pint Glass - For Draught Beer |  | New product | No exact existing product in repository snapshot |
| SG10 | Service Gears | Water Jugs | Water jugs (SKU 360005) | Link existing |  |
| SG11 | Service Gears | Small Bar Trays | Trays (SKU 360006) | Review match | Small bar trays versus generic trays |
| SG12 | Service Gears | Ice Bucket |  | New product | No exact existing product in repository snapshot |
| SG13 | Service Gears | Wine Bucket |  | New product | No exact existing product in repository snapshot |
| SG14 | Service Gears | Table Number  Stand |  | New product | No exact existing product in repository snapshot |
| SG15 | Service Gears | Table Numbers | Table numbers (SKU 360008) | Link existing |  |
| SG16 | Service Gears | Bottle Bin With Wheels |  | New product | No exact existing product in repository snapshot |
| SG17 | Coffee/Tea | Teacups |  | New product | No exact existing product in repository snapshot |
| SG18 | Coffee/Tea | Sauces |  | New product | No exact existing product in repository snapshot |
| C117S | Coffee/Tea | Teaspoon | CCLG C117s | Shared reference | Same teaspoon product used in a different PO section |
| SG19 | Coffee/Tea | Tea Pots/Flask | Tea / coffee flasks (SKU 360009) | Review match | Teapot versus tea/coffee flask |
| SG20 | Coffee/Tea | Hot Water Urns | Hot water urn (SKU 360010) | Link existing |  |
| SG21 | Coffee/Tea | Tea Coffee Urn | Hot water urn (SKU 360010) | Review match | Tea/coffee urn versus hot water urn |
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
| THALI | Warehouse | Steel thali | Thali (SKU 360001) | Review match | Steel thali versus generic thali; retain material variety |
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
