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

// Sample the dominant actual gold ink from the uploaded company logo.
// Ignore transparent pixels, neutral backgrounds, and non-gold colours.
export function logoGold(pixels){
 const bins=new Map();
 for(let i=0;i+3<pixels.length;i+=4){
  const r=pixels[i],g=pixels[i+1],b=pixels[i+2];
  if(pixels[i+3]<220||r<95||r<g||g<=b||r-b<32||g-b<14)continue;
  const h=60*(g-b)/(r-b);
  if(h<30||h>57)continue;
  const key=[r,g,b].map(x=>Math.floor(x/16)).join(",");
  const bin=bins.get(key)||[0,0,0,0];bin[0]++;bin[1]+=r;bin[2]+=g;bin[3]+=b;bins.set(key,bin);
 }
 const best=[...bins.values()].sort((a,b)=>b[0]-a[0])[0];
 if(!best||best[0]<4)return null;
 return "#"+best.slice(1).map(x=>Math.round(x/best[0]).toString(16).padStart(2,"0")).join("");
}
