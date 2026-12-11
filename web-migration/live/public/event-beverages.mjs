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
export function mountEventBeverages({host,products,masterRecipes=[],initial=[],editable=true,onChange=()=>{}}){
 const doc=host.ownerDocument,el=(tag,t)=>{const n=doc.createElement(tag);if(t!==undefined)n.textContent=t;return n;};
 let rows=structuredClone(initial),dialog=null;const list=el("div"),heading=el("div"),status=el("small");heading.className="ops-arrangement-head";heading.append(el("strong","Additional Beverages · Single-drink recipes"));status.className="ops-work-note";status.setAttribute("role","status");host.replaceChildren(heading,list,status);
 const btn=(label,title,fn)=>{const b=el("button",label);b.type="button";b.title=title;b.setAttribute("aria-label",title);b.onclick=fn;return b;};
 function render(){
  list.replaceChildren();
  for(const r of rows){
   const row=el("div"),desc=el("div");row.className="ops-event-beverage-row";
   desc.append(el("strong",r.name+" · "+r.type),el("small",[...r.ingredients,...r.garnish,...r.glassware].map(c=>(products.find(p=>String(p.id)===String(c.id))?.label||"Unmapped "+c.id)+" "+c.qty+" "+c.unit).join(" · ")));row.append(desc);
   if(editable)row.append(btn("✎","Edit "+r.name,()=>edit(r)),btn("×","Remove "+r.name,()=>{if(!doc.defaultView.confirm("Remove this event recipe? Approved orders remain unchanged."))return;rows=rows.filter(x=>x!==r);render();onChange();}));
   list.append(row);
  }
  if(!rows.length)list.append(el("p","No event-specific recipes."));
 }
 function edit(original){
  if(!editable||dialog)return;
  const r=structuredClone(original||{id:doc.defaultView.crypto.randomUUID(),name:"",type:"Cocktail",ingredients:[],garnish:[],glassware:[],notes:""});
  dialog=el("dialog");dialog.className="ops-event-beverage-dialog";const title=el("strong",original?"Edit single-drink recipe":"Add single-drink recipe"),body=el("div"),err=el("p");err.setAttribute("role","alert");err.className="ops-timing-warning";
  const field=(label,control)=>{const l=el("label",label);l.append(control);body.append(l);return control;};
  const name=field("Drink name",el("input"));name.maxLength=120;name.value=r.name;
  const type=field("Type",el("select"));for(const v of ["Cocktail","Mocktail"]){const o=el("option",v);o.value=v;type.append(o);}type.value=r.type;
  const sections=el("div");body.append(sections);
  const editors=[];
  for(const [key,role,label] of [["ingredients","ingredient","Ingredients · per drink"],["garnish","garnish","Garnish · per drink"],["glassware","glassware","Glassware · one per drink"]]){
   const section=el("section"),table=el("div"),controls=[];section.className="ops-arrangement-card";section.append(el("h4",label),table);sections.append(section);
   const add=(prior={})=>{
    const row=el("div");row.className="ops-event-recipe-component";
    const search=el("input");search.type="search";search.placeholder="Search "+role;search.setAttribute("aria-label",label+" search");
    const pick=el("select");pick.setAttribute("aria-label",label+" product");
    const qty=el("input");qty.type="number";qty.step="any";qty.min="0.0001";qty.max="10000";qty.value=prior.qty??(role==="glassware"?1:"");qty.setAttribute("aria-label","Quantity per single drink");qty.readOnly=role==="glassware";
    const unit=el("input");unit.readOnly=true;unit.setAttribute("aria-label","Master unit");
    const refresh=(selected=pick.value)=>{pick.replaceChildren();const blank=el("option","Choose product");blank.value="";pick.append(blank);const q=search.value.toLowerCase();for(const p of products.filter(p=>p.role===role&&(type.value!=="Mocktail"||!p.alcoholic||String(p.id)===String(selected))&&(p.label.toLowerCase().includes(q)||String(p.id)===String(selected)))){const o=el("option",p.label+(p.alcoholic?" · Alcohol":""));o.value=String(p.id);pick.append(o);}pick.value=String(selected||"");unit.value=products.find(p=>String(p.id)===pick.value)?.unit||"";};
    refresh(prior.id);search.oninput=()=>refresh();pick.onchange=()=>refresh();
    const control={row,pick,qty,unit,refresh};controls.push(control);row.append(search,pick,qty,unit,btn("×","Remove component",()=>{controls.splice(controls.indexOf(control),1);row.remove();}));table.append(row);
   };
   for(const item of r[key])add(item);
   if(!r[key].length&&(role==="ingredient"||role==="glassware"))add();
   if(role!=="glassware")section.append(btn("+","Add "+role,()=>{if(controls.length<(role==="ingredient"?40:15))add();}));
   editors.push({key,controls});
  }
  type.onchange=()=>editors.forEach(e=>e.controls.forEach(c=>c.refresh()));
  const notes=field("Preparation instructions",el("textarea"));notes.rows=2;notes.maxLength=400;notes.value=r.notes;
  const footer=el("div");footer.className="ops-work-actions";
  const close=()=>dialog?.close();
  footer.append(btn("Apply","Apply recipe",()=>{try{
   const next={...r,name:name.value.trim(),type:type.value,notes:notes.value.trim()};
   for(const e of editors)next[e.key]=e.controls.map(c=>({id:c.pick.value,qty:Number(c.qty.value),unit:c.unit.value}));
   const proposed=original?rows.map(x=>x===original?next:x):[...rows,next];
   rows=normalizeEventRecipes(proposed,products,masterRecipes);close();render();onChange();
  }catch(e){err.textContent=e.message.replaceAll("_"," ");}}),btn("Cancel","Cancel editing",close));
  dialog.append(title,body,err,footer);host.append(dialog);dialog.addEventListener("close",()=>{dialog.remove();dialog=null;},{once:true});dialog.showModal();
 }
 if(editable)heading.append(btn("+","Add cocktail or mocktail",()=>{if(rows.length<30)edit();}));
 status.textContent="Per-drink ingredients only. OPS confirms servings during Drinks PO creation.";
 render();return ()=>structuredClone(rows);
}
