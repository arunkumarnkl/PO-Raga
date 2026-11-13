import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {venueOptions,contactOptions,contactPhone,masterText,masterSelection} from "../po-master-options.mjs";
import {loadLookupMasters,optionsRoute} from "../po-api.mjs";
import {validMetadata} from "../po-history.mjs";

const source=name=>JSON.parse(fs.readFileSync("../database/"+name+".json","utf8")).rows;

test("Real private venue and contact master datasets are recognisable and displayable",()=>{
 const venues=venueOptions(source("venue")),contacts=contactOptions(source("contacts"));
 assert.ok(venues.length>=60,"Venue selection must include the full imported master");
 assert.ok(contacts.length>=10,"Contact selection must include the full imported contact master");
 assert.ok(venues.every(v=>v.name.length&&v.id.length));
 assert.ok(contacts.every(v=>v.name.length&&v.id.length));
 assert.ok(venues.some(v=>v.address.length>10));
 assert.ok(contacts.some(v=>/^0\d{10}$/.test(v.phone)),"Legacy Excel numeric mobiles should be normalised to UK 11-digit format");
 assert.ok(venues.every(v=>v.contactPhone!=="32"&&v.contactName!=="32"));
});
test("Incomplete legacy contact and address fields are not considered actual data",()=>{
 assert.equal(masterText(32),"");
 assert.equal(masterText(0),"");
 assert.equal(contactPhone(7714133025),"07714133025");
 assert.equal(contactPhone("32"),"");
 assert.deepEqual(masterSelection([],"",""),{name:"",phone:""});
 assert.deepEqual(masterSelection([{name:"Events Manager",phone:"07714133025"}],"Events Manager",""),
  {name:"Events Manager",phone:"07714133025"});
});
test("Live D1 lookup uses imported master snapshots and reports missing datasets explicitly",async()=>{
 const db={prepare(sql){
  assert.ok(sql.includes("po_master_snapshots"));
  return {bind(...names){assert.deepEqual(names,["venue","contacts","vendor_data"]);return {async all(){return {results:names.map(dataset=>({
   dataset,payload:JSON.stringify(source(dataset)),row_count:source(dataset).length-1,imported_at:"2026-11-09"
  }))};}};}};
 }};
 const data=await loadLookupMasters(db);
 assert.equal(data.missing.length,0);
 assert.ok(data.counts.venues>=60);
 assert.ok(data.counts.contacts>=10);
 assert.ok(data.counts.vendors>=7);
 const missingDB={prepare(){return {bind(){return {all:async()=>({results:[]})}}}}};
 const missing=await loadLookupMasters(missingDB);
 assert.deepEqual(missing.missing,["venue","contacts","vendor_data"]);
});
test("Contact and venue fields are validated and stored in draft metadata",()=>{
 const metadata=validMetadata({eventName:"Sample Event",eventDate:"2026-11-21",venue:"Sample Hall",
  contactOnDayName:"Events Manager",contactOnDayPhone:"07714133025",deliveryAddress:"Example Venue Road, London"});
 assert.equal(metadata.contactOnDayName,"Events Manager");
 assert.equal(metadata.contactOnDayPhone,"07714133025");
 assert.equal(metadata.deliveryAddress,"Example Venue Road, London");
 assert.throws(()=>validMetadata({...metadata,contactOnDayPhone:"a".repeat(46)}),/INVALID_EVENT_CONTACT/);
});
test("Venue/contact sync and supplier export inputs are wired without invalidating saved draft",()=>{
 const html=fs.readFileSync("live/public/index.html","utf8");
 const ui=fs.readFileSync("live/public/po-ui.mjs","utf8");
 for(const id of ["po-venue","po-contact-status","po-contact-name","po-contact-phone","po-delivery-address","po-master-sync"])
  assert.ok(html.includes('id="'+id+'"'),"Missing "+id);
 assert.ok(ui.includes('const data=await call("/api/po/options")'),"Opening PO must refresh master lists from live D1");
 assert.ok(ui.includes("populateMasterChoices()"));
 assert.ok(ui.includes('if(event.target?.closest?.("#po-word-export, .po-manual-entry"))return;'),
  "Export-only delivery data must not hide Word controls");
 assert.ok(ui.includes("contactOnDayName:value"));
 assert.ok(ui.includes("contactOnDayPhone:value"));
 assert.ok(ui.includes("deliveryAddress:value"));
 assert.ok(!ui.includes("Staging draft only."));
 assert.ok(!html.includes("Continue using Streamlit"));
});

test("D1 contact selection persists by ID and safely handles identical names",()=>{
 const contacts=[{id:"1",name:"Duty Manager",phone:"07700000001"},{id:"2",name:"Duty Manager",phone:"07700000002"}];
 assert.deepEqual(masterSelection(contacts,"Duty Manager","","2"),{name:"Duty Manager",phone:"07700000002"});
 assert.deepEqual(masterSelection(contacts,"Duty Manager","",""),{name:"Duty Manager",phone:""});
 assert.deepEqual(masterSelection([{id:"2",name:"Updated Name",phone:"07700000003"}],"Old Name","07700000002","2"),{name:"Updated Name",phone:"07700000003"});
});
