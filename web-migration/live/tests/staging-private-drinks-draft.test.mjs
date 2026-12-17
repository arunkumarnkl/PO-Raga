import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {privateSelectionDraft} from "../public/drinks-package-master.mjs";
const draft={action:"save-selection-draft",shareWithClient:false,showPrices:false};
test("New internal package selection may save without commercial classification",()=>{
 assert.equal(privateSelectionDraft(draft,null),true);
 assert.equal(privateSelectionDraft({shareWithClient:false,showPrices:false},{classificationPending:true}),true);
 assert.equal(privateSelectionDraft({commercial:[]},{classificationPending:true}),false);
 assert.equal(privateSelectionDraft({sessionSave:"Lunch",shareWithClient:false},{classificationPending:true}),true);
});
test("Private selections cannot publish, overwrite a quote, change approved packages or replace active charges",()=>{
 for(const input of [{shareWithClient:true},{showPrices:true},{commercial:[]},{receiptId:"client"},{sessionSave:"Lunch"}])
  assert.throws(()=>privateSelectionDraft({...draft,...input},null),/DRINKS_PRIVATE_DRAFT_ONLY/);
 for(const context of [{approved:{}},{activeCommercial:true},{activeMixer:true}])
  assert.throws(()=>privateSelectionDraft(draft,null,context),/DRINKS_COMMERCIAL_REVIEW_REQUIRED/);
 assert.throws(()=>privateSelectionDraft(draft,{commercialWrite:{version:1}}),/DRINKS_COMMERCIAL_REVIEW_REQUIRED/);
 assert.throws(()=>privateSelectionDraft(draft,{alcoholService:{}}),/DRINKS_COMMERCIAL_REVIEW_REQUIRED/);
 // Existing service-specific validation remains responsible for service configuration drafts.
 assert.equal(privateSelectionDraft({alcoholService:{}},{classificationPending:true,alcoholService:{}}),true);
});
test("The stored pending flag gates PO approval and premium mixer release",()=>{
 const api=readFileSync(new URL("../drinks-package-api.mjs",import.meta.url),"utf8");
 assert.match(api,/if\(draft\.classificationPending\)return fail\("DRINKS_CLASSIFICATION_REQUIRED",409\)/);
 assert.match(api,/if\(saved\.classificationPending&&input\.action!=="mixer-upgrade-cancel"\)/);
 assert.match(api,/classificationPending\?\{classificationPending:true\}/);
 const ops=readFileSync(new URL("../ops-core.mjs",import.meta.url),"utf8");
 assert.match(ops,/if\(pendingDrinks\)return fail\("DRINKS_CLASSIFICATION_REQUIRED",409\)/);
 const ui=readFileSync(new URL("../public/drinks-package-ui.mjs",import.meta.url),"utf8");
 assert.match(ui,/action:"save-selection-draft"[^\n]*shareWithClient:false,showPrices:false/);
 assert.match(ui,/canApprove=false;share\.checked=false/);
});
