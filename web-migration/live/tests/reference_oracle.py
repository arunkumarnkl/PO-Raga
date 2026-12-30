"""Reference oracle: old Ragasaan Python calculations on the exact GitHub JSON masters.
Generates only nonsensitive calculated result fixtures and synthetic event counts.
"""
import json, os, sys, math, re
from pathlib import Path
ROOT=Path(__file__).resolve().parents[3]
sys.path.insert(0,str(ROOT))
from po_logic import table_to_records,ingredient_index,parse_recipe_matrix,number,identifier
from po_v3_logic import calculate_meal_detail,recipe_demand,alcohol_demand,order_from_demand,pack_factor
from po_v34_features import omit_alcohol_recipe_ingredients
DB=ROOT/"database"
def load(name):
    return json.loads((DB/(name+".json")).read_text(encoding="utf-8"))["rows"]
data={name:load(name) for name in ["ingredients","recipe","po_rules","po_settings","po_alcohol_matrix","po_supplier_prices"]}
ing=ingredient_index(table_to_records(data["ingredients"]))
rules=table_to_records(data["po_rules"])
# Mirror the live engine's explicit mixer policy before calling the legacy
# Python oracle. The legacy sheet retains older per-item ratios.
for rule in rules:
    iid=str(rule.get("ingredient_id",""))
    if rule.get("group")=="Mixers" and str(rule.get("quantity_basis","")).lower()=="purchase":
        if rule.get("package")=="Regular" and re.fullmatch(r"[1-4]",iid):
            rule["formula"]="GST/15/PACK"
        elif rule.get("package")=="Glass" and re.fullmatch(r"2[1-4]",iid):
            rule["formula"]="GST/5/PACK"
matrix=table_to_records(data["po_alcohol_matrix"])
settings={x["Setting"]:x["Value"] for x in table_to_records(data["po_settings"])}
recipes,rec_issues=parse_recipe_matrix(data["recipe"],ing)
by_name={x["name"]:x for x in recipes}
prices={(str(x.get("Source","")).lower(),identifier(x.get("ingredient_id"))):x for x in table_to_records(data["po_supplier_prices"])}
drink=next((x["name"] for x in recipes if any(str(y.get("category","")).lower()=="vodka" for y in x["ingredients"]) and len(x["ingredients"])>2),None)
if not drink:drink=next(x["name"] for x in recipes if len(x["ingredients"])>2)
vodka="705" if "705" in ing else next(k for k,v in ing.items() if str(v["category"]).lower()=="vodka")
beer=next((k for k,v in ing.items() if str(v["category"]).strip().lower()=="beers"),None)
cases=[
 ("mixed_100_150_200",{"guests":{"Breakfast":100,"Lunch":150,"Dinner":200},"softPackage":"Regular","mixerPackage":"Regular","smallWater":False,"alcoholPackage":False,"drinks":[],"alcohol":[]}),
 ("glass_dinner_100",{"guests":{"Breakfast":0,"Lunch":0,"Dinner":100},"softPackage":"Glass","mixerPackage":"Glass","smallWater":False,"alcoholPackage":False,"drinks":[],"alcohol":[]}),
 ("small_water",{"guests":{"Breakfast":110,"Lunch":250,"Dinner":0},"softPackage":"Regular","mixerPackage":"Regular","smallWater":True,"alcoholPackage":False,"drinks":[],"alcohol":[]}),
 ("cocktail_package_off",{"guests":{"Breakfast":0,"Lunch":0,"Dinner":100},"softPackage":"Regular","mixerPackage":"Regular","smallWater":False,"alcoholPackage":False,"drinks":[{"name":drink,"servings":100}],"alcohol":[]}),
 ("cocktail_package_on",{"guests":{"Breakfast":0,"Lunch":0,"Dinner":100},"softPackage":"Regular","mixerPackage":"Regular","smallWater":False,"alcoholPackage":True,"drinks":[{"name":drink,"servings":100}],"alcohol":[{"id":vodka,"service":"Bar"}]}),
 ("override_source",{"guests":{"Breakfast":100,"Lunch":100,"Dinner":100},"softPackage":"Canned","mixerPackage":"Canned","smallWater":False,"alcoholPackage":True,"drinks":[],"alcohol":[{"id":vodka,"service":"Bar","override":8}],"sourceOverrides":{vodka:"Unit"},"quantityOverrides":{vodka:9}})
]
if beer:cases.append(("beer_guided",{"guests":{"Breakfast":0,"Lunch":0,"Dinner":100},"softPackage":"Regular","mixerPackage":"Regular","smallWater":False,"alcoholPackage":True,"drinks":[],"alcohol":[{"id":beer,"service":"Bar"}]}))
output=[]
for name,inp in cases:
    guests=inp["guests"]
    # Keep parity pinned to the old table ratio. Separate operational tests cover the new default.
    inp["guestsPerTable"]=int(settings["Tables_Per_Guests"])
    tables={k:math.ceil(v/float(settings["Tables_Per_Guests"])) for k,v in guests.items()}
    juice={k:identifier(settings[k+"_Juice_ID"]) for k in ("Breakfast","Lunch","Dinner")}
    details,meal_issues=calculate_meal_detail(rules,ing,guests,tables,inp["softPackage"],inp["mixerPackage"],juice,inp["smallWater"])
    # Explicit live policy changes checked against independently built base-unit demands.
    for detail in details:
        if detail["Rule ID"] in ("B-Any-TABLE_JUICE-8","D-Any-TABLE_JUICE-10"):
            detail["base_units"] *= detail["Pack factor"]
    if inp["alcoholPackage"] or inp["softPackage"] != "None":
        guests_for_package=max(guests.values())
        details.extend({"Ingredient ID":iid,"base_units":guests_for_package*rate/100} for iid,rate in (("160",2),("152",4)) if guests_for_package and iid in ing)
    raw,names,cocktail_issues=recipe_demand([(x["name"],x["servings"]) for x in inp["drinks"]],by_name,ing)
    raw,names,excluded=omit_alcohol_recipe_ingredients(raw,names,ing,matrix,inp["alcoholPackage"])
    alc,guide,alc_issues=alcohol_demand(inp["alcohol"],matrix,ing,guests["Dinner"],(float(settings["Alcohol_First_Variant_Share"]),float(settings["Alcohol_Second_Variant_Share"]))) if inp["alcoholPackage"] else ({},[],[])
    po=order_from_demand(details,raw,alc,ing,names,inp.get("sourceOverrides",{}),inp.get("quantityOverrides",{}),prices)
    output.append({"case":name,"input":inp,"expected":[{"id":str(x["ingredient_id"]),"quantity":x["Quantity"],"unit":x["Unit"],"source":x["Source"],"computed":x["Computed"],"net":x["Net"],"rawDemand":x["Raw demand"]} for x in po],"pythonIssues":meal_issues+cocktail_issues+alc_issues,"excluded":excluded})
path=Path(sys.argv[1] if len(sys.argv)>1 else "/tmp/po_reference_cases.json")
path.write_text(json.dumps(output),encoding="utf-8")
print("Python reference generated:",len(output),"real-master calculation cases; no customer data")
