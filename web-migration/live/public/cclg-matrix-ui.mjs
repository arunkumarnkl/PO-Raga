import {parseMatrixFormula,matrixFormulaText,thaliTypes,ruleCourses} from "./cclg-engine.mjs";
// Only typed Thali Katori rows may reference the plate count; the plate
// row itself must remain independent to avoid circular formulas.
export function plateBasisKey(key){
 const [style,session,course,id]=String(key||"").split("|");
 return style.startsWith("Thali:")&&["Lunch","Dinner"].includes(session)&&!course&&id==="KATORI"?[style,session,"","THALI"].join("|"):"";
}
export function quantityFormula(value,scope,{key="",plates=0}={}){
 if(value==="")return "";
 const qty=Number(value);
 if(!Number.isSafeInteger(qty)||qty<0||qty>1000000||!scope.pax)throw Error("Enter positive test PAX and a whole quantity from 0 to 1,000,000.");
 const fixed=scope.scale==="fixed",tables=scope.scale==="tables",plateBasis=scope.scale==="plates"&&!!plateBasisKey(key);
 const n=fixed?1:tables?scope.tables:plateBasis?plates:scope.pax;
 if(!(n>0))throw Error(plateBasis?"Calculate a positive Thali plate quantity first.":"Enter a table count before scaling by tables.");
 const factor=qty/n;
 if(factor>10000)throw Error("Quantity per unit exceeds 10,000.");
 return fixed?String(qty):(tables?"TBL":plateBasis?"PLATES":"PAX")+" × "+String(factor);
}
export function matrixColumns(scope){
 const {style,period,course,type}=scope;
 if(style==="Thali")return ["Lunch","Dinner"].map(session=>({style:"Thali:"+type,session,course:"",label:session}));
 const meals=period==="other"?["Hi Tea","Reception","Late Night Snack"]:["Breakfast","Lunch","Dinner"];
 return meals.filter(name=>!(style==="Table service"&&course&&name==="Reception")).map(session=>({style,session,course:style==="Table service"?course:"",label:session}));
}
export function matrixFilters(scope,select){
 const field=(key,title,values)=>select("matrix-"+key,title,values,scope[key],'data-matrix-control="'+key+'"');
 return (scope.style==="Thali"?field("type","Thali type",thaliTypes):field("period","Meals",[["main","Breakfast / Lunch / Dinner"],["other","Other sessions"]]))+
 (scope.style==="Table service"?field("course","Course",[["","Whole meal"],...ruleCourses]):"")+
 field("scale","Scale edited quantities by",[["guests","Guests"],...(scope.style==="Thali"?[["plates","Katoris per Thali plate (plates use guests)"]]:[]),["tables","Tables"],["fixed","Fixed quantity"]]);
}
export function mountMatrixEditor(host,scope,{plateCount=()=>0}={}){
 host.addEventListener("focusout",ev=>{
  const qty=ev.target;
  if(qty.hasAttribute("data-matrix-result")&&qty.value===""&&qty.validity.valid)
   qty.parentElement.querySelector("[data-matrix-key]").dispatchEvent(new Event("input",{bubbles:true}));
 });
 host.addEventListener("input",ev=>{
  const qty=ev.target;if(!qty.hasAttribute("data-matrix-result"))return;
  const input=qty.parentElement.querySelector("[data-matrix-key]");
  try{
   if(qty.validity.badInput)throw Error("Enter a whole quantity.");
   const key=qty.dataset.matrixResult,plateKey=plateBasisKey(key);
   const plates=qty.value!==""&&scope.scale==="plates"&&plateKey?plateCount(plateKey):0;
   input.value=quantityFormula(qty.value,scope,{key,plates});qty.setCustomValidity("");
   input.dispatchEvent(new Event("input",{bubbles:true}));
  }catch(e){qty.setCustomValidity(e.message);qty.reportValidity();}
 });
host.addEventListener("click",ev=>{
 const button=ev.target.closest("[data-matrix-build]");if(!button)return;
 const td=button.closest("td"),input=td.querySelector("[data-matrix-key]");if(!input)return;
 const root=td.closest("table");root.querySelector(".matrix-builder-fields")?.remove();
 let current;try{current=parseMatrixFormula(input.value);}catch{}
 const box=document.createElement("div");box.className="matrix-builder-fields";box.style.cssText="display:grid;gap:4px;min-width:150px";
 const bases=[["inherit","Inherit existing"],["guests","Guests"],["tables","Tables"],...(plateBasisKey(input.dataset.matrixKey)?[["plates","Thali plates"]]:[]),["fixed","Fixed quantity"]];
 box.innerHTML='<label>Basis <select>'+bases.map(([v,label])=>'<option value="'+v+'">'+label+'</option>').join("")+'</select></label><label>Quantity per basis <input type="number" min="0" max="10000" step="any"></label><label>Extra / deduction <input type="number" step="1"></label><label>Minimum <input type="number" min="0" step="1"></label><button type="button">Apply to cell</button><small role="status"></small>';
 const base=box.querySelector("select"),[factor,offset,min]=box.querySelectorAll("input"),apply=box.querySelector("button"),status=box.querySelector("small");
 base.value=current?.base||(!input.value?"inherit":"guests");factor.value=current?.factor??1;offset.value=current?.offset??0;min.value=current?.min??0;
 const sync=()=>{factor.disabled=min.disabled=base.value==="inherit";offset.disabled=factor.disabled||base.value==="fixed";};base.onchange=sync;sync();
 apply.onclick=()=>{try{
  if(base.value==="inherit")input.value="";
  else{
   if(factor.value===""||min.value===""||(!offset.disabled&&offset.value===""))throw Error("Complete the quantities.");
   const rule={base:base.value,factor:Number(factor.value),offset:offset.disabled?0:Number(offset.value),min:Number(min.value)};
   const formula=matrixFormulaText(rule);parseMatrixFormula(formula);input.value=formula;
  }
  input.dispatchEvent(new Event("input",{bubbles:true}));box.remove();
 }catch(e){status.textContent=e.message;}};
 if(input.value&&!current)status.textContent="Existing advanced value retained until Apply.";
 button.after(box);
});

}
