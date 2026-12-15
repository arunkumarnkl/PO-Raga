import test from "node:test";
import assert from "node:assert/strict";
import {mountAlcoholServiceEditor} from "../public/event-beverages.mjs";
import {resolveDraftAlcoholService,validateAlcoholServicePackage} from "../drinks-alcohol-service-policy.mjs";

class Element{
 constructor(tag,doc){this.tagName=tag;this.ownerDocument=doc;this.children=[];this.attrs={};this.dataset={};this.style={};this.value="";this.checked=false;this.hidden=false;this.disabled=false;}
 append(...nodes){for(const n of nodes){if(n.parentElement)n.remove();n.parentElement=this;this.children.push(n);}}
 replaceChildren(...nodes){for(const n of this.children)n.parentElement=null;this.children=[];this.append(...nodes);}
 remove(){if(this.parentElement){this.parentElement.children=this.parentElement.children.filter(x=>x!==this);this.parentElement=null;}}
 setAttribute(k,v){this.attrs[k]=v;}
 getAttribute(k){return this.attrs[k];}
 querySelectorAll(q){const tags=q.split(",");return walk(this).slice(1).filter(x=>tags.includes(x.tagName));}
 child(tag){const n=this.ownerDocument.createElement(tag);this.append(n);return n;}
 createTHead(){return this.child("thead");}
 createTBody(){return this.child("tbody");}
 insertRow(){return this.child("tr");}
 insertCell(){return this.child("td");}
}
const walk=x=>[x,...x.children.flatMap(walk)];
const doc={createElement:tag=>new Element(tag,doc)};
const context={sessions:["Breakfast","Reception","Dinner"],products:[{id:"gin",label:"Gin",alcoholic:true},{id:"juice",label:"Juice",alcoholic:false}],recipes:[{id:"recipe:gin",label:"Gin cocktail",category:"Gin"},{id:"recipe:mock",label:"Mocktail",category:"Mocktails"}]};
test("Planner editor persists event-wide source, allowed meal exceptions and product override without including non-alcoholic products",()=>{
 const host=doc.createElement("div");
 let changed=0;const editor=mountAlcoholServiceEditor({host,...context,onChange:()=>changed++});
 const find=label=>walk(host).find(x=>x.attrs["aria-label"]===label);
 const toggle=walk(host).find(x=>x.tagName==="input"&&x.parentElement?.textContent==="Configure event-wide service ");
 assert.equal(editor.collect(),undefined);toggle.checked=true;toggle.onchange();
 find("Cocktail maximum choices").value="1";find("Cocktail maximum choices").oninput();
 const chosen=walk(host).find(x=>x.tagName==="input"&&x.parentElement?.textContent==="Gin cocktail ");
 chosen.checked=true;chosen.onchange();
 const add=walk(host).find(x=>x.tagName==="button"&&x.textContent==="+ Product override");add.onclick();
 const product=find("Override alcohol product");assert.deepEqual(product.children.map(x=>x.value),["","gin"]);product.value="gin";product.onchange();
 const early=walk(host).find(x=>x.tagName==="input"&&x.parentElement?.textContent==="Breakfast ");early.checked=true;early.onchange();
 const raw=editor.collect();assert.deepEqual(raw,{source:"client",earlyExceptions:["Breakfast"],overrides:[{productId:"gin",source:"ragasaan"}],cocktailMax:1,cocktails:["recipe:gin"],mocktailMax:0,mocktails:[]});
 const policy=resolveDraftAlcoholService({input:raw,context,planner:true});
 const row=session=>({session,packageId:"soft-drinks-mixers",mixersRequired:true});
 assert.doesNotThrow(()=>validateAlcoholServicePackage({alcohol:null,soft:context.sessions.map(row)},policy,context.sessions));
 assert.throws(()=>resolveDraftAlcoholService({input:raw,context,planner:false}),/PLANNER_ALCOHOL_SERVICE_REQUIRED/);
 assert.ok(changed>0);editor.lockEnabled();assert.equal(toggle.disabled,true);
 const reopened=mountAlcoholServiceEditor({host:doc.createElement("div"),...context,initial:policy,editable:false});
 assert.deepEqual(reopened.collect(),raw);
});
