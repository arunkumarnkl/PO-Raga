import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {mountPlannerPackagePrices} from "../public/drinks-package-ui.mjs";
import {correctionError,focusCorrectionField} from "../public/save-notice.mjs";
class Element{
 constructor(tag,doc){this.tagName=tag.toUpperCase();this.ownerDocument=doc;this.children=[];this.attrs={};this.value="";this.isConnected=true;this.listeners={};this.classList={add:k=>{this.highlight=k;},remove:()=>{this.highlight=null;}};}
 append(...nodes){for(const node of nodes){node.parentElement=this;this.children.push(node);}}
 remove(){if(this.parentElement)this.parentElement.children=this.parentElement.children.filter(n=>n!==this);}
 setAttribute(k,v){this.attrs[k]=v;}
 removeAttribute(k){delete this.attrs[k];}
 getClientRects(){return [1];}
 closest(){return null;}
 matches(q){return /INPUT|SELECT|TEXTAREA/.test(this.tagName)&&q==="input,select,textarea";}
 focus(){this.ownerDocument.activeElement=this;}
 scrollIntoView(){this.scrolled=true;}
 addEventListener(k,fn){this.listeners[k]=fn;}
 removeEventListener(k){delete this.listeners[k];}
 dispatchEvent(e){this.lastEvent=e.type;this.listeners[e.type]?.(e);}
}
const doc={createElement:tag=>new Element(tag,doc)},walk=x=>[x,...x.children.flatMap(walk)];
const selection={alcohol:null,soft:[{packageId:"silver"}]};
test("optional overrides keep the master price unless explicitly added and validated",()=>{
 const root=doc.createElement("div"),collect=mountPlannerPackagePrices({host:root,packages:[{id:"silver",name:"Silver Soft",price:5}],initial:[]});
 assert.deepEqual(collect(selection),[]);
 const add=walk(root).find(n=>n.textContent==="+ Add agreed price override");
 add.onclick();
 const row=walk(root).find(n=>n.className?.includes("dp-price-override-row")),fields=walk(row);
 const select=fields.find(n=>n.tagName==="SELECT"),price=fields.find(n=>n.tagName==="INPUT"&&n.type==="number"),reason=fields.find(n=>n.tagName==="INPUT"&&n!==price);
 assert.throws(()=>collect(selection),e=>e.correctionField===select);
 select.value="silver";
 assert.throws(()=>collect(selection),e=>e.correctionField===price);
 price.value="4.5";assert.throws(()=>collect(selection),e=>e.correctionField===reason);
 reason.value="Agreed event rate";assert.deepEqual(collect(selection),[{packageId:"silver",price:4.5,reason:"Agreed event rate"}]);
 assert.equal(root.children[0].lastEvent,"change");
 fields.find(n=>n.textContent==="Remove override").onclick();
 assert.deepEqual(collect(selection),[]);
});
test("a price override for a package not selected cannot be silently saved",()=>{
 const root=doc.createElement("div"),collect=mountPlannerPackagePrices({host:root,packages:[{id:"gold",name:"Gold",price:15}],initial:[{packageId:"gold",price:12,reason:"Agreed"}]});
 assert.throws(()=>collect(selection),e=>e.correctionField.tagName==="SELECT");
});
test("correction field reveals its own disclosure, focuses and clears highlight on edit",()=>{
 const root=doc.createElement("details"),field=doc.createElement("input"),note=doc.createElement("p");root.append(field);
 const old=globalThis.document;globalThis.document=doc;
 try{
  assert.equal(focusCorrectionField(correctionError("Enter valid price",field).correctionField,"Enter valid price",note),true);
  assert.equal(root.open,true);assert.equal(doc.activeElement,field);assert.equal(field.scrolled,true);
  assert.equal(field.attrs["aria-invalid"],"true");assert.equal(note.textContent,"Enter valid price");
  field.dispatchEvent({type:"input"});assert.equal(field.highlight,null);assert.equal(field.attrs["aria-invalid"],undefined);
  field.disabled=true;assert.equal(focusCorrectionField(field,"Update",note),false);
 }finally{if(old===undefined)delete globalThis.document;else globalThis.document=old;}
});
const src=p=>readFileSync(new URL(p,import.meta.url),"utf8");
test("commercial workflow distinguishes a private draft, quote, sharing and acceptance",()=>{
 const ui=src("../public/drinks-package-ui.mjs"),css=src("../public/operations-theme.css");
 for(const marker of ["Commercial classification & quotation","Client sharing","Client acceptance & Co-Ordinator approval","Optional agreed price overrides","Contract · included","New add-on · charged","Complimentary · no charge","Save private selection","Save quote & sync Finance"])assert.ok(ui.includes(marker),marker);
 assert.match(ui,/action:"save-selection-draft"[^\n]*shareWithClient:false,showPrices:false/);
 assert.match(ui,/if\(!x.classification.value\)throw correctionError/);
 assert.match(ui,/if\(x.wine&&!x.wine.value\)throw correctionError/);
 assert.match(css,/\.dp-price-overrides \.dp-price-override-row :is\(input,select\)\{display:block!important/);
 assert.match(ui,/if\(!evidence.value.trim\(\)\)\{focusCorrectionField/);
});
test("known Event Sheet errors and validation warnings route only through existing tabs and fields",()=>{
 const ops=src("../public/operations-workspaces.mjs"),session=src("../public/session-service.mjs");
 assert.match(ops,/OPERATIONAL_TIMINGS_REQUIRED\/,"itinerary"/);
 assert.match(ops,/MEAL_SERVICE_REQUIRED\/,"details"/);
 assert.match(ops,/nav.click\(\);if\(state.eventSectionView!==tab\)return false/);
 assert.match(ops,/if\(!routeEventCorrection\(e\)\)errorPopup/);
 assert.match(ops,/field:start[\s\S]*?field:end[\s\S]*?fieldGuide\(warning,form\)\.update\(issues\)/);
 assert.match(session,/issues\.push\(\{message,field\}\)[\s\S]*?fieldGuide\(target,form\)\.update\(editable\?issues:\[\]\)/);
});
