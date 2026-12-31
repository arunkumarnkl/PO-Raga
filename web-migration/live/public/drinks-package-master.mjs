// An unclassified selection is a private working draft, never a Finance quote.
export function privateSelectionDraft(input,previous,{approved,activeCommercial,activeMixer}={}){
 const requested=input.action==="save-selection-draft";
 const pending=requested||previous?.classificationPending===true&&input.commercial===undefined;
 if(!pending)return false;
 if(input.commercial!==undefined||input.receiptId||requested&&input.sessionSave!==undefined||input.shareWithClient||input.showPrices)
  throw Error("DRINKS_PRIVATE_DRAFT_ONLY");
 if(previous?.commercialWrite||requested&&previous?.alcoholService||approved||activeCommercial||activeMixer)
  throw Error("DRINKS_COMMERCIAL_REVIEW_REQUIRED");
 return true;
}
import {alcoholLogisticsSettings,alcoholChargeNotes,eventBarSettings} from "./alcohol-staff-logistics.mjs";
// Brochure-derived package defaults. No guessed product IDs or procurement quantities.
export const DEFAULT_PACKAGES=[
  {
    "id": "silver-soft",
    "name": "Silver Soft",
    "type": "soft",
    "price": 5,
    "duration": 360,
    "minGuests": 200,
    "enabled": true,
    "groups": [
      {
        "id": "fizzy",
        "name": "Soft drinks",
        "limit": 3,
        "fixed": false,
        "kind": "product",
        "choices": [
          {
            "label": "Coke",
            "ref": ""
          },
          {
            "label": "Diet / Zero Coke",
            "ref": ""
          },
          {
            "label": "Lemonade",
            "ref": ""
          },
          {
            "label": "Fanta",
            "ref": ""
          },
          {
            "label": "Sprite",
            "ref": ""
          }
        ],
        "formula": {
          "method": "existing-po",
          "servingsPerGuest": null
        }
      },
      {
        "id": "juice",
        "name": "Fruit juices",
        "limit": 2,
        "fixed": false,
        "kind": "product",
        "choices": [
          {
            "label": "Orange",
            "ref": ""
          },
          {
            "label": "Apple",
            "ref": ""
          },
          {
            "label": "Tropical",
            "ref": ""
          },
          {
            "label": "Lychee",
            "ref": ""
          },
          {
            "label": "Passion Fruit",
            "ref": ""
          },
          {
            "label": "Pineapple",
            "ref": ""
          }
        ],
        "formula": {
          "method": "existing-po",
          "servingsPerGuest": null
        }
      },
      {
        "id": "table-juice",
        "name": "Table juice",
        "limit": 1,
        "fixed": false,
        "kind": "product",
        "choices": [
          {
            "label": "Orange",
            "ref": ""
          },
          {
            "label": "Apple",
            "ref": ""
          },
          {
            "label": "Tropical",
            "ref": ""
          },
          {
            "label": "Lychee",
            "ref": ""
          },
          {
            "label": "Passion Fruit",
            "ref": ""
          },
          {
            "label": "Pineapple",
            "ref": ""
          }
        ],
        "formula": {
          "method": "existing-po",
          "servingsPerGuest": null
        }
      },
      {
        "id": "water",
        "name": "Table mineral water",
        "limit": null,
        "fixed": true,
        "kind": "product",
        "choices": [
          {
            "label": "Mineral water (glass bottle)",
            "ref": ""
          }
        ],
        "formula": {
          "method": "existing-po",
          "servingsPerGuest": null
        }
      }
    ],
    "included": [
      "Cube ice",
      "Bar syrups",
      "Purées",
      "Straws",
      "Napkins",
      "Bar caddies",
      "Bottle openers",
      "Printed menu"
    ],
    "notes": "Reception pricing; breakfast/lunch addition. Source: Silver Soft 2024 brochure uploaded January 2025.",
    "mealAddOn": 2.5,
    "tableWineAddOn": 0
  },
  {
    "id": "gold-soft",
    "name": "Gold Soft",
    "type": "soft",
    "price": 6.5,
    "duration": 360,
    "minGuests": 200,
    "enabled": true,
    "groups": [
      {
        "id": "mocktails",
        "name": "Welcome mocktails (1 hour)",
        "limit": 2,
        "fixed": false,
        "kind": "recipe",
        "choices": [],
        "formula": {
          "method": "existing-po",
          "servingsPerGuest": null
        }
      },
      {
        "id": "fizzy",
        "name": "Soft drinks",
        "limit": 3,
        "fixed": false,
        "kind": "product",
        "choices": [
          {
            "label": "Coke",
            "ref": ""
          },
          {
            "label": "Diet / Zero Coke",
            "ref": ""
          },
          {
            "label": "Lemonade",
            "ref": ""
          },
          {
            "label": "Fanta",
            "ref": ""
          },
          {
            "label": "Sprite",
            "ref": ""
          }
        ],
        "formula": {
          "method": "existing-po",
          "servingsPerGuest": null
        }
      },
      {
        "id": "juice",
        "name": "Fruit juices",
        "limit": 3,
        "fixed": false,
        "kind": "product",
        "choices": [
          {
            "label": "Orange",
            "ref": ""
          },
          {
            "label": "Apple",
            "ref": ""
          },
          {
            "label": "Cranberry",
            "ref": ""
          },
          {
            "label": "Tropical",
            "ref": ""
          },
          {
            "label": "Lychee",
            "ref": ""
          },
          {
            "label": "Passion Fruit",
            "ref": ""
          },
          {
            "label": "Pineapple",
            "ref": ""
          },
          {
            "label": "Guava",
            "ref": ""
          }
        ],
        "formula": {
          "method": "existing-po",
          "servingsPerGuest": null
        }
      },
      {
        "id": "table-juice",
        "name": "Table juice",
        "limit": 1,
        "fixed": false,
        "kind": "product",
        "choices": [
          {
            "label": "Orange",
            "ref": ""
          },
          {
            "label": "Apple",
            "ref": ""
          },
          {
            "label": "Cranberry",
            "ref": ""
          },
          {
            "label": "Tropical",
            "ref": ""
          },
          {
            "label": "Lychee",
            "ref": ""
          },
          {
            "label": "Passion Fruit",
            "ref": ""
          },
          {
            "label": "Pineapple",
            "ref": ""
          },
          {
            "label": "Guava",
            "ref": ""
          }
        ],
        "formula": {
          "method": "existing-po",
          "servingsPerGuest": null
        }
      },
      {
        "id": "water",
        "name": "Table water",
        "limit": null,
        "fixed": true,
        "kind": "product",
        "choices": [
          {
            "label": "Still water",
            "ref": ""
          },
          {
            "label": "Sparkling water",
            "ref": ""
          }
        ],
        "formula": {
          "method": "existing-po",
          "servingsPerGuest": null
        }
      }
    ],
    "included": [
      "Cube ice",
      "Bar syrups",
      "Purées",
      "Straws",
      "Napkins",
      "Bar caddies",
      "Bottle openers",
      "Printed menu",
      "Fresh lime & lemon",
      "Fresh mint"
    ],
    "notes": "Reception pricing; breakfast/lunch addition. Source: Gold Soft 2024 brochure uploaded January 2025.",
    "mealAddOn": 2.5,
    "tableWineAddOn": 0
  },
  {
    "id": "gold",
    "name": "Gold",
    "type": "alcohol",
    "price": 16.99,
    "duration": 360,
    "minGuests": 200,
    "enabled": true,
    "groups": [
      {
        "id": "welcome",
        "name": "Welcome drink (1 hour)",
        "limit": null,
        "fixed": true,
        "kind": "product",
        "choices": [
          {
            "label": "Prosecco",
            "ref": ""
          }
        ],
        "formula": {
          "method": "existing-po",
          "servingsPerGuest": null
        }
      },
      {
        "id": "cocktails",
        "name": "Cocktails",
        "limit": 1,
        "fixed": false,
        "kind": "recipe",
        "choices": [],
        "formula": {
          "method": "existing-po",
          "servingsPerGuest": null
        }
      },
      {
        "id": "mocktails",
        "name": "Mocktails",
        "limit": 1,
        "fixed": false,
        "kind": "recipe",
        "choices": [],
        "formula": {
          "method": "existing-po",
          "servingsPerGuest": null
        }
      },
      {
        "id": "beer",
        "name": "Beer",
        "limit": 1,
        "fixed": false,
        "kind": "product",
        "choices": [
          {
            "label": "Corona",
            "ref": ""
          },
          {
            "label": "Heineken",
            "ref": ""
          },
          {
            "label": "Budweiser",
            "ref": ""
          }
        ],
        "formula": {
          "method": "existing-po",
          "servingsPerGuest": null
        }
      },
      {
        "id": "wine-red",
        "name": "red wine",
        "limit": null,
        "fixed": true,
        "kind": "product",
        "choices": [
          {
            "label": "House Red",
            "ref": ""
          }
        ],
        "formula": {
          "method": "existing-po",
          "servingsPerGuest": null
        }
      },
      {
        "id": "wine-white",
        "name": "white wine",
        "limit": null,
        "fixed": true,
        "kind": "product",
        "choices": [
          {
            "label": "House White",
            "ref": ""
          }
        ],
        "formula": {
          "method": "existing-po",
          "servingsPerGuest": null
        }
      },
      {
        "id": "spirits",
        "name": "Spirits",
        "limit": 5,
        "fixed": false,
        "kind": "product",
        "choices": [
          {
            "label": "Absolute [source spelling; verify as product]",
            "ref": ""
          },
          {
            "label": "Cîroc",
            "ref": ""
          },
          {
            "label": "Gordons",
            "ref": ""
          },
          {
            "label": "Bombay Sapphire",
            "ref": ""
          },
          {
            "label": "Jameson",
            "ref": ""
          },
          {
            "label": "Jim Beam",
            "ref": ""
          },
          {
            "label": "Chivas Regal",
            "ref": ""
          },
          {
            "label": "Bacardi",
            "ref": ""
          },
          {
            "label": "Captain Morgan",
            "ref": ""
          },
          {
            "label": "Malibu",
            "ref": ""
          },
          {
            "label": "Martel V.S",
            "ref": ""
          }
        ],
        "formula": {
          "method": "existing-po",
          "servingsPerGuest": null
        }
      },
      {
        "id": "shots",
        "name": "Shots",
        "limit": null,
        "fixed": false,
        "kind": "product",
        "choices": [
          {
            "label": "Tequila Silver",
            "ref": ""
          },
          {
            "label": "Tequila Gold",
            "ref": ""
          }
        ],
        "formula": {
          "method": "existing-po",
          "servingsPerGuest": null
        }
      },
      {
        "id": "fizzy",
        "name": "Included soft drinks",
        "limit": null,
        "fixed": true,
        "kind": "product",
        "choices": [
          {
            "label": "Coke",
            "ref": ""
          },
          {
            "label": "Diet Coke",
            "ref": ""
          },
          {
            "label": "Coke Zero",
            "ref": ""
          },
          {
            "label": "Lemonade",
            "ref": ""
          }
        ],
        "formula": {
          "method": "existing-po",
          "servingsPerGuest": null
        }
      },
      {
        "id": "water",
        "name": "Included water",
        "limit": null,
        "fixed": true,
        "kind": "product",
        "choices": [
          {
            "label": "Still water",
            "ref": ""
          },
          {
            "label": "Sparkling water",
            "ref": ""
          }
        ],
        "formula": {
          "method": "existing-po",
          "servingsPerGuest": null
        }
      },
      {
        "id": "table-juice",
        "name": "Table juice",
        "limit": 1,
        "fixed": false,
        "kind": "product",
        "choices": [
          {
            "label": "Orange",
            "ref": ""
          },
          {
            "label": "Apple",
            "ref": ""
          },
          {
            "label": "Cranberry",
            "ref": ""
          },
          {
            "label": "Tropical",
            "ref": ""
          },
          {
            "label": "Lychee",
            "ref": ""
          },
          {
            "label": "Passion Fruit",
            "ref": ""
          },
          {
            "label": "Pineapple",
            "ref": ""
          },
          {
            "label": "Guava",
            "ref": ""
          }
        ],
        "formula": {
          "method": "existing-po",
          "servingsPerGuest": null
        }
      },
      {
        "id": "mixers",
        "name": "Included mixers",
        "limit": null,
        "fixed": true,
        "kind": "product",
        "choices": [
          {
            "label": "Tonic water",
            "ref": ""
          },
          {
            "label": "Ginger ale",
            "ref": ""
          },
          {
            "label": "Soda",
            "ref": ""
          }
        ],
        "formula": {
          "method": "existing-po",
          "servingsPerGuest": null
        }
      }
    ],
    "included": [
      "Cube ice",
      "Bar syrups",
      "Purées",
      "Straws",
      "Napkins",
      "Bar caddies",
      "Bottle openers",
      "Printed menu",
      "Fruit juices",
      "Fresh berries & citrus",
      "Fresh mint",
      "Fresh lime & lemons",
      "Bitters",
      "Stirrers",
      "Cocktail shaker set",
      "Jiggers"
    ],
    "notes": "2026 v3 brochure. Gold shot limit unspecified; review before publication. Subject to availability; approved alternatives only.",
    "mealAddOn": 0,
    "tableWineAddOn": 2
  },
  {
    "id": "diamond",
    "name": "Diamond",
    "type": "alcohol",
    "price": 19.99,
    "duration": 360,
    "minGuests": 200,
    "enabled": true,
    "groups": [
      {
        "id": "welcome",
        "name": "Welcome drink (1 hour)",
        "limit": null,
        "fixed": true,
        "kind": "product",
        "choices": [
          {
            "label": "Prosecco",
            "ref": ""
          }
        ],
        "formula": {
          "method": "existing-po",
          "servingsPerGuest": null
        }
      },
      {
        "id": "cocktails",
        "name": "Cocktails",
        "limit": 2,
        "fixed": false,
        "kind": "recipe",
        "choices": [],
        "formula": {
          "method": "existing-po",
          "servingsPerGuest": null
        }
      },
      {
        "id": "mocktails",
        "name": "Mocktails",
        "limit": 2,
        "fixed": false,
        "kind": "recipe",
        "choices": [],
        "formula": {
          "method": "existing-po",
          "servingsPerGuest": null
        }
      },
      {
        "id": "beer",
        "name": "Beer",
        "limit": 2,
        "fixed": false,
        "kind": "product",
        "choices": [
          {
            "label": "Peroni",
            "ref": ""
          },
          {
            "label": "Budweiser",
            "ref": ""
          },
          {
            "label": "Corona",
            "ref": ""
          },
          {
            "label": "Heineken",
            "ref": ""
          }
        ],
        "formula": {
          "method": "existing-po",
          "servingsPerGuest": null
        }
      },
      {
        "id": "wine-red",
        "name": "red wine",
        "limit": 1,
        "fixed": false,
        "kind": "product",
        "choices": [
          {
            "label": "Malbec",
            "ref": ""
          },
          {
            "label": "Merlot",
            "ref": ""
          }
        ],
        "formula": {
          "method": "existing-po",
          "servingsPerGuest": null
        }
      },
      {
        "id": "wine-white",
        "name": "white wine",
        "limit": 1,
        "fixed": false,
        "kind": "product",
        "choices": [
          {
            "label": "Pinot Grigio",
            "ref": ""
          },
          {
            "label": "Sauvignon Blanc",
            "ref": ""
          }
        ],
        "formula": {
          "method": "existing-po",
          "servingsPerGuest": null
        }
      },
      {
        "id": "spirits",
        "name": "Spirits",
        "limit": 7,
        "fixed": false,
        "kind": "product",
        "choices": [
          {
            "label": "Grey Goose",
            "ref": ""
          },
          {
            "label": "Belvedere",
            "ref": ""
          },
          {
            "label": "Absolute [source spelling; verify as product]",
            "ref": ""
          },
          {
            "label": "Cîroc flavoured [variant unspecified]",
            "ref": ""
          },
          {
            "label": "Tanqueray",
            "ref": ""
          },
          {
            "label": "Beefeater",
            "ref": ""
          },
          {
            "label": "Bombay Sapphire",
            "ref": ""
          },
          {
            "label": "Glenmorangie",
            "ref": ""
          },
          {
            "label": "Glenfiddich",
            "ref": ""
          },
          {
            "label": "Jameson",
            "ref": ""
          },
          {
            "label": "Jim Beam",
            "ref": ""
          },
          {
            "label": "Chivas Regal",
            "ref": ""
          },
          {
            "label": "JW Black Label",
            "ref": ""
          },
          {
            "label": "Bacardi",
            "ref": ""
          },
          {
            "label": "Captain Morgan",
            "ref": ""
          },
          {
            "label": "Malibu",
            "ref": ""
          },
          {
            "label": "Courvoisier V.S",
            "ref": ""
          },
          {
            "label": "Martel V.S",
            "ref": ""
          }
        ],
        "formula": {
          "method": "existing-po",
          "servingsPerGuest": null
        }
      },
      {
        "id": "shots",
        "name": "Shots",
        "limit": 2,
        "fixed": false,
        "kind": "product",
        "choices": [
          {
            "label": "Tequila Silver",
            "ref": ""
          },
          {
            "label": "Tequila Gold",
            "ref": ""
          },
          {
            "label": "Tequila Rose",
            "ref": ""
          },
          {
            "label": "Sambuca",
            "ref": ""
          },
          {
            "label": "Kahlua",
            "ref": ""
          },
          {
            "label": "Baileys",
            "ref": ""
          }
        ],
        "formula": {
          "method": "existing-po",
          "servingsPerGuest": null
        }
      },
      {
        "id": "fizzy",
        "name": "Included soft drinks",
        "limit": null,
        "fixed": true,
        "kind": "product",
        "choices": [
          {
            "label": "Coke",
            "ref": ""
          },
          {
            "label": "Diet Coke",
            "ref": ""
          },
          {
            "label": "Coke Zero",
            "ref": ""
          },
          {
            "label": "Lemonade",
            "ref": ""
          }
        ],
        "formula": {
          "method": "existing-po",
          "servingsPerGuest": null
        }
      },
      {
        "id": "water",
        "name": "Included water",
        "limit": null,
        "fixed": true,
        "kind": "product",
        "choices": [
          {
            "label": "Still water",
            "ref": ""
          },
          {
            "label": "Sparkling water",
            "ref": ""
          }
        ],
        "formula": {
          "method": "existing-po",
          "servingsPerGuest": null
        }
      },
      {
        "id": "table-juice",
        "name": "Table juice",
        "limit": 1,
        "fixed": false,
        "kind": "product",
        "choices": [
          {
            "label": "Orange",
            "ref": ""
          },
          {
            "label": "Apple",
            "ref": ""
          },
          {
            "label": "Cranberry",
            "ref": ""
          },
          {
            "label": "Tropical",
            "ref": ""
          },
          {
            "label": "Lychee",
            "ref": ""
          },
          {
            "label": "Passion Fruit",
            "ref": ""
          },
          {
            "label": "Pineapple",
            "ref": ""
          },
          {
            "label": "Guava",
            "ref": ""
          }
        ],
        "formula": {
          "method": "existing-po",
          "servingsPerGuest": null
        }
      },
      {
        "id": "mixers",
        "name": "Included mixers",
        "limit": null,
        "fixed": true,
        "kind": "product",
        "choices": [
          {
            "label": "Tonic water",
            "ref": ""
          },
          {
            "label": "Ginger ale",
            "ref": ""
          },
          {
            "label": "Soda",
            "ref": ""
          }
        ],
        "formula": {
          "method": "existing-po",
          "servingsPerGuest": null
        }
      }
    ],
    "included": [
      "Cube ice",
      "Bar syrups",
      "Purées",
      "Straws",
      "Napkins",
      "Bar caddies",
      "Bottle openers",
      "Printed menu",
      "Fruit juices",
      "Fresh berries & citrus",
      "Fresh mint",
      "Fresh lime & lemons",
      "Bitters",
      "Stirrers",
      "Cocktail shaker set",
      "Jiggers"
    ],
    "notes": "2026 v3 brochure. Two shots total. Cocktails/mocktails 3 hours. Subject to availability; approved alternatives only.",
    "mealAddOn": 0,
    "tableWineAddOn": 2
  },
  {
    "id": "platinum",
    "name": "Platinum",
    "type": "alcohol",
    "price": 23.99,
    "duration": 360,
    "minGuests": 200,
    "enabled": true,
    "groups": [
      {
        "id": "welcome",
        "name": "Welcome drink (1 hour)",
        "limit": null,
        "fixed": true,
        "kind": "product",
        "choices": [
          {
            "label": "House Champagne",
            "ref": ""
          }
        ],
        "formula": {
          "method": "existing-po",
          "servingsPerGuest": null
        }
      },
      {
        "id": "cocktails",
        "name": "Cocktails",
        "limit": 3,
        "fixed": false,
        "kind": "recipe",
        "choices": [],
        "formula": {
          "method": "existing-po",
          "servingsPerGuest": null
        }
      },
      {
        "id": "mocktails",
        "name": "Mocktails",
        "limit": 3,
        "fixed": false,
        "kind": "recipe",
        "choices": [],
        "formula": {
          "method": "existing-po",
          "servingsPerGuest": null
        }
      },
      {
        "id": "beer",
        "name": "Beer",
        "limit": 2,
        "fixed": false,
        "kind": "product",
        "choices": [
          {
            "label": "Peroni",
            "ref": ""
          },
          {
            "label": "Moretti",
            "ref": ""
          },
          {
            "label": "Corona",
            "ref": ""
          },
          {
            "label": "San Miguel",
            "ref": ""
          },
          {
            "label": "Budweiser",
            "ref": ""
          },
          {
            "label": "BrewDog IPA",
            "ref": ""
          },
          {
            "label": "Guinness",
            "ref": ""
          }
        ],
        "formula": {
          "method": "existing-po",
          "servingsPerGuest": null
        }
      },
      {
        "id": "wine-red",
        "name": "red wine",
        "limit": 1,
        "fixed": false,
        "kind": "product",
        "choices": [
          {
            "label": "Rioja",
            "ref": ""
          },
          {
            "label": "Malbec",
            "ref": ""
          },
          {
            "label": "Merlot",
            "ref": ""
          }
        ],
        "formula": {
          "method": "existing-po",
          "servingsPerGuest": null
        }
      },
      {
        "id": "wine-white",
        "name": "white wine",
        "limit": 1,
        "fixed": false,
        "kind": "product",
        "choices": [
          {
            "label": "Chardonnay",
            "ref": ""
          },
          {
            "label": "Sauvignon Blanc",
            "ref": ""
          },
          {
            "label": "Riesling",
            "ref": ""
          },
          {
            "label": "Pinot Grigio",
            "ref": ""
          }
        ],
        "formula": {
          "method": "existing-po",
          "servingsPerGuest": null
        }
      },
      {
        "id": "wine-rose",
        "name": "rose wine",
        "limit": 1,
        "fixed": false,
        "kind": "product",
        "choices": [
          {
            "label": "Zinfandel Rosé",
            "ref": ""
          }
        ],
        "formula": {
          "method": "existing-po",
          "servingsPerGuest": null
        }
      },
      {
        "id": "spirits",
        "name": "Spirits",
        "limit": 9,
        "fixed": false,
        "kind": "product",
        "choices": [
          {
            "label": "Grey Goose",
            "ref": ""
          },
          {
            "label": "Belvedere",
            "ref": ""
          },
          {
            "label": "Haku",
            "ref": ""
          },
          {
            "label": "Cîroc flavoured [flavour unspecified]",
            "ref": ""
          },
          {
            "label": "AU flavoured [flavour unspecified]",
            "ref": ""
          },
          {
            "label": "Hendricks",
            "ref": ""
          },
          {
            "label": "Tanqueray",
            "ref": ""
          },
          {
            "label": "Beefeater",
            "ref": ""
          },
          {
            "label": "Bombay Sapphire",
            "ref": ""
          },
          {
            "label": "Glenfiddich 12y",
            "ref": ""
          },
          {
            "label": "Glenlivet 12y",
            "ref": ""
          },
          {
            "label": "Laphroaig 10y",
            "ref": ""
          },
          {
            "label": "Chivas Regal",
            "ref": ""
          },
          {
            "label": "Jameson",
            "ref": ""
          },
          {
            "label": "Jim Beam",
            "ref": ""
          },
          {
            "label": "Woodford Reserve",
            "ref": ""
          },
          {
            "label": "JW Double Black Label",
            "ref": ""
          },
          {
            "label": "JW Gold Label",
            "ref": ""
          },
          {
            "label": "JW Green Label",
            "ref": ""
          },
          {
            "label": "Bacardi",
            "ref": ""
          },
          {
            "label": "Captain Morgan",
            "ref": ""
          },
          {
            "label": "Kraken",
            "ref": ""
          },
          {
            "label": "Malibu",
            "ref": ""
          },
          {
            "label": "Courvoisier V.S.O.P",
            "ref": ""
          },
          {
            "label": "Remy Martin V.S.O.P",
            "ref": ""
          }
        ],
        "formula": {
          "method": "existing-po",
          "servingsPerGuest": null
        }
      },
      {
        "id": "shots-0",
        "name": "Tequila shots",
        "limit": 2,
        "fixed": false,
        "kind": "product",
        "choices": [
          {
            "label": "Tequila Silver",
            "ref": ""
          },
          {
            "label": "Tequila Gold",
            "ref": ""
          },
          {
            "label": "Tequila Rose",
            "ref": ""
          }
        ],
        "formula": {
          "method": "existing-po",
          "servingsPerGuest": null
        }
      },
      {
        "id": "shots-1",
        "name": "Liqueur shots",
        "limit": 2,
        "fixed": false,
        "kind": "product",
        "choices": [
          {
            "label": "Sambuca",
            "ref": ""
          },
          {
            "label": "Kahlua",
            "ref": ""
          },
          {
            "label": "Baileys",
            "ref": ""
          }
        ],
        "formula": {
          "method": "existing-po",
          "servingsPerGuest": null
        }
      },
      {
        "id": "shooters",
        "name": "Shooters",
        "limit": 1,
        "fixed": false,
        "kind": "recipe",
        "choices": [
          {
            "label": "Kamikaze",
            "ref": ""
          },
          {
            "label": "Baby Guinness",
            "ref": ""
          },
          {
            "label": "Jager Bomb",
            "ref": ""
          }
        ],
        "formula": {
          "method": "existing-po",
          "servingsPerGuest": null
        }
      },
      {
        "id": "fizzy",
        "name": "Included soft drinks",
        "limit": null,
        "fixed": true,
        "kind": "product",
        "choices": [
          {
            "label": "Coke",
            "ref": ""
          },
          {
            "label": "Diet Coke",
            "ref": ""
          },
          {
            "label": "Coke Zero",
            "ref": ""
          },
          {
            "label": "Lemonade",
            "ref": ""
          }
        ],
        "formula": {
          "method": "existing-po",
          "servingsPerGuest": null
        }
      },
      {
        "id": "water",
        "name": "Included water",
        "limit": null,
        "fixed": true,
        "kind": "product",
        "choices": [
          {
            "label": "Still water",
            "ref": ""
          },
          {
            "label": "Sparkling water",
            "ref": ""
          }
        ],
        "formula": {
          "method": "existing-po",
          "servingsPerGuest": null
        }
      },
      {
        "id": "table-juice",
        "name": "Table juice",
        "limit": 1,
        "fixed": false,
        "kind": "product",
        "choices": [
          {
            "label": "Orange",
            "ref": ""
          },
          {
            "label": "Apple",
            "ref": ""
          },
          {
            "label": "Cranberry",
            "ref": ""
          },
          {
            "label": "Tropical",
            "ref": ""
          },
          {
            "label": "Lychee",
            "ref": ""
          },
          {
            "label": "Passion Fruit",
            "ref": ""
          },
          {
            "label": "Pineapple",
            "ref": ""
          },
          {
            "label": "Guava",
            "ref": ""
          }
        ],
        "formula": {
          "method": "existing-po",
          "servingsPerGuest": null
        }
      },
      {
        "id": "mixers",
        "name": "Included mixers",
        "limit": null,
        "fixed": true,
        "kind": "product",
        "choices": [
          {
            "label": "Tonic water",
            "ref": ""
          },
          {
            "label": "Ginger ale",
            "ref": ""
          },
          {
            "label": "Soda",
            "ref": ""
          }
        ],
        "formula": {
          "method": "existing-po",
          "servingsPerGuest": null
        }
      }
    ],
    "included": [
      "Cube ice",
      "Bar syrups",
      "Purées",
      "Straws",
      "Napkins",
      "Bar caddies",
      "Bottle openers",
      "Printed menu",
      "Fruit juices",
      "Fresh berries & citrus",
      "Fresh mint",
      "Fresh lime & lemons",
      "Bitters",
      "Stirrers",
      "Cocktail shaker set",
      "Jiggers"
    ],
    "notes": "2026 v3 brochure. Two tequila and two liqueur choices; one shooter. Cocktails/mocktails 3 hours. Subject to availability; approved alternatives only.",
    "mealAddOn": 0,
    "tableWineAddOn": 2
  }
];
const obj=x=>x&&typeof x==="object"&&!Array.isArray(x);
const str=(x,max)=>{if(typeof x!=="string"||x.length>max||/[\x00-\x1f]/.test(x))throw Error("INVALID_PACKAGE_TEXT");return x.trim();};
const key=x=>{if(!/^[a-z0-9][a-z0-9-]{0,59}$/.test(x||""))throw Error("INVALID_PACKAGE_ID");return x;};
const num=(x,max)=>{if(typeof x!=="number"||!Number.isFinite(x)||x<0||x>max)throw Error("INVALID_PACKAGE_NUMBER");return x;};
const integer=(x,max)=>{num(x,max);if(!Number.isInteger(x))throw Error("INVALID_PACKAGE_NUMBER");return x;};
const unique=(xs,fn)=>{if(new Set(xs.map(fn)).size!==xs.length)throw Error("DUPLICATE_PACKAGE_ENTRY");return xs;};
// Compatibility package identities; no invented prices or procurement rates.
export const SOFT_PACKAGE_NAMES=Object.freeze({"no-drinks":"No Drinks","table-only":"Table Drinks Package","silver-soft":"Silver Soft Drinks Package","gold-soft":"Gold Soft Drink Package"});
export const legacySoftPackage=id=>["standard-soft","standard-soft-mixers"].includes(id);
export const packageCalculationMode=id=>id==="silver-soft"?"Full":SERVICE_PACKAGE_MODES[id]||null;
export const SERVICE_PACKAGE_MODES=Object.freeze({"no-drinks":"None","table-only":"TableOnly","standard-soft":"Full","standard-soft-mixers":"Full","soft-drinks-mixers":"Full"});
export const SERVICE_PACKAGE_DEFAULTS=[
 {id:"no-drinks",name:"No Drinks",type:"soft",price:null,duration:0,minGuests:0,enabled:true,groups:[],included:[],notes:"No automatic package drinks.",mealAddOn:0,tableWineAddOn:0},
 {id:"table-only",name:"Table Only",type:"soft",price:null,duration:0,minGuests:0,enabled:true,groups:[],included:[],notes:"Existing water and table juice calculation rules.",mealAddOn:0,tableWineAddOn:0},
 {id:"standard-soft",name:"Standard Soft",type:"soft",price:null,duration:0,minGuests:0,enabled:true,groups:[],included:[],notes:"Existing full soft drink calculation rules; breakfast exclusions retained.",mealAddOn:0,tableWineAddOn:0},
 {id:"standard-soft-mixers",name:"Standard Soft + Alcohol Mixers",type:"soft",price:null,duration:0,minGuests:0,enabled:true,mixersDefault:true,groups:[],included:[],notes:"Standard soft drinks and regular mixers. No cocktails or mocktails included.",mealAddOn:0,tableWineAddOn:0},
 // Disabled until service-policy, client selection and PO acceptance are complete.
 {id:"soft-drinks-mixers",name:"Soft Drinks + Mixers",type:"soft",price:null,duration:0,minGuests:0,enabled:false,mixersDefault:true,groups:[],included:[],notes:"Soft drinks and mixers; cocktail service included. Alcohol supply and recipe choice limits are event-specific.",mealAddOn:0,tableWineAddOn:0}
];
// Apply the arrival allowance to the working catalogue, leaving stored event snapshots alone.
function arrivalTier(p){
 if(p.type!=="soft"||!["silver-soft","gold-soft"].includes(p.id))return p;
 // Preserve bespoke product-only definitions that reuse a brochure ID.
 if(!["fizzy","juice","table-juice","water"].every(id=>p.groups.some(g=>g.id===id)))return p;
 const ids=p.id==="gold-soft"?["cocktails","mocktails"]:["mocktails"];
 const groups=p.groups.slice();
 for(const id of ids){
  const i=groups.findIndex(g=>g.kind==="recipe"&&g.id===id);
  if(groups[i]?.ownChoices)continue;
  const group={choices:[],formula:{method:"existing-po",servingsPerGuest:null},...groups[i],id,kind:"recipe",name:(id==="cocktails"?"Cocktails":"Mocktails")+" (arrival only)",limit:2,optional:false,unrestricted:false,fixed:false};
  if(i<0)groups.push(group);else groups[i]=group;
 }
 return {...p,groups};
}
export function withServicePackages(packages){
 packages=packages.map(arrivalTier);
 const existing=new Set(packages.map(p=>p.id));return [...SERVICE_PACKAGE_DEFAULTS.filter(p=>!existing.has(p.id)).map(p=>JSON.parse(JSON.stringify(p))),...packages].map(p=>({
  ...p,...(SOFT_PACKAGE_NAMES[p.id]?{name:SOFT_PACKAGE_NAMES[p.id]}:{}),
  ...(p.id==="silver-soft"&&!p.barLogisticsSettings&&packages.find(x=>x.id==="standard-soft")?.barLogisticsSettings?{barLogisticsSettings:packages.find(x=>x.id==="standard-soft").barLogisticsSettings}:{})
 }));
}
export function legacyServicePackageId(base){
 if(typeof base==="string"){
  base=base.trim();
  if(Object.hasOwn(SERVICE_PACKAGE_MODES,base))return base;
  const known=SERVICE_PACKAGE_DEFAULTS.find(p=>p.name.toLowerCase()===base.toLowerCase()&&Object.hasOwn(SERVICE_PACKAGE_MODES,p.id));
  if(known)return known.id;
 }
 if(["Full","Soft Drink Package","Standard Soft","Standard Soft Drink Package"].includes(base))return "silver-soft";
 if(["Table drinks","Table Drink Package","Table Drinks Package","TableOnly","Table Only"].includes(base))return "table-only";
 if(["No drinks","No Drinks","None"].includes(base))return "no-drinks";
 return null;
}
export function hasPlanningPackage(context){
 const event=context?.event;
 if(event?.approvedDrinksPackages)return true;
 if(context?.order?.status!=="Draft"||!event?.drinkPackages)return false;
 return (event.sessions||[]).some(({name})=>{
  const row=event.drinkPackages[name]??(["Breakfast","Lunch"].includes(name)?event.drinkPackages["Breakfast + Lunch"]:null);
  return !!legacyServicePackageId(row?.base);
 });
}
export function eventPackageRows(event){
 const scopes=event?.approvedDrinksPackages?.scopes||[];
 return (event?.sessions||[]).map(s=>{
  const approved=scopes.filter(x=>x.sessions?.includes(s.name)),legacy=event.drinkPackages?.[s.name]||event.drinkPackages?.[(s.name==="Breakfast"||s.name==="Lunch")?"Breakfast + Lunch":s.name];
  if(approved.length){const ids=approved.map(x=>x.packageId),mode=ids.map(packageCalculationMode).find(Boolean)||"Full";return {session:s.name,pax:s.pax,packageIds:ids,label:approved.map(x=>x.name).join(" + "),mode,alcohol:approved.some(x=>x.type==="alcohol"),approved:true};}
  if(event.approvedDrinksPackages)return {session:s.name,pax:s.pax,packageIds:[],label:"No Drinks",mode:"None",alcohol:false,approved:true};
  const id=legacyServicePackageId(legacy?.base??s.pack),label=SERVICE_PACKAGE_DEFAULTS.find(p=>p.id===id)?.name||"Not selected";
  return {session:s.name,pax:s.pax,packageIds:id?[id]:[],label:legacy?.alcohol||s.pack==="Reception"?label+" · Alcohol tier review required":label,mode:packageCalculationMode(id)||"None",alcohol:!!legacy?.alcohol,approved:false};
 });
}
export function legacyPackageDraft(event){
 return {alcohol:null,soft:eventPackageRows(event).filter(x=>!x.approved&&x.packageIds.length).map(x=>({session:x.session,packageId:x.packageIds[0],selected:{}})),special:[]};
}
export const SOFT_DRINK_FORMATS=Object.freeze(["Regular","Canned","Glass Btl"]);
export const packageDisplayName=p=>{const name=({"no-drinks":"No Drinks","table-only":"Table Drinks Package","silver-soft":"Silver Soft Drinks Package","gold-soft":"Gold Soft Drink Package"})[p.id]||p.name;return p.format&&!name.toLowerCase().includes(p.format.toLowerCase())?name+" · "+p.format:name;};
export const choiceDefaultForSession=(choice,session)=>session&&Array.isArray(choice.defaultSessions)?choice.defaultSessions.includes(session):choice.defaultSelected===true;
// Premium formats replace regular products one-for-one. Keep the configured
// incremental charge separate from the contracted alcohol package rate.
export function normalizeMixerUpgrades(input,groups){
 if(input===undefined)return undefined;
 if(!Array.isArray(input)||input.length>2)throw Error("INVALID_MIXER_UPGRADES");
 const regular=groups.filter(g=>isMixerGroup(g)&&g.kind==="product").flatMap(g=>g.choices.map(c=>({groupId:g.id,label:c.label,ref:c.ref})));
 return unique(input.map(u=>{
  if(!obj(u)||!["Canned","Glass Btl"].includes(u.format)||!["per-guest","fixed"].includes(u.priceBasis)||!Number.isSafeInteger(u.incrementPence)||u.incrementPence<=0||u.incrementPence>1000000||!Array.isArray(u.mappings)||!regular.length||u.mappings.length!==regular.length)throw Error("INVALID_MIXER_UPGRADE");
  const mappings=unique(u.mappings.map(m=>{
   if(!obj(m))throw Error("INVALID_MIXER_FORMAT_MAPPING");
   const groupId=key(m.groupId),label=str(m.label,120),ref=str(m.ref,120);
   const base=regular.find(c=>c.groupId===groupId&&c.label===label);
   if(!base||!/^product:.+/.test(ref)||ref===base.ref)throw Error("INVALID_MIXER_FORMAT_MAPPING");
   return {groupId,label,ref};
  }),m=>JSON.stringify([m.groupId,m.label]));
  if(new Set(mappings.map(m=>m.ref)).size!==mappings.length)throw Error("DUPLICATE_MIXER_FORMAT_PRODUCT");
  return {format:u.format,priceBasis:u.priceBasis,incrementPence:u.incrementPence,mappings};
 }),u=>u.format);
}
// Pure quotation basis, not a Finance posting or an approval.
export function mixerUpgradeIncrement(packageDefinition,format,pax){
 if(format==="Regular")return 0;
 if(!Number.isSafeInteger(pax)||pax<0||pax>100000)throw Error("INVALID_MIXER_UPGRADE_PAX");
 const upgrade=packageDefinition.mixerUpgrades?.find(u=>u.format===format);
 if(!upgrade)throw Error("MIXER_FORMAT_NOT_CONFIGURED");
 return upgrade.incrementPence*(upgrade.priceBasis==="per-guest"?pax:1);
}
export const timedDrinks=g=>/^(cocktails?|mocktails?)$/i.test(g.id)||/\b(?:cocktails?|mocktails?)\b/i.test(g.name);
export function serviceLabel(row){
 const m=row.serviceMinutes;
 return [row.servicePeriod==="day"?"Whole day":row.servicePeriod==="reception"?"Reception only":"",
  m?[m>=60?Math.floor(m/60)+"h":"",m%60?m%60+" min":""].filter(Boolean).join(" "):""].filter(Boolean).join(" · ");
}
function serviceFields(row,p,category=false){
 const result={};
 if(row.servicePeriod!==undefined){
  if(p.type!=="alcohol"||!["day","reception"].includes(row.servicePeriod))throw Error("INVALID_SERVICE_PERIOD");
  result.servicePeriod=row.servicePeriod;
 }
 if(row.serviceMinutes!==undefined){
  if(!category||p.type!=="alcohol"||!timedDrinks(row)||!Number.isInteger(row.serviceMinutes)||row.serviceMinutes<1||row.serviceMinutes>1440)throw Error("INVALID_SERVICE_DURATION");
  result.serviceMinutes=row.serviceMinutes;
 }
 return result;
}
export function normalizePackageMaster(input){
 if(!Array.isArray(input)||!input.length||input.length>30)throw Error("INVALID_PACKAGE_MASTER");
 return unique(input.map(p=>{
  if(!obj(p)||!["soft","alcohol"].includes(p.type)||typeof p.enabled!=="boolean"||!Array.isArray(p.groups)||p.groups.length>40||!Array.isArray(p.included)||p.included.length>60)throw Error("INVALID_PACKAGE");
  const name=str(p.name,80);if(!name)throw Error("INVALID_PACKAGE_NAME");
  if(p.format!==undefined&&(!SOFT_DRINK_FORMATS.includes(p.format)||p.type!=="soft"))throw Error("INVALID_SOFT_DRINK_FORMAT");
  if(p.id==="standard-soft-mixers"&&p.mixersDefault===false)throw Error("MIXERS_REQUIRED_FOR_PACKAGE");
  if(Object.hasOwn(SERVICE_PACKAGE_MODES,p.id)&&(p.type!=="soft"||p.groups.length))throw Error("INVALID_SERVICE_PACKAGE");
  const groups=unique(p.groups.map(g=>{
   if(!obj(g)||!["product","recipe"].includes(g.kind)||typeof g.fixed!=="boolean"||!Array.isArray(g.choices)||g.choices.length>(g.kind==="recipe"?1000:150))throw Error("INVALID_PACKAGE_GROUP");
   const name=str(g.name,80);if(!name)throw Error("INVALID_GROUP_NAME");
   const limit=g.limit===null?null:integer(g.limit,100);
   const choices=unique(g.choices.map(c=>{if(!obj(c))throw Error("INVALID_CHOICE");const label=str(c.label,120);if(!label)throw Error("INVALID_CHOICE");if(c.defaultSelected!==undefined&&typeof c.defaultSelected!=="boolean")throw Error("INVALID_DEFAULT_SELECTION");let defaultSessions;if(c.defaultSessions!==undefined){if(p.type!=="soft"||!Array.isArray(c.defaultSessions)||c.defaultSessions.length>20)throw Error("INVALID_DEFAULT_SESSIONS");defaultSessions=unique(c.defaultSessions.map(s=>{const value=str(s,48);if(!value)throw Error("INVALID_DEFAULT_SESSIONS");return value;}),x=>x);}return {...serviceFields(c,p),label,ref:str(c.ref||"",120),...(c.defaultSelected===true?{defaultSelected:true}:{}),...(defaultSessions!==undefined?{defaultSessions}:{})};}),c=>c.label.toLowerCase());
   if(limit!==null&&g.kind==="product"&&limit>choices.length)throw Error("LIMIT_EXCEEDS_OPTIONS");
   if(!g.fixed){const effective=effectivePackageGroup({...g,choices,limit});const sessions=new Set(choices.flatMap(c=>c.defaultSessions||[]));if(limit!==null&&choices.filter(c=>c.defaultSelected).length>limit)throw Error("DEFAULT_SELECTION_EXCEEDS_LIMIT");if(effective.limit!==null&&[...sessions].some(session=>choices.filter(c=>choiceDefaultForSession(c,session)).length>effective.limit))throw Error("SESSION_DEFAULT_SELECTION_EXCEEDS_LIMIT");}
   const f=g.formula||{};if(!["existing-po","servings-per-guest","shared-per-guest","manual-review"].includes(f.method))throw Error("INVALID_FORMULA");
   const rate=f.servingsPerGuest==null?null:num(f.servingsPerGuest,20);
   if(g.ownChoices!==undefined&&typeof g.ownChoices!=="boolean")throw Error("INVALID_CATEGORY_SCOPE");
   if(g.ownChoices&&limit!==null&&limit>choices.length)throw Error("LIMIT_EXCEEDS_OPTIONS");
   if(f.method==="shared-per-guest"&&!["cocktails","mocktails"].includes(g.id))throw Error("INVALID_SHARED_CATEGORY");
   if(["servings-per-guest","shared-per-guest"].includes(f.method)&&(g.kind!=="recipe"||rate===null||rate<=0))throw Error("RECIPE_RATE_REQUIRED");
   if(g.mixerGroup!==undefined&&typeof g.mixerGroup!=="boolean")throw Error("INVALID_MIXER_GROUP");
   if(g.unrestricted!==undefined&&typeof g.unrestricted!=="boolean")throw Error("INVALID_SELECTION_RULE");
   if(g.unrestricted===true&&limit!==null)throw Error("UNRESTRICTED_GROUP_HAS_LIMIT");
   return {...serviceFields(g,p,true),id:key(g.id),name,limit,fixed:g.fixed,...(g.ownChoices?{ownChoices:true}:{}),...(g.mixerGroup!==undefined?{mixerGroup:g.mixerGroup}:{}),...(g.unrestricted===true?{unrestricted:true}:{}),...(g.optional===true&&!g.fixed&&limit!==null?{optional:true}:{}),kind:g.kind,choices,formula:{method:f.method,servingsPerGuest:rate}};
  }),g=>g.id);
  if(p.mixerUpgrades!==undefined&&p.type!=="alcohol")throw Error("INVALID_MIXER_UPGRADES");
  const mixerUpgrades=normalizeMixerUpgrades(p.mixerUpgrades,groups);
  const costMethod=p.costMethod??"mapped";if(!["mapped","manual"].includes(costMethod))throw Error("INVALID_PACKAGE_COST_METHOD");
  const manualCost=p.manualCost==null?null:num(p.manualCost,10000);if(costMethod==="manual"&&manualCost===null)throw Error("MANUAL_PACKAGE_COST_REQUIRED");
  if(p.mixersDefault!==undefined&&typeof p.mixersDefault!=="boolean")throw Error("INVALID_MIXER_DEFAULT");
  if(p.serviceSettings!==undefined&&p.type!=="alcohol")throw Error("INVALID_ALCOHOL_STAFF_LOGISTICS");
  if(p.barLogisticsSettings!==undefined&&!["standard-soft","silver-soft"].includes(p.id))throw Error("INVALID_ALCOHOL_STAFF_LOGISTICS");
  return {id:key(p.id),name,type:p.type,...(p.serviceSettings!==undefined?{serviceSettings:alcoholLogisticsSettings(p.serviceSettings)}:{}),...(p.barLogisticsSettings!==undefined?{barLogisticsSettings:alcoholLogisticsSettings(p.barLogisticsSettings)}:{}),...(p.format?{format:p.format}:{}),...(mixerUpgrades!==undefined?{mixerUpgrades}:{}),...(p.mixersDefault!==undefined?{mixersDefault:p.mixersDefault}:{}),...(p.costMethod!==undefined?{costMethod}:{}),...(manualCost!==null?{manualCost}:{}),price:p.price===null&&Object.hasOwn(SERVICE_PACKAGE_MODES,p.id)?null:num(p.price,10000),duration:integer(p.duration,1440),minGuests:integer(p.minGuests,100000),enabled:p.enabled,groups,included:p.included.map(x=>str(x,160)),notes:str(p.notes||"",1000),mealAddOn:num(p.mealAddOn,10000),tableWineAddOn:num(p.tableWineAddOn,10000)};
 }),p=>p.id);
}
// Legacy additional-juice groups without a configured limit retain their old optional cap.
// Explicit Admin rules (including unlimited), table juice, recipes and mixers are independent.
export const isTableJuiceGroup=g=>g.id==="table-juice"||/^table[ -]+juices?$/i.test(g.name.trim());
export function effectivePackageGroup(group){
 if(group.fixed||group.unrestricted===true||group.kind!=="product"||isTableJuiceGroup(group)||(group.mixerGroup??group.id==="mixers")||!/(?:^|[\s-])juices?(?:$|[\s-])/i.test(group.id+" "+group.name)||group.limit!==null)return group;
 return {...group,limit:Math.min(2,group.choices.length),optional:true};
}
export function packageProjection(packages,showPrices=false){
 return packages.filter(p=>p.enabled).map(({id,name,type,price,duration,minGuests,groups,included,notes,mealAddOn,tableWineAddOn,mixersDefault,format,mixerUpgrades,serviceSettings,chargeNotes})=>({id,name:SOFT_PACKAGE_NAMES[id]||name,type,duration,minGuests,included,notes,...(legacySoftPackage(id)?{legacyOnly:true}:{}),...(id!=="no-drinks"?{chargeNotes:alcoholChargeNotes({id,type,eventBarSettings:eventBarSettings(packages)})}:{}),...(format?{format}:{}),...(showPrices&&type==="alcohol"?{mixerFormats:(mixerUpgrades||[]).map(u=>u.format)}:{}),...(mixersDefault!==undefined?{mixersDefault}:{}),...(showPrices?{price,mealAddOn,tableWineAddOn}:{}),groups:groups.map(effectivePackageGroup).map(({id,name,limit,fixed,optional,kind,choices,mixerGroup,unrestricted,serviceMinutes,servicePeriod})=>({...(serviceMinutes?{serviceMinutes}:{}),...(servicePeriod?{servicePeriod}:{}),id,name,limit,fixed,...(unrestricted===true?{unrestricted:true}:{}),...(mixerGroup!==undefined?{mixerGroup}:{}),...(optional===true?{optional:true}:{}),kind,choices:choices.map(c=>({label:c.label,...(c.servicePeriod?{servicePeriod:c.servicePeriod}:{}),...(c.defaultSelected===true?{defaultSelected:true}:{}),...(Array.isArray(c.defaultSessions)?{defaultSessions:[...c.defaultSessions]}:{})}))}))}));
}
// Master-configured mixer category; existing packages retain their stable mixer group ID.
export const isMixerGroup=g=>g?.mixerGroup??g?.id==="mixers";
export function beverageGroups(packageId,session,catalogue){
 const mode=SERVICE_PACKAGE_MODES[packageId];
 if(!["Full","TableOnly"].includes(mode)||!catalogue)return [];
 return ["Juices","Bar Juices","Water","Soft Drinks","Mixers","Juice Mixers"].flatMap(name=>{
  if(name==="Juices"&&session==="Reception"||mode==="TableOnly"&&!["Juices","Water"].includes(name))return [];
  const guides=(catalogue.guides[session]||[]).filter(g=>g.category===name);
  if(!guides.length)return [];
  const products=catalogue.products.filter(p=>p.category===(["Juice Mixers","Bar Juices"].includes(name)?"Juices":name));
  const defaults=guides.filter(g=>g.defaultOn).map(g=>({ref:g.ref,guide:g.key}));
  return [{name,guides,products,defaults,mixer:name.includes("Mixers")}];
 });
}
function normalizeBeverages(x,mixersRequired){
 if(x.beverages===undefined)return {};
 if(!obj(x.beverages)||!["Full","TableOnly"].includes(SERVICE_PACKAGE_MODES[x.packageId]))throw Error("INVALID_BEVERAGE_PACKAGE");
 const beverages={};
 for(const [name,rows] of Object.entries(x.beverages)){
  if(!["Juices","Bar Juices","Water","Soft Drinks","Mixers","Juice Mixers"].includes(name)||!Array.isArray(rows)||rows.length>100||["Juices","Bar Juices"].includes(name)&&rows.length>1||
     x.packageId==="table-only"&&!["Juices","Water"].includes(name)||name.includes("Mixers")&&!mixersRequired)throw Error("INVALID_BEVERAGE_CATEGORY");
  beverages[name]=unique(rows.map(row=>{
   if(!obj(row)||typeof row.ref!=="string"||!/^product:.{1,100}$/.test(row.ref)||typeof row.guide!=="string"||!row.guide||row.guide.length>150)throw Error("INVALID_BEVERAGE_RULE");
   return {ref:row.ref,guide:row.guide};
  }),row=>row.ref);
 }
 return Object.keys(beverages).length?{beverages}:{};
}
export function validateBeverages(choice,catalogue){
 const groups=beverageGroups(choice.packageId,choice.session,catalogue);
 for(const [name,rows] of Object.entries(choice.beverages||{})){
  const group=groups.find(g=>g.name===name);
  if(["Juices","Bar Juices"].includes(name)&&rows.length>1)throw Error("SELECT_ONE_JUICE_PER_SERVICE");
  if(!group)throw Error("INVALID_BEVERAGE_CATEGORY");
  for(const row of rows){
   const own=group.guides.filter(g=>g.ref===row.ref);
   if(!group.products.some(p=>p.ref===row.ref)||!(own.length?own:group.guides).some(g=>g.key===row.guide))throw Error("INVALID_BEVERAGE_RULE");
  }
 }
}
// A custom request is descriptive evidence, never a Product ID or quantity.
export function normalizePackageRequest(raw,packages,sessions,requests=[]){
 if(!obj(raw)||!Array.isArray(raw.soft)||raw.soft.length>20||!Array.isArray(raw.special)||raw.special.length>30)throw Error("INVALID_PACKAGE_REQUEST");
 const available=packages.filter(p=>p.enabled!==false),allowedSessions=new Set(sessions);
 const pick=(x,type)=>{
  if(!obj(x)||!obj(x.selected))throw Error("INVALID_SELECTION");
  const p=available.find(p=>p.id===x.packageId&&p.type===type);if(!p)throw Error("INVALID_PACKAGE");
  if(x.mixersRequired!==undefined&&typeof x.mixersRequired!=="boolean")throw Error("INVALID_MIXERS_REQUIRED");
  // Alcohol packages always include the configured regular mixers. Legacy saved
  // approvals are immutable; this rule applies on new draft validation/approval.
  if(["standard-soft-mixers","soft-drinks-mixers"].includes(p.id)&&x.mixersRequired===false)throw Error("MIXERS_REQUIRED_FOR_PACKAGE");
  const customSoft=type==="soft"&&p.id.startsWith("event-soft-");
  if(customSoft&&x.mixersRequired!==undefined&&x.mixersRequired!==p.mixersDefault)throw Error("CUSTOM_SOFT_MIXER_FORMAT_FIXED");
  const mixersRequired=type==="alcohol"||["standard-soft-mixers","soft-drinks-mixers"].includes(p.id)?true:customSoft?p.mixersDefault:x.mixersRequired??p.mixersDefault;
  const selected={};
  for(const [id,values] of Object.entries(x.selected)){
   const rawGroup=p.groups.find(g=>g.id===id),g=rawGroup&&effectivePackageGroup(rawGroup);if(!g||g.fixed&&!(isMixerGroup(g)&&mixersRequired===true)||!Array.isArray(values)||values.length>100)throw Error("INVALID_GROUP_SELECTION");
   if(isMixerGroup(g)&&mixersRequired===false)continue;
   const list=unique(values.map(v=>str(v,120)),x=>x);
   if(list.some(v=>!g.choices.some(c=>c.label===v))||!(type==="alcohol"&&isMixerGroup(g)&&g.kind==="product")&&g.limit!==null&&list.length>g.limit)throw Error("INVALID_SELECTION_LIMIT_OR_OPTION");
   selected[id]=list;
  }
  if(selected.fizzy?.includes("Sprite")||selected["fizzy-extra"]?.includes("Sprite")){
   for(const id of ["fizzy","fizzy-extra"])if(selected[id])selected[id]=selected[id].filter(label=>label!=="Lemonade");
  }
  if(type==="alcohol"||customSoft&&mixersRequired)for(const g of p.groups.filter(g=>isMixerGroup(g)&&g.kind==="product"))selected[g.id]=g.choices.map(c=>c.label);
  return {packageId:p.id,selected,...normalizeBeverages(x,mixersRequired),...(mixersRequired!==undefined?{mixersRequired}:{})};
 };
 if(raw.alcohol?.recipeService!==undefined&&!["whole-day","reception"].includes(raw.alcohol.recipeService))throw Error("INVALID_RECIPE_SERVICE");
 const alcohol=raw.alcohol==null?null:{...pick(raw.alcohol,"alcohol"),...(raw.alcohol.recipeService?{recipeService:raw.alcohol.recipeService}:{}),tableWine:raw.alcohol.tableWine===true};
 const soft=unique(raw.soft.map(x=>{if(!allowedSessions.has(x.session))throw Error("INVALID_SESSION");return {session:x.session,...pick(x,"soft")};}),x=>x.session);
 const special=raw.special.map(x=>{
  if(!obj(x)||!allowedSessions.has(x.session)||!["catalogue","custom"].includes(x.kind))throw Error("INVALID_SPECIAL_REQUEST");
  const note=str(x.note||"",400);
  let context={};
  if(x.groupId!==undefined){
   const packageId=key(x.packageId),groupId=key(x.groupId),meal=x.meal||"";
   const pack=packages.find(p=>p.id===packageId),group=pack?.groups.find(g=>g.id===groupId);
   if(!group||meal!==(pack.type==="soft"?x.session:""))throw Error("INVALID_REQUEST_CATEGORY");
   context={packageId,groupId,meal,category:group.name};
  }
  if(x.kind==="custom"){const label=str(x.label,120);if(!label)throw Error("REQUEST_NAME_REQUIRED");return {...context,kind:x.kind,session:x.session,label,note};}
  const item=requests.find(r=>r.id===x.itemId);if(!item)throw Error("UNKNOWN_REQUEST_ITEM");
  return {...context,kind:x.kind,session:x.session,itemId:item.id,label:item.label,note};
 });
 return {alcohol,soft,special};
}

// A session draft save changes only that session's soft package and requests.
// Alcohol is event-wide and must be saved explicitly as a shared selection.
export function mergePackageSession(previous,submitted,session,sessions){
 if(!sessions.includes(session)||!obj(submitted)||!Array.isArray(submitted.soft)||!Array.isArray(submitted.special))throw Error("INVALID_SESSION");
 if(submitted.soft.some(x=>x.session!==session)||submitted.special.some(x=>x.session!==session))throw Error("INVALID_SESSION");
 const prior=previous||{alcohol:null,soft:[],special:[]};
 return {alcohol:prior.alcohol||null,soft:[...(prior.soft||[]).filter(x=>x.session!==session),...submitted.soft],special:[...(prior.special||[]).filter(x=>x.session!==session),...submitted.special]};
}
const normalizedName=x=>String(x||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]/g,"");
const serviceMeal=s=>s==="Reception"||s==="Dinner";
// Selling-price overrides are event-specific, not master edits or extra sales.
// A single agreed price per package ID applies to all selected scopes of that package.
export function normalizeEventPackagePrices(input,selection,packages){
 if(!Array.isArray(input)||input.length>30)throw Error("INVALID_EVENT_PACKAGE_PRICES");
 const selected=new Set([selection.alcohol?.packageId,...selection.soft.map(x=>x.packageId)].filter(Boolean));
 return unique(input.map(x=>{
  if(!obj(x))throw Error("INVALID_EVENT_PACKAGE_PRICE");
  const packageId=key(x.packageId),price=num(x.price,10000),reason=str(x.reason,250);
  if(!selected.has(packageId)||!packages.some(p=>p.id===packageId&&p.enabled!==false)||!reason||Math.abs(price*100-Math.round(price*100))>0.000001)throw Error("INVALID_EVENT_PACKAGE_PRICE");
  return {packageId,price,reason};
 }),x=>x.packageId);
}
export function applyEventPackagePrices(packages,overrides=[]){
 const prices=new Map(overrides.map(x=>[x.packageId,x.price]));
 return packages.map(p=>prices.has(p.id)?{...p,price:prices.get(p.id)}:p);
}
export function buildApprovedPackagePlan(selection,packages,sessions,options){
 const sessionNames=sessions.map(s=>s.name),selected=normalizePackageRequest(selection,packages,sessionNames,options.requests||[]);
 const items=[],scopes=[],warnings=[],missing=[];
 const push=(choice,type,sessionList)=>{
  const p=packages.find(x=>x.id===choice.packageId);
  if(!p||!sessionList.length)throw Error("PACKAGE_SESSION_REQUIRED");
  scopes.push({packageId:p.id,name:packageDisplayName(p),type,sessions:sessionList,price:p.price,tableWine:choice.tableWine===true,...(choice.mixersRequired!==undefined?{mixersRequired:choice.mixersRequired}:{}),...(Object.hasOwn(SERVICE_PACKAGE_MODES,p.id)?{calculationMode:SERVICE_PACKAGE_MODES[p.id]}:{})});
  if(choice.beverages){
   validateBeverages(choice,options.beverages);
   scopes.at(-1).beverages=choice.beverages;
   for(const [group,rows] of Object.entries(choice.beverages))for(const {ref} of rows){
    const product=options.beverages.products.find(p=>p.ref===ref);
    items.push({packageId:p.id,groupId:group==="Juices"?"table-juice":group==="Bar Juices"?"bar-juice":"service-"+group.toLowerCase().replaceAll(" ","-"),
     group,kind:"product",label:product.label,productName:product.label,category:product.category,ref,sessions:sessionList,formula:{method:"existing-po"}});
   }
  }
  for(const rawGroup of p.groups){
   const g=effectivePackageGroup(rawGroup),mixer=isMixerGroup(g);if(mixer&&choice.mixersRequired===false)continue;
   const includedMixer=type==="alcohol"&&mixer&&g.kind==="product";
   const labels=includedMixer||g.fixed&&!(mixer&&choice.mixersRequired===true&&Object.hasOwn(choice.selected,g.id))?g.choices.map(c=>c.label):choice.selected[g.id]||[];
   if(includedMixer&&!labels.length)missing.push(p.name+" / "+g.name+": configure regular mixer products in Admin");
   const customCount=(options.eventCustomAlcoholId===p.id||options.eventCustomSoftId===p.id&&!selected.alcohol&&sessionList.some(serviceMeal))&&g.kind==="recipe"? (options.eventCustomRecipes||[]).filter(r=>g.id===(r.type==="Cocktail"?"cocktails":"mocktails")).length:0;
   if(!includedMixer&&!g.fixed&&!g.optional&&g.limit!==null&&labels.length+customCount!==g.limit)missing.push(p.name+" / "+g.name+": select "+g.limit);
   for(const label of labels){
    if(g.id==="fizzy"&&label==="Lemonade"&&(choice.selected["fizzy-extra"]?.includes("Sprite")||choice.selected.fizzy?.includes("Sprite")))continue;
    const c=g.choices.find(x=>x.label===label);
    const pool=g.kind==="recipe"?options.recipes:options.products;
    const found=c.ref?pool.filter(x=>x.id===c.ref):pool.filter(x=>normalizedName(x.label)===normalizedName(label));
    if(found.length!==1){missing.push(p.name+" / "+g.name+" / "+label+": map to an existing "+g.kind);continue;}
    const target=found[0],item={packageId:p.id,groupId:g.id,group:g.name,kind:g.kind,label,ref:target.id,productName:target.label,category:target.category,sessions:sessionList,formula:g.formula,tableWine:choice.tableWine===true};
    items.push(item);
    if(g.formula.method==="manual-review"||g.kind==="recipe"&&!["mocktails","cocktails"].includes(g.id)&&g.formula.method!=="servings-per-guest")warnings.push(label+": review quantities / recipe servings in Drinks PO.");
   }
  }
 };
 if(selected.alcohol)push(selected.alcohol,"alcohol",sessionNames.filter(serviceMeal));
 const covered=[];
 for(const s of selected.soft){
  if(selected.alcohol&&serviceMeal(s.session)){covered.push({session:s.session,packageId:s.packageId});continue;}
  push(s,"soft",[s.session]);
 }
 if(selected.special.length)warnings.push("Special requests are recorded for review only; no extra purchase quantities are created automatically.");
 return {selection:selected,scopes,items,covered,missing,warnings};
}
// A shared Reception/Dinner package serves its table drinks with Dinner.
export function tableDrinkSessions(sessions){
 const names=[...new Set(sessions||[])];
 return names.includes("Reception")&&names.includes("Dinner")?names.filter(n=>n!=="Reception"):names;
}
export function packageTableDrinkRows(scope,items){
 const rows=[];
 for(const item of items||[]){
  const group=String(item.groupId||item.group||"").trim().toLowerCase();
  const juice=group==="table-juice"||/^table[ -]+juices?$/.test(group);
  const wine=/^wine-(red|white|rose)$/.test(group)||/^(red|white|ros[eé]) wines?$/.test(group);
  if(!juice&&!(wine&&scope.tableWine===true))continue;
  for(const session of tableDrinkSessions(scope.sessions))rows.push({session,kind:juice?"Table juice":"Wine on tables",label:item.label});
 }
 return rows;
}
export function tableDrinksForSession(plans,session){
 const seen=new Set(),rows=[];
 for(const p of plans||[])for(const row of p.tableDrinks||packageTableDrinkRows(p,p.items)){
  if(row.session!==session||!row.label)continue;
  const key=JSON.stringify([row.kind,row.label]);if(seen.has(key))continue;seen.add(key);rows.push(row);
 }
 return rows;
}
export function approvedPackageSummary(plan){
 return (plan?.scopes||[]).map(s=>({name:s.name,packageId:s.packageId,...(s.packageId!=="no-drinks"&&s.sessions.some(n=>n!=="Breakfast")&&(s.type==="alcohol"||plan.staffLogistics?.mode==="event-wide"||plan.packageChargeNotes?.[s.packageId])?{type:s.type,chargeNotes:alcoholChargeNotes({id:s.packageId,type:s.type,chargeNotes:plan.packageChargeNotes?.[s.packageId],serviceSettings:plan.staffLogistics?.settings})}:{}),calculationMode:s.calculationMode||SERVICE_PACKAGE_MODES[s.packageId]||null,sessions:s.sessions,tableWine:s.tableWine,...(s.mixersRequired!==undefined?{mixersRequired:s.mixersRequired}:{}),items:(plan.items||[]).filter(i=>i.packageId===s.packageId&&i.sessions.some(x=>s.sessions.includes(x))).map(i=>({label:i.label,group:i.group})),tableDrinks:packageTableDrinkRows(s,(plan.items||[]).filter(i=>i.packageId===s.packageId&&i.sessions.some(x=>s.sessions.includes(x))))}));
}
export const packageCocktails=(plan,sessions)=>recipeAllowance(plan,sessions,"cocktails","Cocktail",plan?.serviceCocktails);
export const packageMocktails=(plan,sessions)=>recipeAllowance(plan,sessions,"mocktails","Mocktail",plan?.serviceMocktails);
// Independent allowances for cocktails and mocktails per session. Distribute whole servings in
// approved choice order so odd guest counts never create extra servings.
function recipeAllowance(plan,sessions,groupId,type,service){
 const result=[];
 for(const {name:session,pax} of sessions){
  if(!Number.isSafeInteger(pax)||pax<=0||!["Breakfast","Lunch","Reception","Dinner"].includes(session))continue;
  const items=(plan?.items||[]).filter(i=>i.kind==="recipe"&&i.groupId===groupId&&i.sessions.includes(session));
  const shared=i=>["existing-po","shared-per-guest"].includes(i.formula?.method);
  const names=new Set(items.filter(shared).map(i=>i.productName));
  const rate=items.find(i=>i.formula?.method==="shared-per-guest")?.formula.servingsPerGuest??1;
  if(plan?.alcoholService){
   if(!service?.sessions.includes(session))continue;
   names.clear();
   for(const name of service.names)if(!items.some(i=>i.productName===name&&!shared(i)))names.add(name);
  }else if(["Reception","Dinner"].includes(session)&&plan?.scopes?.some(s=>s.sessions.includes(session)&&!s.calculationMode&&s.packageId!=="no-drinks")){
   for(const r of plan.customRecipes||[])if(r.type===type)names.add(r.name);
  }
  const total=packageServings(pax,rate);
  let index=0;
  for(const name of names)result.push({name,session,servings:Math.floor(total/names.size)+(index++<total%names.size?1:0)});
 }
 return result;
}
export function packagePOPrefill(plan,sessions,options){
 const alcohol=[],drinks=[],juiceIds={},warnings=[...(plan?.warnings||[])],seen=new Set();
 if(!plan)return {alcohol,drinks,juiceIds,warnings};
 for(const d of [...packageMocktails(plan,sessions),...packageCocktails(plan,sessions)])if(d.servings>0&&(options.recipes||[]).some(r=>r.name===d.name))drinks.push(d);
 for(const i of plan.items||[]){
  if(i.formula?.method==="manual-review"){warnings.push(i.label+": manual procurement review required.");continue;}
  if(i.kind==="recipe"){
   if(i.formula?.method!=="servings-per-guest")continue;
   const recipe=(options.recipes||[]).find(r=>r.name===i.productName),eligible=[...new Set(i.sessions.filter(s=>s==="Reception"||s==="Dinner"||["Breakfast","Lunch"].includes(s)&&plan.scopes?.some(scope=>scope.type==="soft"&&scope.packageId===i.packageId&&scope.sessions.includes(s))))];
   if(!recipe||!eligible.length){warnings.push(i.label+": recipe/session needs review.");continue;}
   for(const servingSession of eligible){
    const guest=sessions.find(s=>s.name===servingSession)?.pax;
    if(!Number.isFinite(guest)){warnings.push(i.label+" / "+servingSession+": recipe/session needs review.");continue;}
    const servings=packageServings(guest,i.formula.servingsPerGuest);
    if(servings>0&&!drinks.some(d=>d.name===recipe.name&&d.session===servingSession))drinks.push({name:recipe.name,session:servingSession,servings});
   }
   continue;
  }
  const id=i.ref.replace(/^product:/,""),product=(options.alcohol||[]).find(p=>String(p.id)===id);
  if(["welcome","beer","wine-red","wine-white","wine-rose","spirits","shots","shots-0","shots-1"].includes(i.groupId)){
   if(!product){warnings.push(i.label+": not supported by current alcohol calculation catalogue.");continue;}
   if(seen.has(id))continue;seen.add(id);
   alcohol.push({id,service:i.groupId==="welcome"?"Reception Only":i.groupId.startsWith("wine-")?(i.tableWine?"On Table":"From Bar"):"Bar",override:null});
  }else if(i.groupId==="table-juice"){
   for(const meal of tableDrinkSessions(i.sessions))if(["Breakfast","Lunch","Dinner"].includes(meal)){
    if((options.juices||[]).some(p=>String(p.id)===id))juiceIds[meal]=id;
    else warnings.push(i.label+": no matching table juice option.");
   }
  }
 }
 warnings.push("Review soft drinks, water and mixers against selected products; existing meal formulas may include default brands. No arbitrary extra quantity has been added.");
 return {alcohol,drinks,juiceIds,warnings:[...new Set(warnings)]};
}

// Reconcile only selections known to have originated from a prior package.
// Keep independent manual products and quantities, and identify uncertain
// retained quantities for operator review rather than guessing their origin.
export function reconcilePackagePOSelection({alcohol=[],drinks=[],previous=null,next,previousPrefill=null,prefill,hasOverride=()=>false}){
 const warnings=[],drinkKey=d=>JSON.stringify([d.name,d.session||""]);
 const priorAlcohol=new Set((previous?.items||[]).filter(i=>i.kind==="product"&&/^(welcome|beer|wine-(red|white|rose)|spirits|shots(?:-\d+)?)$/.test(i.groupId)).map(i=>i.ref.replace(/^product:/,"")));
 const latestAlcohol=new Map(prefill.alcohol.map(a=>[String(a.id),a]));
 const a=[];
 for(const saved of alcohol){
  const id=String(saved.id),current=latestAlcohol.get(id);
  if(current){a.push({...saved,service:current.service,override:saved.service===current.service?saved.override:null});latestAlcohol.delete(id);}
  else if(!priorAlcohol.has(id))a.push(saved);
  else if(saved.override!=null||hasOverride(id)){a.push(saved);warnings.push("Former package product "+id+": manually edited quantity retained; review or remove.");}
 }
 a.push(...latestAlcohol.values());
 const priorRecipes=new Set((previous?.items||[]).filter(i=>i.kind==="recipe").flatMap(i=>i.sessions.map(session=>drinkKey({name:i.productName,session}))));
 const latestRecipes=new Set((next?.items||[]).filter(i=>i.kind==="recipe").flatMap(i=>i.sessions.map(session=>drinkKey({name:i.productName,session}))));
 const previousAuto=new Map((previousPrefill?.drinks||[]).map(d=>[drinkKey(d),d.servings]));
 const latestAuto=new Map(prefill.drinks.map(d=>[drinkKey(d),d]));
 const d=[];
 for(const saved of drinks){
  const key=drinkKey(saved),current=latestAuto.get(key),wasAutomatic=previousAuto.has(key)&&previousAuto.get(key)===saved.servings;
  if(current){d.push(wasAutomatic?current:saved);if(!wasAutomatic&&saved.servings!==current.servings)warnings.push(saved.name+" / "+saved.session+": existing servings retained; review against updated package.");latestAuto.delete(key);}
  else if(priorRecipes.has(key)&&!latestRecipes.has(key)){if(!wasAutomatic){d.push(saved);warnings.push(saved.name+" / "+saved.session+": former package recipe retained for manual review.");}}
  else d.push(saved);
 }
 d.push(...latestAuto.values());
 return {alcohol:a,drinks:d,warnings};
}

// Only service selection identifiers participate in this comparison. Purchase
// quantities, ingredient rows, supplier routing, stock and pack changes do not.
export function procurementChoiceReview({plan=null,alcohol=[],drinks=[],options={},sessions=[]}={}){
 const a=new Map(alcohol.map(x=>[String(x.id),x])),recipes=drinks.filter(x=>Number(x.servings)>0&&x.name);
 const names=new Map((options.alcohol||[]).map(p=>[String(p.id),p.name||p.item||p.label||String(p.id)]));
 const baseline=packagePOPrefill(plan,sessions,options),approvedItems=plan?.items||[],lines=[];
 for(const [id] of a)if(!approvedItems.some(x=>x.kind==="product"&&x.ref==="product:"+id))lines.push("Add product for review: "+(names.get(id)||id));
 for(const prev of baseline.alcohol)if(!a.has(String(prev.id)))lines.push("Review missing PO product: "+(names.get(String(prev.id))||prev.id));
 for(const d of recipes)if(!approvedItems.some(x=>x.kind==="recipe"&&x.productName===d.name&&(!d.session||x.sessions?.includes(d.session))))lines.push("Review recipe: "+d.name+(d.session?" / "+d.session:" / session to confirm"));
 for(const prev of baseline.drinks)if(!recipes.some(d=>d.name===prev.name&&(!d.session||d.session===prev.session)))lines.push("Review missing PO recipe: "+prev.name+" / "+prev.session);
 return {lines:[...new Set(lines)],productRefs:[...a.keys()].map(id=>"product:"+id),recipeRefs:recipes.map(x=>({ref:"recipe:"+x.name,session:x.session||""}))};
}
// Apply only unambiguous additions to a selected, unapproved package. Never
// choose a tier, remove an existing selection, exceed a choice limit, or guess
// whether a single-meal recipe applies to the shared Reception/Dinner scope.
export function proposeProcurementChoices(initial,packages,sessions,review){
 const selection=structuredClone(initial||{}),added=[],unresolved=[];
 const scopes=[...(selection.alcohol?[{choice:selection.alcohol,sessions:sessions.filter(x=>x==="Reception"||x==="Dinner"),type:"alcohol"}]:[]),...(selection.soft||[]).filter(x=>!selection.alcohol||!["Reception","Dinner"].includes(x.session)).map(choice=>({choice,sessions:[choice.session],type:"soft"}))];
 const targets=[...(review?.productRefs||[]).map(ref=>({ref,type:"product"})),...(review?.recipeRefs||[]).map(x=>({...x,type:"recipe"}))];
 for(const t of targets){
  const applicable=scopes.filter(s=>t.type==="product"?s.type==="alcohol":t.session&&s.sessions.length===1&&s.sessions[0]===t.session);
  const matches=applicable.flatMap(scope=>{const p=packages.find(x=>x.id===scope.choice.packageId&&x.enabled!==false);return (p?.groups||[]).flatMap(raw=>{const g=effectivePackageGroup(raw);if(g.fixed||isMixerGroup(g)||g.kind!==t.type)return [];return g.choices.filter(c=>c.ref===t.ref).map(c=>({scope,g,c}));});});
  if(matches.length!==1){unresolved.push(t.ref.replace(/^(product|recipe):/,"")+" · select category/scope manually");continue;}
  const {scope,g,c}=matches[0],choice=scope.choice;choice.selected??={};const current=choice.selected[g.id]||[];
  if(current.includes(c.label))continue;
  if(g.limit!==null&&current.length>=g.limit){unresolved.push(c.label+" · choice limit reached");continue;}
  choice.selected[g.id]=[...current,c.label];added.push(c.label+" · "+g.name);
 }
 return {selection,added,unresolved:[...new Set(unresolved)]};
}

// Edit the same references as the full tier editors. Never guess a catalogue ID.
export function houseWineTiers(packages,products){
 const specs=[["wine-red","House Red",/^red wine$/i],["wine-white","House White",/^white wine$/i],["welcome","Welcome wine",/^(prosecco|champagne|sparkling wine\s*\/\s*champagne)$/i]];
 return ["gold","diamond","platinum"].flatMap(id=>{
  const p=packages.find(x=>x.type==="alcohol"&&x.id===id);
  if(!p)return [];
  const rows=specs.map(([key,label,category])=>{
   const group=p.groups.find(g=>g.kind==="product"&&g.id===key);
   const welcome=key==="welcome";
   const matches=group?.choices.filter(c=>welcome?group.fixed&&group.choices.length===1:c.label.trim().toLowerCase()===label.toLowerCase())||[];
   const choice=matches.length===1?matches[0]:null;
   const pool=products.filter(x=>category.test(String(x.category).trim()));
   const options=pool.map(x=>[x.id,x.label]);
   if(choice?.ref&&!pool.some(x=>x.id===choice.ref))options.push([choice.ref,"Existing mapping — review in "+p.name]);
   const set=ref=>{
    const product=pool.find(x=>x.id===ref);
    if(!choice||ref&&!product)throw Error("Review "+p.name+" · "+label);
    choice.ref=ref;
    if(welcome&&product)choice.label=/prosecco/i.test(product.label)?"Prosecco":/champagne/i.test(product.label)?"House Champagne":product.label;
   };
   return {label:welcome&&choice?choice.label:label,choice,options,set,valid:!!choice&&pool.some(x=>x.id===choice.ref)};
  });
  return [{id,name:p.name,rows}];
 });
}
export function applyGoldHouseWines(tiers){
 const gold=tiers.find(t=>t.id==="gold");
 if(!gold||!gold.rows.every(r=>r.valid)||tiers.some(t=>t.rows.some(r=>!r.choice)))throw Error("Select all three Gold wines and review missing tier choices first.");
 for(const t of tiers)if(t!==gold)t.rows.forEach((r,i)=>{if(r.label===gold.rows[i].label)r.set(gold.rows[i].choice.ref);});
}

// Decimal rates are entered by people. Round only the exact product upwards,
// including when the shortest decimal representation uses scientific notation.
export function packageServings(pax,rate){
 if(!Number.isSafeInteger(pax)||pax<0||!Number.isFinite(rate)||rate<=0||rate>20)throw Error("INVALID_RECIPE_QUANTITY");
 const [decimal,exponent="0"]=String(rate).split("e");
 const [whole,fraction=""]=decimal.split(".");
 const denominator=10n**BigInt(fraction.length-Number(exponent));
 return Number((BigInt(pax)*BigInt(whole+fraction)+denominator-1n)/denominator);
}

const catalogueVariants=new Map(Object.entries({
 "Mineral water (glass bottle)": "Still Water Hildon 1litr",
 "Sprite": "Sprite 1.75 litr",
 "Zinfandel Rosé": "Zinfandel Rosé 750ml",
 "Haku": "Haku Vodka 750ml",
 "AU flavoured [flavour unspecified]": "AU flavoured 750ml",
 "JW Green Label": "JW Green Label 750ml",
 "Kraken": "Kraken Rum 750ml",
 "Courvoisier V.S.O.P": "Courvoisier VSOP 750ml",
 "Absolute [source spelling; verify as product]": "Absolute Vodka 750ml",
 "Apple": "Apple Juice 1lit",
 "Bacardi": "Bacardi White 750ml",
 "Baileys": "Bailey's 750ml",
 "Beefeater": "Beefeater 750ml",
 "Belvedere": "Belvedere Vodka 750ml",
 "Bombay Sapphire": "Bombay Sapphire 750ml",
 "BrewDog IPA": "Brewdog Punk IPA",
 "Budweiser": "Budweiser Glass Btl",
 "Captain Morgan": "Captain Morgan Spiced 750ml",
 "Chardonnay": "Chardonnay",
 "Chivas Regal": "Chivas Regal 12 Years 750ml",
 "Coke": "Coke 1.75 litr",
 "Coke Zero": "Coke Zero 1.75 litr",
 "Corona": "Corona Glass Btl",
 "Courvoisier V.S": "Courvoisier VS 750ml",
 "Cranberry": "Cranberry juice 1lit",
 "Cîroc": "Ciroc Vodka 750ml",
 "Cîroc flavoured [flavour unspecified]": "Cîroc Red Berry 750ml",
 "Cîroc flavoured [variant unspecified]": "Cîroc Red Berry 750ml",
 "Diet / Zero Coke": "Coke Zero 1.75 litr",
 "Diet Coke": "Diet Coke canned 330ml",
 "Fanta": "Fanta Orange 1.75 litr",
 "Glenfiddich": "Glenfidditch 12 Years 750ml",
 "Glenfiddich 12y": "Glenfidditch 12 Years 750ml",
 "Glenlivet 12y": "Glenlivet 12y 750ml",
 "Glenmorangie": "Glenmorangie 10y",
 "Gordons": "Gordons Gin 750ml",
 "Grey Goose": "Grey Goose 750ml",
 "Guava": "Guava juice 1lit",
 "Guinness": "Ginness Beer Glass Btl",
 "Heineken": "Heineken Glass Btl",
 "Hendricks": "Hendrick's Gin 750ml",
 "JW Black Label": "JW Black Lable 750ml",
 "JW Double Black Label": "Jw Double Black Whisky 700ml",
 "JW Gold Label": "JW Gold Lable  700ml",
 "Jameson": "Jamesons Irish Whisky 750ml",
 "Jim Beam": "Jim Beam Whisky",
 "Kahlua": "Kahlua 750ml",
 "Laphroaig 10y": "Laphroigh 10Y 750ml",
 "Lemonade": "Lemonade 1.75 litr",
 "Lychee": "Lychee Juice 1lit",
 "Malbec": "Malbec",
 "Malibu": "Malibu 750ml",
 "Martel V.S": "Martell VS 750ml",
 "Merlot": "French Merlot",
 "Orange": "Orange Juice 1lit",
 "Passion Fruit": "Passion fruit juice 1lit",
 "Peroni": "Peroni Glass Btl",
 "Pineapple": "Pineapple juce 1lit",
 "Pinot Grigio": "Sentina Pinot Grigio",
 "Remy Martin V.S.O.P": "Remy Martin VSOP 750ml",
 "Riesling": "Henri Ehrhart 'Élément Terre' Riesling",
 "Rioja": "Rioja Red Wine",
 "Sambuca": "Sambuca",
 "San Miguel": "San Miguel Glass Btl",
 "Sauvignon Blanc": "Sauvignon Blanc",
 "Sparkling water": "Sparkling Water Hildon 1litr",
 "Still water": "Still Water Hildon 1litr",
 "Tanqueray": "Tanqueray 750ml",
 "Tequila Gold": "Jose Cuervo Gold 750ml",
 "Tequila Rose": "Tequila Rose 750ml",
 "Tequila Silver": "Jose Cuervo Silver 750ml",
 "Tropical": "Tropical Juice 1lit",
 "Woodford Reserve": "Woodford Reserve"
}));
const productKey=s=>String(s??"").trim().replace(/\s+/g," ").toLowerCase();
export function packageVariantReview(packages,products,type){
 const rows=[];
 for(const p of packages){
  if(!p.enabled||type&&p.type!==type)continue;
  for(const g of p.groups){
   if(g.kind!=="product")continue;
   const used=new Set(g.choices.map(c=>c.ref).filter(Boolean));
   for(const choice of g.choices){
    if(choice.ref)continue;
    const row={tier:packageDisplayName(p),group:g.name,choice};
    rows.push(row);
    const target=catalogueVariants.get(choice.label)||choice.label;
    const matches=products.filter(x=>productKey(x.label)===productKey(target));
    if(matches.length!==1){row.reason=matches.length?"Multiple matches":"No matching product";continue;}
    const option=matches[0];
    if(p.format&&p.format!=="Regular"&&catalogueVariants.has(choice.label)){
     row.reason="Check "+p.format+" format";continue;
    }
    if(used.has(option.id)){row.reason="Already in this group";continue;}
    if(g.id==="fizzy-extra"&&p.groups.some(other=>other.id==="fizzy"&&other.choices.some(c=>c.ref===option.id||!c.ref&&catalogueVariants.get(c.label)===target))){
     row.reason="Already included in soft drinks";continue;
    }
    row.option=option;
    used.add(option.id);
   }
  }
 }
 return rows;
}

export const catalogueKey=value=>String(value??"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").trim().toLowerCase().replace(/\s+/g," ");
export function catalogueMatches(options,query,category=""){
 const terms=catalogueKey(query).split(" ");
 return options.filter(x=>{
  if(category&&x.category!==category)return false;
  const text=catalogueKey([x.label,x.category,x.id,x.size].join(" "));
  return terms.every(t=>text.includes(t));
 });
}
export function selectCatalogueChoice(group,item,current=null,alias=""){
 if(!item?.id||!item.label||!item.id.startsWith(group.kind+":")||item.id.length>120)throw Error("Select a valid "+group.kind+".");
 if(!current&&group.choices.length>=150)throw Error("This group already has 150 items.");
 const label=alias.trim()||item.label.trim();
 if(!label||label.length>120)throw Error("Use guest wording of 1–120 characters.");
 if(group.choices.some(c=>c!==current&&(c.ref===item.id||catalogueKey(c.label)===catalogueKey(label))))throw Error("This item or guest wording is already in this group.");
 if(current)Object.assign(current,{ref:item.id,label});
 else group.choices.push({label,ref:item.id});
}
export async function createCatalogueProduct(call,{name,category,size,unit,pack},active){
 const path="/api/admin/studio/master/ingredients";
 const item=name.trim();
 if(!item||item.length>120||!category||!["ml","g","Each"].includes(unit)||!Number.isFinite(size)||size<=0||!Number.isSafeInteger(pack)||pack<1)throw Error("Enter a product, category, positive size and whole pack quantity.");
 const master=await call(path+"?locations=1");
 if(!active())throw Error("Reopen the editor to continue.");
 const col=master.headers.indexOf("item");
 if(col<0||!Number.isSafeInteger(master.revision))throw Error("Refresh the product catalogue.");
 if(master.rows.some(row=>catalogueKey(row[col])===catalogueKey(item)))throw Error("This name already exists. Choose it from Products.");
 const result=await call(path,"POST",{operation:"add",expectedRevision:master.revision,values:{item,category,"Bottle Size":String(size),unit,Yield:String(size),"case size":String(pack),Source:"Supplier",available_locations:"[]",unit_price:"0",price_basis:"Single"}});
 const id=String(result.createdProduct?.id??"");
 if(!/^\d+$/.test(id))throw Error("Check the product list before trying again. No ID was returned.");
 return {id:"product:"+id,label:item,category,size:size+" "+unit};
}
