// Routine save feedback. No database writes or approval logic in this module.
let lastAction=null,lastRoot=null,audio=null,lastTone=0;
const timers=new WeakMap();
const isSaveButton=n=>n?.matches?.('button,input[type="submit"]')&&/\bsave\b|\bapply\b|\bupdate\b|\bcreate\b/i.test(n.textContent||n.value||"");
const remember=e=>{
 const path=e.composedPath?.()||[];
 const button=path.find(isSaveButton);
 const form=path.find(n=>n?.tagName==="FORM");
 if(button||form){lastAction=button||form.querySelector('button[type="submit"]');lastRoot=(lastAction||form).getRootNode();}
 try{const C=globalThis.AudioContext||globalThis.webkitAudioContext;if(C){audio??=new C();if(audio.state==="suspended")void audio.resume().catch(()=>{});}}catch{}
};
if(typeof document!=="undefined"){document.addEventListener("pointerdown",remember,true);document.addEventListener("keydown",remember,true);}
export function routineSaveMessage(message){
 const s=String(message||"").trim();
 if(!s||/\||\b(?:failed|failure|error|unable|unsaved|not saved|not updated|not approved|could not|cannot|retry|review|warning|must|please|awaiting|incomplete|conflict|remain unsaved|before|sign in|signed out)\b/i.test(s))return false;
 return /^(?:saved|deleted|restored|imported|sent)(?:[.! ]|$)/i.test(s)||/\b(?:saved|updated|created|added|restored|deleted|imported|sent)\b[.!]?(?:\s*(?:·\s*(?:revision|D1 revision)\b[^|]*|for\s+[^|]+|to\s+live\s+D1[^|]*|\.\s*GitHub JSON publishes automatically\.?))?$/i.test(s)||/\bsaved\b.*\b(?:D1 revision|GitHub JSON publishes automatically)\b/i.test(s);
}
export function saveTone(){
 try{if(!audio||audio.state!=="running"||Date.now()-lastTone<180)return;lastTone=Date.now();const o=audio.createOscillator(),g=audio.createGain(),t=audio.currentTime;o.type="sine";o.frequency.value=740;g.gain.setValueAtTime(.045,t);g.gain.exponentialRampToValueAtTime(.001,t+.12);o.connect(g);g.connect(audio.destination);o.start(t);o.stop(t+.13);}catch{}
}
const visible=n=>n?.isConnected&&n.getClientRects?.().length>0&&!n.closest?.("[hidden]");
export function saveNotice(status,{state="Saved",anchor=null,auto=false}={}){
 if(!status||typeof document==="undefined")return;
 const root=status.getRootNode(),scope=status.closest?.("form,section,dialog")||root;
 let button=visible(anchor)?anchor:!auto&&root===lastRoot&&visible(lastAction)?lastAction:null;
 if(!button)button=[...(scope.querySelectorAll?.("button,input[type=submit]")||[])].find(n=>isSaveButton(n)&&visible(n));
 let note=status;
 if(button){note=button.parentElement.querySelector(":scope > .raga-save-notice");if(!note){note=document.createElement("span");note.className="raga-save-notice";button.after(note);}if(note!==status)status.textContent="";}
 const old=timers.get(note);if(old)clearTimeout(old);
 note.setAttribute("role","status");note.setAttribute("aria-live","polite");
 note.hidden=false;note.textContent=state==="Saved"?"✓ Saved":state;
 if(note!==status)note.style.cssText="display:inline-block;vertical-align:middle;white-space:nowrap;margin:0 4px;padding:2px 6px;border-radius:4px;background:#e7f4e9;color:#195d2b;font:600 12px/1.4 system-ui,sans-serif";
 if(state==="Saved"){saveTone();timers.set(note,setTimeout(()=>{if(note.textContent==="✓ Saved"){note.textContent="";if(note!==status)note.remove();}},2000));}
}
