// Permanent configurable Custom Soft option, with an event-local definition.
// No new package-master record, product, substitution or procurement quantity.
import {normalizePackageMaster,normalizePackageRequest} from "./public/drinks-package-master.mjs";
import {eventScopedPackages} from "./event-custom-alcohol.mjs";
const idPattern=/^event-soft-[a-f0-9-]{36}$/;
const norm=v=>String(v||"").trim().toLowerCase();
const amount=v=>typeof v==="number"&&Number.isFinite(v)&&v>=0&&v<=10000&&Math.abs(v*100-Math.round(v*100))<0.00001;
const resolve=(choice,pool)=>{const found=pool.filter(x=>choice.ref?x.id===choice.ref:norm(x.label)===norm(choice.label));return found.length===1?{label:choice.label,ref:found[0].id}:null;};
const active=p=>p.enabled!==false;
const mixerGroup=g=>g.mixerGroup??g.id==="mixers";
const evening=s=>["Reception","Dinner"].includes(s);
const applicable=(selection,id)=>selection?.soft?.filter(s=>s.packageId===id&&(!selection.alcohol||!evening(s.session)))||[];
export function softMixerFormats(packages,options){
 const groups=new Map(),add=(format,choice)=>{if(!groups.has(format))groups.set(format,[]);const list=groups.get(format);if(!list.some(x=>x.ref===choice.ref))list.push(choice);};
 for(const p of packages.filter(p=>p.type==="alcohol"&&active(p))){
  for(const g of p.groups.filter(g=>mixerGroup(g)&&g.kind==="product"))for(const c of g.choices){const mapped=resolve(c,options.products);if(mapped)add("Regular",mapped);}
  for(const u of p.mixerUpgrades||[])for(const m of u.mappings){const target=options.products.find(x=>x.id===m.ref);if(target)add(u.format,{label:target.label,ref:target.id});}
 }
 return [...groups].map(([format,choices])=>({format,choices}));
}
export function customSoftBases(packages,options){
 return packages.filter(p=>p.type==="soft"&&active(p)&&p.groups.some(g=>!mixerGroup(g))).map(p=>({
  id:p.id,name:p.name,groups:p.groups.filter(g=>!mixerGroup(g)).map(g=>({id:g.id,name:g.name,kind:g.kind,choices:g.choices.map(c=>({label:c.label,mapped:!!resolve(c,g.kind==="recipe"?options.recipes:options.products)}))})),
  mixerFormats:softMixerFormats(packages,options).map(f=>({format:f.format,choices:f.choices.map(c=>({label:c.label,mapped:true}))}))
 }));
}
export function eventSoftDefinition(saved,eventId){
 if(!saved)return null;
 if(saved.eventId!==eventId||!idPattern.test(saved.definition?.id)||saved.definition.type!=="soft"||saved.definition.enabled!==true)throw Error("INVALID_EVENT_CUSTOM_SOFT");
 return normalizePackageMaster([saved.definition])[0];
}
export function eventPackageOptions(packages,draft,eventId){
 const alcohol=eventScopedPackages(packages,draft?.eventCustomAlcohol,eventId),soft=eventSoftDefinition(draft?.eventCustomSoft,eventId);
 if(alcohol.some(p=>soft&&p.id===soft.id))throw Error("INVALID_EVENT_CUSTOM_SOFT");
 return soft?[...alcohol,soft]:alcohol;
}
export function createEventSoftOffer({eventId,input,packages,options,previous,id=previous?.definition?.id??"event-soft-"+crypto.randomUUID()}){
 const basis=packages.find(p=>p.id===input?.basis&&p.type==="soft"&&active(p)&&p.groups.some(g=>!mixerGroup(g)));
 if(!idPattern.test(id)||!basis||!Array.isArray(input.groups)||!input.groups.length||input.groups.length>40)throw Error("INVALID_EVENT_CUSTOM_SOFT");
 if(!amount(input.price)||!amount(input.cost))throw Error("CUSTOM_SOFT_PRICE_AND_COST_REQUIRED");
 const name=String(input.name||"").trim();
 if(!name||name.length>65||/[\x00-\x1f]/.test(name)||packages.some(p=>norm(p.name)===norm(name)))throw Error("INVALID_CUSTOM_SOFT_NAME");
 if(new Set(input.groups.map(g=>g?.id)).size!==input.groups.length)throw Error("DUPLICATE_CUSTOM_SOFT_GROUP");
 const groups=[];
 for(const config of input.groups){
  const source=basis.groups.find(g=>g.id===config?.id&&!mixerGroup(g));
  if(!source||!Array.isArray(config.labels)||config.labels.length>(source.kind==="recipe"?1000:150)||new Set(config.labels).size!==config.labels.length||!Number.isSafeInteger(config.limit)||config.limit<1||config.limit>100||config.limit>config.labels.length)throw Error("INVALID_CUSTOM_SOFT_CHOICES");
  const choices=config.labels.map(label=>{const c=source.choices.find(x=>x.label===label),mapped=c&&resolve(c,source.kind==="recipe"?options.recipes:options.products);if(!mapped)throw Error("CUSTOM_SOFT_CHOICE_MAPPING_REQUIRED");return mapped;});
  if(new Set(choices.map(c=>c.ref)).size!==choices.length)throw Error("DUPLICATE_CUSTOM_SOFT_PRODUCT");
  const fixed=source.kind==="product"&&config.limit===choices.length;
  groups.push({...source,choices,limit:config.limit,fixed,optional:config.optional===true&&!fixed,unrestricted:false});
 }
 const mixerFormat=input.mixerFormat??"None";
 if(mixerFormat!=="None"){
  const format=softMixerFormats(packages,options).find(f=>f.format===mixerFormat);
  if(!format||!Array.isArray(input.mixerLabels)||!input.mixerLabels.length||input.mixerLabels.length>150||new Set(input.mixerLabels).size!==input.mixerLabels.length)throw Error("CUSTOM_SOFT_MIXER_FORMAT_NOT_MAPPED");
  const choices=input.mixerLabels.map(label=>{const matches=format.choices.filter(c=>c.label===label);if(matches.length!==1)throw Error("CUSTOM_SOFT_MIXER_FORMAT_NOT_MAPPED");return matches[0];});
  groups.push({id:"mixers",name:"Included "+mixerFormat+" mixers",kind:"product",fixed:true,limit:null,mixerGroup:true,choices,formula:{method:"existing-po",servingsPerGuest:null}});
 }else if(input.mixerLabels?.length)throw Error("CUSTOM_SOFT_MIXER_FORMAT_NOT_MAPPED");
 const definition=normalizePackageMaster([{id,name,type:"soft",enabled:true,price:input.price,costMethod:"manual",manualCost:input.cost,format:basis.format||"Regular",mixersDefault:mixerFormat!=="None",duration:basis.duration,minGuests:0,mealAddOn:0,tableWineAddOn:0,groups,included:[],notes:"Event-specific package · "+name}])[0];
 return {eventId,basis:input.basis,mixerFormat,definition};
}
export function customSoftSelected(selection,offer){return !!offer&&applicable(selection,offer.definition.id).length>0;}
export function assertCustomSoftSelection(selection,offer,recipes,{complete=false}={}){
 if(!customSoftSelected(selection,offer))return;
 const picks=applicable(selection,offer.definition.id);
 for(const pick of picks){
  if(pick.mixersRequired!==offer.definition.mixersDefault)throw Error("CUSTOM_SOFT_MIXER_FORMAT_FIXED");
  // Custom-made evening recipes are scoped to the shared bar service, not
  // silently added to each breakfast/lunch selection.
  if(selection.alcohol||!evening(pick.session))continue;
  const custom=recipes||[];
  if(picks.filter(x=>evening(x.session)).length>1&&custom.length)throw Error("CUSTOM_SOFT_RECIPE_SINGLE_EVENING_SESSION_REQUIRED");
  for(const type of ["Cocktail","Mocktail"]){
   const group=offer.definition.groups.find(g=>g.id===type.toLowerCase()+"s"&&g.kind==="recipe"),count=custom.filter(r=>r.type===type).length;
   const selected=group?(pick.selected[group.id]||[]).length:0;
   if(count+selected>(group?.limit??0))throw Error("CUSTOM_SOFT_RECIPE_LIMIT_EXCEEDED: "+type);
   if(complete&&group&&!group.optional&&count+selected!==group.limit)throw Error("CUSTOM_SOFT_RECIPE_SELECTION_INCOMPLETE: "+type);
  }
 }
}
export function customSoftDraft({previous,offer,packages,sessions,requests,masterRevision,session}){
 if(!sessions.includes(session))throw Error("INVALID_CUSTOM_SOFT_SESSION");
 const selection=structuredClone(previous?.selection||{alcohol:null,soft:[],special:[]});
 if(selection.alcohol&&evening(session))throw Error("CUSTOM_SOFT_SESSION_COVERED_BY_ALCOHOL");
 // Reconfiguring an offer requires deliberate review of all its old meal choices.
 selection.soft=selection.soft.filter(s=>s.session!==session&&s.packageId!==offer.definition.id);
 selection.soft.push({session,packageId:offer.definition.id,selected:{},mixersRequired:offer.definition.mixersDefault});
 selection.special=selection.special.filter(x=>x.packageId!==offer.definition.id);
 const draft={selection,customRecipes:previous?.customRecipes||[],priceOverrides:(previous?.priceOverrides||[]).filter(x=>x.packageId!==offer.definition.id),
  ...(previous?.eventCustomAlcohol?{eventCustomAlcohol:previous.eventCustomAlcohol}:{}),eventCustomSoft:offer,masterRevision,shareWithClient:false,showPrices:false,status:"Draft",classificationPending:true};
 draft.selection=normalizePackageRequest(selection,eventPackageOptions(packages,draft,offer.eventId),sessions,requests);
 const selectedIds=new Set([draft.selection.alcohol?.packageId,...draft.selection.soft.map(x=>x.packageId)]);
 draft.priceOverrides=draft.priceOverrides.filter(x=>selectedIds.has(x.packageId));
 return draft;
}
export async function customSoftPriceReviewKey(selection,offer,priceOverrides,recipes){
 if(!customSoftSelected(selection,offer))return null;
 const bytes=new TextEncoder().encode(JSON.stringify([offer,applicable(selection,offer.definition.id),priceOverrides,recipes]));
 return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),v=>v.toString(16).padStart(2,"0")).join("");
}
