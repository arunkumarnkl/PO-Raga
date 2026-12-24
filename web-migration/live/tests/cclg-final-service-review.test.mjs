import test from "node:test";
import assert from "node:assert/strict";
import {assertFinalCCLGServiceChoices,cleanOrder} from "../public/cclg-engine.mjs";

const sessions=[{name:"Hi Tea"},{name:"Dinner"}];
const no={coffee:false,dessert:false,lassi:false};
const complete=()=>cleanOrder({finalised:true,sessions:{
 "Hi Tea":{style:"Buffet",choiceReview:{...no}},
 Dinner:{style:"Buffet",choiceReview:{...no,thali:false}}
}});
const legacy=()=>cleanOrder({finalised:true,sessions:{
 "Hi Tea":{style:"Buffet"},Dinner:{style:"Buffet"}
}});

test("a new final CCLG order needs explicit choices for every session",()=>{
 const order=legacy();
 assert.throws(()=>assertFinalCCLGServiceChoices(order,null,sessions),/Hi Tea/);
 assert.throws(()=>assertFinalCCLGServiceChoices(complete(),null,[...sessions,{name:"Lunch"}]),/Lunch/);
 assert.doesNotThrow(()=>assertFinalCCLGServiceChoices(complete(),null,sessions));
});
test("drafts can be saved while choices remain open",()=>{
 const draft=cleanOrder({sessions:{"Hi Tea":{style:"Buffet"}}});
 assert.doesNotThrow(()=>assertFinalCCLGServiceChoices(draft,null,[sessions[0]]));
});
test("unchanged historical final orders remain readable and saveable",()=>{
 const old=legacy();
 assert.doesNotThrow(()=>assertFinalCCLGServiceChoices(old,old,sessions,sessions));
});
test("amendments and added sessions require fresh complete reviews",()=>{
 const old=legacy(),changed=structuredClone(old);
 changed.sessions["Hi Tea"].tables=5;
 assert.throws(()=>assertFinalCCLGServiceChoices(changed,old,sessions,sessions),/Hi Tea/);
 assert.throws(()=>assertFinalCCLGServiceChoices(old,old,[...sessions,{name:"Lunch"}],sessions),/Hi Tea/);
});
test("positive quantities are required for selected bowl items",()=>{
 const order={finalised:true,sessions:{Dinner:{style:"Bowl food",choiceReview:{
  ...no,white:true,colour:false,bowlFork:false},white:0}}};
 assert.throws(()=>assertFinalCCLGServiceChoices(order,null,[sessions[1]]),/Dinner/);
 order.sessions.Dinner.white=12;
 assert.doesNotThrow(()=>assertFinalCCLGServiceChoices(order,null,[sessions[1]]));
});
test("unknown or absent session entries cannot be finalised",()=>{
 const order=complete();
 assert.throws(()=>assertFinalCCLGServiceChoices(order,null,[]),/every meal session/);
 assert.throws(()=>assertFinalCCLGServiceChoices(order,null,[sessions[0]]),/current event/);
});
