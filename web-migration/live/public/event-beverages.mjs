// Event-local recipes contain quantities for ONE drink, never servings.
// The approved snapshot is resolved server-side before PO calculation.
const clean=v=>String(v??"").trim();
const nameKey=v=>clean(v).normalize("NFKC").toLowerCase().replace(/\s+/g," ");
const plain=(v,max)=>typeof v==="string"&&v.length<=max&&!/[\x00-\x1f<>]/.test(v);
const unitKey=v=>clean(v).toLowerCase();
const units={
 ml:["volume",1],millilitre:["volume",1],milliliter:["volume",1],l:["volume",1000],litre:["volume",1000],liter:["volume",1000],
 g:["mass",1],gram:["mass",1],grams:["mass",1],kg:["mass",1000],
 pcs:["count",1],pc:["count",1],each:["count",1],piece:["count",1],pieces:["count",1],unit:["count",1],units:["count",1]
};
export function convertRecipeQuantity(q,from,to){
 if(typeof q!=="number"||!Number.isFinite(q)||q<=0||q>10000)return null;
 const a=unitKey(from),b=unitKey(to);if(!a||!b)return null;
 if(a===b)return q;
 const x=units[a],y=units[b];if(!x||!y||x[0]!==y[0])return null;
 const result=q*x[1]/y[1];return Number.isFinite(result)&&result>0&&result<=10000?result:null;
}
export function normalizeEventRecipes(input,products,masterRecipes=[]){
 if(!Array.isArray(input)||input.length>30)throw Error("INVALID_EVENT_RECIPES");
 const ids=new Set(),names=new Set(masterRecipes.map(r=>nameKey(r.label||r.name))),byId=new Map(products.map(p=>[String(p.id),p]));
 return input.map(r=>{
  if(!r||typeof r!=="object"||Array.isArray(r)||Object.keys(r).some(k=>!["id","name","type","ingredients","garnish","glassware","notes"].includes(k)))throw Error("INVALID_EVENT_RECIPE");
  if(!/^[a-z0-9-]{1,64}$/i.test(r.id||"")||ids.has(r.id)||!plain(r.name,120)||!clean(r.name)||names.has(nameKey(r.name))||!["Cocktail","Mocktail"].includes(r.type)||!(typeof (r.notes||"")==="string"&&(r.notes||"").length<=400&&!/[\x00-\x08\x0b\x0c\x0e-\x1f<>]/.test(r.notes||"")))throw Error("INVALID_OR_DUPLICATE_EVENT_RECIPE");
  ids.add(r.id);names.add(nameKey(r.name));
  const used=new Set();
  const components=(rows,role,max)=>{
   if(!Array.isArray(rows)||rows.length>max)throw Error("INVALID_RECIPE_COMPONENTS");
   return rows.map(c=>{
    if(!c||typeof c!=="object"||Array.isArray(c)||Object.keys(c).some(k=>!["id","qty","unit"].includes(k)))throw Error("INVALID_RECIPE_COMPONENT");
    const p=byId.get(String(c.id));
    if(!p||p.role!==role||used.has(String(c.id)))throw Error("RECIPE_COMPONENT_NOT_AVAILABLE");
    if(r.type==="Mocktail"&&p.alcoholic)throw Error("ALCOHOL_IN_MOCKTAIL");
    const q=convertRecipeQuantity(c.qty,c.unit,p.unit);
    if(q===null||role==="glassware"&&(!Number.isSafeInteger(q)||q!==1))throw Error("INVALID_RECIPE_UNIT_OR_QUANTITY");
    used.add(String(c.id));return {id:String(c.id),qty:q,unit:p.unit};
   });
  };
  const ingredients=components(r.ingredients,"ingredient",40),garnish=components(r.garnish,"garnish",15),glassware=components(r.glassware,"glassware",1);
  if(!ingredients.length||glassware.length!==1)throw Error("RECIPE_INGREDIENT_AND_GLASS_REQUIRED");
  return {id:r.id,name:clean(r.name),type:r.type,ingredients,garnish,glassware,notes:clean(r.notes)};
 });
}
export function calculationRecipes(recipes){
 return (recipes||[]).map(r=>({name:r.name,category:r.type,eventRecipeId:r.id,ingredients:[...r.ingredients,...r.garnish,...r.glassware]}));
}
export function mountEventBeverages({host,products,masterRecipes=[],initial=[],editable=true,onChange=()=>{},typeHosts=null}){
 const doc=host.ownerDocument,el=(tag,t)=>{const n=doc.createElement(tag);if(t!==undefined)n.textContent=t;return n;};
 let rows=structuredClone(initial),dialog=null;const panels=typeHosts?Object.entries(typeHosts):[["",host]];
 const btn=(label,title,fn)=>{const b=el("button",label);b.type="button";b.title=title;b.setAttribute("aria-label",title);b.dataset.menuViewOnly="yes";b.onclick=fn;return b;};
 function render(){
  for(const [kind,target] of panels){
   const table=el("table"),head=table.createTHead().insertRow(),body=table.createTBody();table.className="ops-custom-beverage-table";
   for(const label of ["Custom "+(kind?kind.toLowerCase():"drink"),"Recipe · per drink",""])head.append(el("th",label));
   for(const r of rows.filter(r=>!kind||r.type===kind)){
    const tr=body.insertRow();tr.insertCell().textContent=r.name+(kind?"":" · "+r.type);
    tr.insertCell().textContent=[...r.ingredients,...r.garnish,...r.glassware].map(c=>(products.find(p=>String(p.id)===String(c.id))?.label||"Unmapped "+c.id)+" "+c.qty+" "+c.unit).join(" · ");
    const actions=tr.insertCell();
    if(editable)actions.append(btn("✎","Edit "+r.name,()=>edit(r,kind,target)),btn("×","Remove "+r.name,()=>{if(!doc.defaultView.confirm("Remove this event recipe? Approved orders remain unchanged."))return;rows=rows.filter(x=>x!==r);render();onChange();}));
   }
   if(editable){const tr=body.insertRow(),cell=tr.insertCell();cell.colSpan=3;cell.append(btn("+",kind?"Add custom "+kind.toLowerCase():"Add custom cocktail or mocktail",()=>{if(rows.length<30)edit(null,kind,target);}),el("small"," Add custom "+(kind?kind.toLowerCase():"drink")+" · event only"));}
   else if(!body.rows.length){const cell=body.insertRow().insertCell();cell.colSpan=3;cell.textContent="No custom drinks selected.";}
   const hint=el("small","Recipe quantities are per drink; OPS enters servings in Drinks PO. Custom drinks are additional to package selections.");
   hint.className="ops-work-note";target.replaceChildren(table,hint);
  }
 }
 function edit(original,fixedType="",target=host){
  if(!editable||dialog)return;
  const r=structuredClone(original||{id:doc.defaultView.crypto.randomUUID(),name:"",type:fixedType||"Cocktail",ingredients:[],garnish:[],glassware:[],notes:""});
  dialog=el("dialog");dialog.className="ops-event-beverage-dialog";dialog.addEventListener("click",e=>e.stopPropagation());dialog.addEventListener("change",e=>e.stopPropagation());const title=el("strong",(original?"Edit ":"Add ")+(fixedType||"custom drink")+" recipe"),body=el("div"),err=el("p");err.setAttribute("role","alert");err.className="ops-timing-warning";
  const details=el("div");details.className="ops-recipe-inline-details";body.append(details);const field=(label,control,parent=details)=>{const l=el("label",label);l.append(control);parent.append(l);return control;};
  const name=field("Drink name",el("input"));name.maxLength=120;name.value=r.name;
  const type=field("Type",el("select"));for(const v of ["Cocktail","Mocktail"]){const o=el("option",v);o.value=v;type.append(o);}type.value=r.type;type.disabled=!!fixedType;
  const sections=el("table");sections.className="ops-custom-recipe-components";const header=sections.createTHead().insertRow();for(const label of ["Component","Search","Product","Qty / drink","Unit",""])header.append(el("th",label));body.append(sections);
  const editors=[];
  for(const [key,role,label] of [["ingredients","ingredient","Ingredients · per drink"],["garnish","garnish","Garnish · per drink"],["glassware","glassware","Glassware · one per drink"]]){
   const table=sections.createTBody(),controls=[],heading=table.insertRow(),head=heading.insertCell();head.colSpan=6;head.className="ops-recipe-component-heading";head.textContent=label;
   const add=(prior={})=>{
    const row=table.insertRow();
    const search=el("input");search.type="search";search.placeholder="Search "+role;search.setAttribute("aria-label",label+" search");
    const pick=el("select");pick.setAttribute("aria-label",label+" product");
    const qty=el("input");qty.type="number";qty.step="any";qty.min="0.0001";qty.max="10000";qty.value=prior.qty??(role==="glassware"?1:"");qty.setAttribute("aria-label","Quantity per single drink");qty.readOnly=role==="glassware";
    const unit=el("input");unit.readOnly=true;unit.setAttribute("aria-label","Master unit");
    const refresh=(selected=pick.value)=>{pick.replaceChildren();const blank=el("option","Choose product");blank.value="";pick.append(blank);const q=search.value.toLowerCase();for(const p of products.filter(p=>p.role===role&&(type.value!=="Mocktail"||!p.alcoholic||String(p.id)===String(selected))&&(p.label.toLowerCase().includes(q)||String(p.id)===String(selected)))){const o=el("option",p.label+(p.alcoholic?" · Alcohol":""));o.value=String(p.id);pick.append(o);}pick.value=String(selected||"");unit.value=products.find(p=>String(p.id)===pick.value)?.unit||"";};
    refresh(prior.id);search.oninput=()=>refresh();pick.onchange=()=>refresh();
    const control={row,pick,qty,unit,refresh};controls.push(control);for(const value of [label.split(" · ")[0],search,pick,qty,unit,btn("×","Remove component",()=>{controls.splice(controls.indexOf(control),1);row.remove();})]){const cell=row.insertCell();if(typeof value==="string")cell.textContent=value;else cell.append(value);}if(table.querySelector("[data-recipe-add]"))table.append(table.querySelector("[data-recipe-add]"));
   };
   for(const item of r[key])add(item);
   if(!r[key].length&&(role==="ingredient"||role==="glassware"))add();
   if(role!=="glassware"){const tr=table.insertRow();tr.dataset.recipeAdd="";const td=tr.insertCell();td.colSpan=6;td.append(btn("+","Add "+role,()=>{if(controls.length<(role==="ingredient"?40:15))add();}));}
   editors.push({key,controls});
  }
  type.onchange=()=>editors.forEach(e=>e.controls.forEach(c=>c.refresh()));
  const notes=field("Preparation instructions",el("textarea"),body);notes.rows=2;notes.maxLength=400;notes.value=r.notes;
  const footer=el("div");footer.className="ops-work-actions";
  const close=()=>dialog?.close();
  footer.append(btn("Apply","Apply recipe",()=>{try{
   const next={...r,name:name.value.trim(),type:type.value,notes:notes.value.trim()};
   for(const e of editors)next[e.key]=e.controls.map(c=>({id:c.pick.value,qty:Number(c.qty.value),unit:c.unit.value}));
   const proposed=original?rows.map(x=>x===original?next:x):[...rows,next];
   rows=normalizeEventRecipes(proposed,products,masterRecipes);close();render();onChange();
  }catch(e){err.textContent=e.message.replaceAll("_"," ");}}),btn("Cancel","Cancel editing",close));
  dialog.append(title,body,err,footer);target.append(dialog);dialog.addEventListener("close",()=>{dialog.remove();dialog=null;},{once:true});dialog.showModal();
 }
 render();return ()=>structuredClone(rows);
}

/** Draft-only Planner editor. Commercial release remains gated by the server. */
export function mountAlcoholServiceEditor({host,sessions=[],products=[],recipes=[],initial=null,collectCustom=()=>[],onChange=()=>{},editable=true}){
 const doc=host.ownerDocument,el=(tag,text)=>{const node=doc.createElement(tag);if(text!==undefined)node.textContent=text;return node;};
 const names=[...new Set(sessions.map(s=>typeof s==="string"?s:s.name))];
 const shared=names.filter(n=>["Reception","Dinner"].includes(n));
 const sources=[["ragasaan","Ragasaan"],["client","Client"],["external","External supplier"],["none","No alcohol"]];
 const select=(options,value)=>{const node=el("select");for(const [id,label] of options){const option=el("option",label);option.value=id;node.append(option);}node.value=value;return node;};
 const label=(name,control)=>{const node=el("label",name+" ");node.append(control);return node;};
 const btn=(text,fn)=>{const node=el("button",text);node.type="button";node.dataset.menuViewOnly="yes";node.onclick=fn;return node;};
 const details=el("details");details.className="dp-event-package-settings";details.open=!!initial;
 details.append(el("summary","Alcohol supply / cocktail & mocktail allowance"));
 const enabled=el("input");enabled.type="checkbox";enabled.checked=!!initial;enabled.disabled=!editable||!!initial;
 details.append(label("Configure event-wide service",enabled));
 const body=el("div");body.hidden=!enabled.checked;details.append(body);
 const note=el("small","Shared Reception / Dinner: "+(shared.join(" / ")||"none")+" · OPS enters servings in Drinks PO. Draft configuration only; release is blocked until integration passes.");
 body.append(note);
 const table=el("table");table.className="ops-work-table";const cell=(row,content)=>{const td=row.insertCell();if(typeof content==="string")td.textContent=content;else td.append(content);return td;};
 const h=table.createTHead().insertRow();for(const t of ["Setting","Selection"])h.append(el("th",t));
 const tbody=table.createTBody(),row=(name,value)=>{const tr=tbody.insertRow();cell(tr,name);cell(tr,value);};
 const source=select(sources,initial?.source||"client");source.setAttribute("aria-label","Default alcohol supplier");row("Alcohol supply",source);
 const exceptions=[];
 const early=el("div");for(const meal of names.filter(n=>["Breakfast","Lunch"].includes(n))){const box=el("input");box.type="checkbox";box.checked=!!initial?.earlyExceptions?.includes(meal);exceptions.push([meal,box]);early.append(label(meal,box));}if(exceptions.length)row("Early meal exceptions",early);
 const cocktails=new Set(["cocktail","cocktails","vodka","gin","whisky","whiskey","rum","tequila","martini","bubbly","pimms"]);
 const kinds=[["Cocktail","cocktailMax","cocktails",r=>cocktails.has(String(r.category||"").trim().toLowerCase())],["Mocktail","mocktailMax","mocktails",r=>["mocktail","mocktails","indian drink","indian drinks"].includes(String(r.category||"").trim().toLowerCase())]];
 const recipeControls=[];
 for(const [type,maxKey,listKey,match] of kinds){
  const wrap=el("div"),max=el("input");max.type="number";max.min="0";max.max="30";max.step="1";max.value=String(initial?.[maxKey]??0);max.setAttribute("aria-label",type+" maximum choices");
  const search=el("input");search.type="search";search.placeholder="Search "+type.toLowerCase()+" recipes";search.setAttribute("aria-label",search.placeholder);
  const pool=recipes.filter(match).sort((a,b)=>String(a.label).localeCompare(String(b.label)));
  const chosen=new Set(initial?.[listKey]||[]),list=el("div"),count=el("small");list.style.maxHeight="160px";list.style.overflow="auto";
  const render=()=>{
   const custom=collectCustom().filter(r=>r.type===type).length,limit=Number(max.value),total=chosen.size+custom;
   count.textContent=total+" / "+max.value+" selected"+(custom?" (including "+custom+" custom)":"");
   list.replaceChildren();
   const q=search.value.trim().toLowerCase();
   for(const recipe of pool.filter(r=>chosen.has(r.id)||String(r.label).toLowerCase().includes(q))){
    const box=el("input");box.type="checkbox";box.checked=chosen.has(recipe.id);box.disabled=!editable||!box.checked&&(!Number.isInteger(limit)||total>=limit);
    box.onchange=()=>{if(box.checked)chosen.add(recipe.id);else chosen.delete(recipe.id);render();onChange();};
    const entry=label(recipe.label,box);entry.style.display="block";list.append(entry);
   }
   if(!list.children.length)list.append(el("small","No matching recipes."));
   const missing=[...chosen].filter(id=>!pool.some(r=>r.id===id));if(missing.length)list.append(el("small","A saved recipe is no longer in the master. Review before saving."));
  };
  max.oninput=()=>{render();onChange();};search.oninput=render;
  wrap.append(label("Maximum",max),search,count,list);row(type+" choices",wrap);
  const customSlot=el("div");customSlot.className="dp-service-custom-slot";wrap.append(customSlot);
  recipeControls.push({type,maxKey,listKey,max,chosen,render,customSlot});render();
 }
 row("Cocktail service pricing","Included in soft drinks package");
 body.append(table);
 const overrides=el("table");overrides.className="ops-work-table";
 const oh=overrides.createTHead().insertRow();for(const t of ["Alcohol product","Supplied by",""])oh.append(el("th",t));
 const ob=overrides.createTBody(),overrideControls=[];
 const alcoholProducts=products.filter(p=>p.alcoholic===true).sort((a,b)=>String(a.label).localeCompare(String(b.label)));
 function addOverride(prior={}){
  const tr=ob.insertRow(),product=select([["","Choose product"],...alcoholProducts.map(p=>[String(p.id),p.label])],prior.productId||"");
  if(prior.productId&&!product.value){const missing=el("option","Unavailable product · review");missing.value=prior.productId;product.append(missing);product.value=prior.productId;}
  product.setAttribute("aria-label","Override alcohol product");
  const supply=select(sources,prior.source||"ragasaan");supply.setAttribute("aria-label","Product supply responsibility");
  const entry={product,supply,tr};overrideControls.push(entry);cell(tr,product);cell(tr,supply);cell(tr,btn("×",()=>{overrideControls.splice(overrideControls.indexOf(entry),1);tr.remove();onChange();}));
  product.onchange=supply.onchange=onChange;
 }
 for(const item of initial?.overrides||[])addOverride(item);
 const add=btn("+ Product override",()=>{if(overrideControls.length<200){addOverride();onChange();}});
 body.append(el("strong","Individual alcohol product overrides"),overrides,add);
 enabled.onchange=()=>{body.hidden=!enabled.checked;onChange();};source.onchange=onChange;
 for(const [,box] of exceptions)box.onchange=onChange;
 if(!editable){for(const control of body.querySelectorAll("input,select,button"))control.disabled=true;}
 host.append(details);
 return {enabled:()=>enabled.checked,lockEnabled:()=>{enabled.disabled=true;},customSlots:Object.fromEntries(recipeControls.map(r=>[r.type,r.customSlot])),canShowCustom(type){return enabled.checked&&(shared.length>0||exceptions.some(([,box])=>box.checked))&&(type!=="Cocktail"||source.value!=="none"||overrideControls.some(r=>r.product.value&&r.supply.value!=="none"));},refresh:()=>{for(const r of recipeControls){r.render();const n=Number(r.max.value),total=r.chosen.size+collectCustom().filter(x=>x.type===r.type).length;for(const b of r.customSlot.querySelectorAll("button"))if(b.getAttribute("aria-label")?.startsWith("Add custom"))b.disabled=!editable||total>=n||!Number.isInteger(n);}},collect(){
  if(!enabled.checked)return undefined;
  const values={source:source.value,earlyExceptions:exceptions.filter(([,box])=>box.checked).map(([meal])=>meal),overrides:overrideControls.map(r=>({productId:r.product.value,source:r.supply.value}))};
  for(const r of recipeControls){
   const n=Number(r.max.value);if(!r.max.value.trim()||!Number.isInteger(n)||n<0||n>30)throw Error("Enter a maximum between 0 and 30.");
   values[r.maxKey]=n;values[r.listKey]=[...r.chosen];
  }
  if(values.overrides.some(r=>!r.productId||r.source===values.source)||new Set(values.overrides.map(r=>r.productId)).size!==values.overrides.length)throw Error("Review alcohol product overrides: select unique products and a different supply source.");
  return values;
 }};
}

// Standalone browser function: the public portal embeds its source in a nonce
// protected script. Never includes purchase costs, ingredients or supply rules.
export function renderClientAlcoholChoices(root,model,{initial=null,readOnly=false}={}){
 const doc=root.ownerDocument,el=(tag,text)=>{const n=doc.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
 root.replaceChildren();
 root.append(el("h3","Your cocktail and mocktail choices"),el("p","Shared service: "+(model.sessions.join(" / ")||"Not configured")+". Select up to the allowance set by your planner. Your selections are requests until reviewed."));
 const groups=[];
 for(const [key,title] of [["cocktails","Cocktails"],["mocktails","Mocktails"]]){
  const group=model[key],chosen=new Set(initial?.[key]??group.selected);
  const section=el("section");section.className="selection-panel";
  const header=el("h3",title),status=el("p"),search=el("input"),list=el("div");
  status.setAttribute("aria-live","polite");search.type="search";search.placeholder="Search "+title.toLowerCase();search.setAttribute("aria-label",search.placeholder);
  section.append(header,status);
  if(group.custom.length)section.append(el("p","Planner-selected custom drinks: "+group.custom.join(", ")));
  if(!readOnly)section.append(search);
  section.append(list);root.append(section);
  function render(){
   const count=chosen.size+group.custom.length;status.textContent=count+" of "+group.maximum+" maximum selected";
   list.replaceChildren();const q=search.value.trim().toLowerCase();
   for(const item of group.options){
    if(readOnly&&!chosen.has(item.id)||!readOnly&&!chosen.has(item.id)&&!item.label.toLowerCase().includes(q))continue;
    const label=el("label"),box=el("input");box.type="checkbox";box.checked=chosen.has(item.id);
    box.disabled=readOnly||!box.checked&&count>=group.maximum;
    box.onchange=()=>{if(box.checked){if(chosen.size+group.custom.length<group.maximum)chosen.add(item.id);}else chosen.delete(item.id);render();};
    label.append(box,doc.createTextNode(" "+item.label));list.append(label);
   }
   if(!list.children.length)list.append(el("small",readOnly?"No selections.":"No matching choices."));
  }
  search.oninput=render;render();groups.push({key,group,chosen});
 }
 return ()=>{
  const values={};
  for(const {key,group,chosen} of groups){
   if(chosen.size+group.custom.length>group.maximum||[...chosen].some(id=>!group.options.some(r=>r.id===id)))throw Error("Review drink choices against the current allowance.");
   values[key]=group.options.filter(r=>chosen.has(r.id)).map(r=>r.id);
  }
  return groups.some(({key,group})=>values[key].length!==group.selected.length||values[key].some(id=>!group.selected.includes(id)))?values:undefined;
 };
}
