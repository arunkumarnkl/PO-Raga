// Compact, keyboard-accessible editors for shared Planning fields.
export function planningInlineUI({host,html,getState,save,allocationChoices,allocationValue,signal}){
 const labels={date:"Event date",title:"Event title",venueId:"Venue",plannerId:"Co-Ordinator",hall:"Hall"};
 const read=(e,k)=>e[k]??"";
 const button=(field,e,label,enabled)=>enabled
  ?'<button type="button" class="plan-inline-link" data-plan-open="'+html(field)+'" data-event="'+html(e.id)+'" aria-label="Edit '+html(labels[field])+'">'+html(label||"Not set")+'</button>'
  :'<span>'+html(label||"Not set")+'</span>';
 function close(editor){if(!editor)return;const original=editor._original;if(original)editor.replaceWith(original);}
 function allocation(key,e,label,enabled){
  return enabled?'<button type="button" class="plan-inline-link" data-plan-allocation="'+html(key)+'" data-event="'+html(e.id)+'" aria-label="Edit '+html(key)+'">'+html(label||"Not set")+'</button>':html(label||"—");
 }
 function open(b){
  const key=b.dataset.planAllocation,field=key?"allocation":b.dataset.planOpen,e=getState().events.find(x=>x.id===b.dataset.event);
  if(!e||(!key&&!labels[field]))return;
  const form=document.createElement("form");form.className="plan-inline-editor";form._original=b;
  let input;
  if(key){
   input=document.createElement("select");
   const current=allocationValue(e,key);
   for(const [id,label] of allocationChoices(key))input.add(new Option(label,id));
   input.value=current;
  }else if(field==="venueId"||field==="plannerId"){
   input=document.createElement("select");
   const list=field==="venueId"?getState().venues.filter(v=>v.id===e.venueId||!v.archived&&(!v.temporary||v.registered)):getState().people;
   if(field==="plannerId")input.add(new Option("Not set",""));
   for(const item of list)input.add(new Option(item.name,item.id));
  }else{
   input=document.createElement("input");input.type=field==="date"?"date":"text";
   if(field!=="date")input.maxLength=field==="title"?100:65;
   else input.required=true;
  }
  input.setAttribute("aria-label",key||labels[field]);if(!key)input.value=read(e,field);
  form.append(input);
  const cancel=document.createElement("button");cancel.type="button";cancel.textContent="×";cancel.setAttribute("aria-label","Cancel edit");cancel.dataset.planCancel="";
  form.append(cancel);b.replaceWith(form);input.focus();if(input.type==="text")input.select();
  let submitted=false;
  const commit=()=>{
   if(submitted||!form.isConnected)return;
   if(!input.reportValidity())return;
   submitted=true;
   const value=input.value.trim();
   if(value===String(key?allocationValue(e,key):read(e,field))){close(form);return;}
   if(key&&!value){close(form);return;}
   close(form);void save(e.id,field,value,key);
  };
  form.addEventListener("submit",ev=>{ev.preventDefault();commit();});
  input.addEventListener("change",()=>{if(input.tagName==="SELECT"||input.type==="date")commit();});
  form.addEventListener("focusout",()=>setTimeout(()=>{if(!form.contains(document.activeElement))commit();},0));
  form.addEventListener("keydown",ev=>{if(ev.key==="Escape"){ev.preventDefault();submitted=true;close(form);b.focus();}});
  cancel.addEventListener("click",()=>{submitted=true;close(form);b.focus();});
 }
 host.addEventListener("click",ev=>{const b=ev.target.closest("[data-plan-open],[data-plan-allocation]");if(b){ev.preventDefault();open(b);}},{signal});
 host.addEventListener("change",ev=>{
  const input=ev.target.closest("[data-plan-count]");if(!input||!input.reportValidity())return;
  const value=input.value===""?(input.dataset.planCount==="sessionChildren"?null:0):Number(input.value);
  if(value!==null&&(!Number.isSafeInteger(value)||value<0||value>100000))return;
  if(String(value??"")===input.dataset.original)return;
  void save(input.dataset.event,input.dataset.planCount,value,input.dataset.session);
 },{signal});
 host.addEventListener("keydown",ev=>{
  if(ev.key==="Enter"&&ev.target.matches("[data-plan-count]")){ev.preventDefault();ev.target.blur();}
 },{signal});
 return {button,allocation};
}

export function planningAllocationHelpers({getState,M,E,roleAgency}){
function inlineAllocationChoices(key){
 const roles={floorAgency:"Floor waiter",barAgency:"Bar staff"};
 if(key==="barLead")return (getState().staffRecords||[]).filter(r=>r.active!==false&&M.roleFits("Bar staff",r.role)).map(r=>[r.id,r.name]);
 if(roles[key])return (getState().teams||[]).filter(t=>t.active!==false&&M.agencySupportsRole(t,roles[key])).map(t=>[t.id,t.name]);
 if(key==="managerId")return (getState().managers||[]).map(x=>[x.id,x.name]);
 if(key==="teamId")return (getState().teams||[]).map(x=>[x.id,x.name]);
 const type=M.supplierType(key==="drinkSupplier"?"Drinks":key);
 return M.contactsFor(getState(),type).map(x=>[x.name,x.name]);
}
function inlineAllocationValue(e,key){
 const s=e.staffing||{};
 if(key==="managerId"||key==="teamId")return s[key]||"";
 if(key==="floorAgency")return s.roleAgencies?.["Floor waiter"]||s.teamId||"";
 if(key==="barAgency")return roleAgency(s,"Bar staff")||"";
 if(key==="barLead")return E.staffAssignment(s,"Bar staff")||"";
 if(key==="drinkSupplier")return e.drinkSupplier||"";
 const b=e.bookings?.[key];
 return key==="Linen"&&!b?.supplierOverridden?e.bookings?.CCG?.supplier||b?.supplier||"":b?.supplier||"";
}
return {inlineAllocationChoices,inlineAllocationValue};
}
