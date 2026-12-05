import test from "node:test";
import assert from "node:assert/strict";
import {normalizeSavedDraft,prepareRendererDraft} from "../public/menu-saved-draft.mjs";
import {validatePrintText} from "../public/menu-renderer-preview-package.mjs";
import {printPresentationDraft} from "../public/menu-linked-library.mjs";
import {menuMaterialBasis,makePin} from "../menu-approval-lock.mjs";
const source={sourceRevision:4,designs:{},snapshot:{format:"ragasaan-event-v2",sessions:[{id:"dinner",name:"Dinner",serviceMode:"Buffet",time:"19:00"}],items:[{id:"dish-1",name:"Kulfi Falooda",desc:"Traditional dessert",category:"Dessert",subcategory:"",sessionId:"dinner",menuCourse:"Other",dietaryType:"vegetarian",allergens:["Milk","Nuts"],mayContain:[]}]}};
test("printed wording survives canonical normalization and print workspace save without replacing dish identity or allergens",()=>{
 const base=normalizeSavedDraft(source),submitted=structuredClone(base);
 submitted.snapshot.items[0].printText={"a6-grid":{name:"Kulfi & Falooda",desc:"Traditional dessert"}};
 submitted.snapshot.items[0].name="Incorrect master name";
 submitted.snapshot.items[0].allergens=[];
 const saved=printPresentationDraft(base,submitted);
 const reopened=normalizeSavedDraft(JSON.parse(JSON.stringify(saved)));
 const dish=reopened.snapshot.items[0];
 assert.equal(dish.name,"Kulfi Falooda");
 assert.deepEqual(dish.allergens,["Milk","Nuts"]);
 assert.equal(dish.printText["a6-grid"].name,"Kulfi & Falooda");
 assert.equal(dish.printText.a4,undefined);
 assert.deepEqual(prepareRendererDraft(reopened,reopened.snapshot,reopened.designs).snapshot.items[0].printText,dish.printText);
});
test("printed wording changes require material review and preserve existing pinned snapshot",()=>{
 const base=normalizeSavedDraft(source),pin=makePin({ok:true,revision:2,sourceRevision:4,saved:base},4),edited=structuredClone(base);
 edited.snapshot.items[0].printText={"a6-grid":{name:"Kulfi Falooda"}};
 assert.equal(menuMaterialBasis(edited),menuMaterialBasis(base));
 edited.snapshot.items[0].printText["a6-grid"].name="Kulfi & Falooda";
 assert.notEqual(menuMaterialBasis(edited),menuMaterialBasis(base));
 assert.equal(pin.draft.snapshot.items[0].printText,undefined);
});
test("only plain wording is accepted across seven supported formats",()=>{
 for(const fmt of ["a4","a4-live","half-a4","a8-grid","foldtags-grid","a6-grid","canape-grid"])assert.equal(validatePrintText({[fmt]:{name:"Dish"}})[fmt].name,"Dish");
 for(const invalid of [{"a4":{name:""}},{"a4":{name:"<b>Dish</b>"}},{"a4":{allergens:[]}},{unknown:{name:"Dish"}}])assert.throws(()=>validatePrintText(invalid));
});
