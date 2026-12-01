import assert from 'node:assert/strict';
import {planFloorBatches, breakfastOpeningTime, mealOpeningTime, sessionClosingRule} from '../public/multi-session-floor-batches.mjs';
const sample={"tasks":[{"start":450,"end":480,"staff":4},{"start":480,"end":600,"staff":4},{"start":600,"end":720,"staff":8},{"start":720,"end":840,"staff":12},{"start":1020,"end":1380,"staff":10}],"arrivals":[{"time":450,"capacity":4,"kind":"opening"},{"time":570,"capacity":8,"kind":"additional","sessionStart":720,"setupRequired":true},{"time":990,"capacity":10,"kind":"additional","sessionStart":1020}],"departures":[{"time":840,"capacity":12},{"time":1380,"capacity":10}],"breakWindows":[{"start":840,"end":1020}],"minimumBreak":30,"maxContinuous":540,"maxSpan":720,"maxPaid":690};
const result=planFloorBatches(sample);
assert.equal(result.complete,true);
assert.equal(result.approvalReady,false);
assert.equal(planFloorBatches({...sample,restConfirmed:true}).approvalReady,true);
assert.ok(result.shifts.some(s=>s.end===840));
assert.equal(planFloorBatches({...sample,arrivals:sample.arrivals.slice(1)}).complete,false);
assert.throws(()=>planFloorBatches({...sample,arrivals:[...sample.arrivals.slice(0,2),{...sample.arrivals[2],time:1020}]}));
assert.throws(()=>planFloorBatches({...sample,minimumBreak:0}));

for(const [serving,expected] of [['07:30','06:30'],['07:59','06:30'],['08:00','07:00'],['09:00','07:00']]) assert.equal(breakfastOpeningTime(serving).reporting,expected);
assert.equal(breakfastOpeningTime('06:00').needsReview,true);
assert.equal(breakfastOpeningTime('08:00',{standard:'06:30'}).reporting,'06:30');

const openingCases=[[{"serving":"12:00","style":"Buffet","setupWorkMinutes":600,"availableSetupStaff":5},"09:30"],[{"serving":"12:00","style":"Table service","setupWorkMinutes":600,"availableSetupStaff":5},"08:30"],[{"serving":"19:00","style":"Plated","setupWorkMinutes":900,"availableSetupStaff":3},"14:00"],[{"serving":"19:15","style":"Buffet","setupWorkMinutes":600,"availableSetupStaff":5},"16:30"],[{"serving":"19:00","style":"Buffet","setupWorkMinutes":600,"availableSetupStaff":0},"16:30"]];
for(const [input,expected] of openingCases) assert.equal(mealOpeningTime(input).reporting,expected);
assert.equal(mealOpeningTime(openingCases[4][0]).needsReview,true);
assert.equal(mealOpeningTime(openingCases[0][0],{buffetMinimum:180}).reporting,'09:00');

for(const [guests,expected] of [[99,4],[100,6],[200,6],[201,7],[325,7],[326,8],[450,8],[451,null]]) {const r=sessionClosingRule({guests,lastCourseMinutes:1320,retainedStaff:8});assert.equal(r.minimumClosingStaff,expected);assert.equal(r.suggestedFinish,1350);}
const closing=sessionClosingRule({guests:240,lastCourseMinutes:1320,closingWorkMinutes:240,retainedStaff:6});
assert.equal(closing.requiredClosingStaff,8);assert.equal(closing.additionalClosingStaff,2);assert.equal(closing.needsReview,true);
assert.equal(sessionClosingRule({guests:99,sessionEndMinutes:1430,retainedStaff:4}).suggestedFinish,1470);
