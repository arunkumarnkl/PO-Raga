import test from "node:test";
import assert from "node:assert/strict";
import {removedStaffingRows,removedManagerIds,cancellationText} from "../staffing-cancellation.mjs";
const floor=(count,start="09:00",end="23:00")=>({role:"Floor staff",count,start,end});
test("Partial reductions cancel only the removed staff and aggregate matching shifts",()=>{
 assert.deepEqual(removedStaffingRows([floor(12),floor(8)],[floor(16)]),[floor(4)]);
 assert.deepEqual(removedStaffingRows([floor(20)],[floor(20)]),[]);
 assert.deepEqual(removedStaffingRows([floor(20)],[floor(21)]),[]);
});
test("Agency removal cancels the whole old allocation; replaced shift cancels its old timing",()=>{
 assert.deepEqual(removedStaffingRows([floor(20)],[]),[floor(20)]);
 assert.deepEqual(removedStaffingRows([floor(20)],[floor(20,"10:00")]),[floor(20)]);
});
test("Manager cancellation only when removed from all manager positions",()=>{
 const old={staffing:{managerId:"one",managerAssignments:[{managerId:"two"}]}};
 assert.deepEqual(removedManagerIds(old,{staffing:{managerId:"two"}}),["one"]);
 assert.deepEqual(removedManagerIds(old,{staffing:{managerId:"two",managerAssignments:[{managerId:"one"}]}}),[]);
});
test("Cancellation wording distinguishes partial, full and individual assignment",()=>{
 assert.match(cancellationText("Example",[floor(4)],true),/cancel only/);
 assert.match(cancellationText("Example",[floor(20)],false),/No remaining allocation/);
 assert.match(cancellationText("Example",[{role:"Event Manager",count:1}],true,{individual:true}),/Your Event Manager assignment/);
});
