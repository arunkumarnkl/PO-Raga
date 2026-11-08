import {DEMO_CATALOG,defaultState,loadPreferences,savePreferences,validateEvent,calculateDemoOrder,groupBySupplier} from "./wizard-model.mjs";
import {createSampleDocx} from "./docx-export.mjs";
let state=loadPreferences(localStorage),step=0,calculated=[];
const $=id=>document.getElementById(id);
const titles={wizard:"Create Purchase Order",recipes:"Recipe Book",admin:"Advanced Admin"};
const cleanInt=v=>Math.max(0,Math.min(100000,Math.floor(Number(v)||0)));
const text=(tag,value,className)=>{const el=document.createElement(tag);el.textContent=value;if(className)el.className=className;return el;};
const showError=message=>{window.alert(message);};
function refreshInputs(){
 for(const [key,id] of [["eventName","event-name"],["eventDate","event-date"],["venue","venue"],["contact","contact"],["address","address"],["deliveryTime","delivery-time"]])$(id).value=state[key]||"";
 $("soft-package").value=state.softPackage;$("mixer-package").value=state.mixerPackage;
 for(const radio of document.querySelectorAll('input[name="alcohol-package"]'))radio.checked=(radio.value===(state.alcoholPackage===false?"no":"yes"));
 $("alcohol-selection-panel").hidden=state.alcoholPackage===false;
 for(const m of ["Breakfast","Lunch","Dinner"]){
   const count=document.querySelector('[data-guests="'+m+'"]'),toggle=document.querySelector('[data-meal="'+m+'"]');
   count.value=state.meals[m]||0;toggle.checked=state.meals[m]>0;count.disabled=!toggle.checked;
 }
 renderSelections();
}
function recordInputs(){
 for(const [key,id] of [["eventName","event-name"],["eventDate","event-date"],["venue","venue"],["contact","contact"],["address","address"],["deliveryTime","delivery-time"]])state[key]=$(id).value.trim();
 state.softPackage=$("soft-package").value;state.mixerPackage=$("mixer-package").value;
 state.alcoholPackage=document.querySelector('input[name="alcohol-package"]:checked')?.value!=="no";
 for(const m of ["Breakfast","Lunch","Dinner"]){
  const active=document.querySelector('[data-meal="'+m+'"]').checked;
  state.meals[m]=active?cleanInt(document.querySelector('[data-guests="'+m+'"]').value):0;
 }
 try{savePreferences(localStorage,state);}catch{/* Private mode may disable storage. */}
}
function renderSelections(){
 const names=$("selected-drinks"),alcohol=$("selected-alcohol");names.replaceChildren();alcohol.replaceChildren();
 $("drink-selected-count").textContent=String(state.drinks.length);
 $("alcohol-selected-count").textContent=String(state.alcohol.length);
 if(!state.drinks.length)names.append(text("p","No drinks selected yet","muted"));
 if(!state.alcohol.length)alcohol.append(text("p","No alcohol selected yet","muted"));
 for(const [i,[name,qty]] of state.drinks.entries()){
  const r=text("div",name+" · "+qty+" servings","selection");
  const b=text("button","Remove");b.type="button";b.addEventListener("click",()=>{state.drinks.splice(i,1);renderSelections();});r.append(b);names.append(r);
 }
 for(const [i,a] of state.alcohol.entries()){
  const product=DEMO_CATALOG.ingredients[a.id].item,r=text("div",product+" · "+a.quantity+" bottles","selection");
  const b=text("button","Remove");b.type="button";b.addEventListener("click",()=>{state.alcohol.splice(i,1);renderSelections();});r.append(b);alcohol.append(r);
 }
}
function compute(){
 recordInputs();
 const result=calculateDemoOrder(state);calculated=result.rows;
 return result;
}
function renderReview(){
 const {rows,issues}=compute(),out=$("order-lines");out.replaceChildren();
 $("review-summary").textContent=rows.length+" demo products · "+Object.values(state.meals).reduce((a,b)=>a+b,0)+" total meal covers · £"+rows.reduce((n,r)=>n+r.Net,0).toFixed(2)+" estimated";
 for(const r of rows){
  const tr=document.createElement("tr");
  const name=text("td",r.Ingredient);name.append(text("small","ID "+r.ingredient_id,"minor"));tr.append(name);
  tr.append(text("td",String(r.Computed)));
  const qtyCell=document.createElement("td"),input=document.createElement("input");input.type="number";input.min="0";input.max="100000";input.step="1";input.value=String(r.Quantity);input.setAttribute("aria-label","Order quantity for "+r.Ingredient);
  input.addEventListener("change",()=>{const quantity=cleanInt(input.value);state.quantities[r.ingredient_id]=quantity;renderReview();});qtyCell.append(input);tr.append(qtyCell);
  tr.append(text("td",r.Unit));
  const supplierCell=document.createElement("td"),select=document.createElement("select");select.setAttribute("aria-label","Supplier source for "+r.Ingredient);
  for(const source of Object.keys(DEMO_CATALOG.suppliers)){const opt=document.createElement("option");opt.value=source;opt.textContent=state.supplierNames[source]||source;opt.selected=source===r.Source;select.append(opt);}
  select.addEventListener("change",()=>{state.sourceOverrides??={};state.sourceOverrides[r.ingredient_id]=select.value;renderReview();});
  supplierCell.append(select);tr.append(supplierCell);
  tr.append(text("td","£"+r.Net.toFixed(2)));
  out.append(tr);
 }
 if(issues.length){$("review-summary").textContent+=" · "+issues.length+" warnings";} 
}
function renderFinal(){
 const {rows}=compute(),grouped=groupBySupplier(rows),out=$("final-summary");out.replaceChildren();
 out.append(text("h3",state.eventName+" · "+state.venue));
 out.append(text("p",rows.length+" demo items · "+Object.keys(grouped).length+" suppliers · £"+rows.reduce((s,r)=>s+r.Net,0).toFixed(2)+" estimated net","summary-strip"));
 for(const [name,lines] of Object.entries(grouped)){
  const section=document.createElement("section");section.className="supplier-block";
  section.append(text("h3",name));
  section.append(text("p",lines.map(r=>r.Ingredient+": "+r.Quantity+" "+r.Unit).join(" · "),"muted"));out.append(section);
 }
}
function showStep(next){
 if(next>0){recordInputs();const errors=validateEvent(state);if(errors.length){showError(errors.join("\n"));return;}}
 step=Math.max(0,Math.min(3,next));
 for(const p of document.querySelectorAll(".wizard-page"))p.classList.toggle("active",Number(p.dataset.panel)===step);
 for(const b of document.querySelectorAll("[data-step]")){b.classList.toggle("active",Number(b.dataset.step)===step);b.setAttribute("aria-current",Number(b.dataset.step)===step?"step":"false");}
 $("step-indicator").textContent="Step "+(step+1)+" of 4";$("back").disabled=step===0;
 $("next").hidden=step===3;$("next").textContent=step===2?"Confirm & preview →":"Continue →";
 if(step===2)renderReview();if(step===3)renderFinal();
}
for(const b of document.querySelectorAll("[data-page]"))b.addEventListener("click",()=>{
 for(const x of document.querySelectorAll("[data-page]"))x.classList.toggle("active",x===b);
 for(const x of document.querySelectorAll(".page"))x.classList.toggle("active",x.id===b.dataset.page);
 $("page-title").textContent=titles[b.dataset.page];});
for(const b of document.querySelectorAll("[data-step]"))b.addEventListener("click",()=>showStep(Number(b.dataset.step)));
$("next").addEventListener("click",()=>showStep(step+1));$("back").addEventListener("click",()=>showStep(step-1));
for(const meal of document.querySelectorAll("[data-meal]"))meal.addEventListener("change",()=>{
 const m=meal.dataset.meal,count=document.querySelector('[data-guests="'+m+'"]');count.disabled=!meal.checked;if(meal.checked&&Number(count.value)===0)count.value=100;});
for(const key of ["event-name","venue","soft-package","mixer-package"])$(key).addEventListener("change",recordInputs);
for(const radio of document.querySelectorAll('input[name="alcohol-package"]'))radio.addEventListener("change",()=>{
 recordInputs();$("alcohol-selection-panel").hidden=state.alcoholPackage===false;
});
for(const [name] of Object.entries(DEMO_CATALOG.recipes))$("drink-list").append(Object.assign(document.createElement("option"),{value:name}));
for(const [name] of Object.entries(DEMO_CATALOG.alcohol))$("alcohol-list").append(Object.assign(document.createElement("option"),{value:name}));
$("add-drink").addEventListener("click",()=>{
 const name=$("drink-search").value.trim(),qty=cleanInt($("drink-count").value);
 if(!DEMO_CATALOG.recipes[name]||qty<1)return showError("Choose a listed demo drink and positive serving count.");
 const existing=state.drinks.find(x=>x[0]===name);if(existing)existing[1]+=qty;else state.drinks.push([name,qty]);
 $("drink-search").value="";renderSelections();
});
$("add-alcohol").addEventListener("click",()=>{
 const name=$("alcohol-search").value.trim(),qty=cleanInt($("alcohol-count").value),id=DEMO_CATALOG.alcohol[name];
 if(!id||qty<1)return showError("Choose a listed demo product and positive bottle count.");
 const existing=state.alcohol.find(x=>x.id===id);if(existing)existing.quantity+=qty;else state.alcohol.push({id,quantity:qty});
 $("alcohol-search").value="";renderSelections();
});
$("reset-qty").addEventListener("click",()=>{state.quantities={};renderReview();});
$("download-docx").addEventListener("click",()=>{
 recordInputs();const errors=validateEvent(state);if(errors.length)return showError(errors.join("\n"));
 const rows=calculateDemoOrder(state).rows;
 if(rows.length===0)return showError("Add at least one demo ingredient before export.");
 const bytes=createSampleDocx(state,rows);
 const url=URL.createObjectURL(new Blob([bytes],{type:"application/vnd.openxmlformats-officedocument.wordprocessingml.document"}));
 const anchor=document.createElement("a");anchor.href=url;anchor.download="SAMPLE_Ragasaan_PO.docx";document.body.append(anchor);anchor.click();anchor.remove();
 setTimeout(()=>URL.revokeObjectURL(url),1000);
});
$("print-preview").addEventListener("click",()=>window.print());
refreshInputs();showStep(0);
