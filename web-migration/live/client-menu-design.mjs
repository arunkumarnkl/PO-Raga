import {normalizeSavedDraft} from "./public/menu-saved-draft.mjs";
export const CLIENT_MENU_FORMATS=["a4","half-a4"];
const validRef=v=>typeof v==="string"&&/^[a-f0-9]{64}$/.test(v);
export function clientMenuPreview(saved){
 const draft=normalizeSavedDraft(saved);
 const designs=Object.fromEntries(CLIENT_MENU_FORMATS.map(f=>[f,draft.designs[f]||{}]));
 const items=draft.snapshot.items.map(item=>{const next={...item};if(Array.isArray(item.draftPrintFormats)){next.draftPrintFormats=item.draftPrintFormats.filter(f=>CLIENT_MENU_FORMATS.includes(f));next.draftTagCopies={};}return next;});
 return {...draft,designs,snapshot:{...draft.snapshot,planningEventNo:"",items}};
}
export function normalizeClientMenuLogo(input,model){
 if(input===undefined)return undefined;
 if(!model.portal||model.permissions?.personalisation!=="edit"||model.permissions?.food==="hidden"||!input||typeof input!=="object"||Array.isArray(input)||Object.keys(input).some(k=>k!=="ref")||typeof input.ref!=="string"||(input.ref!==""&&(!validRef(input.ref)||!model.clientLogoRefs?.includes(input.ref))))throw Error("INVALID_CLIENT_MENU_LOGO");
 return {ref:input.ref};
}
export function applyClientMenuLogo(saved,change){
 if(!change||typeof change.ref!=="string"||change.ref!==""&&!validRef(change.ref))throw Error("INVALID_CLIENT_MENU_LOGO");
 const draft=normalizeSavedDraft(saved),designs={...draft.designs};
 // Existing Menu Studio stores a single shared event logo reference.
 // Keep other formats' visibility unchanged; make client-selected formats visible.
 for(const f of new Set([...Object.keys(designs),...CLIENT_MENU_FORMATS])){
  const prior=designs[f]||{};
  designs[f]={...prior,coupleLogoRef:change.ref,...(CLIENT_MENU_FORMATS.includes(f)||!change.ref?{showCoupleLogo:!!change.ref}:{})};
 }
 return normalizeSavedDraft({...draft,designs});
}
