import test from "node:test";
import assert from "node:assert/strict";
import worker from "../worker.mjs";

const get=(path,env={})=>worker.fetch(new Request("https://po.test"+path),env);

test("production entry point serves the compiled app and keeps private files out of the web root",async()=>{
 const main=await get("/");
 assert.equal(main.status,200);
 assert.match(await main.text(),/Purchase Order Studio/);
 assert.equal((await get("/app.mjs")).status,200);
 assert.equal((await get("/database/contacts.json")).status,404);
 assert.equal((await get("/.dev.vars")).status,404);
});

test("binding and migration issues return actionable startup messages",async()=>{
 const none=await get("/api/setup/status");
 assert.equal(none.status,503);
 assert.equal((await none.json()).error,"D1_NOT_CONFIGURED");
 const missing=await get("/api/setup/status",{DB:{prepare(){return {first(){throw Error("D1_ERROR: no such table: auth_setup");}};}}});
 assert.equal(missing.status,503);
 assert.equal((await missing.json()).error,"D1_SCHEMA_MISSING");
});
