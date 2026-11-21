import test from "node:test";
import assert from "node:assert/strict";
import {applyMasterPatch} from "../admin-studio.mjs";
import {buildProductAvailability,checkProductLocations,warehouseRef,readUnitInventoryQty,unitInventoryCatalog} from "../warehouse-items.mjs";

const header=["id","item","category","Bottle Size","unit","Source","Yield","case size","unit_price","price_basis","stock_location","available_locations"];
const vendors=[["id","vendor_name"],[5.0,"First Drinks"],[6,"Majestic"],[7,"RAGASAAN-UNIT"]];
const record=(id,name,source,stock="",locations="",pack=6,size=1500,unit="ml")=>[id,name,"Drinks",size,unit,source,size,pack,10.8,"Pack",stock,locations];

test("Products map verified locations and reference aliases to existing SKU IDs without guessing a supplier or alcohol store",()=>{
 const items=[header,record(100,"Coke 1.5 L","Supplier","","",12),
  record(101,"Orange","Supplier","Warehouse-ALC; First Drinks"),
  record(102,"Plates","Unit"),
  record(103,"Sparkling","Majestics"),
  record(104,"Tonic","Supplier"),
  record(105,"Separate alcohol stock","Unit","Warehouse Alcohol"),
  record(106,"Disabled legacy availability","Unit","Warehouse","[]"),
  record(107,"Ramekin","Supplier","","",1,1,"each")];
 const result=buildProductAvailability(items,vendors,{[warehouseRef("Thali")]:"102"},7);
 assert.deepEqual(result.columns.map(c=>c.name),["Warehouse","Warehouse-ALC","First Drinks","Majestic"]);
 assert.deepEqual(result.availability[100],{selected:[],needsSupplier:true},"A matching name with a different pack is not an automatic match");
 assert.deepEqual(result.availability[101],{selected:["warehouse-alc","vendor:5"],needsSupplier:false});
 assert.deepEqual(result.availability[103],{selected:["vendor:6"],needsSupplier:false});
 assert.deepEqual(result.availability[104],{selected:[],needsSupplier:true});
 assert.deepEqual(result.availability[105].selected,["warehouse-alc"],"Legacy Unit can be an existing ALC mapping");
 assert.deepEqual(result.availability[106].selected,[],"An explicit empty mapping overrides the legacy inference");
 assert.deepEqual(result.availability[107],{selected:[],needsSupplier:true},"A legacy alias must not infer Warehouse availability for a supplier product");
 assert.equal(result.references[102][0].item,"Thali");
 assert.equal(result.references[107][0].item,"Ramekins");
 assert.ok(result.unmatched.some(ref=>ref.item==="Coke 1.5 L"));
 assert.equal(result.planningRevision,7);
 const renamed=buildProductAvailability([header,record(101,"Orange","Supplier","","[\"vendor:5\"]")],[["id","vendor_name"],[5,"Supplier Renamed"]]);
 assert.equal(renamed.columns[2].name,"Supplier Renamed");
 assert.deepEqual(renamed.availability[101].selected,["vendor:5"],"Supplier renames do not break saved IDs");
});

test("Availability updates validate known location IDs and never rewrite stock, price or the PO source",()=>{
 const before=[header,record(100,"Coke 1.5 L","Supplier")];
 const field=checkProductLocations(JSON.stringify(["warehouse-alc","vendor:5","warehouse"]),vendors);
 assert.equal(field,'["vendor:5","warehouse","warehouse-alc"]');
 for(const bad of ['["vendor:55"]','["warehouse","warehouse"]','["supplier"]','{"warehouse":true}',''])
  assert.throws(()=>checkProductLocations(bad,vendors),/INVALID_PRODUCT_LOCATIONS/);
 const {rows}=applyMasterPatch("ingredients",before,"patch",{index:1,changes:{available_locations:field}});
 assert.deepEqual(rows[1].slice(0,-1),before[1].slice(0,-1));
 assert.equal(rows[1][rows[0].indexOf("available_locations")],field);
});

test("Adding a warehouse SKU supports stock-only categories but asks to match an identical existing pack",()=>{
 const before=[header,record(100,"Coke 1.5 L","Supplier")];
 const values={item:"Coca-Cola 1.5 litre",category:"Drinks","Bottle Size":1500,unit:"ml",Source:"Unit",Yield:1500,"case size":6,
  unit_price:"",price_basis:"Pack",available_locations:'["warehouse"]'};
 assert.throws(()=>applyMasterPatch("ingredients",before,"add",{values}),/DUPLICATE_WAREHOUSE_PRODUCT/);
 const addition=applyMasterPatch("ingredients",before,"add",{values:{...values,item:"Equipment",category:"Unit List",unit:"Each","Bottle Size":1,Yield:1,
  "case size":1,price_basis:"Single",Source:"Supplier"}});
 assert.equal(addition.rows[2][0],10001);
 assert.equal(addition.rows[2][5],"Supplier","Warehouse availability does not assign the Warehouse PO route");
});

test("Unit equipment inventory is optional, zero is tracked and values are validated per product",()=>{
 assert.equal(readUnitInventoryQty(""),null);
 assert.equal(readUnitInventoryQty("0"),0);
 assert.equal(readUnitInventoryQty("150"),150);
 for(const invalid of ["-1","1.5","abc","1000001","01"])assert.throws(()=>readUnitInventoryQty(invalid),/INVALID_UNIT_INVENTORY/);
 const matrix=[header,[310,"Stainless Steel Thali – Large","Unit List",1,"Each","Unit",1,1,0,"Single","","[\"warehouse\"]"]];
 const saved=applyMasterPatch("ingredients",matrix,"patch",{index:1,changes:{unit_inventory_qty:"0"}});
 const idx=saved.rows[0].indexOf("unit_inventory_qty");
 assert.equal(saved.rows[1][idx],"0");
 assert.equal(unitInventoryCatalog(saved.rows)[310].qty,0);
 const disabled=applyMasterPatch("ingredients",saved.rows,"patch",{index:1,changes:{unit_inventory_qty:""}});
 assert.equal(unitInventoryCatalog(disabled.rows)[310],undefined,"Blank quantity disables equipment alerts");
 for(const bad of ["-1","1.5","1000001"])assert.throws(()=>applyMasterPatch("ingredients",matrix,"patch",{index:1,changes:{unit_inventory_qty:bad}}),/INVALID_UNIT_INVENTORY/);
 assert.throws(()=>applyMasterPatch("ingredients",[header,record(101,"Water","Unit")],"patch",{index:1,changes:{unit_inventory_qty:"5"}}),/INVALID_UNIT_INVENTORY/);
});

test("Products use one generic editor and the recorded pack size rather than type shortcuts",async()=>{
 const {productPreset,productSizeLabel}=await import("../public/products-ui.mjs");
 const initial=productPreset({});
 assert.equal(initial.item,undefined,"New product names must be entered, never hard-coded");
 assert.equal(initial.category,undefined,"Category must come from the Products master selection");
 assert.equal(initial["case size"],1,"New products default to an ordinary single piece");
 assert.equal(productSizeLabel({item:"Martini Glass (12)",category:"Glasses","Bottle Size":12,unit:"Rack","case size":12}),"12 / rack");
 assert.equal(productSizeLabel({item:"Martini Glass (12)",category:"Glasses","Bottle Size":12,unit:"Rack","case size":24}),"24 / rack","Never infer a glass crate quantity from text in the item name");
 assert.equal(productSizeLabel({item:"Orange Juice",category:"Juices","Bottle Size":1000,unit:"ml","case size":6}),"1000 ml · 6/pack");
 const code=(await import("node:fs")).readFileSync(new URL("../public/products-ui.mjs",import.meta.url),"utf8");
 for(const shortcut of ["+ Add glass crate","+ Thali type","+ Katori type","+ Unit equipment","+ Add warehouse item"])
  assert.equal(code.includes(shortcut),false,"No redundant product shortcut: "+shortcut);
});
