import test from "node:test";
import assert from "node:assert/strict";
import {validateAppearance,appearanceRoute} from "../appearance-settings.mjs";
import {resolvedAppearance} from "../public/appearance-preferences.mjs";
test("strict preference validation rejects arbitrary users and CSS values",()=>{
 assert.deepEqual(validateAppearance({mode:"system",density:"compact",accent:"#ABCDEF"},true),{mode:"system",density:"compact",accent:"#abcdef"});
 assert.equal(validateAppearance({mode:"dark",density:"inherit",userId:"other"},false),null);
 assert.equal(validateAppearance({mode:"dark",density:"compact",accent:"url(x)"},true),null);
 assert.equal(validateAppearance({mode:"legacy",density:"compact"},false),null);
});
test("Inherited shared default is Sage Emerald; explicit personal mode and legacy remain supported",()=>{
 const defaults={mode:"system",density:"compact",accent:"#293c50"};
 assert.equal(resolvedAppearance({theme:"gold"},"workspace",{defaults,personal:{mode:"inherit",density:"inherit"}},true).theme,"sage");
 assert.equal(resolvedAppearance({theme:"gold"},"workspace",{defaults,personal:{mode:"light",density:"comfortable"}},true).density,"comfortable");
 assert.equal(resolvedAppearance({theme:"gold"},"workspace",{defaults:{...defaults,mode:"legacy"},personal:{mode:"inherit"}},true).theme,"gold");
});
test("appearance writes reject non-admin global changes and missing CSRF before touching DB",async()=>{
 const db={prepare(){throw Error("unexpected DB access")}};
 const dependencies={fault:(status,error)=>({status,error}),csrfOkay:()=>false};
 const request=new Request("https://example.test/api/appearance/defaults",{method:"POST"});
 assert.equal((await appearanceRoute(request,db,{id:"a",role:"Planner"},dependencies)).status,403);
 assert.equal((await appearanceRoute(request,db,{id:"a",role:"Admin"},dependencies)).error,"CSRF_CHECK_FAILED");
 assert.equal((await appearanceRoute(request,db,null,dependencies)).status,401);
});
