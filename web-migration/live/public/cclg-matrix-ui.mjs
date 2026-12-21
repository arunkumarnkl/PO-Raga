import {parseMatrixFormula,matrixFormulaText,thaliTypes} from "./cclg-engine.mjs";
export function quantityFormula(value,scope){
 if(value==="")return "";
 const qty=Number(value);
 if(!Number.isSafeInteger(qty)||qty<0||qty>1000000||!scope.pax)throw Error("Enter positive test PAX and a whole quantity from 0 to 1,000,000.");
 const fixed=scope.scale==="fixed",tables=scope.scale==="tables",n=fixed?1:tables?scope.tables:scope.pax;
 if(!n)throw Error("Enter a table count before scaling by tables.");
 const factor=qty/n;
 if(factor>10000)throw Error("Quantity per unit exceeds 10,000.");
 return fixed?String(qty):(tables?"TBL":"PAX")+" × "+String(factor);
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
 field("scale","Scale edited quantities by",[["guests","Guests"],["tables","Tables"],["fixed","Fixed quantity"]]);
}
export function mountMatrixEditor(host,scope){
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
   input.value=quantityFormula(qty.value,scope);qty.setCustomValidity("");
   input.dispatchEvent(new Event("input",{bubbles:true}));
  }catch(e){qty.setCustomValidity(e.message);qty.reportValidity();}
 });
host.addEventListener("click",ev=>{
 const button=ev.target.closest("[data-matrix-build]");if(!button)return;
 const td=button.closest("td"),input=td.querySelector("[data-matrix-key]");if(!input)return;
 const root=td.closest("table");root.querySelector(".matrix-builder-fields")?.remove();
 let current;try{current=parseMatrixFormula(input.value);}catch{}
 const box=document.createElement("div");box.className="matrix-builder-fields";box.style.cssText="display:grid;gap:4px;min-width:150px";
 const bases=[["inherit","Inherit existing"],["guests","Guests"],["tables","Tables"],["plates","Thali plates"],["fixed","Fixed quantity"]];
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
