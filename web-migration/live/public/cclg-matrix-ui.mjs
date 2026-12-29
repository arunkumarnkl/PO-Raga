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

export const compactMatrixStyle=`<style>
#cclg-compact{width:100%;min-width:0;box-sizing:border-box}
#cclg-compact :is(.tools,.actions){display:flex;align-items:center;flex-wrap:wrap;gap:4px 8px;margin:4px 0;padding:0}
#cclg-compact label{display:inline-flex;align-items:center;gap:4px;margin:0;font-size:12px;min-width:0}
#cclg-compact :is(input,button,select){box-sizing:border-box;min-width:0!important;min-height:0!important;height:26px;padding:2px 5px!important;font-size:12px!important;margin:0}
#cclg-compact .tools :is(input,select){width:auto;max-width:145px}
#cclg-compact .tools input[type=number]{width:70px}
#cclg-compact #cclg-matrix-scroll{display:block;width:100%;max-height:none!important;overflow:visible!important}
#cclg-matrix-scroll table{width:100%!important;table-layout:fixed;min-width:0!important}
#cclg-compact #cclg-matrix-scroll :is(td,th){width:auto!important;min-width:0!important;padding:2px 4px!important;font-size:12px!important;white-space:normal!important;overflow-wrap:anywhere;line-height:1.2;vertical-align:middle}
#cclg-compact #cclg-matrix-scroll th:first-child{width:27%!important}
#cclg-compact tr[hidden]{display:none!important}
#cclg-compact td>input{display:inline-block!important;width:calc(100% - 44px)!important;max-width:100%!important;height:24px}
#cclg-compact td>.matrix-rule-builder{display:inline-block!important;width:38px;height:24px;margin-left:3px}
#cclg-compact :is([data-display=qty],[data-display=both]) td>.matrix-cell,
#cclg-compact [data-display=formula] td>[data-matrix-result],
#cclg-compact :is([data-display=qty],[data-display=formula]) .matrix-basis{display:none!important}
#cclg-compact .matrix-basis{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:11px}
#cclg-compact .matrix-builder-fields{min-width:0!important}
#cclg-compact .matrix-builder-fields :is(input,select){max-width:100%}
#cclg-compact td[data-changed=true]{background:#fef1b6!important}
#cclg-compact .actions{font-size:12px}
#cclg-compact .actions span:first-of-type{font-weight:bold}
#cclg-compact .more-matrix>div{display:flex;gap:6px;flex-wrap:wrap}
#cclg-compact .more-matrix summary{cursor:pointer;padding:3px 5px;font-size:12px}
#cclg-compact .more-matrix[open]{flex:1 1 100%}
@media(max-width:650px){
 #cclg-compact .tools strong{display:none}
 #cclg-compact .tools label{flex:1 1 40%;font-size:11px}
 #cclg-compact .tools label :is(select,input:not([type=checkbox])){flex:1;width:65px}
 #cclg-compact .tools:first-child button{flex:1 1 29%;margin:0!important}
 #cclg-compact :is(.tools,.actions){gap:3px;padding:0!important}
 #cclg-compact .actions button{font-size:11px!important;margin:0!important}
 #cclg-compact .actions [role=status]{font-size:11px}
 #cclg-compact [data-display=qty] td>.matrix-rule-builder{display:none!important}
 #cclg-compact td>input{width:100%!important}#cclg-compact td>.matrix-rule-builder{margin:1px 0}}

</style>`;
export function fitMatrix(formulaScope,area,move=0,reveal=null){
 const box=area.closest("#cclg-compact"),body=area.querySelector("tbody");
 if(!box.querySelector(".more-matrix")){
  const tools=box.querySelector(".tools:nth-child(2)"),more=document.createElement("details");
  more.className="more-matrix";more.innerHTML="<summary>More filters &amp; calculation settings</summary><div></div>";
  for(const node of [...tools.children])if(!node.querySelector('[data-matrix-control="search"],[data-matrix-control="category"],[data-matrix-control="qtyFilter"],[data-matrix-control="display"]'))more.lastChild.append(node);
  tools.append(more);
  more.open=window.innerWidth>650;
  more.ontoggle=()=>{if(area.isConnected)fitMatrix(formulaScope,area)};
  const observer=new ResizeObserver(()=>{if(area.isConnected)fitMatrix(formulaScope,area);else observer.disconnect()});
  observer.observe(tools);
 }
 const rows=Array.from(body.rows),filter=formulaScope.qtyFilter;
 const current=reveal?.closest("tr");
 const matches=rows.filter(row=>{
  const positive=Array.from(row.querySelectorAll("[data-matrix-result],output")).some(el=>Number(el.value)>0);
  return filter==="all"||positive===(filter==="yes")||row===current||!!row.querySelector("input:invalid");
 });
 const counter=box.querySelector("[data-range]");
 counter.textContent=matches.length?"1–"+matches.length+" of "+matches.length:"No matching items";
 for(const row of rows)row.hidden=false;
 const height=Math.max(1,...rows.map(row=>row.getBoundingClientRect().height));
 const available=window.innerHeight-body.getBoundingClientRect().top-box.querySelector(".actions").getBoundingClientRect().height-38;
 const size=Math.max(1,Math.floor(available/height));
 const target=matches.indexOf(current);
 const last=Math.max(0,Math.ceil(matches.length/size)-1);
 const page=Math.max(0,Math.min(last,target>=0?Math.floor(target/size):Number(area.dataset.page||0)+move));
 area.dataset.page=page;
 const start=page*size,visible=new Set(matches.slice(start,start+size));
 for(const row of rows)row.hidden=!visible.has(row);
 if(matches.length)counter.textContent=(start+1)+"–"+(start+visible.size)+" of "+matches.length;
 box.querySelector("[data-step='-1']").disabled=!page;
 box.querySelector("[data-step='1']").disabled=page===last;
}
