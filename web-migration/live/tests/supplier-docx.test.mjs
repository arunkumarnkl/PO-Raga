import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {supplierItems,supplierExportTable,exportSuppliers,validExportFields,createSupplierDocx,supplierDocxFilename} from "../supplier-docx.mjs";
import {historyRoute} from "../po-history.mjs";

const row=(id,category,source,quantity,unit="Case",remarks="")=>({id:String(id),source,category,ingredient:"Ingredient "+id,quantity,unit,remarks});
const saved={
 order:[
  row(101,"Mixers","Supplier",3,"Case","For mocktail bar"),
  row(55,"Water","Supplier",4,"Case","Guest tables"),
  row(700,"Vodka","Majestics",8,"Bottle",""),
  row(72,"Juices","Supplier",2,"Case",""),
  row(152,"Garnish","Unit",10,"Unit","Lemon wedges"),
  {...row(9,"Soft Drinks","Supplier",1,"Case",'A&B <Low> "Quote"'),ingredient:"Ginger & <Tonic>"},
 ],
 mealRows:[{Breakfast:900,Lunch:250,Dinner:700}],
 breakdownRows:[{id:"55",Breakfast:5,Lunch:4,RecDrinks:6}]
};
const masters={
 "55":{category:"Water",Source:"Supplier"},
 "72":{category:"Juices",Source:"Supplier"},
 "9":{category:"Softdrinks",Source:"Supplier"},
 "101":{category:"Mixers-Plastic Btls",Source:"Supplier"},
 "700":{category:"Vodka",Source:"Majestics"},
 "152":{category:"Garnish",Source:"Unit"}
};
const order={po_number:"RAG-2026-00042",event_name:"Wedding Reception",venue:"Example Venue",revision:3};
const vendor={id:2,vendor_name:"Timesaver Supplies",Address:"10 High Street, London W1"};
const delivery={deliveryDate:"2026-11-18",deliveryTime:"17:30",deliveryAddress:"Example Venue, London SW1 1AA",deliveryContact:"Event Manager 07123 456789"};
const unzipEntries=(bytes)=>{
 const buffer=Buffer.from(bytes),out={};let pos=0;
 while(pos+30<buffer.length&&buffer.readUInt32LE(pos)===0x04034b50){
  const size=buffer.readUInt32LE(pos+18),namelen=buffer.readUInt16LE(pos+26),extra=buffer.readUInt16LE(pos+28);
  const name=buffer.subarray(pos+30,pos+30+namelen).toString("utf8");
  const start=pos+30+namelen+extra;
  out[name]=buffer.subarray(start,start+size).toString("utf8");
  pos=start+size;
 }
 return out;
};

test("Separate supplier Word documents use only the selected saved final quantities",()=>{
 assert.deepEqual(exportSuppliers(saved),["Majestics","Supplier","Unit"]);
 const rows=supplierItems(saved,"Supplier",masters);
 assert.deepEqual(rows.map(r=>r.category),["Water","Juices","Soft Drinks","Mixers"]);
 assert.deepEqual(rows.map(r=>r.quantity),[4,2,1,3]);
 assert.equal(rows.some(r=>r.item==="Ingredient 700"),false);
 assert.deepEqual(rows.map(r=>r.remarks),["Guest tables","",'A&B <Low> "Quote"',"For mocktail bar"]);
 assert.equal(rows.some(r=>Object.hasOwn(r,"Breakfast")),false);
});

test("DOCX is a standards-compliant ZIP with category headings, three purchasing columns and escaped content",()=>{
 const bytes=createSupplierDocx({order,snapshot:saved,source:"Supplier",vendor,delivery,masters});
 const parts=unzipEntries(bytes);
 assert.ok(bytes.length>1800);
 assert.ok(parts["[Content_Types].xml"].includes("document.main+xml"));
 assert.ok(parts["word/_rels/document.xml.rels"].includes("footer1.xml"));
 const xml=parts["word/document.xml"];
 assert.ok(xml.startsWith('<?xml version="1.0"'));
 const tables=xml.match(/<w:tbl>[\s\S]*?<\/w:tbl>/g)||[];
 assert.equal(tables.length,3); // wordmark/title, delivery metadata, category-wise item table
 assert.ok(xml.includes('w:tblLayout w:type="fixed"'));
 assert.ok(xml.includes('w:tblHeader w:val="true"'));
 assert.ok(xml.includes('w:pgSz w:w="11906" w:h="16838"'));
 assert.ok(xml.includes("PURCHASE ORDER"));
 assert.doesNotMatch(xml,/>RAGASAAN</);
 assert.doesNotMatch(xml,/<w:drawing>/);
 assert.ok(xml.includes("WATER")&&xml.includes("JUICES")&&xml.includes("SOFT DRINKS")&&xml.includes("MIXERS"));
 const itemTable=tables[2];
 assert.equal((itemTable.match(/<w:tc>/g)||[]).length,3+4+4*3);
 const itemRows=itemTable.match(/<w:tr>[\s\S]*?<\/w:tr>/g);
 for(const row of itemRows){
  const bottoms=row.match(/<w:bottom w:val="single" w:sz="4" w:color="B7B2C2"\/>/g)||[];
  assert.equal(bottoms.length,(row.match(/<w:tc>/g)||[]).length===3&&!row.includes("w:tblHeader")?3:0);
 }
 assert.equal((xml.match(/<w:tcBorders>/g)||[]).length,12);
 assert.ok(itemTable.includes('<w:t xml:space="preserve">Item Name</w:t>'));
 assert.ok(itemTable.includes('<w:t xml:space="preserve">Qty</w:t>'));
 assert.ok(itemTable.includes('<w:t xml:space="preserve">Remarks</w:t>'));
 assert.ok(itemTable.includes("Ginger &amp; &lt;Tonic&gt;"));
 assert.doesNotMatch(itemTable,/Guest tables|For mocktail bar|A&amp;B/);
 assert.doesNotMatch(xml,/Purchase quantities are consolidated by ingredient|No meal-by-meal breakdown is included/);
 assert.ok(itemTable.includes("4 Case")&&itemTable.includes("2 Case")&&itemTable.includes("1 Case"));
 assert.ok(!itemTable.includes("Breakfast")&&!itemTable.includes("Lunch")&&!itemTable.includes("Rec Drinks"));
 assert.ok(!itemTable.includes("Estimated Net")&&!itemTable.includes("£"));
 assert.ok(!itemTable.includes("Ingredient 700"));
 assert.ok(parts["word/footer1.xml"].includes("RAG-2026-00042"));
});
test("Each supplier DOCX excludes all other supplier items",()=>{
 for(const source of exportSuppliers(saved)){
  const bytes=createSupplierDocx({order,snapshot:saved,source,vendor,delivery:{...delivery,eventNumber:"EVT-145"},masters});
  const xml=unzipEntries(bytes)["word/document.xml"];
  for(const entry of saved.order){
   const displayed=entry.ingredient;
   const escaped=displayed.replace(/[&<>"\']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","\'":"&apos;"}[c]));
   assert.equal(xml.includes(escaped),entry.source===source,"source "+source+" ingredient "+entry.id);
  }
 }
});
test("Saved final quantities print under named locations and never expose rounding suggestions",()=>{
 const halls={Breakfast:"Main Hall",Reception:"Garden & Terrace",Dinner:"main hall"};
 const snapshot={meta:{halls},order:[
  {...row(501,"Beers","Supplier",3,"Case","Please deliver chilled"),
   computed:4,hallQuantities:[{hall:"Garden & Terrace",quantity:2},{hall:"Main Hall",quantity:2}],
   hallRounding:{total:4,pooled:3,difference:1}},
  {...row(300,"Sparkling Wine / Champagne","Supplier",18,"Bottle"),
   orderHallQuantities:[{hall:"Garden & Terrace",quantity:18}]},
  row(700,"Vodka","Supplier",8,"Bottle")
 ],breakdownRows:[{id:"700",sessionQuantities:{Dinner:8}}]};
 const {locations,items}=supplierExportTable(snapshot,"Supplier");
 assert.deepEqual(locations,["Main Hall","Garden & Terrace"]);
 assert.deepEqual(items.find(x=>x.id==="501").locationQuantities,[1,2]);
 assert.deepEqual(items.find(x=>x.id==="300").locationQuantities,[0,18]);
 assert.deepEqual(items.find(x=>x.id==="700").locationQuantities,[8,0]);
 for(const item of items)assert.equal(item.locationQuantities.reduce((a,b)=>a+b),item.quantity);
 const xml=unzipEntries(createSupplierDocx({order,snapshot,source:"Supplier",vendor,delivery:{...delivery,halls}}))["word/document.xml"];
 const table=(xml.match(/<w:tbl>[\s\S]*?<\/w:tbl>/g)||[])[2];
 const lines=table.match(/<w:tr>[\s\S]*?<\/w:tr>/g);
 assert.match(lines[0],/Item Name.*Main Hall.*Garden &amp; Terrace.*Remarks/);
 assert.equal((lines[0].match(/<w:tc>/g)||[]).length,4);
 const beer=lines.find(line=>line.includes("Ingredient 501"));
 assert.match(beer,/1 Case.*2 Case.*<w:t xml:space="preserve"><\/w:t>/);
 assert.equal((beer.match(/<w:bottom w:val="single"/g)||[]).length,4);
 assert.doesNotMatch(table,/Suggested by hall|pooled|manually set|>3 Case<|Please deliver chilled/);
});
test("A single named hall retains the three-column quantity layout",()=>{
 const halls={Reception:"Main Hall",Dinner:"main  hall"};
 const snapshot={order:[{...row(501,"Beers","Supplier",3,"Case"),orderHallQuantities:[{hall:"Main Hall",quantity:3}]}]};
 const xml=unzipEntries(createSupplierDocx({order,snapshot,source:"Supplier",vendor,delivery:{...delivery,halls}}))["word/document.xml"];
 const table=(xml.match(/<w:tbl>[\s\S]*?<\/w:tbl>/g)||[])[2];
 assert.match(table,/>Item Name<.*>Qty<.*>Remarks<.*>3 Case</);
 assert.doesNotMatch(table,/Main Hall/);
});
test("Actual supplier, delivery time/address/contact are mandatory for issue-ready Word exports",()=>{
 assert.deepEqual(validExportFields({...delivery,source:"Supplier",vendorId:"2"}),{...delivery,source:"Supplier",vendorId:"2",eventNumber:""});
 assert.throws(()=>validExportFields({...delivery,source:"Supplier",vendorId:""}),/INVALID_SUPPLIER_SELECTION/);
 for(const deliveryTime of ["","17:15","24:30","17:45"])assert.throws(()=>validExportFields({...delivery,source:"Supplier",vendorId:"2",deliveryTime}),/DELIVERY_TIME_REQUIRED/);
 assert.throws(()=>validExportFields({...delivery,source:"Supplier",vendorId:"2",deliveryAddress:""}),/DELIVERY_ADDRESS_REQUIRED/);
 assert.throws(()=>validExportFields({...delivery,source:"Supplier",vendorId:"2",deliveryContact:""}),/DELIVERY_CONTACT_REQUIRED/);
 assert.doesNotThrow(()=>createSupplierDocx({order,snapshot:saved,source:"Supplier",vendor:{...vendor,Address:""},delivery,masters}));
 assert.throws(()=>createSupplierDocx({order,snapshot:saved,source:"Supplier",vendor:{...vendor,vendor_name:""},delivery,masters}),/SUPPLIER_MASTER_INCOMPLETE/);
 assert.throws(()=>validExportFields({...delivery,source:"Unit"}),/EVENT_NUMBER_REQUIRED/);
 const unit=validExportFields({...delivery,source:"Unit",eventNumber:"EVT-145",deliveryAddress:"",deliveryContact:""});
 assert.equal(unit.deliveryTime,"17:30");
 const parts=unzipEntries(createSupplierDocx({order,snapshot:saved,source:"Unit",delivery:unit,masters}));
 for(const key of ["word/document.xml","word/footer1.xml"]){
  assert.match(parts[key],/EVT-145/);
  assert.doesNotMatch(parts[key],/Supplier Address|Supplier:|Order Revision|>Supplier<|PO Number|RAG-2026-00042|Delivery Address|Delivery Contact|Venue Host|Lemon wedges/);
 }
 assert.match(parts["word/document.xml"],/WAREHOUSE PURCHASE ORDER/);
 assert.match(parts["word/document.xml"],/Example Venue/);
 assert.match(parts["word/document.xml"],/17:30/);
 assert.match(parts["word/document.xml"],/<w:sz w:val="24"\/>/);
 assert.equal(supplierDocxFilename({number:order.po_number,source:"Supplier",vendorName:vendor.vendor_name,venue:order.venue}).endsWith(".docx"),true);
});
test("Long category lists generate repeatable table header and non-splitting rows for automatic multi-page flow",()=>{
 const many={order:Array.from({length:128},(_,i)=>({id:String(i+1000),category:i%2?"Juices":"Water",source:"Supplier",ingredient:"Long Ingredient Name "+i,quantity:i+1,unit:"Case",remarks:"Pack quantity checked "+i}))};
 const bytes=createSupplierDocx({order,snapshot:many,source:"Supplier",vendor,delivery});
 const xml=unzipEntries(bytes)["word/document.xml"];
 assert.equal((xml.match(/<w:tblHeader w:val="true"\/>/g)||[]).length,1);
 const itemXml=(xml.match(/<w:tbl>[\s\S]*?<\/w:tbl>/g)||[])[2];
 assert.equal((itemXml.match(/<w:cantSplit\/>/g)||[]).length,128+2+1); // 128 items, Water/Juices headings, repeating header
 assert.ok(xml.includes("Long Ingredient Name 127"));
 assert.ok(bytes.byteLength>20000);
});
test("Export endpoint refuses Bartenders and unauthenticated or non-CSRF writes",async()=>{
 const get=new Request("https://site.test/api/po/orders");
 const anonymous=await historyRoute(get,{},null,()=>false);
 assert.equal(anonymous.status,403);
 const bartender=await historyRoute(get,{}, {id:"bar",role:"Bartenders",must_reset:false},()=>false);
 assert.equal(bartender.status,403);
 const post=new Request("https://site.test/api/po/orders/00000000-0000-4000-8000-000000000001/docx",{method:"POST"});
 const csrf=await historyRoute(post,{}, {id:"owner",role:"Standard user",must_reset:false},()=>false);
 assert.equal(csrf.status,403);
});
test("Word export UI only displays once a saved revision is available",()=>{
 const html=fs.readFileSync("live/public/index.html","utf8");
 const ui=fs.readFileSync("live/public/po-ui.mjs","utf8");
 assert.ok(html.includes('id="po-word-export"'));
 assert.ok(html.includes("Item Name · Qty · Remarks"));
 assert.ok(html.includes('id="po-export-sources"'));
 assert.ok(ui.includes('"/docx"'));
 assert.ok(ui.includes("expectedRevision:savedDraft.revision"));
 assert.ok(ui.includes("dirty=true"));
 assert.ok(ui.includes("getProfile()?.csrf"));
});

test("The saved company logo is a real, embedded image in supplier and warehouse Word headers",()=>{
 const companyLogo="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAwAAAAFCAIAAAD+GJp4AAAAxElEQVR4AQG5AEb/AF4thl4thl4thl4thl4thl4thl4thl4thl4thl4thl4thl4thgBeLYZeLYZeLYbEl0LEl0LEl0LEl0LEl0LEl0LEl0LEl0LEl0IAXi2GXi2GXi2GxJdCxJdCxJdCxJdCxJdCxJdCxJdCxJdCxJdCAF4thl4thl4thsSXQsSXQsSXQsSXQsSXQsSXQsSXQsSXQsSXQgBeLYZeLYZeLYbEl0LEl0LEl0LEl0LEl0LEl0LEl0LEl0LEl0KHu1OtCRCxGQAAAABJRU5ErkJggg==";
 for(const source of ["Supplier","Unit"]){
  const parts=unzipEntries(createSupplierDocx({order,snapshot:saved,source,vendor,delivery:{...delivery,eventNumber:"EVT-25"},companyLogo,masters}));
  const firstRow=parts["word/document.xml"].split("</w:tr>")[0];
  assert.ok(firstRow.includes('<a:blip r:embed="rId3"/>'));
  assert.ok(firstRow.includes('<wp:extent cx="1316736" cy="548640"/>'));
  assert.ok(firstRow.includes(source==="Unit"?"WAREHOUSE PURCHASE ORDER":"PURCHASE ORDER"));
  assert.doesNotMatch(firstRow,/>RAGASAAN</);
  assert.match(parts["word/_rels/document.xml.rels"],/Target="media\/company-logo\.png"/);
  assert.match(parts["[Content_Types].xml"],/Extension="png" ContentType="image\/png"/);
  assert.ok(parts["word/media/company-logo.png"]);
 }
});
