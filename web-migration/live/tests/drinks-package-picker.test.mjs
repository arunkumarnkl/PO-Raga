import test from "node:test";import assert from "node:assert/strict";
import {renderPackagePicker,DRINKS_PICKER_CSS} from "../public/drinks-package-ui.mjs";
import {clientReviewPage} from "../menu-client-review.mjs";
class Element{
 constructor(tag,doc){this.tagName=tag;this.ownerDocument=doc;this.children=[];this.dataset={};this.attrs={};this.value="";this.checked=false;this.hidden=false;this.className="";this.classList={add:x=>{this.className+=" "+x;}};}
 append(...nodes){for(const n of nodes){if(typeof n==="object"){if(n.parentElement)n.remove();n.parentElement=this;}this.children.push(n);}}
 replaceChildren(...nodes){for(const n of this.children)if(typeof n==="object")n.parentElement=null;this.children=[];this.append(...nodes);}
 setAttribute(k,v){this.attrs[k]=v;}
 remove(){if(this.parentElement){this.parentElement.children=this.parentElement.children.filter(x=>x!==this);this.parentElement=null;}}
 focus(){this.ownerDocument.activeElement=this;}
}
const doc={createElement:tag=>new Element(tag,doc),createTextNode:text=>({textContent:text})};
const walk=(x)=>[x,...(x.children||[]).flatMap(walk)];
const makePackage=(id,type,name,limit,price)=>({id,type,name,duration:360,minGuests:200,...(price===undefined?{}:{price}),groups:[{id:"beer",name:"Beer",fixed:false,limit,choices:[{label:"A"},{label:"B"},{label:"C"}]}],included:[]});
test("Shared selector preserves per-meal saves, card changes, selection limits and hidden prices",()=>{
 const root=doc.createElement("div");
 const collect=renderPackagePicker(root,{sessions:["Lunch","Reception","Dinner"],packages:[makePackage("gold","alcohol","Gold",1),makePackage("diamond","alcohol","Diamond",2),makePackage("silver","soft","Silver",1)]},{alcohol:{packageId:"gold",selected:{beer:["A"]},tableWine:true},soft:[{session:"Lunch",packageId:"silver",selected:{beer:["B"]}},{session:"Reception",packageId:"silver",selected:{beer:["C"]}}]});
 const buttons=()=>walk(root).filter(x=>x.className==="dp-tier");
 assert.equal(buttons().find(b=>b.children[0].textContent==="Gold").attrs["aria-pressed"],"true");
 assert.equal(collect().alcohol.tableWine,true);assert.equal(collect("Lunch").alcohol,null);
 assert.deepEqual(collect("Lunch").soft,[{session:"Lunch",packageId:"silver",selected:{beer:["B"]},mixersRequired:false}]);
 assert.equal(collect().soft.find(x=>x.session==="Reception").selected.beer[0],"C");
 assert.ok(walk(root).some(x=>x.className==="dp-coverage"&&x.textContent.includes("Included in alcohol")));
 assert.ok(!walk(root).some(x=>String(x.textContent||"").includes("£")));
 const gold=buttons().find(b=>b.children[0].textContent==="Gold");
 const diamond=buttons().find(b=>b.children[0].textContent==="Diamond");
 diamond.onclick();assert.equal(collect().alcohol.packageId,"diamond");assert.deepEqual(collect().alcohol.selected.beer,[]);
 gold.onclick();assert.deepEqual(collect().alcohol.selected.beer,["A"]);assert.equal(collect().alcohol.tableWine,true);
 const slots=walk(root).filter(x=>x.tagName==="select"&&x.attrs["aria-label"]==="Beer choice 1");
 assert.ok(slots.length>=1);assert.ok(slots.some(x=>x.value==="A"));assert.ok(!walk(root).some(x=>x.className==="dp-choice-grid"));
 diamond.onclick();const diamondSlots=walk(root).filter(x=>x.tagName==="select"&&x.attrs["aria-label"]?.startsWith("Beer choice ")&&x.parentElement?.parentElement?.parentElement?.parentElement?.children?.[0]?.textContent==="Diamond · category selections");
 assert.equal(diamondSlots.length,2);diamondSlots[0].value="A";diamondSlots[0].onchange();assert.ok(diamondSlots[1].children.find(o=>o.value==="A").disabled);diamondSlots[1].value="B";diamondSlots[1].onchange();assert.deepEqual(collect().alcohol.selected.beer,["A","B"]);const removeB=diamondSlots[1].parentElement.children.find(x=>x.className==="dp-choice-remove");assert.equal(removeB.hidden,false);removeB.onclick();assert.equal(diamondSlots[1].value,"");assert.equal(removeB.hidden,true);assert.deepEqual(collect().alcohol.selected.beer,["A"]);assert.equal(diamondSlots[0].children.find(o=>o.value==="B").disabled,false);diamondSlots[1].value="C";diamondSlots[1].onchange();assert.deepEqual(collect().alcohol.selected.beer,["A","C"]);gold.onclick();
 const no=buttons().find(b=>b.children[0].textContent==="No alcohol package");no.onclick();assert.equal(collect().alcohol,null);assert.deepEqual(collect("Reception").soft[0].selected.beer,["C"]);
});
test("Unlimited package choices remove items, retain one empty slot, and preserve deletion across tier changes and reload",()=>{
 const root=doc.createElement("div"),model={sessions:["Dinner"],packages:[makePackage("gold","alcohol","Gold",null),makePackage("diamond","alcohol","Diamond",2)]};
 let collect=renderPackagePicker(root,model,{alcohol:{packageId:"gold",selected:{beer:["A","B"]},tableWine:true}});
 const slots=()=>walk(root).filter(x=>x.tagName==="select"&&x.attrs["aria-label"]?.startsWith("Beer choice "));
 const remove=value=>walk(root).find(x=>x.className==="dp-choice-remove"&&x.attrs["aria-label"]==="Remove "+value+" from Beer");
 const tier=name=>walk(root).find(x=>x.className==="dp-tier"&&x.children[0].textContent===name);
 assert.deepEqual(slots().map(x=>x.value),["A","B",""]);
 remove("B").onclick();assert.deepEqual(collect().alcohol.selected.beer,["A"]);assert.deepEqual(slots().map(x=>x.value),["A",""]);
 slots()[1].value="C";slots()[1].onchange();assert.deepEqual(slots().map(x=>x.value),["A","C",""]);
 slots()[2].value="B";slots()[2].onchange();assert.equal(slots().length,3);
 remove("A").onclick();assert.deepEqual(slots().map(x=>x.value),["C","B",""]);
 slots()[0].value="";slots()[0].onchange();assert.deepEqual(slots().map(x=>x.value),["B",""]);
 remove("B").onclick();assert.deepEqual(slots().map(x=>x.value),[""]);
 assert.deepEqual(collect().alcohol.selected.beer,[]);
 tier("Diamond").onclick();tier("Gold").onclick();assert.deepEqual(collect().alcohol.selected.beer,[]);
 const saved=collect();collect=renderPackagePicker(root,model,saved);assert.deepEqual(collect().alcohol.selected.beer,[]);assert.deepEqual(slots().map(x=>x.value),[""]);
 assert.equal(collect().alcohol.tableWine,true);
});
test("Alcohol includes regular mixers automatically; standalone soft package retains independent mixer control",()=>{
 const root=doc.createElement("div"),gold=makePackage("gold","alcohol","Gold",1),soft=makePackage("silver","soft","Silver",1);
 const group={id:"mixers",name:"Mixers",fixed:true,kind:"product",limit:null,choices:[{label:"Tonic"},{label:"Soda"}]};
 gold.groups.push(group);soft.groups.push(group);
 const model={sessions:["Lunch","Dinner"],packages:[gold,soft]};
 let collect=renderPackagePicker(root,model,{alcohol:{packageId:"gold",mixersRequired:false,selected:{beer:["A"],mixers:[]}},soft:[{session:"Lunch",packageId:"silver",selected:{beer:["B"]}}]});
 const switches=()=>walk(root).filter(x=>x.tagName==="select"&&x.parentElement?.textContent==="Mixers required ");
 assert.equal(switches().length,1,"Only ordinary soft package has a mixer toggle");
 assert.equal(switches()[0].value,"no");
 assert.equal(collect().alcohol.mixersRequired,true);
 assert.deepEqual(collect().alcohol.selected.mixers,["Tonic","Soda"]);
 assert.equal(collect("Lunch").soft[0].mixersRequired,false);
 assert.equal(Object.hasOwn(collect("Lunch").soft[0].selected,"mixers"),false);
 const alcoholMixer=walk(root).find(x=>x.className==="dp-group"&&x.children[0]?.children[0]?.textContent==="Mixers"&&walk(x).some(n=>n.textContent==="Regular · included"));
 assert.ok(alcoholMixer);
 assert.equal(walk(alcoholMixer).filter(x=>x.tagName==="select"||x.tagName==="input").length,0,"No editable regular mixer controls");
 switches()[0].value="yes";switches()[0].onchange();
 assert.equal(collect("Lunch").soft[0].mixersRequired,true);
 assert.deepEqual(collect("Lunch").soft[0].selected.mixers,["Tonic","Soda"]);
 collect=renderPackagePicker(root,model,collect());
 assert.equal(switches()[0].value,"yes");
 assert.deepEqual(collect("Lunch").soft[0].selected.mixers,["Tonic","Soda"]);
 switches()[0].value="no";switches()[0].onchange();
 assert.equal(collect("Lunch").soft[0].mixersRequired,false);
 assert.equal(Object.hasOwn(collect("Lunch").soft[0].selected,"mixers"),false);
 assert.equal(collect().alcohol.mixersRequired,true);
 assert.deepEqual(collect().alcohol.selected.mixers,["Tonic","Soda"]);
 assert.deepEqual(collect().alcohol.selected.beer,["A"]);
 assert.deepEqual(collect("Lunch").soft[0].selected.beer,["B"]);
});
test("Locked historical alcohol selection remains unchanged for display",()=>{
 const root=doc.createElement("div"),gold=makePackage("gold","alcohol","Gold",1);
 gold.groups.push({id:"mixers",name:"Mixers",fixed:true,kind:"product",limit:null,choices:[{label:"Tonic"},{label:"Soda"}]});
 const collect=renderPackagePicker(root,{sessions:["Dinner"],packages:[gold],readOnly:true},{alcohol:{packageId:"gold",mixersRequired:false,selected:{beer:["A"]}}});
 assert.equal(collect().alcohol.mixersRequired,false);
 assert.equal(Object.hasOwn(collect().alcohol.selected,"mixers"),false);
});
test("Client page includes the same picker and nonce-authorized stylesheet",async()=>{const html=await clientReviewPage(new Request("https://example.test/client-review")).text();assert.ok(html.includes(DRINKS_PICKER_CSS));assert.match(html,/dp-tier-grid/);assert.match(html,/function renderPackagePicker/);assert.doesNotThrow(()=>new Function(html.match(/<script nonce="[^"]+">([\s\S]*?)<\/script>/)[1]));});
test("Embedded client picker executes its actual script helpers and applies session defaults",async()=>{
 const html=await clientReviewPage(new Request("https://example.test/client-review")).text();
 const script=html.match(/<script nonce="[^"]+">([\s\S]*?)<\/script>/)[1];
 const start=script.indexOf("const isTableJuiceGroup="),end=script.indexOf("const add=(parent,tag,value,cls)=>",start);
 assert.ok(start>=0&&end>start);
 const portalPicker=new Function(script.slice(start,end)+";return renderPackagePicker;")();
 const root=doc.createElement("div"),soft=makePackage("silver","soft","Silver",1);
 soft.format="Canned";
 soft.groups=[{id:"juice",name:"Fruit juices",kind:"product",fixed:false,limit:null,choices:[{label:"Orange",defaultSessions:["Breakfast"]},{label:"Apple",defaultSessions:["Lunch"]},{label:"Mango"}]}];
 const collect=portalPicker(root,{sessions:["Breakfast"],packages:[soft]},{});
 const selector=walk(root).find(x=>x.tagName==="select"&&x.parentElement?.textContent==="Breakfast soft package ");
 assert.ok(selector.children.some(o=>o.textContent==="Silver · Canned"));
 selector.value="silver";selector.onchange();
 assert.deepEqual(collect("Breakfast").soft[0].selected.juice,["Orange"]);
});

test("Planner category navigation filters checklist choices, preserves selection and enforces limits",()=>{
 const root=doc.createElement("div"),gold=makePackage("gold","alcohol","Gold",1);
 gold.groups.push({id:"wine",name:"Wine",fixed:false,limit:1,choices:[{label:"Red"},{label:"White"}]});
 const collect=renderPackagePicker(root,{sessions:["Dinner"],packages:[gold],categoryNavigation:true},{alcohol:{packageId:"gold",selected:{beer:["A"],wine:[]}}});
 const nav=walk(root).find(x=>x.className==="dp-category-nav");assert.ok(nav);
 const beer=nav.children.find(x=>x.textContent.startsWith("Beer")),wine=nav.children.find(x=>x.textContent.startsWith("Wine"));assert.equal(wine.attrs["aria-pressed"],"true");beer.onclick();assert.equal(beer.attrs["aria-pressed"],"true");
 const beerPanel=walk(root).find(x=>x.className==="dp-group"&&x.children[0].children[0].textContent==="Beer");
 const checks=walk(beerPanel).filter(x=>x.type==="checkbox");assert.equal(checks[0].checked,true);assert.equal(checks[1].disabled,true);
 checks[0].checked=false;checks[0].onchange();checks[1].checked=true;checks[1].onchange();assert.deepEqual(collect().alcohol.selected.beer,["B"]);wine.onclick();assert.equal(beerPanel.hidden,true);assert.deepEqual(collect().alcohol.selected.beer,["B"]);
});

import {normalizePackageRequest} from "../public/drinks-package-master.mjs";
test("Category requests stay with the right session and group through a full draft round trip",()=>{
 const soft=makePackage("silver","soft","Silver",1);
 soft.groups.push({id:"water",kind:"product",name:"Water",fixed:true,choices:[{label:"Still"}]});
 const model={sessions:["Lunch","Dinner"],packages:[soft]};
 const root=doc.createElement("div");
 const pick=renderPackagePicker(root,model,{soft:model.sessions.map(session=>({session,packageId:"silver",selected:{beer:["A"]}}))});
 const water=walk(root).filter(e=>e.attrs?.["aria-label"]==="Non Menu Item Request · Water");
 assert.equal(water.length,2);
 water[1].onclick();
 assert.throws(()=>pick(),/Complete or remove/);
 doc.activeElement.value="Sparkling mineral water";
 const draft=normalizePackageRequest(pick(),model.packages,model.sessions);
 assert.equal(draft.soft.length,2);
 assert.equal(draft.special.length,1);
 assert.deepEqual(draft.special[0],{groupId:"water",category:"Water",session:"Dinner",meal:"Dinner",packageId:"silver",kind:"custom",label:"Sparkling mineral water",note:""});
 const again=renderPackagePicker(root,model,draft);
 assert.deepEqual(again().special,draft.special);
 const request=walk(root).find(e=>e.className==="drinks-package-request");
 assert.equal(request.parentElement.parentElement.children[0].children[0].textContent,"Water");
 walk(request).find(e=>e.textContent==="Remove").onclick();assert.equal(again().special.length,0);
 draft.special[0].groupId="other";
 assert.throws(()=>normalizePackageRequest(draft,model.packages,model.sessions),/INVALID_REQUEST_CATEGORY/);
});
for(const categoryNavigation of [true,false])test("Sprite releases the Lemonade choice in "+(categoryNavigation?"checklist":"dropdown"),()=>{
 const root=doc.createElement("div");
 const pkg=makePackage("silver-soft","soft","Silver",2);
 pkg.groups=[{id:"fizzy",kind:"product",name:"Fizzy",limit:2,fixed:false,choices:["Lemonade","Sprite","Fanta"].map(label=>({label}))}];
 const collect=renderPackagePicker(root,{sessions:["Lunch"],packages:[pkg],categoryNavigation},{soft:[{session:"Lunch",packageId:pkg.id,selected:{fizzy:["Lemonade"]}}]});
 if(categoryNavigation){
  const sprite=walk(root).find(x=>x.tagName==="label"&&x.children.some(c=>c.textContent==="Sprite")).children[0];
  sprite.checked=true;sprite.onchange();
 }else{
  const sprite=walk(root).find(x=>x.attrs?.["aria-label"]==="Fizzy choice 2");
  sprite.value="Sprite";sprite.onchange();
 }
 assert.deepEqual(collect("Lunch").soft[0].selected.fizzy,["Sprite"]);
});


test("Guest preview follows package choices and excludes supply lists and prices",async()=>{
 const source=await clientReviewPage(new Request("https://example.test/client-review")).text();
 const script=source.match(/<script nonce="[^"]+">([\s\S]*?)<\/script>/)[1];
 const render=new Function(script.slice(script.indexOf("const isTableJuiceGroup="),script.indexOf("const add=(parent,tag,value,cls)=>"))+";return renderPackagePicker;")();
 const root=doc.createElement("div"),pkg=makePackage("diamond","alcohol","Diamond",2,99);
 pkg.included=["Bottle openers"];pkg.groups[0].servicePeriod="day";pkg.groups[0].choices[0].servicePeriod="reception";
 const collect=render(root,{packages:[pkg],sessions:["Dinner"],categoryNavigation:true},{alcohol:{packageId:"diamond",selected:{beer:["A"]}}});
 const text=()=>walk(walk(root).find(e=>e.className==="raga-guest-card")).map(n=>n.textContent).join(" ");
 assert.match(text(),/Whole day/);assert.match(text(),/A \(Reception only\)/);assert.doesNotMatch(text(),/Bottle openers|99|£/);
 const choice=walk(root).find(n=>n.className==="dp-choice-grid").children[1].children[0];
 choice.checked=true;choice.onchange();assert.deepEqual(collect().alcohol.selected.beer,["A","B"]);assert.match(text(),/ · B/);
});
