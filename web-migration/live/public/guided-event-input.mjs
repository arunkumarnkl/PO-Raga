// Guided input is a presentation adapter over the current editable Event Sheet.
// It does not create a second event record or bypass existing validation/approval.
export function eventQuestions(form){
 const questions=[];
 const add=(control,section,prompt)=>{if(control&&!control.disabled&&!control.readOnly&&control.type!=="hidden")questions.push({control,section,prompt,key:control.name+(control.closest("[data-event-session-row]")?":"+control.closest("[data-event-session-row]").dataset.eventSessionRow:"")});};
 const field=name=>form.querySelector('[name="'+name+'"]');
 add(field("eventType"),"Event information","What type of event are you planning?");
 add(field("eventTitle"),"Event information","What is the event title?");
 add(field("eventDate"),"Event information","When is the event?");
 add(field("eventVenueId"),"Venue","Which venue is hosting the event?");
 if(!field("eventVenueId")?.value)add(field("eventVenueName"),"Venue","If the venue is not listed, what is its name?");
 add(field("eventDefaultHall"),"Venue","What is the main hall or room?");
 for(const row of form.querySelectorAll("[data-event-session-row]")){
  const name=row.querySelector('[name="eventSessionName"]')?.value||"this meal session";
  add(row.querySelector('[name="eventSessionName"]'),"Meal sessions","What is the meal or session name?");
  add(row.querySelector('[name="eventSessionPax"]'),"Guest numbers","How many guests are attending "+name+"?");
  add(row.querySelector('[name="eventSessionHall"]'),"Hall setup","Which hall is allocated to "+name+"?");
  add(row.querySelector('[name="eventSessionPack"]'),"Drinks","What drinks arrangement applies to "+name+"?");
 }
 add(field("eventDayName"),"Contacts","Who is the contact on the day?");
 add(field("eventDayPhone"),"Contacts","What is their contact telephone?");
 add(field("runSheet"),"Itinerary","Are there any general timing or run sheet instructions?");
 add(field("specialRequests"),"Instructions","Are there any special Chef or dietary instructions for the event?");
 add(field("welcomeNote"),"Menu personalisation","What welcome message or host note should appear on the menu?");
 add(field("printWording"),"Menu personalisation","Is any additional print wording required?");
 return questions;
}
// Session-only checkpoints avoid placing event details in long-lived local storage.
export function guideCheckpointKey(account,scope,record,revision){
 if(!account||!record||!scope)return null;
 return "raga.guide.v2."+JSON.stringify([String(account),String(scope),String(record),String(revision??0)]);
}
export function clearGuideCheckpoints(storage){
 try{const target=storage??globalThis.sessionStorage;for(let i=target.length-1;i>=0;i--){const k=target.key(i);if(k?.startsWith("raga.guide.v2."))target.removeItem(k);}}catch{}
}
export function readGuideCheckpoint(storage,key,questions){
 if(!key)return null;
 try{
  const x=JSON.parse(storage.getItem(key)||"null");
  if(!x||x.signature!==JSON.stringify(questions.map(q=>[q.key,q.control.value,q.control.type==="checkbox"?q.control.checked:null])))return null;
  return {index:Number.isInteger(x.index)?Math.max(0,Math.min(questions.length,x.index)):0,answers:new Map(questions.filter(q=>Object.hasOwn(x.answers||{},q.key)&&typeof x.answers[q.key]==="string").map(q=>[q,x.answers[q.key]]))};
 }catch{return null;}
}
export function openQuestionGuide({questions,title="Guided Input",canEdit=()=>true,checkpointKey=null,onApply,onMessage=()=>{},onReview=()=>{},onResumeChange=()=>{}}){
 if(!canEdit()){onMessage("Guided Input is available for editable drafts only.");return;}
 questions=questions.filter(q=>q.control&&!q.control.disabled&&!q.control.readOnly&&q.control.type!=="hidden"&&q.control.type!=="file");
 if(!questions.length){onMessage("No editable questions are available.");return;}
 const doc=questions[0].control.ownerDocument,dialog=doc.createElement("dialog");
 if(doc.querySelector(".raga-guided-dialog[open]"))return;
 dialog.className="raga-guided-dialog";dialog.setAttribute("aria-label",title);
 let storage;try{storage=doc.defaultView.sessionStorage;}catch{}
 const signature=JSON.stringify(questions.map(q=>[q.key,q.control.value,q.control.type==="checkbox"?q.control.checked:null]));
 const recovered=readGuideCheckpoint(storage,checkpointKey,questions);
 const answers=recovered?.answers||new Map();let index=recovered?.index||0;
 const persist=()=>{if(!checkpointKey||!storage)return false;try{storage.setItem(checkpointKey,JSON.stringify({signature,index,answers:Object.fromEntries([...answers].map(([q,v])=>[q.key,v]))}));onResumeChange(true);return true;}catch{return false;}};
 const clear=()=>{try{if(checkpointKey)storage?.removeItem(checkpointKey);}catch{}onResumeChange(false);};
 const node=(tag,text)=>{const el=doc.createElement(tag);if(text!==undefined)el.textContent=text;return el;};
 const button=(label,action)=>{const el=node("button",label);el.type="button";el.onclick=action;return el;};
 const close=()=>{dialog.close();dialog.remove();};
 const current=q=>answers.has(q)?answers.get(q):q.control.type==="checkbox"?String(q.control.checked):q.control.value;
 const assign=(control,value)=>{if(control.type==="checkbox")control.checked=value==="true";else control.value=value;};
 const get=control=>control.type==="checkbox"?String(control.checked):control.value;
 const probeFor=q=>{const probe=q.control.cloneNode(true);probe.removeAttribute("name");probe.removeAttribute("id");probe.removeAttribute("list");probe.disabled=false;assign(probe,current(q));return probe;};
 function draw(){
  dialog.replaceChildren();
  const top=node("header");top.append(node("h2",title),button("Close",()=>{persist();close();}));dialog.append(top);
  const storageNote=node("small",checkpointKey&&storage?"Answers are kept in this tab until applied. Save the official draft after review.":"Answers are temporary until applied and saved.");dialog.append(storageNote);
  if(index>=questions.length){
   dialog.append(node("h3","Review your answers"),node("p","Review the editable draft before saving. No order is issued by this questionnaire."));
   const list=node("dl");
   for(const [i,q] of questions.entries()){const dt=node("dt",q.prompt),dd=node("dd");const value=current(q),label=q.control.type==="checkbox"?(value==="true"?"Yes":"No"):q.control.tagName==="SELECT"?[...q.control.options].find(o=>o.value===value)?.textContent:value;dd.append(node("span",label||"Not entered"),button("Edit",()=>{index=i;persist();draw();}));list.append(dt,dd);}
   const apply=button("Apply answers to editable draft",()=>{
    if(!canEdit()){onMessage("The record changed or is no longer editable. Reopen Guided Input.");persist();close();return;}
    for(const [q,value] of answers){const probe=probeFor(q);if(!probe.checkValidity()||get(probe)!==value||q.control.disabled||q.control.readOnly){index=questions.indexOf(q);draw();onMessage("Check: "+q.prompt);return;}}
    try{onApply([...answers].filter(([q,v])=>v!==(q.control.type==="checkbox"?String(q.control.checked):q.control.value)));clear();close();onReview();}catch(e){onMessage(e.message||String(e));}
   });
   dialog.append(list,apply,button("Start again",()=>{answers.clear();index=0;clear();draw();}));return;
  }
  const q=questions[index],status=node("p","Question "+(index+1)+" of "+questions.length+" · "+q.section);status.setAttribute("role","status");
  const meter=node("progress");meter.max=questions.length;meter.value=index;meter.setAttribute("aria-label","Question navigation progress");
  const label=node("label",q.prompt),input=probeFor(q);label.append(input);
  const feedback=node("small");feedback.setAttribute("role","status");
  const remember=()=>{if(!input.checkValidity())return false;answers.set(q,get(input));feedback.textContent=persist()?"Answer retained in this tab":"Answer retained in this interview";return true;};
  input.addEventListener("input",remember);input.addEventListener("change",remember);
  dialog.append(status,meter,label,feedback);
  const actions=node("div");actions.className="raga-guided-actions";
  const advance=()=>{if(!input.reportValidity())return;remember();index++;persist();draw();};
  const back=button("Previous",()=>{remember();index--;persist();draw();});back.disabled=index===0;
  actions.append(back,button("Skip",()=>{index++;persist();draw();}),button(index===questions.length-1?"Review draft":"Next",advance));dialog.append(actions);input.focus();
 }
 dialog.addEventListener("cancel",e=>{e.preventDefault();persist();close();});doc.body.append(dialog);dialog.showModal();draw();
}
export function openEventGuide({form,canEdit,onReview,onMessage,checkpointKey=null}){
 openQuestionGuide({questions:eventQuestions(form),checkpointKey,canEdit:()=>form.isConnected&&canEdit(),onReview,onMessage,onApply:answers=>{
  for(const [q] of answers)if(!q.control.isConnected)throw Error("The form changed. Reopen Guided Input.");
  for(const [q,value] of answers){q.control.value=value;q.control.dispatchEvent(new Event("input",{bubbles:true}));}
 }});
}
