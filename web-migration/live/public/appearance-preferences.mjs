// Review 15: device-aware appearance adapter. Legacy palette codes remain valid.
// Two approved screen palettes; one shared setting for all modules and accounts. "sage" is the existing
// stored identifier, retained for schema and client compatibility only.
export const UNIFIED_PALETTE="sage";
export const UNIFIED_ACCENT="#5b348e";
const modes=new Set(["inherit","system","light","dark"]);
export function appearanceChoice(value){return modes.has(value)?value:"inherit";}
export function resolvedPalette(settings){return settings?.theme==="gold"?"gold":UNIFIED_PALETTE;}
export function preferenceKey(username){
 return typeof username==="string"&&username.trim()?"ragasaan.appearance.v1."+encodeURIComponent(username.trim().toLowerCase()):null;
}
export function readAppearance(storage,username){
 const key=preferenceKey(username);if(!key)return "inherit";
 try{return appearanceChoice(storage?.getItem(key));}catch{return "inherit";}
}
export function saveAppearance(storage,username,value){
 const key=preferenceKey(username);if(!key||!modes.has(value))return false;
 try{if(!storage)return false;if(value==="inherit")storage.removeItem(key);else storage.setItem(key,value);return true;}catch{return false;}
}

export function resolvedAppearance(legacy,scope,account,deviceDark,localChoice="inherit"){
 const defaults=account?.defaults,personal=account?.personal;
 const density=personal?.density==="comfortable"||personal?.density==="compact"?personal.density:defaults?.density==="comfortable"?"comfortable":"compact";
 const theme=resolvedPalette(legacy);return {theme,density,accent:theme==="gold"?"#b69a58":UNIFIED_ACCENT};
}
