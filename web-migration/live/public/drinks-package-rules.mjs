/**
 * Draft 2026 Drinks Packages catalogue.
 * The brochure limits are advisory pending administrator confirmation.
 * No pricing, procurement or approved entitlement is inferred from this module.
 */
export const catalogue={
  "schema_version": "2026-v3-draft-1",
  "status": "reference-specification-only",
  "source": {
    "reference_label": "Ragasaan Drink Packages 2026 v3"
  },
  "currency": "GBP",
  "prices_exclude_vat": true,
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
  ]
};
export const softPackageModes=Object.freeze([
  {id:"No drinks",label:"No Drinks",description:"No soft drinks package selected; separate requirements can still be recorded."},
  {id:"Soft Drink Package",label:"Full Soft Drink Package",description:"Unlimited bar soft drinks PLUS table juices, still water and sparkling water. PO quantities remain formula-calculated."},
  {id:"Table Drink Package",label:"Table Drinks Only",description:"Table juice and bottled water service; not a full soft-drinks bar package."}
]);
// Confirmed Full Soft Drink Package entitlement (user-approved).
// Unlimited means no cap on bar-soft-drink service, NOT an unbounded procurement quantity.
// Gold/Silver soft brochures have their own "choose any 3" rules and are NOT this mode.
export const softRulesVersion="full-soft-unlimited-table-included-v1";
export const softServiceRules=Object.freeze({
  "No drinks":Object.freeze({barSoftDrinks:"none",barChoiceLimit:0,tableJuices:false,stillWater:false,sparklingWater:false,poQuantityBasis:"not_included"}),
  "Soft Drink Package":Object.freeze({barSoftDrinks:"unlimited",barChoiceLimit:null,tableJuices:true,stillWater:true,sparklingWater:true,poQuantityBasis:"existing_calculated_demand",source:"confirmed"}),
  "Table Drink Package":Object.freeze({barSoftDrinks:"none",barChoiceLimit:0,tableJuices:true,stillWater:true,sparklingWater:true,poQuantityBasis:"existing_calculated_demand"})
});
export const softEntitlementFor=base=>softServiceRules[base]||softServiceRules["No drinks"];
export const softOptions=Object.freeze({
  fizzy:["Coke","Diet Coke","Coke Zero","Lemonade","Fanta","Sprite"],
  water:["Still water","Sparkling water"],
  juices:["Fruit juice (variety to confirm)","Jug of juice on the table","Orange juice","Apple juice","Cranberry juice","Tropical juice","Lychee juice","Passion fruit juice","Pineapple juice","Guava juice","Other juice (planner to confirm)"],
  mixers:["Tonic water","Ginger ale","Soda"]
});
const tiers=new Map(catalogue.packages.map(p=>[p.code,p]));
export const tierFor=id=>tiers.get(String(id||"").toUpperCase())||null;
export function selectionGroups(tierId,base){
 const out=[];
 if(base==="Soft Drink Package"||base==="Table Drink Package"){
  for(const [id,options] of Object.entries(softOptions)){
   if(base==="Table Drink Package"&&!["water","juices"].includes(id))continue;
   const bar=id==="fizzy"||id==="mixers";
   out.push({id,label:({fizzy:"Bar soft drinks",water:"Table water",juices:"Table juices",mixers:"Bar mixers"})[id],
    options,limit:null,service:bar?"bar":"table",
    source:base==="Soft Drink Package"?"Confirmed full soft service; choice list is a product-mapping reference":"Table drinks only; product quantities require review"});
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
 return {base,alcohol,tier,catalogueVersion:catalogue.schema_version,softRulesVersion,entryMode:"manual",selected,notes,...cocktailChoices};
}
export function selectionProgress(entry){
 const groups=selectionGroups(entry?.tier,entry?.base);
 const rows=groups.map(g=>({id:g.id,label:g.label,count:(entry?.selected?.[g.id]||[]).length,limit:g.limit,complete:g.limit==null||((entry?.selected?.[g.id]||[]).length===g.limit)}));
 const tier=tierFor(entry?.tier);
 if(tier)for(const id of ["cocktails","mocktails"])rows.push({id,label:id==="cocktails"?"Cocktails":"Mocktails",count:(entry?.[id]||[]).length,limit:tier.cocktail_choices[id],complete:(entry?.[id]||[]).length===tier.cocktail_choices[id]});
 return rows;
}
