/**
 * Draft 2026 Drinks Packages catalogue.
 * The brochure limits are advisory pending administrator confirmation.
 * No pricing, procurement or approved entitlement is inferred from this module.
 */
export const catalogue={
  "schema_version": "2026-v3-draft-1",
  "status": "reference-specification-only",
  "source": {
    "filename": "Dp 2026 v3.pdf",
    "pages": 1,
    "reference_label": "Ragasaan Drink Packages 2026 v3",
    "source_date": "unspecified"
  },
  "currency": "GBP",
  "prices_exclude_vat": true,
  "prices_may_be_per_guest": true,
  "package_duration_hours": {
    "value": 6,
    "applicability": "pending_confirmation"
  },
  "minimum_guests": {
    "value": 200,
    "applicability": "pending_confirmation"
  },
  "packages": [
    {
      "code": "GOLD",
      "display_name": "Gold",
      "price_gbp_ex_vat_per_guest": 16.99,
      "welcome": {
        "duration_minutes": 60,
        "drink": "Prosecco"
      },
      "cocktail_choices": {
        "cocktails": 1,
        "mocktails": 1,
        "duration_minutes": null,
        "selection_source": "Existing recipe book / manually entered until configured"
      },
      "beer": {
        "name": "Beer",
        "options": [
          "Corona",
          "Heineken",
          "Budweiser"
        ],
        "select": 1
      },
      "wine": {
        "service": "From bar",
        "red": {
          "choose": 0,
          "fixed": [
            "House Red"
          ]
        },
        "white": {
          "choose": 0,
          "fixed": [
            "House White"
          ]
        },
        "rose": null
      },
      "spirits": {
        "name": "Spirits",
        "options": [
          "Absolute [source spelling; verify as product]",
          "Cîroc",
          "Gordons",
          "Bombay Sapphire",
          "Jameson",
          "Jim Beam",
          "Chivas Regal",
          "Bacardi",
          "Captain Morgan",
          "Malibu",
          "Martel V.S"
        ],
        "select": 5
      },
      "shots": {
        "options": [
          "Tequila Silver",
          "Tequila Gold"
        ],
        "choose": null,
        "note": "Brochure lists options but no explicit selection limit"
      }
    },
    {
      "code": "DIAMOND",
      "display_name": "Diamond",
      "price_gbp_ex_vat_per_guest": 19.99,
      "welcome": {
        "duration_minutes": 60,
        "drink": "Prosecco"
      },
      "cocktail_choices": {
        "cocktails": 2,
        "mocktails": 2,
        "duration_minutes": 180,
        "selection_source": "Existing recipe book / manually entered until configured"
      },
      "beer": {
        "name": "Beer",
        "options": [
          "Peroni",
          "Budweiser",
          "Corona",
          "Heineken"
        ],
        "select": 2
      },
      "wine": {
        "service": "From bar",
        "red": {
          "choose": 1,
          "options": [
            "Malbec",
            "Merlot"
          ]
        },
        "white": {
          "choose": 1,
          "options": [
            "Pinot Grigio",
            "Sauvignon Blanc"
          ]
        },
        "rose": null
      },
      "spirits": {
        "name": "Spirits",
        "options": [
          "Grey Goose",
          "Belvedere",
          "Absolute [source spelling; verify as product]",
          "Cîroc flavoured [variant unspecified]",
          "Tanqueray",
          "Beefeater",
          "Bombay Sapphire",
          "Glenmorangie",
          "Glenfiddich",
          "Jameson",
          "Jim Beam",
          "Chivas Regal",
          "JW Black Label",
          "Bacardi",
          "Captain Morgan",
          "Malibu",
          "Courvoisier V.S",
          "Martel V.S"
        ],
        "select": 7
      },
      "shots": {
        "choose_total": 2,
        "options": [
          "Tequila Silver",
          "Tequila Gold",
          "Tequila Rose",
          "Sambuca",
          "Kahlua",
          "Baileys"
        ],
        "selection_interpretation": "2 total across listed choices; requires confirmation"
      }
    },
    {
      "code": "PLATINUM",
      "display_name": "Platinum",
      "price_gbp_ex_vat_per_guest": 23.99,
      "welcome": {
        "duration_minutes": 60,
        "drink": "House Champagne"
      },
      "cocktail_choices": {
        "cocktails": 3,
        "mocktails": 3,
        "duration_minutes": 180,
        "selection_source": "Existing recipe book / manually entered until configured"
      },
      "beer": {
        "name": "Beer",
        "options": [
          "Peroni",
          "Moretti",
          "Corona",
          "San Miguel",
          "Budweiser",
          "BrewDog IPA",
          "Guinness"
        ],
        "select": 2
      },
      "wine": {
        "service": "From bar",
        "red": {
          "choose": 1,
          "options": [
            "Rioja",
            "Malbec",
            "Merlot"
          ]
        },
        "white": {
          "choose": 1,
          "options": [
            "Chardonnay",
            "Sauvignon Blanc",
            "Riesling",
            "Pinot Grigio"
          ]
        },
        "rose": {
          "choose": 1,
          "options": [
            "Zinfandel Rosé"
          ]
        }
      },
      "spirits": {
        "name": "Spirits",
        "options": [
          "Grey Goose",
          "Belvedere",
          "Haku",
          "Cîroc flavoured [flavour unspecified]",
          "AU flavoured [flavour unspecified]",
          "Hendricks",
          "Tanqueray",
          "Beefeater",
          "Bombay Sapphire",
          "Glenfiddich 12y",
          "Glenlivet 12y",
          "Laphroaig 10y",
          "Chivas Regal",
          "Jameson",
          "Jim Beam",
          "Woodford Reserve",
          "JW Double Black Label",
          "JW Gold Label",
          "JW Green Label",
          "Bacardi",
          "Captain Morgan",
          "Kraken",
          "Malibu",
          "Courvoisier V.S.O.P",
          "Remy Martin V.S.O.P"
        ],
        "select": 9
      },
      "shots": {
        "groups": [
          {
            "label": "Tequila",
            "choose": 2,
            "options": [
              "Tequila Silver",
              "Tequila Gold",
              "Tequila Rose"
            ]
          },
          {
            "label": "Liqueur",
            "choose": 2,
            "options": [
              "Sambuca",
              "Kahlua",
              "Baileys"
            ]
          }
        ],
        "selection_interpretation": "Brochure says 'Choose 2 Each'; treated as two in each list pending confirmation"
      },
      "shooters": {
        "name": "Shooters",
        "options": [
          "Kamikaze",
          "Baby Guinness",
          "Jager Bomb"
        ],
        "select": 1
      }
    }
  ],
  "shared_unlimited_extras": {
    "scope": "pending_confirmation_of_all_three_packages",
    "soft_drinks": [
      "Coke",
      "Diet Coke",
      "Coke Zero",
      "Lemonade",
      "Still water",
      "Sparkling water",
      "Jug of juice on the table"
    ],
    "mixers": [
      "Fruit juices",
      "Tonic waters",
      "Ginger ale",
      "Soda",
      "Cocktail syrups",
      "Bitters",
      "Purées",
      "Ice"
    ],
    "garnishes": [
      "Fresh berries and citrus",
      "Fresh mint leaves",
      "Fresh limes and lemons"
    ],
    "accessories": [
      "Straws and stirrers",
      "Napkins",
      "Bar caddies",
      "Cocktail shaker set",
      "Jiggers",
      "Bottle openers",
      "Printed menu"
    ],
    "stock_ordering": "Unlimited package entitlement does not mean unlimited purchase quantity; use existing demand formulas"
  },
  "optional_addons": [
    {
      "name": "Wine served to table",
      "amount_gbp": 2,
      "unit": "per guest",
      "source": "T&C box"
    }
  ],
  "charges": [
    {
      "name": "Bar staff",
      "amount_gbp": 225,
      "unit": "per staff",
      "max_shift_hours": 8
    },
    {
      "name": "Mixologist",
      "amount_gbp": 400,
      "unit": "per staff",
      "max_shift_hours": 8
    },
    {
      "name": "Logistics & Transport",
      "amount_gbp": 750,
      "unit": "unit not stated in brochure"
    },
    {
      "name": "Optional drinks/wine waiter",
      "amount_gbp": 200,
      "unit": "per staff",
      "max_shift_hours": 6
    }
  ],
  "terms": [
    "Off-menu requests may be accommodated when possible within price range and limited quantities",
    "All items subject to market availability; similar alternatives may be substituted if unavailable",
    "Additional charges may apply for special glassware"
  ],
  "engineering_rules": {
    "manual_entry_default": true,
    "auto_select_mode_enabled": false,
    "auto_deploy": false,
    "validate_selections_against_entitlement": true,
    "validate_no_duplicate_choice": true,
    "product_id_required_for_po_commit": true,
    "stock_demand_source": "existing Drinks PO calculation; not the selection slot count",
    "preserve_manual_choices_on_mode_switch": true,
    "event_package_scope": "pending confirmation: event-wide vs per-session charge/limits",
    "linked_event_group_pricing": "pending confirmation",
    "no_automatic_finance_charges_until_approved": true,
    "keep_package_version_on_saved_event": true
  },
  "unresolved_questions": [
    "Does 6-hour duration, minimum 200 guests and £/guest pricing apply to all packages?",
    "Does '1/2/3 cocktail/mocktail' mean number of selectable recipes, not drinks served per guest?",
    "Is Diamond's choose two shots total, and Platinum two tequila plus two liqueurs?",
    "Are shared 'Unlimited Extras' included in Gold, Diamond and Platinum alike?",
    "For Gold, is one of Tequila Silver/Gold selected or are both included?",
    "Does package apply once across event sessions, or separately priced per meal/session?",
    "Are Gold cocktail/mocktail selections available all 6 hours or a distinct time window?"
  ]
};
export const softPackageModes=Object.freeze([
  {id:"No drinks",label:"No Drinks",description:"No soft drinks package selected; separate requirements can still be recorded."},
  {id:"Soft Drink Package",label:"Soft Drink Package",description:"Full soft drinks service; guest/session demand remains calculated in Drinks PO."},
  {id:"Table Drink Package",label:"Table Drinks Only",description:"Table juice and bottled water service; not a full soft-drinks bar package."}
]);
export const softOptions=Object.freeze({
  fizzy:["Coke","Diet Coke","Coke Zero","Lemonade"],
  water:["Still water","Sparkling water"],
  juices:["Fruit juice (variety to confirm)","Jug of juice on the table"],
  mixers:["Tonic water","Ginger ale","Soda"]
});
const tiers=new Map(catalogue.packages.map(p=>[p.code,p]));
export const tierFor=id=>tiers.get(String(id||"").toUpperCase())||null;
export function selectionGroups(tierId,base){
 const out=[];
 if(base==="Soft Drink Package"||base==="Table Drink Package"){
  for(const [id,options] of Object.entries(softOptions)){
   if(base==="Table Drink Package"&&!["water","juices"].includes(id))continue;
   out.push({id,label:({fizzy:"Soft drinks",water:"Water",juices:"Juices",mixers:"Mixers"})[id],options,limit:null,source:"Shared extras reference; final soft package entitlements pending"});
  }
 }
 const p=tierFor(tierId);
 if(!p)return out;
 const add=(id,label,options,limit=null,scope="Brochure")=>{
  if(options?.length)out.push({id,label,options,limit,source:scope});
 };
 add("beer","Beer",p.beer.options,p.beer.select);
 add("spirits","Spirits",p.spirits.options,p.spirits.select);
 for(const [key,label] of [["red","Red wine"],["white","White wine"],["rose","Rosé wine"]]){
  const group=p.wine[key];
  if(group)add("wine_"+key,label,group.options||group.fixed,Number.isInteger(group.choose)?group.choose:group.fixed?.length);
 }
 if(p.shots?.options)add("shots","Shots",p.shots.options,p.shots.choose_total??p.shots.choose??null,"Shot limits pending confirmation");
 if(p.shots?.groups)for(const [i,group] of p.shots.groups.entries())add("shots_"+i,group.label+" shots",group.options,group.choose,"Shot limits pending confirmation");
 if(p.shooters)add("shooters","Shooters",p.shooters.options,p.shooters.select);
 return out;
}
export function normalisePackageEntry(value){
 if(!value||typeof value!=="object"||Array.isArray(value))throw Error("Invalid drinks package entry.");
 const matched=softPackageModes.find(p=>p.id===value.base);
 if(value.base!=null&&!matched)throw Error("Invalid soft drinks package mode.");
 const base=matched?.id||"No drinks";
 const alcohol=value.alcohol===true;
 const tier=alcohol&&tierFor(value.tier)?value.tier:"";
 if(value.tier&&!tier)throw Error("Select a valid alcoholic package.");
 if(value.entryMode&&value.entryMode!=="manual")throw Error("Package-based ordering is not enabled until Admin approves its rules.");
 const groups=selectionGroups(tier,base);
 const valid=Object.fromEntries(groups.map(g=>[g.id,g]));
 const input=value.selected&&typeof value.selected==="object"&&!Array.isArray(value.selected)?value.selected:{};
 const selected={};
 for(const [id,arr] of Object.entries(input)){
  const group=valid[id];
  if(!group||!Array.isArray(arr)||arr.length>60)throw Error("Invalid package choice group.");
  const list=[...new Set(arr.map(item=>String(item).trim()))];
  if(list.some(item=>!group.options.includes(item)))throw Error("Drink selection is not available in the selected package.");
  if(group.limit!=null&&list.length>group.limit)throw Error("Too many choices for "+group.label+".");
  if(list.length)selected[id]=list;
 }
 const inputText=(v,max)=>typeof v==="string"?v.trim().slice(0,max):"";
 const notes=inputText(value.notes,1200);
 const cocktailChoices={};
 const limits=tierFor(tier)?.cocktail_choices;
 for(const id of ["cocktails","mocktails"]){
  const list=Array.isArray(value[id])?value[id]:[];
  if(list.length>12)throw Error("Too many drinks choices.");
  const names=[...new Set(list.map(v=>inputText(v,90)).filter(Boolean))];
  if(limits&&names.length>limits[id])throw Error("Too many "+id+" for this package.");
  if(names.length)cocktailChoices[id]=names;
 }
 return {base,alcohol,tier,catalogueVersion:catalogue.schema_version,entryMode:"manual",selected,notes,...cocktailChoices};
}
export function selectionProgress(entry){
 const groups=selectionGroups(entry?.tier,entry?.base);
 const rows=groups.map(g=>({id:g.id,label:g.label,count:(entry?.selected?.[g.id]||[]).length,limit:g.limit,complete:g.limit==null||((entry?.selected?.[g.id]||[]).length===g.limit)}));
 const tier=tierFor(entry?.tier);
 if(tier)for(const id of ["cocktails","mocktails"])rows.push({id,label:id==="cocktails"?"Cocktails":"Mocktails",count:(entry?.[id]||[]).length,limit:tier.cocktail_choices[id],complete:(entry?.[id]||[]).length===tier.cocktail_choices[id]});
 return rows;
}
