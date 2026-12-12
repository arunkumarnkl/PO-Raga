import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {readCourseSelection} from "../public/session-service.mjs";
import {newEventPackageInput} from "../public/operations-workspaces.mjs";
const packages={revision:7,packages:[{id:"no-drinks",type:"soft",enabled:true},{id:"standard-soft",type:"soft",enabled:true},{id:"table-only",type:"soft",enabled:true},{id:"premium-soft",type:"soft",enabled:true},{id:"gold",type:"alcohol",enabled:true,groups:[{id:"wine",fixed:false,choices:[{label:"Red",defaultSelected:true},{label:"White"}]}]},{id:"retired",type:"soft",enabled:false}]};
const meal=(name,pack)=>({name,pax:100,hall:"Hall A",pack});
test("named master package choices produce an unapproved request and compatible planning modes",()=>{
 const {details,selection}=newEventPackageInput({alcoholPackageId:"gold",sessions:[meal("Breakfast","table-only"),meal("Lunch","premium-soft"),meal("Dinner","no-drinks")]},packages);
 assert.deepEqual(details.sessions.map(s=>s.pack),["Table drinks","Full","Reception"]);
 assert.equal(selection.alcohol.packageId,"gold");
 assert.deepEqual(selection.alcohol.selected,{wine:["Red"]});
 assert.equal(selection.soft[1].packageId,"premium-soft");
 assert.equal(selection.special.length,0);
 assert.ok(!Object.hasOwn(details,"alcoholPackageId"));
});
test("unavailable or retired packages and alcohol without service meals are rejected",()=>{
 assert.throws(()=>newEventPackageInput({alcoholPackageId:"gold",sessions:[meal("Lunch","table-only")]},packages),/Reception or Dinner/);
 assert.throws(()=>newEventPackageInput({sessions:[meal("Lunch","retired")]},packages),/available soft/);
 const noMaster=newEventPackageInput({sessions:[meal("Dinner","No drinks")]},null);
 assert.equal(noMaster.selection,null);assert.equal(noMaster.details.sessions[0].pack,"No drinks");
});
const source=readFileSync(new URL("../public/operations-workspaces.mjs",import.meta.url),"utf8");
const fakeForm=(prefix,attr,rows)=>({elements:{namedItem:()=>null},querySelectorAll:selector=>selector===attr?rows.map(r=>({querySelector:sel=>({value:r[sel.match(/name="([^"]+)"/)[1].slice(prefix.length)]??""})})):[]});
test("both form readers retain unfinished rows during add/remove and validate normal save",()=>{
 const start=source.indexOf("const readNewEventForm="),end=source.indexOf("function newEventSheet()",start);
 const readNew=new Function(source.slice(start,end)+";return readNewEventForm;")();
 const a=fakeForm("newSession","[data-create-session-row]",[{Name:"",Pax:"5",Hall:"A",Pack:"no-drinks"},{Name:"Dinner",Pax:"100",Hall:"A",Pack:"table-only"}]);
 assert.equal(readNew(a,{keepBlankSessions:true}).sessions.length,2);
 assert.throws(()=>readNew(a),/Enter the meal/);
 const bstart=source.indexOf("function readEventMasterForm("),bend=source.indexOf("function eventSheetLogistics(",bstart);
 const readExisting=new Function("readCourseSelection",source.slice(bstart,bend)+";return readEventMasterForm;")(readCourseSelection);
 const b=fakeForm("eventSession","[data-event-session-row]",[{Name:"",Pax:"5",Hall:"A",Pack:"No drinks"},{Name:"Dinner",Pax:"100",Hall:"A",Pack:"Full"}]);
 assert.equal(readExisting(b,{keepBlankSessions:true}).sessions.length,2);
 const complete=fakeForm("eventSession","[data-event-session-row]",[{Name:"Dinner",Pax:"100",Hall:"A",Pack:"Full",Style:"Plated Service",Courses:JSON.stringify([{course:"Main Course",style:"Plated Service"}])}]);
 assert.deepEqual(readExisting(complete).sessions[0].courseSelection,[{course:"Main Course",style:"Plated Service"}]);
 assert.throws(()=>readExisting(b),/Enter the meal/);
 assert.ok(source.includes('readNewEventForm(form,{keepBlankSessions:true})'));
});
