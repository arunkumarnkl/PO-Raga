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
// Product IDs are the existing D1 ingredient-master IDs. Never invent an ID from a menu label.
export const tableDrinkCategories=Object.freeze(["Water","Juices","Soft Drinks","Mixers","Wines"]);
const textClean=x=>String(x??"").trim().replace(/\s+/g," ");
const nameKey=x=>textClean(x).toLowerCase().replace(/&/g,"and").replace(/[^a-z0-9]/g,"");
export function packageProductCategoryAllowed(group,category){
 const allowed={water:["Water"],juices:["Juices"],fizzy:["Soft Drinks"],mixers:["Mixers"],
  beer:["Beer"],spirits:["Spirits","Tequila","Liqueur"],wine_red:["Wines"],wine_white:["Wines"],wine_rose:["Wines"],
  shots:["Tequila","Liqueur"],shots_0:["Tequila"],shots_1:["Liqueur"],shooters:["Spirits","Tequila","Liqueur"]};
 return (allowed[group]||[]).includes(category);
}
export function packageProductSuggestions(name,group,products=[]){
 const categoryMap={water:["Water"],juices:["Juices"],fizzy:["Soft Drinks"],mixers:["Mixers"],
  beer:["Beer"],spirits:["Spirits","Tequila","Liqueur"],wine_red:["Wines"],wine_white:["Wines"],wine_rose:["Wines"],
  shots:["Tequila","Liqueur"],shots_0:["Tequila"],shots_1:["Liqueur"],shooters:["Spirits","Tequila","Liqueur"]};
 const allowed=categoryMap[group]||["Water","Juices","Soft Drinks","Mixers","Beer","Wines","Spirits","Tequila","Liqueur","Sparkling Wine / Champagne"];
 const candidates=(products||[]).filter(p=>/^\d{1,8}$/.test(String(p.id))&&allowed.includes(p.category));
 const key=nameKey(name);
 const exact=candidates.filter(p=>nameKey(p.name)===key);
 if(exact.length===1)return {status:"exact",productId:String(exact[0].id),candidates:exact};
 // Ambiguous names, house labels, and variants require explicit review.
 const tokens=textClean(name).toLowerCase().split(/[^a-z0-9]+/).filter(x=>x.length>2&&!["house","from","the"].includes(x));
 const scored=candidates.map(p=>{
  const normalized=textClean(p.name).toLowerCase(),score=tokens.filter(t=>normalized.includes(t)).length;
  return {...p,score};
 }).filter(p=>p.score>0).sort((a,b)=>b.score-a.score||a.name.localeCompare(b.name)).slice(0,5);
 return {status:exact.length>1?"ambiguous":scored.length?"suggested":"unmatched",productId:"",candidates:exact.length>1?exact.slice(0,5):scored};
}
export function normaliseTableDrinkAdditions(value,scope){
 if(value==null)return [];
 if(!Array.isArray(value)||value.length>30)throw Error("At most 30 extra table-drink lines per session.");
 const seen=new Set();
 return value.map(raw=>{
  if(!raw||typeof raw!=="object"||Array.isArray(raw))throw Error("Invalid table drink addition.");
  const id=textClean(raw.id);
  if(!/^tad-[a-z0-9-]{1,60}$/i.test(id))throw Error("Invalid table drink row ID.");
  const productId=textClean(raw.productId);
  if(productId&&!/^\d{1,8}$/.test(productId))throw Error("Choose an existing Product ID.");
  const category=textClean(raw.category),name=textClean(raw.name),note=textClean(raw.note),hall=textClean(raw.hall);
  if(!tableDrinkCategories.includes(category))throw Error("Select a valid table drink category.");
  if(!name||name.length>120)throw Error("Provide the table drink name.");
  if(!note||note.length>240||/[\u0000-\u001f]/.test(note))throw Error("An operational note is required for each extra table drink.");
  if(hall.length>65)throw Error("Table drink hall is too long.");
  const session=textClean(raw.session);
  const allowed=scope==="Breakfast + Lunch"?["Breakfast","Lunch"]:[scope];
  if(!allowed.includes(session)||!["Breakfast","Lunch","Reception","Dinner","Hi Tea","Late Night Snack"].includes(session))throw Error("Table drink session must match the package session.");
  const unit=textClean(raw.unit);
  if(!["bottle","can","jug","unit"].includes(unit))throw Error("Select a bottle, can, jug or unit.");
  const quantityPerTable=Number(raw.quantityPerTable),tableCount=raw.tableCount===""||raw.tableCount==null?null:Number(raw.tableCount);
  const replenishment=raw.replenishment===""||raw.replenishment==null?(unit==="bottle"?2:0):Number(raw.replenishment);
  if(!Number.isSafeInteger(quantityPerTable)||quantityPerTable<1||quantityPerTable>1000||tableCount!==null&&(!Number.isSafeInteger(tableCount)||tableCount<1||tableCount>5000)
   ||!Number.isSafeInteger(replenishment)||replenishment<0||replenishment>1000)throw Error("Check per-table quantity, table count and replenishment.");
  const key=[session,hall.toLowerCase(),productId||nameKey(name)].join("|");
  if(seen.has(key))throw Error("Duplicate table drink: combine matching products for the same meal and hall.");
  seen.add(key);
  return {id,productId,category,name,session,hall,unit,quantityPerTable,tableCount,replenishment,note};
 });
}
export function normalisePackageEntry(value,packageSession="Dinner"){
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
 const selectedProductIds={};
 if(value.selectedProductIds!=null){
  if(typeof value.selectedProductIds!=="object"||Array.isArray(value.selectedProductIds)||Object.keys(value.selectedProductIds).length>150)throw Error("Invalid package Product ID mapping.");
  for(const [choice,id] of Object.entries(value.selectedProductIds)){
   const [groupId,label]=choice.split("|");
   if(!groupId||!label||!valid[groupId]||!(selected[groupId]||[]).includes(label)||!/^\\d{1,8}$/.test(String(id)))
    throw Error("Package Product ID must match a selected drink.");
   selectedProductIds[choice]=String(id);
  }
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
 return {base,alcohol,tier,catalogueVersion:catalogue.schema_version,softRulesVersion,entryMode:"manual",selected,selectedProductIds,notes,tableAdditions:normaliseTableDrinkAdditions(value.tableAdditions,packageSession),...cocktailChoices};
}
export function selectionProgress(entry){
 const groups=selectionGroups(entry?.tier,entry?.base);
 const rows=groups.map(g=>({id:g.id,label:g.label,count:(entry?.selected?.[g.id]||[]).length,limit:g.limit,complete:g.limit==null||((entry?.selected?.[g.id]||[]).length===g.limit)}));
 const tier=tierFor(entry?.tier);
 if(tier)for(const id of ["cocktails","mocktails"])rows.push({id,label:id==="cocktails"?"Cocktails":"Mocktails",count:(entry?.[id]||[]).length,limit:tier.cocktail_choices[id],complete:(entry?.[id]||[]).length===tier.cocktail_choices[id]});
 return rows;
}
