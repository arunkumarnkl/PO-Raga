import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import "../public/planning-engine.mjs";
import "../public/planning-method.mjs";
import {staffingShiftSuggestion,halfHourChoices,defaultPayShift,breakMinuteChoices} from "../public/staffing-summary.mjs";
import {buildEventFloorPlan} from "../public/multi-session-floor-batches.mjs";

const E=globalThis.WeeklyPlanning,M=globalThis.WeeklyMethod;
const source=readFileSync(new URL("../public/planning.mjs",import.meta.url),"utf8");
const extract=(start,end)=>{
 const a=source.indexOf(start),b=source.indexOf(end,a+1);
 assert.ok(a>=0&&b>a,"Missing source function "+start);return source.slice(a,b);
};
const liveShiftRoles=["Floor waiter","Bar staff","Mixologist",...M.specialistRoles.filter(r=>r!=="Kitchen Porter")];
const staffGroup=r=>["Bar staff","Mixologist"].includes(r)?"bar":r==="Kitchen Porter"?"kitchen":r==="Floor waiter"?"floor":"other";
const escapeHTML=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
const options=(list,current)=>list.map(entry=>{const [value,label]=Array.isArray(entry)?entry:[entry,entry];return '<option value="'+escapeHTML(value)+'"'+(String(value)===String(current??"")?' selected':'')+'>'+escapeHTML(label)+'</option>';}).join("");
const deps={E,M,staffingShiftSuggestion,halfHourChoices,defaultPayShift,breakMinuteChoices,buildEventFloorPlan,role:"OPM",nameOf:(list,id)=>list?.find(p=>p.id===id)?.name||"Not assigned",liveShiftRoles,staffGroup,roleAgency:(s,r)=>s.roleAgencies?.[r]||"",html:escapeHTML,td:(x,cls="")=>'<td class="'+cls+'">'+x+'</td>',options,agencyChoices:id=>[["","Default"],["a","Agency A"],["b","Agency B"],...(id&&!["a","b"].includes(id)?[[id,id]]:[])],select:(name,title,list,current)=>'<select name="'+name+'">'+options(list,current)+'</select>' ,lookup:()=>[],state:{teams:[],managers:[],people:[]},workflowOptions:()=>[],additionalManagerRow:()=>"",button:(label,op)=>'<button data-op="'+op+'">'+label+'</button>',chefRow:()=>""};
const totals={textContent:""};
const api=Function(...Object.keys(deps),"$","hour",
 extract("function staffRoleLabel(","function staffCalcPanel(")+
 extract("function financeStaffRows(","function bindStaffingControls(")+
 extract("function refreshStaffLabour(","function drinkPackages(")+
 "\nreturn {staffTimeSuggestion,staffTimingProjection,staffTimingProjectionHTML,staffRowRecord,readLiveStaffRows,staffShiftRow,staffingControls,staffRowState,updatePendingStaffRows,refreshStaffLabour};"
)(...Object.values(deps),()=>totals,String);
const FIELDS=["FinanceId","FinanceRevision","Cancelled","CancellationReason","Role","Agency","Label","Description","Count","Start","End","Break","BreakStart","BreakEnd","Draft"];
const makeForm=rows=>{
 const f=new FormData();
 for(const row of rows)for(const k of FIELDS)f.append("allocation"+k,row[k]??"");
 return f;
};
const synthetic={id:"e",sheetClocks:{arrivalTime:"14:30"},calc:{receptionStart:"16:00",dessertEnd:"22:30",barClose:"00:30",eventFinish:"01:00"},staffing:{counts:{"Floor waiter":10,"Bar staff":3,"Kitchen Porter":2},roleAgencies:{"Floor waiter":"a"}}};
const shift={Role:"Floor waiter",Draft:"saved",Label:"Floor Staff shift",Count:"10",Start:"14:00",End:"23:00",Break:"30",Agency:"a"};
const rowMock=(data,index="0")=>{
 const fields=Object.fromEntries(FIELDS.map(k=>[k,{value:data[k]??""}]));
 const note={textContent:""},apply={hidden:false},clear={hidden:false},hours={textContent:""};
 return {fields,note,apply,clear,hours,dataset:{staffPrimary:index},querySelector(selector){
  if(selector==="[data-shift-hours]")return hours;if(selector==="[data-staff-row-status]")return note;
  if(selector==="[data-staff-apply]")return apply;if(selector==="[data-staff-clear]")return clear;
  const m=selector.match(/^\[name="allocation(\w+)"\]$/);return m?fields[m[1]]:null;
 }};
};
test("Floor and bar opening suggestions derive from event timing; bar closing is independent",()=>{
 assert.deepEqual(api.staffTimeSuggestion(synthetic,"Floor waiter",10),{label:"Floor Staff shift",count:10,start:"14:00",end:"01:00",breakMinutes:0});
 assert.deepEqual(api.staffTimeSuggestion(synthetic,"Bar staff",3),{label:"Bar Staff shift",count:3,start:"14:00",end:"00:30",breakMinutes:0});
 assert.equal(api.staffTimeSuggestion({staffing:{}},"Floor waiter",0).start,"");
 assert.equal(api.staffTimeSuggestion({staffing:{}},"Wine waiter",0).start,"");
});
test("Suggested values do not silently save, including on unrelated staffing edits",()=>{
 assert.deepEqual(api.readLiveStaffRows(makeForm([{...shift,Draft:"pending"}])),[]);
 assert.deepEqual(api.readLiveStaffRows(makeForm([{...shift,Draft:"cleared"}])),[]);
});
test("Activating a direct shift saves the actual count, times, break and independent agency",()=>{
 const [record]=api.readLiveStaffRows(makeForm([{...shift,Draft:"active",Count:"7",Start:"16:00",End:"01:00"}]));
 assert.deepEqual(record,{role:"Floor waiter",label:"Floor Staff shift",agencyId:"a",count:7,start:"16:00",end:"01:00",description:"",breakMinutes:30});
 assert.equal(M.actualShift(record).minutes,3570);
});
test("Partially entered or invalid shifts are rejected; no zero-staff new shifts",()=>{
 const one=override=>api.readLiveStaffRows(makeForm([{...shift,Draft:"active",...override}]))[0];
 assert.throws(()=>M.actualShift(one({End:""})));
 assert.throws(()=>M.actualShift(one({End:"14:00"})));
 assert.throws(()=>M.actualShift(one({Break:"600"})));
 assert.throws(()=>one({Count:""}));
 assert.throws(()=>one({Count:"0"}));
});
test("Existing and additional split shifts preserve separate staff counts and agencies",()=>{
 const split={...shift,Label:"Extra floor",Count:"3",Agency:"b",Start:"18:00",End:"23:00",Break:"0"};
 const actual=api.readLiveStaffRows(makeForm([shift,split,{...shift,Role:"Bar staff",Draft:"pending"}]));
 assert.equal(actual.length,2);
 assert.equal(actual[0].agencyId,"a");assert.equal(actual[1].agencyId,"b");
 assert.equal(actual.reduce((n,s)=>n+M.actualShift(s).minutes,0),6000);
});
test("A saved single shift renders in its primary row, not a duplicate row below",()=>{
 const saved={label:"Floor Staff shift",count:10,start:"14:00",end:"23:00",breakMinutes:30,agencyId:"a"};
 const markup=api.staffingControls({...synthetic,waiterShifts:[saved]},()=>"-");
 assert.equal((markup.match(/data-staff-primary=/g)||[]).length,liveShiftRoles.length);
 assert.equal((markup.match(/name="allocationRole" type="hidden" value="Floor waiter"/g)||[]).length,1);
 assert.match(markup,/aria-label="Floor Staff opening" name="allocationStart">[^<]*(?:<option[^>]*>[^<]*<\/option>)*<option value="14:00" selected>/);
 assert.match(markup,/aria-label="Floor Staff closing" name="allocationEnd">[^<]*(?:<option[^>]*>[^<]*<\/option>)*<option value="23:00" selected>/);
 assert.equal((markup.match(/Additional shift<\/small>/g)||[]).length,0);
 assert.match(markup,/name="allocationDraft" type="hidden" value="saved"/);
 const two=api.staffingControls({...synthetic,waiterShifts:[saved,{...saved,count:3,agencyId:"b"}]},()=>"-");
 assert.equal((two.match(/data-staff-primary=/g)||[]).length,liveShiftRoles.length);
 assert.equal((two.match(/Additional shift<\/small>/g)||[]).length,1);
});
test("New primary rows have editable suggested times before allocation",()=>{
 const markup=api.staffingControls(synthetic,()=>"-");
 assert.match(markup,/aria-label="Floor Staff opening" name="allocationStart">[^<]*(?:<option[^>]*>[^<]*<\/option>)*<option value="14:00" selected>/);
 assert.match(markup,/aria-label="Bar Staff closing" name="allocationEnd">[^<]*(?:<option[^>]*>[^<]*<\/option>)*<option value="00:30" selected>/);
 assert.match(markup,/data-staff-apply/);assert.match(markup,/data-staff-state="pending"/);assert.match(markup,/<details><summary>Target <span>[^<]*<\/span><\/summary><input aria-label="Floor Staff required"/);
 assert.doesNotMatch(markup,/data-chef-row|staff-allocation-kitchen|Default staffing agency/);
 assert.doesNotMatch(markup,/Edit shifts below/);
});
test("Changing linked timing or required count refreshes only pending rows, not saved or edited shifts",()=>{
 const pending=rowMock({...shift,Draft:"pending"}),saved=rowMock(shift,"1"),active=rowMock({...shift,Draft:"active",Start:"15:00"},"2");
 const cleared=rowMock({...shift,Draft:"cleared",Start:"",End:""},"3");
 const form={elements:{staff0:{value:"12"},roleAgency0:{value:"b"}},querySelectorAll:()=>[pending,saved,active,cleared]};
 api.updatePendingStaffRows(form,{...synthetic,sheetClocks:{arrivalTime:"15:00"}});
 assert.equal(pending.fields.Count.value,"12");
 assert.equal(pending.fields.Start.value,"14:30");assert.equal(pending.fields.Agency.value,"b");
 assert.equal(saved.fields.Start.value,"14:00");assert.equal(active.fields.Start.value,"15:00");assert.equal(cleared.fields.Start.value,"");
 pending.dataset.agencyEdited="yes";pending.fields.Agency.value="a";
 api.updatePendingStaffRows(form,synthetic);assert.equal(pending.fields.Agency.value,"a");
});
test("Activation and clearing update the row state and actions explicitly",()=>{
 const row=rowMock({...shift,Draft:"pending"});
 api.staffRowState(row,"active");assert.equal(row.fields.Draft.value,"active");assert.equal(row.dataset.staffState,"active");assert.equal(row.apply.hidden,true);assert.equal(row.clear.hidden,false);
 api.staffRowState(row,"cleared");assert.equal(row.fields.Draft.value,"cleared");assert.equal(row.apply.hidden,false);assert.equal(row.clear.hidden,true);
});
test("Live labour totals use the same records and overnight calculation as save",()=>{
 const floor=rowMock(shift),bar=rowMock({...shift,Role:"Bar staff",Count:"3",Start:"16:00",End:"00:30"}),kitchen=rowMock({...shift,Role:"Kitchen Porter",Count:"2",Start:"15:00",End:"23:00"}),pending=rowMock({...shift,Draft:"pending"});
 const frm={querySelectorAll:()=>[floor,bar,kitchen,pending]};
 api.refreshStaffLabour(frm);
 assert.equal(floor.hours.textContent,"85");assert.equal(bar.hours.textContent,"24");assert.equal(kitchen.hours.textContent,"Check shift");
 assert.equal(pending.hours.textContent,"85 suggested");assert.equal(totals.textContent,"85 / 24 / 109 / 0 / 0 hrs · incomplete row");
 bar.fields.End.value="";api.refreshStaffLabour(frm);assert.equal(bar.hours.textContent,"Check shift");assert.match(totals.textContent,/incomplete row/);
});
test("First Add Shift activates the primary; failed-save retry uses current event",()=>{
 assert.match(source,/if\(primary&&\["pending","cleared"\]\.includes\(staffRowField\(primary,"Draft"\)\.value\)\)/);
 assert.match(source,/staffRowState\(primary,"active"\);refreshStaffLabour\(frm\);staffRowField\(primary,"Count"\)\.focus\(\);break;/);
 assert.match(source,/const current=event\(e\.id\)/);
 assert.match(source,/current\.waiterShifts=floor;current\.barShifts=bar;current\.specialShifts=\[\.\.\.specialties,\.\.\.\(current\.specialShifts\|\|\[\]\)\.filter\(x=>x\.role==="Kitchen Porter"\)\];/);
});

const timingEvent={...synthetic,venueId:"v",sessions:[{name:"Lunch",pax:100},{name:"Dinner",pax:120}],calc:{...synthetic.calc,lunchStart:"12:00",lunchEnd:"14:00",dinnerStart:"19:00",tableService:true,tables:12}};
const timingState={venues:[{id:"v",band:"Regular"}]};
test("Changing itinerary time recalculates session and role labour immediately without altering saved allocations",()=>{
 const saved={...timingEvent,waiterShifts:[{count:10,start:"14:00",end:"23:00",breakMinutes:30}]};
 const before=JSON.stringify(saved),old=api.staffTimingProjection(timingState,saved);
 const draft={...saved,calc:{...saved.calc,lunchEnd:"15:00",dessertEnd:"23:00",barClose:"01:30",eventFinish:"02:00"}};
 const next=api.staffTimingProjection(timingState,draft);
 assert.equal(old.sessions.find(r=>r.name==="Lunch").labourMinutes,600);
 assert.equal(next.sessions.find(r=>r.name==="Lunch").labourMinutes,900);
 assert.equal(next.sessions.find(r=>r.name==="Dinner").end,"23:30");
 assert.equal(next.roles.find(r=>r.role==="Floor waiter").minutes-old.roles.find(r=>r.role==="Floor waiter").minutes,600);
 assert.equal(next.roles.find(r=>r.role==="Bar staff").minutes-old.roles.find(r=>r.role==="Bar staff").minutes,180);
 assert.equal(JSON.stringify(saved),before);
 assert.equal(M.actualShift(saved.waiterShifts[0]).minutes,5100);
 assert.match(api.staffTimingProjectionHTML(timingState,draft),/Suggested staff/);assert.match(api.staffTimingProjectionHTML(timingState,draft),/15:00/);
});
test("Unrecorded headcounts use matrix advice, explicit zero stays zero",()=>{
 const e={...timingEvent,staffing:{counts:{},countReview:{}}};
 assert.equal(api.staffTimingProjection(timingState,e).roles.find(r=>r.role==="Floor waiter").count,M.staffingSuggestions(timingState,e).floor.count);
 const zero={...e,staffing:{counts:{"Floor waiter":0},countReview:{floor:{source:"manual"}}}};
 assert.equal(api.staffTimingProjection(timingState,zero).roles.find(r=>r.role==="Floor waiter").count,0);
});
test("Timing projection is refreshed on input and change, separately from actual shift totals",()=>{
 assert.match(source,/form\(title,header\+counterTools\+staffingControls\(e\)/);assert.doesNotMatch(source,/id="staff-timing-preview"|id="staff-settings"/);assert.match(source,/updatePendingStaffRows\(frm,candidate\);refreshStaffLabour\(frm\)/);assert.match(source,/data-staff-calculated/);
 assert.match(source,/frm\.addEventListener\("input",onEdit\);frm\.addEventListener\("change",onEdit\);refresh\(\)/);
 assert.match(source,/updatePendingStaffRows\(frm,candidate\)/);
 assert.match(source,/timingFields\.map\(\(\[k\]\)=>k\)/);
});

test("New pay assignments suggest Double for Lunch and Dinner but saved Single remains selected",()=>{
 const fresh=api.staffingControls({...timingEvent,plannerId:"p",staffing:{...timingEvent.staffing}},()=>"-");
 assert.match(fresh,/<select name="managerShift">.*?<option value="Double" selected>/);
 assert.match(fresh,/<select name="plannerPayShift">.*?<option value="Double" selected>/);
 const saved=api.staffingControls({...timingEvent,plannerId:"p",staffing:{...timingEvent.staffing,managerId:"m",managerShift:"Single",plannerPay:{plannerId:"p",useAssigned:true,shift:"Single"}}},()=>"-");
 assert.match(saved,/<select name="managerShift">.*?<option value="Single" selected>/);
 assert.match(saved,/<select name="plannerPayShift">.*?<option value="Single" selected>/);
});
test("Minute break dropdown retains a saved 45-minute break without rounding",()=>{
 const row=api.staffShiftRow({role:"Floor waiter",count:2,start:"14:00",end:"23:00",breakMinutes:45});
 assert.match(row,/name="allocationBreak">.*?<option value="45" selected>/);
 for(const value of ["30","60","90","120"])assert.match(row,new RegExp('<option value="'+value+'">'));
 const [record]=api.readLiveStaffRows(makeForm([{...shift,Break:"45"}]));
 assert.equal(record.breakMinutes,45);
 assert.equal(M.actualShift(record).minutes,4950);
});
