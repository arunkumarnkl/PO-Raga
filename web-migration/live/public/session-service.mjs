import {canonicalServiceStyle,coursePlan,isReception} from "./session-course-plan.mjs";
import {focusCorrectionField} from "./save-notice.mjs";
// Shared contract for operational service selections. Display names and enabled
// options come from the database; supported renderer mappings remain explicit.
const modes=["Buffet","Buffet Multi","Plated Service","Thali","Bowl Food","Canapé","Live Station","Mixed","Other"];
const courses=["Starter","Main Course","Dessert","Canapé","Live Station","Single Menu"];
const courseModes=["Buffet","Plated Service","Thali","Bowl Food","Canapé","Live Station","Other"];
// Eligibility follows the stable catalogue IDs, not translated display labels.
export function counterServiceKind(style,selection=[]){
 if(style==="Other"&&Array.isArray(selection)&&selection.length===1&&selection[0]?.course==="Single Menu"&&selection[0].style==="Buffet")return "buffet";
 if(style==="Canapé"&&Array.isArray(selection)&&selection.some(c=>c?.course==="Live Station"&&c.style==="Live Station"))return "live";
 if(["Buffet","Buffet Multi","Thali"].includes(style))return "buffet";
 if(style==="Live Station")return "live";
 return "";
}
export const validCounterQuantity=n=>Number.isSafeInteger(n)&&n>=1&&n<=1000;
export function counterFields(row,prior={}){
 const style=row?.style??prior?.style??"";
 const kind=counterServiceKind(style,row?.courseSelection??prior?.courseSelection);
 if(!kind)return {};
 const count=row?.counters??(counterServiceKind(prior?.style,prior?.courseSelection)===kind?prior.counters:undefined);
 return count===undefined?{}:validCounterQuantity(count)?{counters:count}:null;
}
export function refreshCounterInput(input,style,editable=true,selection=[]){
 if(!input)return;
 const enabled=!!counterServiceKind(style,selection);
 input.disabled=!editable||!enabled;
 input.required=editable&&enabled;
 if(!enabled)input.value="";
 else if(editable&&!input.value)input.value="1";
}
export function normalizeSessionService(row,prior={}){
 const name=row?.name??prior?.name??"";
 const rawStyle=row?.style??prior?.style??"";
 if(typeof rawStyle!=="string")return null;
 const style=canonicalServiceStyle(rawStyle)||(isReception(name)?"Canapé":"");
 const supplied=row?.courseSelection??prior?.courseSelection;
 const selection=supplied??(isReception(name)||style==="Plated Service"?coursePlan(name,style).courses:[]);
 if(isReception(name)&&Array.isArray(selection)&&selection.some(c=>!["Canapé","Live Station"].includes(c?.course)||c.style!==c.course))return null;
 if(typeof style!=="string"||style.length>60||/[\x00-\x1f<>]/.test(style)||!Array.isArray(selection)||selection.length>12)return null;
 // Older style labels remain available for review until explicitly replaced.
 const names=new Set(),clean=[];
 for(const c of selection){
  if(!c||typeof c!=="object"||Array.isArray(c)||Object.keys(c).some(k=>!["course","style"].includes(k))||!courses.includes(c.course)||!courseModes.includes(canonicalServiceStyle(c.style))||names.has(c.course))return null;
  names.add(c.course);const courseStyle=canonicalServiceStyle(c.style);
  if(canonicalServiceStyle(style)==="Plated Service"&&
    (["Starter","Main Course","Dessert"].includes(c.course)?!["Plated Service","Buffet","Bowl Food","Thali"].includes(courseStyle):
     !["Canapé","Live Station"].includes(c.course)||courseStyle!==c.course))return null;
  clean.push({course:c.course,style:courseStyle});
 }
 const counters=counterFields(row,prior);if(!counters)return null;
 const thali=usesThali(style,clean)?row?.thali??prior.thali:undefined;
 if(thali!==undefined&&!validThali(thali))return null;
 return {...(thali?{thali}:{}),...counters,...(style||Object.hasOwn(row||{},"style")||Object.hasOwn(prior||{},"style")?{style}:{}),...(clean.length||Object.hasOwn(row||{},"courseSelection")||Object.hasOwn(prior||{},"courseSelection")?{courseSelection:clean}:{})};
}
export const requiresCourseSelection=style=>["Plated Service","Buffet Multi","Mixed","Other"].includes(canonicalServiceStyle(style));
export const defaultCourseSelection=(style,name="")=>isReception(name)||canonicalServiceStyle(style)==="Plated Service"?coursePlan(name,style).courses:requiresCourseSelection(style)?["Starter","Main Course","Dessert"].map(course=>({course,style:style==="Buffet Multi"?"Buffet":style==="Mixed"||style==="Other"?"Other":"Plated Service"})):[];
export function sessionServiceIssues(sessions,catalogue){
 const issues=[],allowed=new Set((catalogue||[]).map(x=>x.id));
 for(const s of sessions||[]){
  if(!s.name||Number(s.pax)<=0)continue;
  if(!s.style||!allowed.has(canonicalServiceStyle(s.style)))issues.push(s.name+": select service type");
  else if((requiresCourseSelection(s.style)||isReception(s.name))&&!s.courseSelection?.length)issues.push(s.name+": select courses");
  if(!s.hall?.trim())issues.push(s.name+": select hall");
 }
 return issues;
}
export function validServiceCatalogue(rows){
 return Array.isArray(rows)&&rows.length>0&&rows.every(r=>r&&modes.includes(r.id)&&typeof r.label==="string"&&r.label.length>0&&r.label.length<=80)&&new Set(rows.map(r=>r.id)).size===rows.length;
}
export const courseNames=courses,courseServiceModes=courseModes;

export function readCourseSelection(row){
 try{return JSON.parse(row.querySelector('[name="eventSessionCourses"]')?.value||"[]");}catch{return [];}
}
export function mountSessionCourseEditors(form,{editable=true,catalogue=[]}={}){
 const doc=form.ownerDocument,el=(tag,text)=>{const n=doc.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
 const updateWarnings=()=>{
  const target=form.querySelector("[data-session-service-warnings]");if(!target)return;
  const issues=[];
  for(const row of form.querySelectorAll("[data-event-session-row]")){
   const get=name=>row.querySelector('[name="'+name+'"]'),session={name:get("eventSessionName").value,pax:Number(get("eventSessionPax").value),hall:get("eventSessionHall").value,style:get("eventSessionStyle")?.value||"",courseSelection:readCourseSelection(row)};
   for(const message of sessionServiceIssues([session],catalogue)){
    const field=message.endsWith(": select courses")?row.querySelector("[data-course-select]"):message.endsWith(": select hall")?get("eventSessionHall"):get("eventSessionStyle");
    issues.push({message,field});
   }
  }
  target.replaceChildren(...issues.map(({message,field})=>{
   const button=el("button",message+" →");button.type="button";button.className="raga-correction-link";button.disabled=!editable||!field||field.disabled;
   button.onclick=()=>focusCorrectionField(field,message);return button;
  }));target.hidden=!issues.length;
 };

 for(const row of form.querySelectorAll("[data-event-session-row]")){
  const style=row.querySelector('[name="eventSessionStyle"]'),store=row.querySelector('[name="eventSessionCourses"]'),button=row.querySelector("[data-course-select]");if(!style||!store||!button)continue;
  const syncThali=mountSheetThali(row,style,editable,el);
  const refresh=()=>{syncThali();refreshCounterInput(row.querySelector('[name="mealCounters"]'),style.value,editable,readCourseSelection(row));const needed=requiresCourseSelection(style.value)||isReception(row.querySelector('[name="eventSessionName"]')?.value),selected=readCourseSelection(row);button.textContent=needed?"✎":"—";button.disabled=!editable||!needed;button.title=needed?(selected.length?selected.map(c=>c.course+": "+c.style).join("; "):"Select required courses"):"No separate course selection";button.setAttribute("aria-label",button.title);button.toggleAttribute("data-missing-courses",needed&&!selected.length);updateWarnings();};
  const name=row.querySelector('[name="eventSessionName"]');
  if(style.value==="Table Service")style.value="Plated Service";
  const receptionDefault=()=>{
   if(!isReception(name?.value)||style.value)return;
   style.value="Canapé";store.value=JSON.stringify(defaultCourseSelection(style.value,name.value));
  };
  receptionDefault();name?.addEventListener("change",()=>{receptionDefault();refresh();});
  style.disabled=!editable;let previousStyle=canonicalServiceStyle(style.value),previousKind=counterServiceKind(style.value,readCourseSelection(row));
  style.addEventListener("change",()=>{const currentKind=counterServiceKind(style.value,readCourseSelection(row));if(previousKind!==currentKind){const counters=row.querySelector('[name="mealCounters"]');if(counters)counters.value="";}previousKind=currentKind;const prior=readCourseSelection(row),next=canonicalServiceStyle(style.value);
   if(previousStyle===next&&prior.length&&(requiresCourseSelection(next)||isReception(name?.value)))store.value=JSON.stringify(prior);
   else store.value=JSON.stringify(defaultCourseSelection(next,name?.value));
   previousStyle=next;refresh();});
  button.onclick=()=>{
   if(button.disabled)return;const dialog=el("dialog"),head=el("div"),title=el("strong","Course Select · "+row.querySelector('[name="eventSessionName"]').value),list=el("div"),actions=el("div");
   dialog.className="ops-course-dialog";head.className="ops-arrangement-head";head.append(title);list.className="ops-course-options";actions.className="ops-work-actions";const saved=readCourseSelection(row);
   const reception=isReception(row.querySelector('[name="eventSessionName"]')?.value);
   const table=canonicalServiceStyle(style.value)==="Plated Service";
   const controls=courseControls(el,list,saved,style.value,reception?["Canapé","Live Station"]:table?["Canapé","Live Station","Starter","Main Course","Dessert"]:courseNames,courseServiceModes);
   const apply=el("button","Apply"),cancel=el("button","Cancel");apply.type=cancel.type="button";actions.append(apply,cancel);dialog.append(head,list,actions);form.append(dialog);
   cancel.onclick=()=>dialog.close();apply.onclick=()=>{store.value=JSON.stringify(controls.filter(c=>c.check.checked).map(c=>({course:c.name,style:c.select.value})));dialog.close();previousKind=counterServiceKind(style.value,readCourseSelection(row));refresh();store.dispatchEvent(new doc.defaultView.Event("change",{bubbles:true}));};dialog.addEventListener("close",()=>dialog.remove(),{once:true});dialog.showModal();
  };refresh();
 }
 form.addEventListener("input",e=>{if(e.target.closest("[data-event-session-row]"))updateWarnings();});updateWarnings();
}

// Event Sheet equipment is separate from manual CCLG order settings.
const bowlFor=Object.freeze({Steel:"Steel",Copper:"Copper",Compartment:"Steel",EPNS:"EPNS",Disposable:""});
const usesThali=(style,courses)=>style==="Thali"||requiresCourseSelection(style)&&courses?.some(c=>c.style==="Thali");
export function validThali(t){
 return !!t&&typeof t==="object"&&!Array.isArray(t)&&Object.keys(t).every(k=>["plate","count","bowl"].includes(k))&&
  typeof t.plate==="string"&&Object.hasOwn(bowlFor,t.plate)&&Number.isSafeInteger(t.count)&&t.count>=0&&Number.isSafeInteger(t.count*105000)&&
  (t.plate!=="Disposable"||t.count===0)&&t.bowl===(t.count?bowlFor[t.plate]:"");
}
export function sheetThaliLines(s){
 if(!usesThali(s.style,s.courseSelection)||!validThali(s.thali)||!(s.pax>0))return [];
 const {plate,count,bowl}=s.thali,qty=Math.ceil(s.pax*105/100);
 return [{name:plate+" Thali",qty},...(count?[{name:bowl+" Katori",qty:qty*count}]:[])];
}
export function readSheetThali(row,draft){
 const box=row.querySelector("[data-thali]");
 if(!box||box.hidden)return {};
 const plate=box.querySelector("select").value,n=box.querySelector("input").value;
 const count=plate==="Disposable"?0:n===""?null:Number(n);
 const thali={plate,count,bowl:count>0?box.querySelector("[data-bowl]").value:""};
 if(!draft&&!validThali(thali))throw Error("Select the Thali type and enter a whole Katori count per Thali.");
 return {thali};
}
function mountSheetThali(row,style,editable,el){
 const box=row.querySelector("[data-thali]");
 if(!box)return ()=>{};
 const saved=JSON.parse(box.dataset.thali||"{}");
 const plate=el("select"),number=el("input"),bowl=el("select"),preview=el("small");
 const label=(title,input)=>{const l=el("label",title);input.setAttribute("aria-label",title);l.append(input);box.append(l);return l;};
 const option=(value,title)=>{const o=el("option",title);o.value=value;return o;};
 plate.append(option("","Choose type"),...Object.keys(bowlFor).map(x=>option(x,x==="Steel"?"Silver (Steel)":x)));
 plate.name="eventThaliType";number.name="eventKatoriCount";bowl.name="eventKatoriType";
 plate.value=saved.plate||"";
 number.type="number";number.step="1";number.min="0";number.value=saved.count??"";
 bowl.dataset.bowl="";preview.setAttribute("aria-live","polite");
 label("Thali type",plate);
 const nLabel=label("Katori per Thali",number),bLabel=label("Katori type",bowl);
 box.append(preview);
 const pax=row.querySelector('[name="eventSessionPax"]');
 const refresh=()=>{
  box.hidden=!usesThali(style.value,readCourseSelection(row));
  if(box.hidden)plate.value="";
  nLabel.hidden=!plate.value||plate.value==="Disposable";
  if(nLabel.hidden)number.value="";
  bLabel.hidden=nLabel.hidden||!(Number(number.value)>0);
  const match=bLabel.hidden?"":bowlFor[plate.value];
  bowl.replaceChildren(option(match,match==="Steel"&&plate.value==="Steel"?"Silver (Steel)":match));
  for(const input of [plate,number,bowl]){
   input.disabled=!editable||box.hidden||input.parentNode.hidden;
   input.required=!input.disabled;
  }
  const lines=sheetThaliLines({style:style.value,courseSelection:readCourseSelection(row),pax:Number(pax.value),...readSheetThali(row,true)});
  preview.textContent=lines.length?"Yellow Unit list · "+lines.map(x=>x.qty+" × "+x.name).join(" · "):"";
 };
 plate.addEventListener("change",refresh);number.addEventListener("input",refresh);pax.addEventListener("input",refresh);
 return refresh;
}

export function courseControls(el,list,saved,style,names,services){
 return names.map(name=>{const line=el("label"),check=el("input"),label=el("span",name),select=el("select");check.type="checkbox";const found=saved.find(c=>c.course===name);check.checked=!!found;check.setAttribute("aria-label","Include "+name);
    for(const m of (["Canapé","Live Station"].includes(name)?[name]:canonicalServiceStyle(style)==="Plated Service"?["Plated Service","Buffet","Bowl Food","Thali"]:services)){const option=el("option",m);option.value=m;select.append(option);}select.value=found?.style||(name==="Canapé"||name==="Live Station"?name:style==="Buffet Multi"?"Buffet":style==="Plated Service"?"Plated Service":"Other");select.disabled=!check.checked;select.setAttribute("aria-label",name+" service type");check.onchange=()=>{select.disabled=!check.checked;};line.append(check,label,select);list.append(line);return {name,check,select};});
}
