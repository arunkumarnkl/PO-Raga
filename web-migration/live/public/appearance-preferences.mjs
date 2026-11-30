// Review 15: device-aware appearance adapter. Legacy palette codes remain valid.
const palettes=new Set(["plum","sage","gold","grey","dark"]);
const modes=new Set(["inherit","system","light","dark"]);
export function appearanceChoice(value){return modes.has(value)?value:"inherit";}
export function resolvedPalette(settings,scope,choice,deviceDark){
 const mode=appearanceChoice(choice);
 const requested=mode==="inherit"?(settings?.sectionThemes?.[scope]||settings?.theme||"system"):mode;
 if(requested==="system")return deviceDark?"dark":"sage";
 if(requested==="light")return "sage";
 return palettes.has(requested)?requested:"sage";
}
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
 const choice=appearanceChoice(personal?.mode??localChoice);
 // The shared default is the approved Sage Emerald light palette, even on
 // devices using dark OS chrome. System/Dark remain explicit personal choices.
 const effective=choice==="inherit"?(defaults?.mode==="legacy"?"inherit":defaults?.mode==="dark"?"dark":"light"):choice;
 const density=personal?.density==="comfortable"||personal?.density==="compact"?personal.density:defaults?.density==="comfortable"?"comfortable":"compact";
 const accent=typeof defaults?.accent==="string"&&/^#[0-9a-f]{6}$/i.test(defaults.accent)?defaults.accent:"#293c50";
 return {theme:resolvedPalette(legacy,scope,effective,deviceDark),density,accent};
}
