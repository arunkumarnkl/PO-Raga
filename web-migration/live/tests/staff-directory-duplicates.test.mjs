import test from "node:test";
import assert from "node:assert/strict";
import {duplicateStaffPairs,newDuplicateStaffPairs} from "../public/staff-directory-duplicates.mjs";
const a={id:"a",name:"Example Chef",role:"Chef",phone:"07700900123"};
const b={id:"b",name:" example  chef ",role:"Chef",phone:"+447700900123"};
test("Detect same name and matching normalized contact",()=>{
 const pairs=duplicateStaffPairs({staffRecords:[a,b],teams:[]});
 assert.equal(pairs.length,1);assert.equal(pairs[0].exact,true);
 assert.equal(newDuplicateStaffPairs({staffRecords:[a]}, {staffRecords:[a,b]}).length,1);
 assert.equal(newDuplicateStaffPairs({staffRecords:[a,b]}, {staffRecords:[a,b]}).length,0);
});
test("Distinct contacts are review candidates not automatic duplicate rejections",()=>{
 assert.equal(duplicateStaffPairs({staffRecords:[a,{...b,phone:"07700900456"}]})[0].exact,false);
 assert.deepEqual(duplicateStaffPairs({staffRecords:[a,{...b,active:false}]}),[]);
});
test("An independent Event Manager and agency manager sharing a name are review candidates",()=>{
 const data={staffRecords:[{id:"a",name:"Manager Example",role:"Event Manager"}],teams:[{id:"t",name:"Agency",managerProfiles:[{id:"b",name:"Manager Example"}]}]};
 const pairs=duplicateStaffPairs(data);assert.equal(pairs.length,1);assert.equal(pairs[0].exact,false);
});
