import test from "node:test";
import assert from "node:assert/strict";
import {hasSessionDemand,usesTableJuice,packageDrinkSessions,groupServiceDrinks} from "../public/po-service-view.mjs";

const sessions=[{name:"Reception",pax:150},{name:"Dinner",pax:150}];
const soft=(session)=>({type:"soft",packageId:"event-custom-soft",sessions:[session]});
const recipe=(session)=>({kind:"recipe",packageId:"event-custom-soft",productName:"Nimbu Pani",sessions:[session]});
const event=(scopes,items,s=sessions)=>({sessions:s,approvedDrinksPackages:{scopes,items}});

test("approved Dinner-only soft mocktail uses Dinner servings, not Reception",()=>{
 const active=packageDrinkSessions(event([soft("Dinner")],[recipe("Dinner")]));
 assert.deepEqual(active,["Dinner"]);
 assert.equal(groupServiceDrinks([{name:"Nimbu Pani",servings:150,session:"Dinner"}],active).get("Nimbu Pani").Dinner,150);
 assert.equal(groupServiceDrinks([{name:"Nimbu Pani",servings:150,session:"Dinner"}],active).get("Nimbu Pani").Reception,0);
});
test("approved soft recipe at Reception stays at Reception; separate evening soft scopes retain both",()=>{
 assert.deepEqual(packageDrinkSessions(event([soft("Reception")],[recipe("Reception")])),["Reception"]);
 assert.deepEqual(packageDrinkSessions(event([soft("Reception"),soft("Dinner")],[recipe("Reception"),recipe("Dinner")])),["Reception","Dinner"]);
});
test("ordinary non-recipe soft and legacy unscheduled drink entry retain their behaviour",()=>{
 assert.equal(packageDrinkSessions(event([soft("Dinner")],[])),null);
 assert.equal(packageDrinkSessions(null,null),null);
});
test("mixed alcohol and early recipe sessions remain explicit",()=>{
 const lunch={name:"Lunch",pax:150};
 assert.deepEqual(packageDrinkSessions(event([soft("Lunch"),{type:"alcohol",packageId:"gold",sessions:["Reception","Dinner"]}],[recipe("Lunch")],[lunch,...sessions])),["Lunch","Reception","Dinner"]);
});
test("standalone soft Dinner recipe also has an explicit Dinner field",()=>{
 const standalone={sessions,selection:{alcohol:null,soft:[{session:"Dinner",packageId:"gold-soft",selected:{mocktails:["Nimbu Pani"]}}]}};
 assert.deepEqual(packageDrinkSessions(null,standalone),["Dinner"]);
 standalone.selection.soft[0].selected.mocktails=[];
 assert.equal(packageDrinkSessions(null,standalone),null);
});

test("approved Dinner-only custom alcohol recipes expose Dinner servings even in a shared hall",()=>{
 const alcohol={type:"alcohol",packageId:"event-custom-alcohol",sessions:["Dinner"]};
 const item={kind:"recipe",packageId:alcohol.packageId,productName:"Gin & Tonic",sessions:["Dinner"]};
 const active=packageDrinkSessions(event([alcohol],[item],[{name:"Dinner",pax:100}]));
 assert.deepEqual(active,["Dinner"]);
 assert.equal(groupServiceDrinks([{name:item.productName,servings:25}],active).get(item.productName).Dinner,25);
 assert.equal(groupServiceDrinks([{name:item.productName,servings:25}],active).get(item.productName).Reception,0);
 assert.equal(packageDrinkSessions(event([alcohol],[])),null);
 const both={...alcohol,sessions:["Reception","Dinner"]};
 assert.deepEqual(packageDrinkSessions(event([both],[{...item,sessions:both.sessions}])),["Reception","Dinner"]);
});

test("Dinner recipes with explicit zero Reception demand do not create a Reception column",()=>{
 const row={sessionQuantities:{Reception:0,Dinner:1.67},components:{RecDrinks:1.67}};
 assert.equal(hasSessionDemand(row,"Reception"),false);
 assert.equal(hasSessionDemand(row,"Dinner"),true);
 assert.equal(hasSessionDemand({components:row.components},"Reception"),true);
 assert.equal(hasSessionDemand({sessionQuantities:{Reception:0.2}},"Reception"),true);
});
test("named Dinner packages only ask for table juice if selected",()=>{
 const plan={scopes:[{type:"alcohol",packageId:"custom",sessions:["Dinner"]}],items:[]};
 assert.equal(usesTableJuice(plan,"Dinner"),false);
 assert.equal(usesTableJuice(plan,"Lunch"),true);
 plan.items.push({kind:"product",groupId:"table-juice",sessions:["Dinner"]});
 assert.equal(usesTableJuice(plan,"Dinner"),true);
 assert.equal(usesTableJuice(null,"Dinner"),true);
 assert.equal(usesTableJuice({scopes:[{packageId:"standard-soft",sessions:["Dinner"]}]},"Dinner"),true);
});
