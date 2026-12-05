// Guided input is a presentation adapter over the current editable Event Sheet.
// It does not create a second event record or bypass existing validation/approval.
export function eventQuestions(form){
 const questions=[];
 const add=(control,section,prompt)=>{if(control&&!control.disabled&&!control.readOnly&&control.type!=="hidden")questions.push({control,section,prompt});};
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
 add(field("specialRequests"),"Instructions","Are there any special requests?");
 return questions;
}
export function openEventGuide({form,canEdit,onReview,onMessage}){
 if(!canEdit()){onMessage("Guided Input is available for editable Event Sheet drafts only.");return;}
 const doc=form.ownerDocument,dialog=doc.createElement("dialog");
 dialog.className="raga-guided-dialog";dialog.setAttribute("aria-label","Guided Event Sheet input");
 const questions=eventQuestions(form),answers=new Map();let index=0;
 if(!questions.length){onMessage("No editable questions are available.");return;}
 const node=(tag,text)=>{const el=doc.createElement(tag);if(text!==undefined)el.textContent=text;return el;};
 const button=(label,action)=>{const el=node("button",label);el.type="button";el.onclick=action;return el;};
 const close=()=>{dialog.close();dialog.remove();};
 const current=q=>answers.has(q)?answers.get(q):q.control.value;
 function draw(){
  dialog.replaceChildren();
  const title=node("h2","Guided Input");const top=node("header");top.append(title,button("Close",close));dialog.append(top);
  if(index>=questions.length){
   dialog.append(node("h3","Review your answers"),node("p","Answers are not saved until you apply them and use the existing Event Sheet save action. Remaining sections must be completed separately."));
   const list=node("dl");
   for(const [i,q] of questions.entries()){const dt=node("dt",q.prompt),dd=node("dd");const value=current(q),label=q.control.tagName==="SELECT"?[...q.control.options].find(o=>o.value===value)?.textContent:value;dd.append(node("span",label||"Not entered"),button("Edit",()=>{index=i;draw();}));list.append(dt,dd);}
   dialog.append(list,button("Apply answers to editable draft",()=>{
    if(!form.isConnected||!canEdit()){onMessage("The event changed. Reopen Guided Input.");close();return;}
    for(const [q,value] of answers){if(!q.control.isConnected||q.control.disabled||q.control.readOnly){onMessage("A question is no longer editable. Reopen Guided Input.");return;}const probe=q.control.cloneNode(true);probe.value=value;if(!probe.checkValidity()){onMessage("Check: "+q.prompt);return;}}
    for(const [q,value] of answers){q.control.value=value;q.control.dispatchEvent(new Event("input",{bubbles:true}));}
    close();onReview();
   }));return;
  }
  const q=questions[index],status=node("p","Question "+(index+1)+" of "+questions.length+" · "+q.section);status.setAttribute("role","status");
  const meter=node("progress");meter.max=questions.length;meter.value=index;meter.setAttribute("aria-label","Question navigation progress");
  const label=node("label",q.prompt),input=q.control.cloneNode(true);input.removeAttribute("name");input.removeAttribute("id");input.removeAttribute("list");input.value=current(q);input.disabled=false;label.append(input);
  dialog.append(status,meter,label);
  const actions=node("div");actions.className="raga-guided-actions";
  const advance=()=>{if(!input.reportValidity())return;answers.set(q,input.value);index++;draw();};
  const back=button("Previous",()=>{answers.set(q,input.value);index--;draw();});back.disabled=index===0;
  actions.append(back,button("Skip",()=>{index++;draw();}),button(index===questions.length-1?"Review draft":"Next",advance));dialog.append(actions);input.focus();
 }
 dialog.addEventListener("cancel",e=>{e.preventDefault();close();});doc.body.append(dialog);draw();dialog.showModal();
}
