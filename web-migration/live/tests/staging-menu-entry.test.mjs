import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const source=readFileSync(new URL("../public/operations-workspaces.mjs",import.meta.url),"utf8");
test("Menu ribbon opens the editor immediately for an editable saved sheet",()=>{
 const code=source.split("\n").find(s=>s.includes("menu.addEventListener('click'"));
 assert.ok(code);
 for(const [locked,revision,expected] of [[false,1,"editor"],[true,1,"summary"],[false,0,"summary"]]){
  const state={menuPane:"summary",sheet:{sheet:{revision}}},seen=[];
  const menu={addEventListener:(name,fn)=>fn()};
  Function("state","menu","locked","showSection","applyMenuPane","activateMenu",code)(state,menu,()=>locked,section=>seen.push(section),()=>seen.push(state.menuPane),()=>seen.push("activate"));
  assert.deepEqual(seen,["menu",expected,"activate"]);
 }
});

test("meal cards send only explicit scoped note edits through the revision-checked save",()=>{
 const ui=readFileSync(new URL("../public/operations-workspaces.mjs",import.meta.url),"utf8");
 const direct=readFileSync(new URL("../public/menu-renderer-direct.mjs",import.meta.url),"utf8");
 const bridge=readFileSync(new URL("../../../scripts/menu-renderer-lab-bridge.mjs",import.meta.url),"utf8");
 assert.match(bridge,/instructionValues.has\(meal.name\)/);
 assert.match(bridge,/note.oninput=\(\)=>\{instructionValues.set\(meal.name,note.value\);queueLiveSave\(\);\}/);
 assert.match(bridge,/\|\|instructionsDirty\(\)/);
 assert.match(bridge,/mealInstructionChanges:pendingInstructions/);
 assert.match(bridge,/for\(const \{session,note\} of pendingInstructions\)\{instructionBaseline.set\(session,note\)/);
 assert.match(direct,/options.menuBuildOnly===true&&options.mealInstructionEditing===true\?e.data.mealInstructionChanges:undefined/);
 assert.match(ui,/hostMealInstructionSessions:instructionSessions,hostMealInstructions/);
 assert.match(ui,/result.itinerarySynced\|\|result.mealInstructionsSynced/);
 assert.match(ui,/n.applySavedRichNote\(text\)/);
 assert.match(ui,/editor\?\.firstElementChild&&summary\?\.hidden===true/);
});
