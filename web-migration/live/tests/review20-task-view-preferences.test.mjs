import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {validPreferenceTarget,cleanTaskViewPreference,effectiveTaskView,readTaskViewPreference,writeTaskViewPreference} from "../task-view-preferences.mjs";
const input={scope:"role",subject:"Planner",view:"planner",revision:0,defaultFilter:"overdue",categories:["food","approval"]};
test("role and account overrides validate task categories within their workspace",()=>{
 assert.ok(cleanTaskViewPreference(input));
 for(const bad of [{...input,view:"finance"},{...input,categories:["extra-review"]},{...input,categories:["food","food"]},{...input,defaultFilter:"invalid"},{...input,revision:-1},{...input,extra:true}])assert.equal(cleanTaskViewPreference(bad),null);
 assert.equal(validPreferenceTarget("role","Finance","finance"),true);
 assert.equal(validPreferenceTarget("role","GM","finance"),false);
});
test("user settings override role settings independently and reset inherits",()=>{
 assert.deepEqual(effectiveTaskView(input,{defaultFilter:"today",categories:null}),{defaultFilter:"today",categories:["food","approval"]});
 assert.deepEqual(effectiveTaskView(input,{defaultFilter:null,categories:[]}),{defaultFilter:"overdue",categories:[]});
 assert.deepEqual(effectiveTaskView(null,null),{defaultFilter:"all",categories:null});
});
test("scope and revision guard are retained in audited writes",async()=>{
 const statements=[];const db={prepare(sql){return {bind(...args){return {sql,args,first:async()=>null}}}},async batch(rows){statements.push(...rows);return [{meta:{changes:0}}]}};
 const read=await readTaskViewPreference(db,"role","Planner","planner");
 assert.equal(read.revision,0);assert.equal(read.categories,null);
 assert.equal((await writeTaskViewPreference(db,input,"admin")).error,"REVISION_CONFLICT");
 assert.ok(statements[0].sql.includes("ops_task_view_preference.revision=?"));assert.ok(statements[1].sql.includes("WHERE changes()=1"));
});
test("preferences never change task permission or management counts and can be cleared in display",()=>{
 const api=readFileSync(new URL("../ops-core.mjs",import.meta.url),"utf8"),ui=readFileSync(new URL("../public/operations-workspaces.mjs",import.meta.url),"utf8");
 const route=api.slice(api.indexOf('if(path==="/api/ops/task-view-preferences")'),api.indexOf('if(path==="/api/ops/task-deadlines")'));
 assert.ok(route.includes('session.role!=="Admin"||access.role!=="OPM"'));
 assert.ok(route.includes("auth_user_deletions"));
 assert.ok(api.includes('if(u.searchParams.get("summary")==="1")return reply({...overviewMeta,summary:summariseTaskPage(tasks)})'));
 assert.ok(api.includes('readTaskViewPreference(db,"user",session.id,view)'));
 assert.ok(ui.includes("Show all tasks"));assert.ok(ui.includes("showAllCategories=true"));
});
