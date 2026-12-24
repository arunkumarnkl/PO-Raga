// One-off offers are server-created, revisioned with the event package request,
// and never inserted into the shared package master or standalone PO picker.
import {normalizePackageMaster,normalizePackageRequest} from "./public/drinks-package-master.mjs";
const tiers=new Set(["gold","diamond","platinum"]);
const idPattern=/^event-alcohol-[a-f0-9-]{36}$/;
const norm=s=>String(s||"").trim().toLowerCase();
export function eventAlcoholDefinition(saved,eventId){
 if(saved===undefined||saved===null)return null;
 if(saved.eventId!==eventId||!idPattern.test(saved.definition?.id)||saved.definition.type!=="alcohol"||saved.definition.enabled!==true)throw Error("INVALID_EVENT_CUSTOM_ALCOHOL");
 return normalizePackageMaster([saved.definition])[0];
}
export function eventScopedPackages(packages,saved,eventId){
 const custom=eventAlcoholDefinition(saved,eventId);
 if(!custom)return packages;
 if(packages.some(p=>p.id===custom.id))throw Error("INVALID_EVENT_CUSTOM_ALCOHOL");
 return [...packages,custom];
}
export function createEventAlcoholOffer({eventId,input,packages,options,previous,id=previous?.definition?.id??"event-alcohol-"+crypto.randomUUID()}){
 if(!idPattern.test(id)||!input||!tiers.has(input.basis)||!Array.isArray(input.groups)||!input.groups.length||input.groups.length>40)throw Error("INVALID_EVENT_CUSTOM_ALCOHOL");
 const basis=packages.find(p=>p.id===input.basis&&p.type==="alcohol"&&p.enabled!==false);
 if(!basis)throw Error("INVALID_EVENT_CUSTOM_ALCOHOL_BASIS");
 const amount=v=>typeof v==="number"&&Number.isFinite(v)&&v>=0&&v<=10000&&Math.abs(v*100-Math.round(v*100))<0.00001;
 if(!amount(input.price)||!amount(input.cost))throw Error("CUSTOM_ALCOHOL_PRICE_AND_COST_REQUIRED");
 const name=String(input.name||"").trim();
 if(!name||name.length>65||/[\x00-\x1f]/.test(name)||packages.some(p=>norm(p.name)===norm(name)))throw Error("INVALID_CUSTOM_ALCOHOL_NAME");
 if(new Set(input.groups.map(x=>x?.id)).size!==input.groups.length)throw Error("DUPLICATE_CUSTOM_ALCOHOL_GROUP");
 const groups=[];
 for(const config of input.groups){
  const source=basis.groups.find(g=>g.id===config?.id);
  if(!source||!Array.isArray(config.labels)||config.labels.length>(source.kind==="recipe"?1000:150)||new Set(config.labels).size!==config.labels.length||!Number.isSafeInteger(config.limit)||config.limit<1||config.limit>100||config.limit>config.labels.length)throw Error("INVALID_CUSTOM_ALCOHOL_CHOICES");
  const mixer=source.mixerGroup??source.id==="mixers";
  if(mixer&&config.limit!==config.labels.length)throw Error("CUSTOM_ALCOHOL_MIXERS_MUST_BE_INCLUDED");
  const pool=source.kind==="recipe"?options.recipes:options.products;
  const choices=config.labels.map(label=>{
   const c=source.choices.find(x=>x.label===label);
   if(!c)throw Error("INVALID_CUSTOM_ALCOHOL_CHOICE");
   // The same exact, unique mapping rule used in normal approved packages.
   const matches=c.ref?pool.filter(p=>p.id===c.ref):pool.filter(p=>norm(p.label)===norm(c.label));
   if(matches.length!==1)throw Error("CUSTOM_ALCOHOL_CHOICE_MAPPING_REQUIRED: "+label);
   return {label:c.label,ref:matches[0].id};
  });
  if(new Set(choices.map(c=>c.ref)).size!==choices.length)throw Error("DUPLICATE_CUSTOM_ALCOHOL_PRODUCT");
  groups.push({...source,choices,limit:config.limit,fixed:mixer||source.kind==="product"&&config.limit===choices.length,optional:config.optional===true&&!mixer&&(source.kind==="recipe"||config.limit!==choices.length),unrestricted:false});
 }
 const mixerGroup=groups.find(g=>(g.mixerGroup??g.id==="mixers")&&g.kind==="product");
 if(!mixerGroup)throw Error("CUSTOM_ALCOHOL_MIXERS_REQUIRED");
 const alcoholIds=new Set((options.recipeProducts||[]).filter(p=>p.alcoholic).map(p=>"product:"+p.id));
 if(!groups.some(g=>g.kind==="product"&&g.choices.some(c=>alcoholIds.has(c.ref))))throw Error("CUSTOM_ALCOHOL_PRODUCT_REQUIRED");
 // Exact master mappings only. Premium upgrades remain available only when
 // their complete original regular mixer mapping still applies.
 const mixerUpgrades=(basis.mixerUpgrades||[]).filter(u=>u.mappings.length===mixerGroup.choices.length&&u.mappings.every(m=>m.groupId===mixerGroup.id&&mixerGroup.choices.some(c=>c.label===m.label)));
 const definition=normalizePackageMaster([{id,name,type:"alcohol",enabled:true,price:input.price,costMethod:"manual",manualCost:input.cost,
  duration:basis.duration,minGuests:0,mealAddOn:0,tableWineAddOn:basis.tableWineAddOn,groups,included:[],notes:"Event-specific package · "+name,
  ...(mixerUpgrades.length?{mixerUpgrades}: {})}])[0];
 return {eventId,basis:input.basis,definition};
}
export function customAlcoholSelected(selection,offer){return !!offer&&selection?.alcohol?.packageId===offer.definition.id;}
export function customAlcoholDraft({previous,offer,packages,sessions,requests,masterRevision}){
 const selection=structuredClone(previous?.selection||{alcohol:null,soft:[],special:[]});
 // Reconfiguring a private offer invalidates its old product selections.
 if(previous?.eventCustomAlcohol&&selection.alcohol?.packageId===previous.eventCustomAlcohol.definition.id)selection.alcohol=null;
 selection.special=selection.special.filter(x=>x.packageId!==offer.definition.id);
 selection.alcohol={packageId:offer.definition.id,selected:{},tableWine:false};
 const next=normalizePackageRequest(selection,eventScopedPackages(packages,offer,offer.eventId),sessions,requests);
 return {selection:next,customRecipes:previous?.customRecipes||[],priceOverrides:(previous?.priceOverrides||[]).filter(x=>next.soft.some(s=>s.packageId===x.packageId)),
  ...(previous?.eventCustomSoft?{eventCustomSoft:previous.eventCustomSoft}:{}),eventCustomAlcohol:offer,masterRevision,shareWithClient:false,showPrices:false,status:"Draft",classificationPending:true};
}

export function assertCustomAlcoholRecipeLimits(selection,offer,recipes,{complete=false}={}){
 if(!customAlcoholSelected(selection,offer))return;
 for(const type of ["Cocktail","Mocktail"]){
  const group=offer.definition.groups.find(g=>g.id===type.toLowerCase()+"s"&&g.kind==="recipe");
  const count=recipes.filter(r=>r.type===type).length;
  const selected=group?(selection.alcohol.selected[group.id]||[]).length:0;
  if(count+selected>(group?.limit??0))throw Error("CUSTOM_ALCOHOL_RECIPE_LIMIT_EXCEEDED: "+type);
  if(complete&&group&&!group.optional&&count+selected!==group.limit)throw Error("CUSTOM_ALCOHOL_RECIPE_SELECTION_INCOMPLETE: "+type);
 }
}

export async function customAlcoholPriceReviewKey(selection,offer,priceOverrides,recipes){
 if(!customAlcoholSelected(selection,offer))return null;
 const bytes=new TextEncoder().encode(JSON.stringify([offer,selection.alcohol,priceOverrides,recipes]));
 const hash=await crypto.subtle.digest("SHA-256",bytes);
 return Array.from(new Uint8Array(hash),v=>v.toString(16).padStart(2,"0")).join("");
}


export function customAlcoholBases(packages,options){
 return packages.filter(p=>tiers.has(p.id)&&p.type==="alcohol"&&p.enabled!==false).map(p=>({id:p.id,name:p.name,groups:p.groups.map(g=>({
  id:g.id,name:g.name,kind:g.kind,mixerGroup:g.mixerGroup??g.id==="mixers",choices:g.choices.map(c=>{
   const pool=g.kind==="recipe"?options.recipes:options.products;
   return {label:c.label,mapped:pool.filter(x=>c.ref?x.id===c.ref:norm(x.label)===norm(c.label)).length===1};
  })
 }))}));
}
