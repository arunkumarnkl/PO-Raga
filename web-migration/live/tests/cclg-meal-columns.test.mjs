import test from "node:test";
import assert from "node:assert/strict";
import {openCCLG} from "../public/cclg-ui.mjs";
import {serviceChoiceKeys} from "../public/cclg-engine.mjs";

const sessions=[
 {name:"Breakfast",pax:75,hall:"Main"},
 {name:"Lunch",pax:100,hall:"Main"},
 {name:"Reception",pax:100,hall:"West"},
 {name:"Dinner",pax:120,hall:"West"}
];
function fixture(kind="CCLG",reviewed=true){
 let html="",saved=null;
 const cells=new Map();
 const root={
  querySelector(selector){if(selector==='[role="status"]')return {textContent:""};return cells.get(selector)||null},
  querySelectorAll(){return []}
 };
 const event={firstArrival:"07:00",id:"EV-101",no:"E101",date:"2026-12-06",sessions,calc:{tables:10,guestsPerTable:12},bookings:{CCG:{supplier:"Warehouse / Unit"}}};
 openCCLG({kind,event,venue:{name:"Sample Venue",hire:"Dry Hire"},
  products:[{id:"GL-HB-12",name:"Highball glass",pack:12,locations:["Warehouse / Unit"]}],
  equipmentProducts:[],suppliers:[],formulaRules:{},
  show(title,markup){html=markup},host(){return root},
  save:async payload=>{saved=payload;return true},close(){}
 });
 // Complete service review through the real change handler before testing quantities.
 if(kind==="CCLG"&&reviewed)for(const [i,meal] of sessions.entries())for(const key of serviceChoiceKeys("Buffet",meal.name))root.onchange({target:{tagName:"SELECT",type:"select-one",dataset:{i:String(i),p:key,choice:key},value:"no",hasAttribute(k){return k==="data-choice"},checkValidity(){return true}}});
 const press=async(name,values={})=>{
  const control={dataset:values,disabled:false,hasAttribute(k){return k===name},matches(s){return name==="data-save"&&s.includes("[data-save]")}};
  await root.onclick({target:{closest(){return control}}});
 };
 const input=(id,i,value)=>{
  const control={tagName:"INPUT",type:"number",dataset:{i:String(i),qty:id},value:String(value),
   hasAttribute(k){return k==="data-qty"},checkValidity(){return true}};
  root.oninput({target:control});
 };
 const extraInput=(key,meal,value)=>{
  const control={tagName:"INPUT",type:"number",dataset:{extraKey:key,extraSession:meal},value:String(value),
   hasAttribute(k){return k==="data-extra-qty"},checkValidity(){return true}};
  root.oninput({target:control});
 };
 return {get html(){return html},get saved(){return saved},root,cells,press,input,extraInput};
}

test("Unreviewed CCLG choices must be confirmed before quantity editing",async()=>{
 const ui=fixture("CCLG",false);await ui.press("data-step",{step:"2"});
 assert.match(ui.html,/aria-label="Service choices"/);assert.doesNotMatch(ui.html,/cclg-meal-matrix/);
});

test("CCLG quantity table has a separate editable column for every event meal and live totals",async()=>{
 const ui=fixture();
 await ui.press("data-step",{step:"2"});
 assert.match(ui.html,/cclg-meal-matrix/);
 for(const [i,meal] of sessions.entries()){
  assert.ok(ui.html.includes(meal.name+" · "+meal.pax+" pax"));
  assert.ok(ui.html.includes('data-i="'+i+'" data-qty="SG14"'));
 }
 assert.match(ui.html,/Required total/);
 assert.match(ui.html,/Order qty/);
 const required={textContent:""},order={textContent:""};
 ui.cells.set('[data-required="SG14"]',required);
 ui.cells.set('[data-summary="SG14"]',order);
 ui.input("SG14",0,10);ui.input("SG14",1,18);ui.input("SG14",2,5);ui.input("SG14",3,9);
 assert.equal(required.textContent,"42","sum of all four meal demands");
 assert.equal(order.textContent,"42","Table number stands cannot be reused even in the same hall");
 await ui.press("data-save");
 assert.equal(ui.saved.sessions.Breakfast.qty.SG14,10);
 assert.equal(ui.saved.sessions.Lunch.qty.SG14,18);
 assert.equal(ui.saved.sessions.Reception.qty.SG14,5);
 assert.equal(ui.saved.sessions.Dinner.qty.SG14,9);
});

test("CCLG glass order quantities keep per-hall crate rounding during live edits",async()=>{
 const ui=fixture();await ui.press("data-step",{step:"2"});
 const required={textContent:""},order={textContent:""};
 ui.cells.set('[data-required="G100"]',required);
 ui.cells.set('[data-summary="G100"]',order);
 ui.input("G100",0,13);ui.input("G100",1,8);ui.input("G100",2,13);ui.input("G100",3,5);
 assert.equal(required.textContent,"39");
 assert.equal(order.textContent,"4 crates","ceil(21/12) Main + ceil(18/12) West");
 ui.input("G100",0,0);
 assert.equal(required.textContent,"26");
 assert.equal(order.textContent,"3 crates","zero is a true override, not the default suggestion");
});

test("Additional variety quantities are editable independently in every CCLG session",async()=>{
 const ui=fixture();await ui.press("data-step",{step:"2"});
 await ui.press("data-add-category",{addCategory:"Service Gears"});
 const select={tagName:"SELECT",type:"select-one",dataset:{extraBase:"v1"},value:"SG14",
  hasAttribute(k){return k==="data-extra-base"},checkValidity(){return true}};
 ui.root.onchange({target:select});
 assert.match(ui.html,/data-extra-session="Breakfast"/);
 assert.match(ui.html,/data-extra-session="Dinner"/);
 const required={textContent:""},order={textContent:""};
 ui.cells.set('[data-extra-required="v1"]',required);
 ui.cells.set('[data-extra-summary="v1"]',order);
 ui.extraInput("v1","Breakfast",7);ui.extraInput("v1","Lunch",5);
 ui.extraInput("v1","Reception",8);ui.extraInput("v1","Dinner",4);
 assert.equal(required.textContent,"24");
 assert.equal(order.textContent,"24","Extra table number stands also require the full sum");
 await ui.press("data-save");
 assert.deepEqual(ui.saved.extraLines[0].qty,{Breakfast:7,Lunch:5,Reception:8,Dinner:4});
});

test("Linen PO retains its existing single-session quantity editor",async()=>{
 const ui=fixture("Linen");await ui.press("data-step",{step:"2"});
 assert.doesNotMatch(ui.html,/cclg-meal-matrix/);
 assert.match(ui.html,/Session qty/);
 assert.doesNotMatch(ui.html,/Required total/);
});

test("Calculated quantities are visible in the editable field and zero is retained as a manual override",async()=>{
 const ui=fixture();await ui.press("data-step",{step:"2"});
 assert.match(ui.html,/data-quantity-mode="suggested"[^>]*data-i="0" data-qty="SG14" value="[0-9]+"/);
 ui.input("SG14",0,0);await ui.press("data-save");assert.equal(ui.saved.sessions.Breakfast.qty.SG14,0);
 ui.input("SG14",0,"");await ui.press("data-save");assert.equal(Object.hasOwn(ui.saved.sessions.Breakfast.qty,"SG14"),false);
});
