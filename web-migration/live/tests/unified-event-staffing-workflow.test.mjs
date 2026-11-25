import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const planning=readFileSync(new URL("../public/planning.mjs",import.meta.url),"utf8");
const app=readFileSync(new URL("../public/app.mjs",import.meta.url),"utf8");
const index=readFileSync(new URL("../public/index.html",import.meta.url),"utf8");

test("Weekly Planning has one consolidated Add / Import Event control",()=>{
 assert.match(planning,/button\("\+ Add \/ Import Event","event-entry"/);
 assert.doesNotMatch(planning,/button\("Email staffing plan","email-staffing"\)/);
 assert.match(planning,/function eventEntryPanel\(/);
 assert.match(planning,/button\("Upload Word event sheet","event-sheet"\)/);
});
test("Word sheet changes require preview approval before any save",()=>{
 assert.match(planning,/function eventSheetPanel\(/);
 assert.match(planning,/id="event-sheet-merge"/);
 assert.match(planning,/getAll\("apply"\)/);
 assert.match(planning,/W\.mergeEventSheet\(current,sheet,approved\)/);
 assert.match(planning,/const planId=E\.planForDate\(state\.plans,sheet\.date\)/);
 assert.match(planning,/merged\.event\.planId=E\.datePlan\(/);
});
test("Staffing and email previews share one Planning workspace",()=>{
 assert.match(planning,/function staffingWorkspace\(/);
 assert.match(planning,/tab==="Staffing"\?staffingWorkspace\(\)/);
 assert.match(planning,/reviewPlanningMail\("staffing",\[e\]\)/);
 assert.match(planning,/case "staffing":if\(e\)staffCalcPanel\(e\)/);
 assert.match(index,/id="open-staffing"/);
 assert.match(app,/\$\("open-staffing"\)\.addEventListener\("click"/);
});
