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
