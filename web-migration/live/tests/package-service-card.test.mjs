import test from "node:test";
import assert from "node:assert/strict";
import {DEFAULT_PACKAGES,normalizePackageMaster,packageProjection,serviceLabel} from "../public/drinks-package-master.mjs";
import {setCardNote} from "../public/food-recipe-ui.mjs";
test("Alcohol card service overrides survive storage and public projection",()=>{
 const p=structuredClone(DEFAULT_PACKAGES.find(x=>x.id==="diamond"));
 const cocktails=p.groups.find(x=>x.id==="cocktails"),mocktails=p.groups.find(x=>x.id==="mocktails");
 cocktails.serviceMinutes=90;cocktails.servicePeriod="reception";
 mocktails.serviceMinutes=180;mocktails.servicePeriod="day";
 const group=p.groups.find(g=>g.choices.length);
 group.servicePeriod="day";group.choices[0].servicePeriod="reception";
 const [card]=packageProjection(normalizePackageMaster(JSON.parse(JSON.stringify([p]))));
 const label=id=>serviceLabel(card.groups.find(g=>g.id===id));
 assert.equal(label("cocktails"),"Reception only · 1h 30 min");
 assert.equal(label("mocktails"),"Whole day · 3h");
 assert.equal(label(group.id),"Whole day");
 assert.equal(serviceLabel(card.groups.find(g=>g.id===group.id).choices[0]),"Reception only");
 assert.equal(card.price,undefined);
 for(const v of [-1,0,0.1,1441]){cocktails.serviceMinutes=v;assert.throws(()=>normalizePackageMaster([p]),/INVALID_SERVICE_DURATION/);}
 cocktails.serviceMinutes=90;group.choices[0].servicePeriod="unknown";
 assert.throws(()=>normalizePackageMaster([p]),/INVALID_SERVICE_PERIOD/);
});
test("Allergens retain readable labels when colours differ and when refreshed",()=>{
 const parts=[],note={ownerDocument:{createElement:()=>({style:{}})},replaceChildren(){parts.length=0},append(x){parts.push(x)}};
 setCardNote(note,"Milk · MC: Nuts");
 assert.equal(parts.map(x=>x.textContent).join("")," · Milk · MC: Nuts");
 assert.notEqual(parts[0].style.color,parts[1].style.color);
 setCardNote(note,"Egg");assert.equal(parts.length,1);
});
