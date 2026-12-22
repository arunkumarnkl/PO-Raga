import test from "node:test";
import assert from "node:assert/strict";
import {createEventAlcoholOffer} from "../event-custom-alcohol.mjs";
import {createEventSoftOffer} from "../event-custom-soft.mjs";
const recipeChoices=Array.from({length:160},(_,i)=>({label:"Recipe "+i,ref:"recipe:Recipe "+i}));
const recipes=recipeChoices.map(c=>({id:c.ref,label:c.label}));
const group={id:"mocktails",name:"Mocktails",kind:"recipe",fixed:false,limit:1,choices:recipeChoices,formula:{method:"existing-po",servingsPerGuest:null}};
const mixer={id:"mixers",name:"Mixers",kind:"product",fixed:true,limit:1,choices:[{label:"Tonic",ref:"product:1"}],formula:{method:"existing-po",servingsPerGuest:null}};
const spirit={...mixer,id:"spirits",name:"Spirits",choices:[{label:"Gin",ref:"product:2"}]};
const options={recipes,products:[{id:"product:1",label:"Tonic"},{id:"product:2",label:"Gin"}],recipeProducts:[{id:"1",alcoholic:false},{id:"2",alcoholic:true}]};
const groups=[{id:"mocktails",limit:2,labels:recipeChoices.map(c=>c.label)}];
const common={eventId:"qa",options};
const terms={duration:360,minGuests:0,mealAddOn:0,tableWineAddOn:0,included:[],notes:""};
test("private recipe pools retain more than 150 choices with a separate selection count",()=>{
 const alcohol=createEventAlcoholOffer({...common,id:"event-alcohol-00000000-0000-4000-8000-000000000000",packages:[{...terms,id:"gold",name:"Gold",type:"alcohol",enabled:true,groups:[group,mixer,spirit]}],input:{basis:"gold",name:"QA alcohol",cost:1,price:2,groups:[...groups,{id:"mixers",limit:1,labels:["Tonic"]},{id:"spirits",limit:1,labels:["Gin"]}]}});
 assert.equal(alcohol.definition.groups[0].limit,2);assert.equal(alcohol.definition.groups[0].choices.length,160);
 const soft=createEventSoftOffer({...common,id:"event-soft-00000000-0000-4000-8000-000000000000",packages:[{...terms,id:"soft",name:"Soft",type:"soft",enabled:true,groups:[group]}],input:{basis:"soft",name:"QA soft",cost:1,price:2,groups}});
 assert.equal(soft.definition.groups[0].limit,2);assert.equal(soft.definition.groups[0].choices.length,160);
});
