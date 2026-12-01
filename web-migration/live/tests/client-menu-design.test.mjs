import test from "node:test";
import assert from "node:assert/strict";
import {clientMenuPreview,normalizeClientMenuLogo,applyClientMenuLogo} from "../client-menu-design.mjs";
const ref="a".repeat(64),other="b".repeat(64);
const saved={sourceRevision:2,snapshot:{format:"ragasaan-event-v2",title:"Event",planningEventNo:"Private number",sessions:[{id:"dinner",name:"Dinner",serviceMode:"Plated Service"}],items:[{id:"one",name:"Dish One",sessionId:"dinner",menuCourse:"Main Course",allergens:["Milk"],mayContain:[],dietaryType:"vegetarian"}]},designs:{a4:{textColor:"#111111"}, "half-a4":{borderColor:"#92733d"}, "a8-grid":{showCoupleLogo:false,textColor:"#333333"}}};
const model={portal:{},permissions:{personalisation:"edit",food:"view"},clientLogoRefs:[ref]};
test("Only A4 and table menu design data is included in the client preview",()=>{
 const p=clientMenuPreview(saved);assert.deepEqual(Object.keys(p.designs),["a4","half-a4"]);assert.equal(p.snapshot.planningEventNo,"");assert.equal(p.printApproval,false);
});
test("Logo proposals must be uploaded for this invitation and authorised",()=>{
 assert.deepEqual(normalizeClientMenuLogo({ref},model),{ref});
 assert.deepEqual(normalizeClientMenuLogo({ref:""},model),{ref:""});
 for(const input of [{ref:other},{ref:"https://example.com/photo.png"},{ref,extra:true}])assert.throws(()=>normalizeClientMenuLogo(input,model),/INVALID_CLIENT_MENU_LOGO/);
 assert.throws(()=>normalizeClientMenuLogo({ref},{...model,permissions:{personalisation:"view",food:"view"}}),/INVALID_CLIENT_MENU_LOGO/);
 assert.throws(()=>normalizeClientMenuLogo({ref},{...model,permissions:{personalisation:"edit",food:"hidden"}}),/INVALID_CLIENT_MENU_LOGO/);
});
test("Shared logo replacement and removal preserve other designs and saved dishes",()=>{
 const next=applyClientMenuLogo(saved,{ref});
 assert.equal(next.designs.a4.coupleLogoRef,ref);assert.equal(next.designs["half-a4"].showCoupleLogo,true);assert.equal(next.designs["a8-grid"].showCoupleLogo,false);assert.equal(next.designs["a8-grid"].textColor,"#333333");
 assert.equal(next.snapshot.items[0].name,"Dish One");assert.equal(saved.designs.a4.coupleLogoRef,undefined);
 const removed=applyClientMenuLogo(next,{ref:""});assert.ok(Object.values(removed.designs).every(d=>d.coupleLogoRef===""&&!d.showCoupleLogo));
});
