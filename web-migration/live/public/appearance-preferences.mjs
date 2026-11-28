// Review 15: device-aware appearance adapter. Legacy palette codes remain valid.
const palettes=new Set(["plum","sage","gold","grey","dark"]);
const modes=new Set(["inherit","system","light","dark"]);
export function appearanceChoice(value){return modes.has(value)?value:"inherit";}
export function resolvedPalette(settings,scope,choice,deviceDark){
 const mode=appearanceChoice(choice);
 const requested=mode==="inherit"?(settings?.sectionThemes?.[scope]||settings?.theme||"system"):mode;
 if(requested==="system")return deviceDark?"dark":"grey";
 if(requested==="light")return "grey";
 return palettes.has(requested)?requested:"grey";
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
