import test from "node:test";import assert from "node:assert/strict";
import {renderPackagePicker,DRINKS_PICKER_CSS} from "../public/drinks-package-ui.mjs";
import {clientReviewPage} from "../menu-client-review.mjs";
class Element{
 constructor(tag,doc){this.tagName=tag;this.ownerDocument=doc;this.children=[];this.dataset={};this.attrs={};this.value="";this.checked=false;this.hidden=false;this.className="";this.classList={add:x=>{this.className+=" "+x;}};}
 append(...nodes){for(const n of nodes){if(typeof n==="object")n.parentElement=this;this.children.push(n);}}
 replaceChildren(...nodes){this.children=[];this.append(...nodes);}
 setAttribute(k,v){this.attrs[k]=v;}
 remove(){this.parentElement.children=this.parentElement.children.filter(x=>x!==this);}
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
 assert.deepEqual(collect("Lunch").soft,[{session:"Lunch",packageId:"silver",selected:{beer:["B"]}}]);
 assert.equal(collect().soft.find(x=>x.session==="Reception").selected.beer[0],"C");
 assert.ok(walk(root).some(x=>x.className==="dp-coverage"&&x.textContent.includes("Included in alcohol")));
 assert.ok(!walk(root).some(x=>String(x.textContent||"").includes("£")));
 const gold=buttons().find(b=>b.children[0].textContent==="Gold");
 const diamond=buttons().find(b=>b.children[0].textContent==="Diamond");
 diamond.onclick();assert.equal(collect().alcohol.packageId,"diamond");assert.deepEqual(collect().alcohol.selected.beer,[]);
 gold.onclick();assert.deepEqual(collect().alcohol.selected.beer,["A"]);assert.equal(collect().alcohol.tableWine,true);
 const slots=walk(root).filter(x=>x.tagName==="select"&&x.attrs["aria-label"]==="Beer choice 1");
 assert.ok(slots.length>=1);assert.ok(slots.some(x=>x.value==="A"));assert.ok(!walk(root).some(x=>x.className==="dp-choice-grid"));
 diamond.onclick();const diamondSlots=walk(root).filter(x=>x.tagName==="select"&&x.attrs["aria-label"]?.startsWith("Beer choice ")&&x.parentElement?.parentElement?.parentElement?.children?.[0]?.textContent==="Diamond · category selections");
 assert.equal(diamondSlots.length,2);diamondSlots[0].value="A";diamondSlots[0].onchange();assert.ok(diamondSlots[1].children.find(o=>o.value==="A").disabled);diamondSlots[1].value="B";diamondSlots[1].onchange();assert.deepEqual(collect().alcohol.selected.beer,["A","B"]);gold.onclick();
 const no=buttons().find(b=>b.children[0].textContent==="No alcohol package");no.onclick();assert.equal(collect().alcohol,null);assert.deepEqual(collect("Reception").soft[0].selected.beer,["C"]);
});
test("Client page includes the same picker and nonce-authorized stylesheet",async()=>{const html=await clientReviewPage(new Request("https://example.test/client-review")).text();assert.ok(html.includes(DRINKS_PICKER_CSS));assert.match(html,/dp-tier-grid/);assert.match(html,/function renderPackagePicker/);assert.doesNotThrow(()=>new Function(html.match(/<script nonce="[^"]+">([\s\S]*?)<\/script>/)[1]));});
