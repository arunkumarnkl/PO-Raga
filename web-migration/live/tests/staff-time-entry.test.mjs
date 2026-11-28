import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import "../public/planning-engine.mjs";
import "../public/planning-method.mjs";

const M=globalThis.WeeklyMethod;
const source=readFileSync(new URL("../public/planning.mjs",import.meta.url),"utf8");
const extract=(start,end)=>source.slice(source.indexOf(start),source.indexOf(end,source.indexOf(start)));
const roles=["Floor waiter","Bar staff",...M.specialistRoles,"Mixologist","Chef","Event Manager"];
const liveShiftRoles=roles.filter(r=>!["Chef","Event Manager"].includes(r));
const read=Function("liveShiftRoles",extract("function readLiveStaffRows(","function staffShifts(")+"\nreturn readLiveStaffRows;")(liveShiftRoles);
const makeForm=(rows,extra={})=>{
 const f=new FormData();
 for(const row of rows)for(const k of ["Role","Agency","Label","Count","Start","End","Break","Draft"])f.append("allocation"+k,row[k]??"");
 for(const [k,v] of Object.entries(extra))f.append(k,v);
 return f;
};
const draft={Role:"Floor waiter",Draft:"0",Label:"Floor Staff shift"};
test("Untouched inline staffing rows do not create shifts even with a required headcount",()=>{
 assert.deepEqual(read(makeForm([draft],{staff0:"7",roleAgency0:"a"})),[]);
});
test("Direct opening/closing uses the required headcount and role agency",()=>{
 const rows=read(makeForm([{...draft,Start:"16:00",End:"01:00",Break:"30"}],{staff0:"7",roleAgency0:"a"}));
 assert.deepEqual(rows,[{role:"Floor waiter",label:"Floor Staff shift",agencyId:"a",count:7,start:"16:00",end:"01:00",breakMinutes:30}]);
 assert.equal(M.actualShift(rows[0]).minutes,3570);
});
test("Partially filled direct shifts still require complete valid times and count",()=>{
 for(const [row,extra] of [[{...draft,Start:"16:00"},{staff0:"7"}],[{...draft,Start:"16:00",End:"23:00"},{}]]){
  const [shift]=read(makeForm([row],extra));
  assert.throws(()=>M.actualShift(shift));
 }
});
test("Existing split agency shift rows retain their independent counts and timing",()=>{
 const old={Role:"Bar staff",Label:"Agency split",Agency:"b",Count:"3",Start:"17:00",End:"23:00",Break:"15"};
 const [shift]=read(makeForm([draft,old],{staff0:"7",staff1:"8",roleAgency1:"c"}));
 assert.deepEqual(shift,{role:"Bar staff",label:"Agency split",agencyId:"b",count:3,start:"17:00",end:"23:00",breakMinutes:15});
});
test("New roles render editable time inputs; existing allocations remain separate",()=>{
 const controls=extract("function staffingControls(","function bindStaffingControls(");
 const deps={
  E:{staffRoles:()=>roles,staffCount:()=>0,canonicalStaffRole:r=>r},M,liveShiftRoles,
  roleAgency:()=>"",html:String,td:x=>"<td>"+x+"</td>",options:()=>"",agencyChoices:()=>[],
  staffGroup:r=>["Bar staff","Flairtender","Mixologist"].includes(r)?"bar":r==="Kitchen Porter"?"kitchen":"floor",
  select:()=>"",lookup:()=>[],state:{teams:[],managers:[]},workflowOptions:()=>[],additionalManagerRow:()=>"",button:()=>"",chefRow:()=>"",staffShiftRow:()=>'<tr data-existing-shift></tr>'
 };
 const render=Function(...Object.keys(deps),controls+"\nreturn staffingControls;")(...Object.values(deps));
 const empty=render({staffing:{}},()=>"-");
 assert.match(empty,/aria-label="Floor Staff opening" name="allocationStart" type="time"/);
 assert.match(empty,/aria-label="Bar Staff closing" name="allocationEnd" type="time"/);
 const saved=render({staffing:{},waiterShifts:[{count:7,start:"16:00",end:"23:00"}]},()=>"-");
 assert.doesNotMatch(saved,/aria-label="Floor Staff opening"/);
 assert.match(saved,/data-existing-shift/);
 assert.match(saved,/Edit shifts below/);
});
