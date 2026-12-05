import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {applyMasterPatch} from "../admin-studio.mjs";

const head=["id","item","category","Bottle Size","unit","Source","Yield","case size","unit_price","price_basis"];
const original=[head,
 [101,"Coke","Soft Drinks",1500,"ml","Supplier",1500,6,0,"Single"],
 [102,"Serving Plate","Crockery",1,"Each","Unit",1,12,0,"Single"]];
const code=relative=>readFileSync(new URL(relative,import.meta.url),"utf8");

test("Selected product batch edits preserve SKU and all untouched fields",()=>{
 const one=applyMasterPatch("ingredients",original,"patch",{index:1,changes:{item:"Coca-Cola",category:"Soft Drinks",unit:"ml"}});
 const two=applyMasterPatch("ingredients",one.rows,"patch",{index:2,changes:{"case size":24,category:"Crockery"}});
 assert.equal(two.rows[1][0],101,"first product SKU must be unchanged");
 assert.equal(two.rows[2][0],102,"second product SKU must be unchanged");
 assert.equal(two.rows[1][1],"Coca-Cola");
 assert.equal(two.rows[2][7],24);
 assert.equal(two.rows[1][3],1500,"bottle size must remain");
 assert.equal(original[1][1],"Coke","original master must be untouched");
 assert.equal(original[2][7],12);
 assert.throws(()=>applyMasterPatch("ingredients",original,"patch",{index:1,changes:{id:999}}),/FIELD_NOT_EDITABLE/);
 assert.throws(()=>applyMasterPatch("ingredients",original,"patch",{index:1,changes:{"case size":0}}),/INVALID_INGREDIENT_MEASURES/);
});

test("Product batch control requires selection, explicit preview and separate Save action",()=>{
 const ui=code("../public/products-ui.mjs");
 assert.match(ui,/action\("Edit selected"/);
 assert.match(ui,/action\("Preview changes"/);
 assert.match(ui,/action\("Save selected changes"/);
 assert.match(ui,/operations\.push\(\{operation:"patch",index:index\+m\.rowStart,changes\}\)/);
 assert.match(ui,/await batch\(operations\)/);
 assert.match(ui,/Maximum 50 products selected/);
 assert.match(ui,/Product identities remain unchanged/);
 assert.match(ui,/save\.disabled=true/);
});

test("Product batch endpoint restricts changed fields and verifies D1 revision",()=>{
 const backend=code("../admin-studio.mjs"),connector=code("../public/admin-ui.mjs");
 assert.match(backend,/\["item","category","unit","case size","Source",PRODUCT_LOCATION_FIELD,UNIT_INVENTORY_FIELD\]/);
 assert.match(backend,/body\.expectedRevision!==current\.revision/);
 assert.match(backend,/body\.operations\.length>50/);
 assert.match(backend,/UPDATE po_master_snapshots SET payload=\?,row_count=\?,revision=revision\+1/);
 assert.match(connector,/operation:"batch",expectedRevision:m\.revision,operations/);
});
