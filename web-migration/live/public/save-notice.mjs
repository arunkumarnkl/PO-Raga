// Routine save feedback. No database writes or approval logic in this module.
let lastAction=null,lastRoot=null,audio=null,lastTone=0;
const timers=new WeakMap(),notices=new WeakMap();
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
 if(!s||/\||\b(?:but|failed|failure|error|unable|unsaved|not saved|not updated|not approved|could not|cannot|retry|review|warning|must|please|awaiting|incomplete|conflict|remain unsaved|before|sign in|signed out)\b/i.test(s))return false;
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
 notices.set(status,note);
 const old=timers.get(note);if(old)clearTimeout(old);
 note.setAttribute("role","status");note.setAttribute("aria-live","polite");
 note.hidden=false;note.textContent=state==="Saved"?"✓ Saved":state;
 if(note!==status)note.style.cssText="display:inline-block;vertical-align:middle;white-space:nowrap;margin:0 4px;padding:2px 6px;border-radius:4px;background:#e7f4e9;color:#195d2b;font:600 12px/1.4 system-ui,sans-serif";
 if(state==="Saved"){saveTone();timers.set(note,setTimeout(()=>{if(note.textContent==="✓ Saved"){note.textContent="";if(note!==status)note.remove();}},2000));}
}

let errorDialog=null,errorQueue=[],currentError="";
export function errorMessage(message){
 return /\b(?:failed|failure|error|unable|cannot|could not|not saved|invalid|conflict|denied|not allowed|required)\b/i.test(String(message||""));
}
export function errorPopup(message,status=null){
 const detail=String(message?.message||message||"Unable to complete the action.").trim();
 if(!detail||typeof document==="undefined")return;
 if(status){const note=notices.get(status);if(note){clearTimeout(timers.get(note));note.textContent="";if(note!==status)note.remove();notices.delete(status);}status.textContent="";}
 if((errorDialog?.open&&currentError===detail)||errorQueue.includes(detail))return;
 errorQueue.push(detail);
 if(errorDialog?.open)return;
 showNextError();
}
function showNextError(){
 if(!errorQueue.length)return;
 if(!errorDialog){
  errorDialog=document.createElement("dialog");
  errorDialog.setAttribute("aria-labelledby","raga-error-title");
  errorDialog.style.cssText="box-sizing:border-box;width:min(440px,92vw);max-height:80vh;overflow:auto;background:#fff;color:#172033;border:1px solid #b83c3c;border-radius:9px;padding:18px;box-shadow:0 12px 48px #0004;font:14px/1.5 system-ui,sans-serif";
  const title=document.createElement("h2");title.id="raga-error-title";title.textContent="Unable to complete action";title.style.cssText="color:#a02626;font-size:17px;margin:0 0 10px";
  const body=document.createElement("p");body.dataset.errorDetail="";body.style.cssText="white-space:pre-wrap;overflow-wrap:anywhere;margin:0 0 16px";body.style.setProperty("color","#172033","important");body.style.setProperty("opacity","1","important");
  const close=document.createElement("button");close.type="button";close.textContent="OK";close.style.cssText="display:block;margin-left:auto;background:#a02626;color:white;border:1px solid #852020;border-radius:4px;padding:6px 18px;cursor:pointer";
  close.onclick=()=>errorDialog.close();errorDialog.append(title,body,close);document.body.append(errorDialog);
  errorDialog.addEventListener("close",()=>{currentError="";showNextError();});
 }
 currentError=errorQueue.shift();errorDialog.querySelector("[data-error-detail]").textContent=currentError;
 errorDialog.showModal();
}

// Callers supply an exact, current field, never a guessed selector from an
// error string. Reveal only ancestor details; workspace navigation stays with
// the permission-checked owning module.
export const correctionError=(message,field)=>Object.assign(Error(message),{correctionField:field});
export function focusCorrectionField(field,message,status=null){
 if(!field?.isConnected||field.disabled||typeof document==="undefined")return false;
 for(let parent=field.parentElement;parent;parent=parent.parentElement)if(parent.tagName==="DETAILS")parent.open=true;
 if(!visible(field)||field.closest("[data-event-inactive]"))return false;
 if(status){status.textContent=String(message||"Review this field.");status.hidden=false;status.setAttribute("role","status");}
 field.classList.add("raga-correction-target");
 if(field.matches("input,select,textarea"))field.setAttribute("aria-invalid","true");
 field.scrollIntoView({block:"center",behavior:"auto"});field.focus({preventScroll:true});
 const clear=()=>{field.classList.remove("raga-correction-target");field.removeAttribute("aria-invalid");field.removeEventListener("input",clear);field.removeEventListener("change",clear);};
 field.addEventListener("input",clear,{once:true});field.addEventListener("change",clear,{once:true});
 return true;
}

// A failed dynamic import may stay rejected for the lifetime of the document.
// Retry only fetching a known local module. Never replay its mount or a user action.
const pendingModules=new Map();
export function loadWorkspaceModule(path,first,retry=url=>import(url),pause=ms=>new Promise(resolve=>setTimeout(resolve,ms))){
 if(!/^\.\/[a-z0-9-]+\.mjs$/.test(path))throw Error("Invalid workspace module");
 if(pendingModules.has(path))return pendingModules.get(path);
 const task=Promise.resolve().then(first).catch(async error=>{
  if(!(error instanceof TypeError)||!/failed to fetch dynamically imported module|error loading dynamically imported module|importing a module script failed/i.test(error.message))throw error;
  await pause(650+Math.random()*450);
  return retry(path+"?recover="+Date.now());
 });
 pendingModules.set(path,task);
 task.catch(()=>pendingModules.delete(path));
 return task;
}
