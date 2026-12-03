# Ragasaan 2026 Drinks Packages — category options & rule specification

**Source:** `Dp 2026 v3.pdf` (one-page package brochure supplied by user; headings/prices/brands transcribed with original meaning).  
**Status:** **Draft rule catalogue / approval required / NOT LIVE.** The development-only **Drinks Packages** workspace presents **Soft Drinks Package / Table Drinks Only / No Drinks** as separate service modes and Gold/Diamond/Platinum as Alcohol tiers, saving session-specific planner drafts. It is not a live entitlement, price engine, or issued PO. Machine-readable companion: [`drink-packages-2026-draft.json`](./drink-packages-2026-draft.json).  
**Integration target:** One Event Workspace → Bar & Drinks → Manual Entry (default now) / Package-Based Selection (activate after admin rule confirmation) → Drinks PO calculation review. Nothing is deployed.

## Confirmed Full Soft Drink Package (separate from brochure Gold/Silver tiers)

**Product-owner confirmation:** Selecting **Full Soft Drink Package** for an applicable event/session includes BOTH:
- **Unlimited bar soft drinks** during the package's applicable service period. No "choose any 3" selection cap is imposed on the Full package.
- **Table juice plus still and sparkling water**. These are included even though the bar service is also selected; the planner still chooses flavours/products and confirms table/hall requirements.

The existing event field `drinkPackages[session].base = "Soft Drink Package"` is the canonical Full mode; `"Table Drink Package"` means **table juices and water only**, without unlimited bar soft drinks. `"No drinks"` means neither service is included. The page presents a clear inclusion summary for all three.

**Inventory and PO:** Unlimited is a service entitlement, not an unlimited purchase order. Guest counts, table counts, bottle sizes, mixer/juice selection, calculations, warehouse sourcing and per-location case rounding remain controlled by the existing Drinks PO calculation and review. For bottle-based table requirements, the previously approved higher-of rule remains: `max(tables × bottles/table + 2 replenishment bottles, existing calculated demand)` per SKU/session/hall. Do not double-count drink mentions in Bar and Table setup notes. No automatic PO issuance or standalone soft package price is authorised.

**Brochure distinction:** The uploaded **Gold Soft Drink Package (2024)** and **Silver Soft Drink Package (2024)** have their own limited flavour-selection terms ("any 3" soft drinks; Gold 3 juices, Silver 2 juices), welcome/mocktail and commercial conditions. Those are **separate historical package variants**, not the same thing as this confirmed unlimited Full Soft Drink Package. Their limits and prices must not override the Full service mode unless an administrator expressly defines such a variant later.

**Technical rule ID:** `softRulesVersion = "full-soft-unlimited-table-included-v1"`. The stored event/session record retains its rule version and the alcohol tier's independent catalogue version for audit.

## 1. Package summary

| Entitlement | Gold | Diamond | Platinum |
|---|---|---|---|
| Printed price | £16.99 + VAT | £19.99 + VAT | £23.99 + VAT |
| Welcome drink | Prosecco, 1h | Prosecco, 1h | House Champagne, 1h |
| Cocktail choices | 1 cocktail | 2 cocktails | 3 cocktails |
| Mocktail choices | 1 mocktail | 2 mocktails | 3 mocktails |
| Cocktail/mocktail duration | **Not stated in Gold column** | 3h | 3h |
| Beer choice limit | Choose 1 | Choose 2 | Choose 2 |
| Wine from bar | House Red and House White | Choose 1 Red + 1 White | Choose 1 Red + 1 White + 1 Rosé |
| Spirit choice limit | Choose 5 | Choose 7 | Choose 9 |
| Shots | Tequila Silver / Gold; **choice count unspecified** | Choose 2 (group interpretation needs confirmation) | Choose 2 each of Tequila and Liqueurs (needs confirmation) |
| Shooter selection | Not listed | Not listed | Choose 1 |
| Whole-package 6h / minimum 200 guests | Stated in brochure T&C; **confirm scope across all three tiers** | Same scope pending | Same scope pending |

Prices are recorded as listed, **assumed per guest only for draft purposes** based on the brochure's per-pax add-on and minimum-guest statement; confirm before any invoice/quote automation. A number of cocktail choices means a number of **different selected options**, not drinks consumed; this interpretation is **pending confirmation**.

## 2. Lists by category (selectable SKUs after mapping to Product/Recipe Book)

### Beer
- **Gold / choose 1:** Corona, Heineken, Budweiser.
- **Diamond / choose 2:** Peroni, Budweiser, Corona, Heineken.
- **Platinum / choose 2:** Peroni, Moretti, Corona, San Miguel, Budweiser, BrewDog IPA, Guinness.

### Wine, served from bar
- **Gold / fixed:** House Red and House White (actual house SKU must be mapped).
- **Diamond / choose 1 each:** Red: Malbec, Merlot. White: Pinot Grigio, Sauvignon Blanc.
- **Platinum / choose 1 each:** Red: Rioja, Malbec, Merlot. White: Chardonnay, Sauvignon Blanc, Riesling, Pinot Grigio. Rosé: Zinfandel Rosé.
- **Add-on:** Wine served to tables £2.00 per guest (brochure), subject to approval. Table wine must NOT be added unless selected.

### Spirits
- **Gold / choose 5:** Absolute [brochure spelling], Cîroc, Gordons, Bombay Sapphire, Jameson, Jim Beam, Chivas Regal, Bacardi, Captain Morgan, Malibu, Martel V.S.
- **Diamond / choose 7:** Grey Goose, Belvedere, Absolute [brochure spelling], Cîroc flavoured, Tanqueray, Beefeater, Bombay Sapphire, Glenmorangie, Glenfiddich, Jameson, Jim Beam, Chivas Regal, JW Black Label, Bacardi, Captain Morgan, Malibu, Courvoisier V.S, Martel V.S.
- **Platinum / choose 9:** Grey Goose, Belvedere, Haku, Cîroc flavoured, AU flavoured, Hendricks, Tanqueray, Beefeater, Bombay Sapphire, Glenfiddich 12y, Glenlivet 12y, Laphroaig 10y, Chivas Regal, Jameson, Jim Beam, Woodford Reserve, JW Double Black Label, JW Gold Label, JW Green Label, Bacardi, Captain Morgan, Kraken, Malibu, Courvoisier V.S.O.P, Remy Martin V.S.O.P.
- **Brand matching:** Preserve brochure labels in options; map only to verified product variants/SKUs. Do not auto-correct `Absolute` to a different SKU or infer unspecified Cîroc/AU flavours. No product substitution without a mapped alternative and planner review.

### Shots and shooters
- **Gold:** Tequila Silver / Gold listed without a “choose” instruction. Record both as **catalogue options**, not automatically included/ordered.
- **Diamond:** "Shots (Please Choose 2)": Tequila Silver, Gold, Rose; Sambuca, Kahlua, Baileys. Proposed interpretation: 2 in total across this set.
- **Platinum:** "Shots (Please Choose 2 Each)": 2 tequila from Silver/Gold/Rose **and** 2 liqueurs from Sambuca/Kahlua/Baileys. Also choose **1** shooter: Kamikaze, Baby Guinness or Jager Bomb.
- **Pending:** confirm the three shot-choice interpretations before enforcing them.

### Cocktail and mocktail options
- Gold: 1 of each; Diamond: 2 of each; Platinum: 3 of each.
- **No named cocktail or mocktail menu is provided in the brochure.** Source selection options from the existing Admin Recipe Book when available, or planner free-text (not SKU-verified). Recipe ingredients/glassware/garnishes are calculated only after exact Recipe Book mapping.
- Diamond/Platinum brochure shows **3h** alongside cocktails/mocktails; Gold's duration is not explicitly given. All welcome drinks show **1h**.

### “Unlimited Extras” block (scope pending confirmation)
- **Soft drinks:** Coke, Diet Coke, Coke Zero, Lemonade, still/sparkling water, jug of juice on table.
- **Mixers:** Fruit juices, tonic waters, ginger ale, soda, cocktail syrups, bitters, purées, ice.
- **Garnish:** Fresh berries/citrus, fresh mint, limes/lemons.
- **Accessories:** Straws/stirrers, napkins, bar caddies/cocktail shaker set, jiggers/bottle openers, printed menu.
- These are **included service categories** if confirmed for the chosen package. “Unlimited” is not a stock quantity or an instruction to ignore the Drinks PO formula. Preserve existing real-demand rounding and warehouse constraints. **Confirm whether this block applies to all packages** (it is printed separately on the right).

## 3. Stated charges, conditions and add-ons (quote reference, not activated pricing)
- Optional wine served to table: **£2.00/guest**.
- Bar staff: **£225 each**, max 8-hour shift.
- Mixologist: **£400 each**, max 8-hour shift.
- Logistics & transport: **£750**, unit/event basis not explicit.
- Optional drinks/wine waiter: **£200 each**, max 6-hour shift.
- Brochure T&C list **6 hours** package duration and **minimum 200 guests**; confirm cross-package application.
- Off-menu requests may be accommodated when possible, within price range and limited quantities; subject to availability and substitutions; special glassware may incur extra costs.
- Add-ons/charge rates must not flow into Finance or Staffing until confirmed and configured; staff rates and times should remain authoritative from the Staffing matrix.

## 4. Proposed selection and validation rules

**Data owner:** Package catalogue & terms in Admin (versioned). Event and session choices are in Event Sheet Bar/Drinks, with read-only projection into Drinks PO until review. Package rule version stays attached to the event to avoid retroactive changes.

1. **Mode:** Manual (enabled default) or Package-Based (future; disabled until Admin publishes a validated catalogue). Switching must preserve prior manual choices and show a reviewable mapping diff.
2. **Applicability:** Select whether an event/session uses Gold, Diamond or Platinum (or none). Do not count the package price multiple times just because reception and dinner both display its selected drinks. **Event-vs-session charging is pending confirmation**.
3. **Required categories:** For a package-based draft, enforce `exactly` tier-specific beer/spirit counts and category-specific wine selections from the permitted option lists. Do not automatically choose an item. Unique item IDs required within a category. Any incomplete category shows “Selection incomplete”; no final approval.
4. **Cocktails:** Limit *distinct selected recipe names* to the listed cocktail/mocktail slot counts (interpretation pending). Service time defaults: welcome 60m, Diamond/Platinum cocktail selection 180m. Gold slot service duration is unconfigured.
5. **Wine:** Gold house red and house white are fixed labels with SKU mapping required. Diamond 1 red + 1 white. Platinum 1 red + 1 white + 1 rosé.
6. **Shots:** Keep validations advisory until Gold count / Diamond two-total / Platinum two-each interpretations are approved. Platinum shooter choose 1.
7. **Alcohol scope:** In package mode, only options listed for that tier should validate; off-package substitutions go to **Exception / Planner review** and cannot be silently treated as included.
8. **Manual mode:** Planner enters choices for each bar session (Reception, Dinner and other configured sessions), optional recipe/SKU, hall, notes and service timing. Unmapped free text is printable as reviewed operational instruction but **not** enough to calculate bottles/cases or confirm package compliance.
9. **Review:** Show matched product → category → allowed tier → count left / exceeded → exception messages; preview difference from last saved choices. Client approvals are not substitutes for Drinks PO stock or product confirmation.
10. **PO demand:** Approved item mapping is passed to existing Drinks PO formula inputs for service/window/session and guest count; do **not** equate selection slots with order quantities. Apply recipe ingredients, beverages, mixers, garnishes, case rounding, supplier and location routing using the existing calculation/approval engine. No double count between Bar and Table Drinks.
11. **Table Drinks:** Maintain previously confirmed formula for bottle items, `max(table_count × bottles_per_table + 2, existing_calculated_bottles)` per SKU/session/hall. Jugs/other units require explicit conversion; this formula is independent of how many beer/spirit options a package permits.
12. **Versioning and statuses:** Draft → Planner-entered → Mapping reviewed → Package validated (if enabled) → Approved selection → PO Needs Review / PO saved. Changing a menu choice after PO save triggers impact preview and explicit re-approval, never silent orders.
13. **Printed Event Sheet:** Under Bar, print **session-wise** welcome drinks, chosen cocktails/mocktails, beer, wine, spirits, shots/shooters, soft drinks and relevant bar service instructions; hide package SKU IDs, quantities/prices unless role-authorised. No second client link.
14. **Availability fallback:** Do not substitute unavailable spirits/beers automatically even if brochure says similar alternatives may be provided. Flag availability and show authorised alternative, price/entitlement impact and client/planner change record.

## 5. Example future UI states (not deployed)
- Bar/Drinks: `[Manual Entry ●] [Package-Based ○ — not configured]`
- Package selection: `Diamond`  · `Beer 1/2 selected`  · `Spirits 5/7 selected`  · `Red 1/1` · `White 0/1`
- Session mapping: `Welcome 1 hour` · `Reception Cocktails 3 hours` · `Dinner Bar`.
- Alerts: `Missing 1 beer, 2 spirits and 1 white wine` / `Off-package item requires review` / `Unmapped recipe: no PO demand generated`.

## 6. Decisions needed before enforcing the rules
1. **Package scope:** Are the printed 6-hour duration, minimum 200 guests and prices (per pax) valid for Gold, Diamond and Platinum alike?
2. **Cocktail numbers:** Do 1/2/3 mean the number of different cocktail and mocktail **options** a client selects, rather than one/two/three glasses per guest? Confirm Gold cocktail service window.
3. **Shots:** Gold tequila options: choose one or both? Diamond two shots total across both lists? Platinum two tequila + two liqueur shots, plus one shooter?
4. **Unlimited extras:** Does the separate “Unlimited Extras” block apply to **all three packages**?
5. **Event or session package:** Is the paid package chosen once per event (Reception + Dinner share one package), with drink choices allocated session-wise, or may separate meal sessions have distinct packages/prices?

## 7. Acceptance checks
- [ ] Each listed tier/category/brand survives brochure-to-Product Master mapping without silently inventing brands/flavours.
- [ ] Gold 1 beer / 5 spirits, Diamond 2 beer / 7 spirits, Platinum 2 beer / 9 spirits; wine category validations as above.
- [ ] No named cocktail recipes are invented from brochure.
- [ ] Invalid or unresolved limits show advisory flags rather than false automatic entitlement/price decisions.
- [ ] Planner can use Manual Entry, save, review and print session-wise Bar choices independently of the inactive future Package-Based mode.
- [ ] Package selection never creates purchase demand without SKU/recipe mapping and existing Drinks PO calculations.
- [ ] Save/reload retains package version and per-session choices, revises affected PO statuses on changes, and does not duplicate table drink demand.
- [ ] Prices, staff costs and logistics never auto-charge before approval.
- [ ] No deployment or production D1 changes without explicit separate approval.
