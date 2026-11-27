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
export function normalizePackageMaster(input){
 if(!Array.isArray(input)||!input.length||input.length>30)throw Error("INVALID_PACKAGE_MASTER");
 return unique(input.map(p=>{
  if(!obj(p)||!["soft","alcohol"].includes(p.type)||typeof p.enabled!=="boolean"||!Array.isArray(p.groups)||p.groups.length>40||!Array.isArray(p.included)||p.included.length>60)throw Error("INVALID_PACKAGE");
  const name=str(p.name,80);if(!name)throw Error("INVALID_PACKAGE_NAME");
  const groups=unique(p.groups.map(g=>{
   if(!obj(g)||!["product","recipe"].includes(g.kind)||typeof g.fixed!=="boolean"||!Array.isArray(g.choices)||g.choices.length>150)throw Error("INVALID_PACKAGE_GROUP");
   const name=str(g.name,80);if(!name)throw Error("INVALID_GROUP_NAME");
   const limit=g.limit===null?null:integer(g.limit,100);
   const choices=unique(g.choices.map(c=>{if(!obj(c))throw Error("INVALID_CHOICE");const label=str(c.label,120);if(!label)throw Error("INVALID_CHOICE");return {label,ref:str(c.ref||"",120)};}),c=>c.label.toLowerCase());
   if(limit!==null&&g.kind==="product"&&limit>choices.length)throw Error("LIMIT_EXCEEDS_OPTIONS");
   const f=g.formula||{};if(!["existing-po","servings-per-guest","manual-review"].includes(f.method))throw Error("INVALID_FORMULA");
   const rate=f.servingsPerGuest==null?null:num(f.servingsPerGuest,20);
   if(f.method==="servings-per-guest"&&(g.kind!=="recipe"||rate===null||rate<=0))throw Error("RECIPE_RATE_REQUIRED");
   return {id:key(g.id),name,limit,fixed:g.fixed,kind:g.kind,choices,formula:{method:f.method,servingsPerGuest:rate}};
  }),g=>g.id);
  return {id:key(p.id),name,type:p.type,price:num(p.price,10000),duration:integer(p.duration,1440),minGuests:integer(p.minGuests,100000),enabled:p.enabled,groups,included:p.included.map(x=>str(x,160)),notes:str(p.notes||"",1000),mealAddOn:num(p.mealAddOn,10000),tableWineAddOn:num(p.tableWineAddOn,10000)};
 }),p=>p.id);
}
export function packageProjection(packages,showPrices=false){
 return packages.filter(p=>p.enabled).map(({id,name,type,price,duration,minGuests,groups,included,notes,mealAddOn,tableWineAddOn})=>({id,name,type,duration,minGuests,included,notes,...(showPrices?{price,mealAddOn,tableWineAddOn}:{}),groups:groups.map(({id,name,limit,fixed,kind,choices})=>({id,name,limit,fixed,kind,choices:choices.map(c=>({label:c.label}))}))}));
}
// A custom request is descriptive evidence, never a Product ID or quantity.
export function normalizePackageRequest(raw,packages,sessions,requests=[]){
 if(!obj(raw)||!Array.isArray(raw.soft)||raw.soft.length>20||!Array.isArray(raw.special)||raw.special.length>30)throw Error("INVALID_PACKAGE_REQUEST");
 const available=packages.filter(p=>p.enabled),allowedSessions=new Set(sessions);
 const pick=(x,type)=>{
  if(!obj(x)||!obj(x.selected))throw Error("INVALID_SELECTION");
  const p=available.find(p=>p.id===x.packageId&&p.type===type);if(!p)throw Error("INVALID_PACKAGE");
  const selected={};
  for(const [id,values] of Object.entries(x.selected)){
   const g=p.groups.find(g=>g.id===id);if(!g||g.fixed||!Array.isArray(values)||values.length>100)throw Error("INVALID_GROUP_SELECTION");
   const list=unique(values.map(v=>str(v,120)),x=>x);
   if(list.some(v=>!g.choices.some(c=>c.label===v))||g.limit!==null&&list.length>g.limit)throw Error("INVALID_SELECTION_LIMIT_OR_OPTION");
   selected[id]=list;
  }
  return {packageId:p.id,selected};
 };
 const alcohol=raw.alcohol==null?null:{...pick(raw.alcohol,"alcohol"),tableWine:raw.alcohol.tableWine===true};
 const soft=unique(raw.soft.map(x=>{if(!allowedSessions.has(x.session))throw Error("INVALID_SESSION");return {session:x.session,...pick(x,"soft")};}),x=>x.session);
 const special=raw.special.map(x=>{
  if(!obj(x)||!allowedSessions.has(x.session)||!["catalogue","custom"].includes(x.kind))throw Error("INVALID_SPECIAL_REQUEST");
  const note=str(x.note||"",400);
  if(x.kind==="custom"){const label=str(x.label,120);if(!label)throw Error("REQUEST_NAME_REQUIRED");return {kind:x.kind,session:x.session,label,note};}
  const item=requests.find(r=>r.id===x.itemId);if(!item)throw Error("UNKNOWN_REQUEST_ITEM");
  return {kind:x.kind,session:x.session,itemId:item.id,label:item.label,note};
 });
 return {alcohol,soft,special};
}
