/* Food Recipe Book reads ms_dishes (Menu Studio canonical dish IDs).
   Menu collections hold references, never copied dish/allergen values. */
import {loadDocumentStyles} from "./document-export.mjs";
// Both Dish Master screens share one category-grouped, revision-safe spreadsheet view.
export function dishGridGroups(rows,category=""){
 const groups=new Map();
 for(const d of rows){const name=d.category||"Uncategorised";if(category&&name!==category)continue;if(!groups.has(name))groups.set(name,[]);groups.get(name).push(d);}
 return [...groups].sort(([a],[b])=>a.localeCompare(b,"en-GB")).map(([category,items])=>({category,items:items.slice().sort((a,b)=>String(a.subcategory||"").localeCompare(String(b.subcategory||""),"en-GB")||String(a.name||"").localeCompare(String(b.name||""),"en-GB")||String(a.id).localeCompare(String(b.id)))}));
}
export function renderDishGrid(rows,{canEdit=false,canDelete=false,onSave,onDelete,toolbarHost=null,onEditing=()=>{}}={}){
 const make=(tag,value)=>{const e=document.createElement(tag);if(value!=null)e.textContent=String(value);return e;};
 const btn=(label,fn)=>{const b=make("button",label);b.type="button";b.className="secondary";b.addEventListener("click",fn);return b;};
 const root=make("section"),toolbar=make("div"),category=make("select"),pageText=make("small"),region=make("div"),notice=make("p");
 root.className="dish-master-grid";toolbar.className="ops-work-actions dish-grid-toolbar";region.className="dish-grid-scroll";region.style.overflowX="auto";notice.className="dish-grid-notice";notice.setAttribute("role","status");
 const iconButton=(symbol,label,fn)=>{const b=btn(symbol,fn);b.title=label;b.setAttribute("aria-label",label);b.classList.add("dish-grid-icon");return b;};
 category.setAttribute("aria-label","Dish category");category.append(new Option("All categories",""));
 for(const g of dishGridGroups(rows))category.append(new Option(g.category+" ("+g.items.length+")",g.category));
 let page=0,editing="",busy=false;const size=100;
 const cols=[["name","Dish name"],["category","Category"],["subcategory","Subcategory"],["desc","Description"],["dietaryType","Dietary"],["allergens","Allergens"],["mayContain","May contain"],["additionalDietaryLabels","Additional dietary labels"],["otherDietaryDetails","Dietary notes"]];
 const arrayFields=new Set(["allergens","mayContain","additionalDietaryLabels"]);
 const value=(d,k)=>arrayFields.has(k)?(d[k]||[]).join(", "):String(d[k]??"");
 const previous=iconButton("‹","Previous page",()=>{if(!editing&&!busy){page--;draw();}}),next=iconButton("›","Next page",()=>{if(!editing&&!busy){page++;draw();}});
 toolbar.append(category,previous,pageText,next);if(toolbarHost){toolbarHost.replaceChildren(toolbar);root.append(notice,region);}else root.append(toolbar,notice,region);
 category.addEventListener("change",()=>{if(editing||busy)return;page=0;draw();});
 function draw(){
  region.replaceChildren();const groups=dishGridGroups(rows,category.value),total=groups.reduce((sum,g)=>sum+g.items.length,0),pages=Math.max(1,Math.ceil(total/size));page=Math.max(0,Math.min(page,pages-1));
  pageText.textContent=total+" dishes · Page "+(page+1)+" of "+pages;previous.disabled=!!editing||busy||page===0;next.disabled=!!editing||busy||page+1>=pages;category.disabled=!!editing||busy;
  const table=make("table");table.className="dish-grid-table";table.style.cssText="border-collapse:collapse;width:100%;min-width:1160px;font-size:12px;text-align:left;";const head=make("thead"),hr=make("tr");
  for(const label of ["#",...cols.map(x=>x[1]),"Actions"]){const th=make("th",label);th.scope="col";th.style.cssText="position:sticky;top:0;background:var(--panel,#fff);border:1px solid #b7c0ca;padding:5px;white-space:nowrap;";hr.append(th);}
  head.append(hr);table.append(head);let index=0;
  const cell=(v)=>{const td=make("td",v);td.style.cssText="border:1px solid #b7c0ca;padding:4px 6px;vertical-align:top;";return td;};
  for(const group of groups){
   const offset=index;index+=group.items.length;const visible=group.items.slice(Math.max(0,page*size-offset),Math.max(0,Math.min(group.items.length,(page+1)*size-offset)));
   if(!visible.length)continue;
   const body=make("tbody"),heading=make("tr"),th=make("th",group.category+" · "+group.items.length+" dishes");th.colSpan=cols.length+2;th.scope="rowgroup";th.style.cssText="background:#e1e9f4;color:#18263b;text-align:left;padding:6px;border:1px solid #b7c0ca;";heading.append(th);body.append(heading);
   visible.forEach((d,i)=>{
    const row=make("tr"),active=editing===d.id,inputs={};row.toggleAttribute("data-dish-editing",active);row.append(cell(offset+Math.max(0,page*size-offset)+i+1));
    for(const [key,label] of cols){
     const td=cell(active?"":key==="dietaryType"?(value(d,key)||"not_specified").replaceAll("_"," "):value(d,key));
     if(active){let input;if(key==="dietaryType"){input=make("select");for(const v of ["not_specified","vegetarian","vegan"])input.append(new Option(v.replaceAll("_"," "),v));input.value=d[key]||"not_specified";}else{input=make(key==="desc"||arrayFields.has(key)?"textarea":"input");if(input.tagName==="TEXTAREA")input.rows=2;input.value=value(d,key);input.maxLength=key==="name"?180:key==="category"||key==="subcategory"?100:key==="otherDietaryDetails"?400:3000;}input.setAttribute("aria-label",label+" for "+d.name);input.style.cssText="width:100%;min-width:0;box-sizing:border-box;font:inherit;";input.disabled=busy;inputs[key]=input;td.append(input);}
     if(!active&&canEdit&&onSave){td.title="Double-click to edit "+label;td.ondblclick=()=>{if(!editing&&!busy){editing=d.id;onEditing(true);draw();const target=region.querySelector("[data-dish-editing] [aria-label="+JSON.stringify(label+" for "+d.name)+"]");target?.focus();}};}
     row.append(td);
    }
    const actions=cell("");actions.className="dish-grid-actions";actions.style.whiteSpace="nowrap";
    if(active){
     actions.append(iconButton("✓","Save "+d.name,async()=>{
      if(busy)return;const dish={...d};for(const [key] of cols)dish[key]=arrayFields.has(key)?inputs[key].value.split(/[,;\n]/).map(x=>x.trim()).filter(Boolean):inputs[key].value.trim();
      if(!dish.name||!dish.category){notice.textContent="Dish name and category are required.";return;}
      busy=true;for(const control of row.querySelectorAll("button,input,textarea,select"))control.disabled=true;
      try{await onSave(d,dish);editing="";onEditing(false);notice.textContent="Dish saved.";if(root.isConnected)draw();}
      catch(e){notice.textContent=e.message||"Dish could not be saved.";for(const control of row.querySelectorAll("button,input,textarea,select"))control.disabled=false;}
      finally{busy=false;if(root.isConnected&&!editing)draw();}
     }),iconButton("×","Cancel editing "+d.name,()=>{if(!busy){editing="";onEditing(false);notice.textContent="";draw();}}));
    }else{
     if(canEdit&&onSave){const edit=iconButton("✎","Edit "+d.name,()=>{if(!editing&&!busy){editing=d.id;onEditing(true);notice.textContent="Editing "+d.name;draw();region.querySelector("[data-dish-editing] input")?.focus();}});edit.disabled=!!editing||busy;actions.append(edit);}
     if(canDelete&&onDelete){const del=iconButton("🗑","Archive "+d.name,async()=>{if(editing||busy||!window.confirm("Delete "+d.name+" from the active Dish Master? It will be archived; historical event menu copies remain."))return;busy=true;del.disabled=true;try{await onDelete(d);notice.textContent="Dish archived.";}catch(e){notice.textContent=e.message||"Dish could not be deleted.";}finally{busy=false;if(root.isConnected)draw();}});del.disabled=!!editing||busy;actions.append(del);}
     if(!canEdit&&!canDelete)actions.append(make("small","View only"));
    }
    row.append(actions);body.append(row);
   });
   table.append(body);
  }
  if(total)region.append(table);else region.append(make("p","No dishes match this category."));
 }
 draw();return root;
}

// Decorative styles do not change menu identity, recipe links or printed allergen rules.
export const foodCardThemes=[
 {name:"Ivory & Gold",ink:"#30291f",accent:"#b5904b",paper:"#fffaf0",pattern:"fan"},
 {name:"Peacock",ink:"#125a59",accent:"#ae7b32",paper:"#e9f6f2",pattern:"fan"},
 {name:"Marigold",ink:"#984415",accent:"#d09a2d",paper:"#fff4df",pattern:"petal"},
 {name:"Royal Plum",ink:"#593570",accent:"#b28a51",paper:"#f5edf9",pattern:"arch"},
 {name:"Sapphire",ink:"#254e86",accent:"#b49a66",paper:"#eaf1fb",pattern:"diamond"},
 {name:"Rose Garden",ink:"#913f59",accent:"#b28a51",paper:"#fceef0",pattern:"petal"},
 {name:"Olive",ink:"#4e682d",accent:"#b09353",paper:"#f1f5e6",pattern:"arch"}
];
export function foodCardTheme(menu,selection="Ivory & Gold"){
 const chosen=foodCardThemes.find(t=>t.name===selection);if(chosen)return chosen;
 const key=String(menu.code||menu.id||menu.title||"");let hash=0;for(const char of key)hash=(Math.imul(hash,31)+char.codePointAt(0))>>>0;
 return foodCardThemes[1+hash%(foodCardThemes.length-1)];
}
export function cardDeclaration(row,lookup,workbook){
 const d=lookup.get(row.dishId);
 if(!d||(workbook&&!["Exact Match","Admin confirmed"].includes(row.matchStatus)))return "Link pending — verify allergens";
 const clean=a=>[...new Set((Array.isArray(a)?a:[]).map(v=>String(v).trim()).filter(v=>v&&!/^[-–—]+$/.test(v)))].join(", ");
 const may=clean(d.mayContain);
 return (clean(d.allergens)||"Allergens unconfirmed — verify")+(may?" · MC: "+may:"");
}
export function setCardNote(note,value){
 const [main,...may]=value.split(" · MC: ");
 note.replaceChildren();
 const part=(text,color)=>{
  const span=note.ownerDocument.createElement("span");
  span.className=color==="#8b1e20"?"food-declared":"food-precaution";span.style.color=color;span.textContent=text;note.append(span);
 };
 part(" · "+main,"#8b1e20");
 if(may.length)part(" · MC: "+may.join(" · MC: "),"#704600");
}
const cardKey="MC = may contain. Check missing information with the catering team.";
export function renderFoodGuestPreview(win,menu,theme=foodCardTheme(menu)){
 win.opener=null;const doc=win.document;doc.title=menu.title;
 doc.documentElement.dataset.foodCardTheme=theme.name;
 const make=(tag,text)=>{const el=doc.createElement(tag);el.textContent=text;return el;};
 const print=make("button","Print / Save PDF"),status=make("p","");status.className="food-print-status";status.setAttribute("role","status");
 print.disabled=true;print.onclick=()=>win.print();
 const page=make("main",""),header=make("header","");header.append(make("small","RAGASAAN"),make("h1",menu.title));page.append(header);
 let last="";for(const r of menu.dishes){const group=[r.section,r.subsection].filter(Boolean).join(" · ");if(group&&group!==last)page.append(make("h2",group));last=group;const line=make("p",r.name);if(r.photo){const img=doc.createElement("img");img.src="/tasting-photo/"+r.photo;img.alt=r.name;img.style.cssText="display:block;width:120px;height:auto";line.prepend(img);}if(r.cardNote){const note=make("small","");setCardNote(note,r.cardNote);line.append(note);}page.append(line);}
 if(menu.dishes.some(r=>r.cardNote))header.append(make("small",cardKey));
 doc.body.append(print,status,page);loadDocumentStyles(win,"/food-card-print.css",()=>{print.disabled=false;},()=>{status.textContent="Print styling could not load. Close and reopen this preview.";});
}
// The menu and Recipe Book share the same stored recipe, not a separate copy.
export function makeDrinkRecipeCard(item,say=()=>{}){
 const make=(tag,text)=>{const el=document.createElement(tag);if(text!=null)el.textContent=String(text);return el;};
 const card=make("article");card.className="recipe-card drink-recipe-card";
 const head=make("div");head.className="recipe-card-head";const text=make("div");text.append(make("h3",item.name),make("small",item.category));head.append(text);
 if(item.photo?.path){const img=make("img");img.src=item.photo.path;img.loading="lazy";img.decoding="async";img.alt=(item.photo.reference?"Reference photo for ":item.photo.illustration?"AI illustration for ":"")+item.name;head.prepend(img);}
 card.append(head);
 if(item.photo?.reference||item.photo?.illustration){const hint=make("small",item.photo.illustration?"AI serving illustration":"Reference photo"+(item.photo.credit?" · "+item.photo.credit:""));hint.className="recipe-photo-credit";card.append(hint);}
 if(item.description||item.desc)card.append(make("p",item.description||item.desc));
 const recipe=make("div");recipe.className="drink-recipe-details";
 for(const [label,items] of [["Ingredients",item.ingredients],["Glassware",item.glassware],["Garnish",item.garnish]]){
  const section=make("section");section.append(make("h4",label));
  if(!items?.length)section.append(make("p","Not recorded"));
  else{const table=make("table"),body=make("tbody");for(const row of items){const tr=make("tr");tr.append(make("td",row.name),make("td",[row.qty,row.unit].filter(v=>v!==undefined&&v!==null&&v!=="").join(" ")||"Not recorded"));body.append(tr);}table.append(body);section.append(table);}
  recipe.append(section);
 }
 card.append(recipe);
 if(typeof item.method==="string"&&item.method.trim()){const method=make("section");method.append(make("h4","Method"),make("p",item.method));card.append(method);}
 const print=make("button","Print / Save PDF");print.type="button";print.onclick=()=>{
  const win=window.open("","_blank");if(!win){say("Allow pop-ups to print the recipe.");return;}win.opener=null;
  const doc=win.document;doc.title=item.name;doc.documentElement.dataset.drinkRecipePrint="";
  const copy=doc.importNode(card,true);copy.querySelectorAll("button").forEach(x=>x.remove());for(const img of copy.querySelectorAll("img")){img.loading="eager";img.src=new URL(img.getAttribute("src"),location.href).href;}
  const b=doc.createElement("button"),status=doc.createElement("p");b.textContent="Print / Save PDF";b.disabled=true;b.onclick=()=>win.print();status.className="food-print-status";status.setAttribute("role","status");
  doc.body.append(b,status,copy);loadDocumentStyles(win,"/food-card-print.css",()=>{b.disabled=false;},()=>{status.textContent="Print styling could not load. Close and reopen the preview.";});
 };card.append(print);return card;
}
const dishKey=value=>String(value||"").normalize("NFKD").replace(/\p{M}/gu,"").toLowerCase().replace(/[^\p{L}\p{N}]+/gu," ").trim();
export function rankMasterDishes(dishes,query,category=""){
 const q=dishKey(query),words=q.split(" ").filter(Boolean);
 return dishes.filter(d=>!category||d.category===category).map(d=>{
  const key=dishKey(d.name),tokens=key.split(" ");
  const common=words.filter(w=>tokens.some(t=>t.startsWith(w))).length;
  const score=!q?1:key===q?4:key.startsWith(q)?3:key.includes(q)?2:common/Math.max(words.length,tokens.length);
  return {d,score};
 }).filter(x=>x.score>0).sort((a,b)=>b.score-a.score).map(x=>x.d);
}
export function cardSuggestions(dishes){
 const byId=new Map(),byName=new Map();
 for(const d of dishes){
  byId.set(d.id,d);
  const k=dishKey(d.name);
  if(k)byName.set(k,byName.has(k)?null:d);
 }
 return r=>byId.get(r.dishId)||byName.get(dishKey(r.name))||null;
}
// Per-row revisions protect the original wording. Failed rows remain available for review.
export async function linkCardRows(call,code,selected){
 const failed=new Map();
 for(const [r,d] of selected){
  try{
   if(!r.entryId||!d?.id)throw Error("Choose an existing dish.");
   await call("/api/menu/admin/food-cards/"+encodeURIComponent(code)+"/items/"+encodeURIComponent(r.entryId),"PATCH",{
    name:r.name,section:r.section,subsection:r.subsection,recipeId:d.id,confirmed:true,revision:r.revision
   });
   Object.assign(r,{dishId:d.id,matchStatus:"Admin confirmed",revision:r.revision+1});
  }catch(e){failed.set(r,e.message||"Refresh this card and retry.");}
 }
 return failed;
}
export function mountFoodRecipeBook({call,$,say}){
 let canEdit=false,expanded="",dishAccess={canEdit:false,canDelete:false},loadEpoch=0;
 let dishes=[],menus=[],loaded=false,mode="menus",search="",cardDesign="Ivory & Gold";const openReviews=new Set();
 const node=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=String(text);return e;};
 const root=()=>$("food-recipe-results");
 const filter=()=>$("food-recipe-filter");
 const switchMode=()=>{for(const b of document.querySelectorAll("[data-food-mode]"))b.setAttribute("aria-pressed",String(b.dataset.foodMode===mode));};
 const text=(id,value)=>{const e=$(id);if(e)e.textContent=value;};
 const detail=(d)=>{
  const section=node("div","food-recipe-detail");
  section.append(node("strong",null,d.name));
  if(d.desc)section.append(node("p",null,d.desc));
  const labels=[...new Set([...(d.allergens||[]),...(d.mayContain||[]).map(x=>"May contain "+x)])];
  const allergen=node("small","food-recipe-allergens",labels.length?labels.join(" · "):"Allergens not recorded — verification required");
  section.append(allergen);
  const dietary=(d.dietaryType||"not_specified").replaceAll("_"," ");
  section.append(node("small","food-recipe-dietary",dietary==="not specified"?"Dietary status not specified":dietary));
  return section;
 };
 function dishList(list){
  return renderDishGrid(list,{...dishAccess,onSave:async(d,dish)=>{
   await call("/api/menu/admin/dishes/"+encodeURIComponent(d.id),"PATCH",{expectedRevision:d.revision,dish});loaded=false;await open();
  },onDelete:async d=>{
   await call("/api/menu/admin/dishes/"+encodeURIComponent(d.id),"DELETE",{expectedRevision:d.revision});loaded=false;await open();
  }});
 }
 const confirmed=r=>["Exact Match","Admin confirmed"].includes(r.matchStatus)&&!!r.dishId;
 function button(label,action){
  const b=node("button","secondary",label);b.type="button";b.addEventListener("click",action);return b;
 }
 function editCardItem(menu,item={},anchor,onLinked){
  const dialog=node("div","food-recipe-detail"),form=node("form");dialog.append(form);
  form.style.cssText="display:flex;flex-wrap:wrap;align-items:end;gap:8px;width:100%";
  dialog.close=()=>{dialog.remove();anchor.hidden=false;};
  form.append(node("h3",null,item.entryId?"Edit menu item":"Add menu item"));
  function field(label,value,max){
   const box=node("label",null,label),input=node("input");input.value=value||"";input.maxLength=max;box.append(input);form.append(box);return input;
  }
  const name=field("Menu wording",item.name,500);name.required=true;name.readOnly=true;
  const section=field("Section",item.section,180),sub=field("Subsection",item.subsection,180);
  const category=node("select"),recipe=node("select");
  category.setAttribute("aria-label","Allergen master category");category.append(new Option("All categories",""));
  for(const c of [...new Set(dishes.map(d=>d.category).filter(Boolean))].sort())category.append(new Option(c,c));
  form.append(category);
  const query=field("Search allergen master","",180);query.type="search";
  recipe.required=true;recipe.setAttribute("aria-label","Matching master dishes");recipe.style.maxWidth="100%";
  function options(initial){
   const ranked=rankMasterDishes(dishes,query.value||(initial?item.name:""),category.value);
   const suggested=initial&&dishes.find(d=>d.id===item.dishId);
   recipe.replaceChildren(new Option(ranked.length?"Choose a master dish":"No matches",""));
   for(const d of new Set([...(suggested?[suggested]:[]),...ranked.slice(0,80)]))recipe.append(new Option([d.name,d.category,d.subcategory,d.id].filter(Boolean).join(" · "),d.id));
   if(suggested)recipe.value=suggested.id;
   else if(initial&&item.name&&ranked.filter(d=>dishKey(d.name)===dishKey(item.name)).length===1)recipe.value=ranked[0].id;
  }
  options(true);form.append(recipe);
  if(dishAccess.canAdd)form.append(button("+ Add new record",()=>{
   const fields=$("admin-menu-form")?.querySelector(".ms-master-fields")?.cloneNode(true);
   if(!fields){error.textContent="Master form unavailable. Reload the page.";return;}
   const create=node("form","ms-master-form"),status=node("small"),submit=node("button",null,"Save to master");
   submit.type="submit";status.setAttribute("role","status");
   form.hidden=true;form.style.display="none";
   dialog.append(create);
   const close=()=>{create.remove();form.hidden=false;form.style.display="flex";query.focus();};
   create.append(node("h4",null,"Add a dish to the master database"),fields,submit,button("Cancel",close),status);
   create.reset();
   const input=k=>create.elements.namedItem(k);
   input("name").value=(query.value||item.name||"").slice(0,180);
   input("category").value=category.value;input("name").focus();
   create.onsubmit=async event=>{
    event.preventDefault();if(create.inert)return;
    const dish=Object.fromEntries(new FormData(create));
    for(const k of ["allergens","mayContain","additionalDietaryLabels"])dish[k]=dish[k].split(/[,;\n]/).map(x=>x.trim()).filter(Boolean);
    dish.name=dish.name.trim();dish.category=dish.category.trim();
    const duplicate=dishes.find(d=>dishKey(d.name)===dishKey(dish.name));
    if(duplicate){status.textContent="Already in the master · "+duplicate.name+" · "+duplicate.category+". Cancel and select it instead.";return;}
    create.inert=true;
    try{
     const {id,revision}=await call("/api/menu/admin/dishes","POST",{dish});
     if(!id)throw Error("Refresh the master to check whether the dish was saved.");
     dishes.push({...dish,id,revision});
     if(![...category.options].some(o=>o.value===dish.category))category.append(new Option(dish.category,dish.category));
     category.value=dish.category;query.value=dish.name;options(false);recipe.value=id;showChoice();
     close();error.textContent="Master record created. Confirm the link to this card.";
    }catch(e){status.textContent=e.message;}finally{create.inert=false;}
   };
  }));
  const chosen=node("small");form.append(chosen);
  const showChoice=()=>{
   const d=dishes.find(d=>d.id===recipe.value);
   if(!item.entryId)name.value=d?.name||"";
   chosen.textContent=d?[d.category,d.subcategory,d.id].filter(Boolean).join(" · "):"Choose an existing dish to link.";
  };
  recipe.onchange=showChoice;showChoice();
  query.oninput=category.onchange=()=>{
   options(false);recipe.size=Math.min(6,recipe.options.length);showChoice();
  };
  const error=node("p");error.setAttribute("role","alert");form.append(error);
  const path="/api/menu/admin/food-cards/"+menu.code+"/items"+(item.entryId?"/"+item.entryId:"");
  let busy=false;
  async function save(method){
   if(busy)return;if(method!=="DELETE"&&!recipe.value){error.textContent="Select an existing master dish before confirming the link.";return;}busy=true;
   try{
    if(method==="PATCH"&&onLinked&&section.value===(item.section||"")&&sub.value===(item.subsection||"")){
     const dish=dishes.find(d=>d.id===recipe.value);
     form.inert=true;
     const failures=await linkCardRows(call,menu.code,[[item,dish]]);
     form.inert=false;
     if(failures.size)throw Error(failures.get(item));
     dialog.close();onLinked();return;
    }
    await call(path,method,{name:name.value,section:section.value,subsection:sub.value,recipeId:recipe.value,confirmed:true,revision:item.revision});
    const y=dialog.getBoundingClientRect().top;
    const card=dialog.closest("details")||root().querySelector("details.food-menu-collection"),index=[...card.querySelectorAll(".food-menu-line")].indexOf(anchor.closest(".food-menu-line"));
    dialog.close();loaded=false;await open();
    const current=root().querySelector("details.food-menu-collection");
    if(current){current.open=true;const rows=current.querySelectorAll(".food-menu-line");
     const next=rows[index]||rows[rows.length-1]||current;
     window.scrollBy(0,next.getBoundingClientRect().top-y);
     next.querySelector("button")?.focus({preventScroll:true});
    }
   }catch(e){if(dialog.isConnected)error.textContent=e.message;else say(e.message);}finally{busy=false;}
  }
  const submit=node("button",null,item.entryId?"Accept match":"Add linked dish");submit.type="submit";form.append(submit,button("Cancel",()=>{dialog.close();onLinked?.();}));
  if(item.entryId)form.append(button("Remove from this card",()=>{if(window.confirm("Remove this item from "+menu.title+"?"))save("DELETE");}));
  form.addEventListener("submit",e=>{e.preventDefault();save(item.entryId?"PATCH":"POST");});
  anchor.hidden=true;anchor.after(dialog);query.focus();
 }
 function guestPreview(menu){
  const win=window.open("","_blank");if(!win){say("Allow the guest preview window to open.");return;}
  const map=new Map(dishes.map(d=>[d.id,d]));renderFoodGuestPreview(win,{...menu,dishes:menu.dishes.map(r=>({...r,cardNote:cardDeclaration(r,map,!!menu.code)}))},foodCardTheme(menu,cardDesign));
 }
 function menuCover(menu,entries){
  const theme=foodCardTheme(menu,cardDesign),cover=node("summary","food-menu-cover");
  cover.dataset.cardPattern=theme.pattern;cover.style.setProperty("--food-ink",theme.ink);cover.style.setProperty("--food-accent",theme.accent);cover.style.setProperty("--food-paper",theme.paper);
  const ornament=node("span","food-menu-ornament","✦");ornament.setAttribute("aria-hidden","true");
  cover.append(node("small","food-menu-brand","RAGASAAN"),ornament,node("strong","food-menu-title",menu.title));
  const preview=node("div","food-menu-cover-preview");const sections=[...new Set(entries.map(r=>r.section||r.course).filter(Boolean))];for(const name of sections.slice(0,4))preview.append(node("span",null,name));if(sections.length>4)preview.append(node("small",null,"+"+(sections.length-4)+" more sections"));
  cover.append(preview,node("small","food-menu-size",entries.length+" dishes"),node("span","food-menu-view","View menu ›"));return cover;
 }
 const noteNodes=new WeakMap();
 function workbookMenu(menu,lookup){
  const card=node("details","food-menu-collection");
  card.append(menuCover(menu,menu.dishes));const actions=node("div","food-menu-actions");actions.append(button("Guest preview / print",()=>guestPreview(menu)));if(canEdit)actions.append(button("Add menu item",e=>editCardItem(menu,{},e.currentTarget)));card.append(actions);
  const content=node("div","food-menu-sections");card.append(content);let previous=null,section=null;
  const suggest=cardSuggestions(dishes),rows=[],selected=new Map();
  const tools=node("div","ops-work-actions"),count=node("strong"),report=node("span");
  report.setAttribute("role","status");
  const all=node("input"),label=node("label");all.type="checkbox";label.append(all,document.createTextNode(" Select suggested"));
  const accept=button("Accept selected",()=>run([...selected]));
  let saving=false;
  function refresh(){
   const eligible=rows.filter(x=>!confirmed(x.r)&&x.d&&!x.editing);
   count.textContent=rows.filter(x=>!confirmed(x.r)).length+" to match";
   all.disabled=!eligible.length||saving;
   all.checked=eligible.length>0&&selected.size===eligible.length;
   all.indeterminate=selected.size>0&&!all.checked;
   accept.disabled=!selected.size||saving;
   accept.textContent="Accept selected ("+selected.size+")";
  }
  all.onchange=()=>{
   selected.clear();
   for(const x of rows)if(!confirmed(x.r)&&x.d&&!x.editing){
    x.check.checked=all.checked;
    if(all.checked)selected.set(x.r,x.d);
   }
   refresh();
  };
  if(canEdit){tools.append(count,label,accept,report);card.insertBefore(tools,content);}
  async function run(pairs){
   if(saving||!pairs.length)return;
   saving=true;card.inert=actions.inert=true;
   let done=0;
   try{
    for(const [r,d] of pairs){
     report.textContent="Saving "+(done+1)+" of "+pairs.length;
     const errors=await linkCardRows(call,menu.code,[[r,d]]);
     const x=rows.find(v=>v.r===r);
     if(errors.size)x.error.textContent=errors.get(r);
     else{selected.delete(r);drawRow(x);}
     done++;
    }
    const failed=pairs.filter(([r])=>!confirmed(r)).length;
    report.textContent=(done-failed)+" linked"+(failed?" · "+failed+" need attention":"");
   }finally{saving=false;card.inert=actions.inert=false;refresh();}
  }
  function drawRow(x){
   const note=noteNodes.get(x.r);if(note)setCardNote(note,cardDeclaration(x.r,lookup,true));
   const {r,line}=x,d=lookup.get(r.dishId)||suggest(r),linked=confirmed(r)&&!!d;
   x.d=d;x.editing=false;line.replaceChildren();
   line.style.cssText="display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding:10px 0;border-bottom:1px solid var(--line)";
   const check=node("input");x.check=check;check.type="checkbox";check.setAttribute("aria-label","Select "+r.name);
   check.onchange=()=>{if(check.checked)selected.set(r,d);else selected.delete(r);refresh();};
   if(canEdit&&!linked&&d)line.append(check);
   const title=node("strong",null,r.name);title.style.flex="1 1 150px";line.append(title);
   const result=node("div");result.style.flex="1 1 200px";
   result.append(node("span",null,d?d.name:"Choose a master dish"),node("small",null,d?[linked?"Linked":"Suggested",d.category,d.subcategory,d.id].filter(Boolean).join(" · "):"No unique match"));
   result.lastChild.style.display="block";line.append(result);
   if(!canEdit)return;
   if(!linked&&d)line.append(button("Accept",()=>run([[r,d]])));
   const change=button(d?"Change":"Find match",()=>{
    selected.delete(r);x.editing=true;check.checked=false;refresh();
    const editor=node("div");editor.style.flexBasis="100%";
    const anchor=node("span");editor.append(anchor);line.replaceChildren(title,editor);
    editCardItem(menu,r,anchor,()=>{
     if(r.dishId&&!lookup.has(r.dishId))lookup.set(r.dishId,dishes.find(item=>item.id===r.dishId));
     drawRow(x);refresh();
    });
   });
   x.error=node("small");x.error.setAttribute("role","alert");line.append(change,x.error);
  }
  for(const r of menu.dishes){
   const group=[r.section,r.subsection].filter(Boolean).join(" · ");
   if(!section||group!==previous){section=node("section","food-menu-section");section.append(node("h4",null,group||"Menu"));content.append(section);}previous=group;
   const x={r,line:node("div","food-menu-line")};rows.push(x);section.append(x.line);drawRow(x);
  }
  refresh();
  return card;
 }
 function render(){
  const target=root();if(!target)return;target.replaceChildren();switchMode();
  const term=search.toLocaleLowerCase("en-GB");
  if(mode==="dishes"){
   const matched=dishes.filter(d=>[d.name,d.category,d.subcategory,d.desc].join(" ").toLocaleLowerCase("en-GB").includes(term));
   text("food-recipe-count",matched.length+" unique Food dishes · One record shared across menus");
   target.append(dishList(matched));
   if(!matched.length)target.append(node("p","ops-work-note","No matching dishes in the connected Menu Studio master. Import and reconciliation are still required."));
  }else{
   let shown=0;
   const controls=node("div","ops-work-actions"),label=node("label",null,"Card design "),design=node("select");design.append(new Option("Automatic colour themes","auto"));for(const t of foodCardThemes)design.append(new Option(t.name,t.name));design.value=cardDesign;design.addEventListener("change",()=>{cardDesign=design.value;render();});label.append(design);controls.append(label);target.append(controls);
   const gallery=node("div","catalogue-split"),list=node("aside","catalogue-list"),pane=node("section","catalogue-preview");gallery.append(list,pane);target.append(gallery);const entries=[];
   const lookup=new Map(dishes.map(d=>[d.id,d]));
   for(const menu of menus){
    if(menu.tastingCard){
     if(![menu.title,...menu.dishes.map(r=>r.name)].join(" ").toLowerCase().includes(term))continue;
     entries.push({menu,rows:menu.dishes,makeDetails:()=>{
      const card=node("details","food-menu-collection");card.append(menuCover(menu,menu.dishes));
      const actions=node("div","food-menu-actions");
      actions.append(button("Guest preview / print",()=>guestPreview(menu)));card.append(actions);
      if(menu.suggested)card.append(node("p","ops-work-note","Suggested Express selection · Review before use."));
      let section="";for(const r of menu.dishes){
       if(section!==r.section){section=r.section;card.append(node("h3",null,section));}
       const row=node("div","food-recipe-detail");
       if(r.photo){const img=node("img");img.src="/tasting-photo/"+r.photo;img.alt=r.name;img.loading="lazy";img.style.cssText="width:140px;max-width:100%;height:auto;border-radius:8px";row.append(img);}
       row.append(node("strong",null,r.name));
       row.append(r.dishId&&lookup.has(r.dishId)?detail(lookup.get(r.dishId)):node("small",null,"Dish Master link pending — verify allergens"));
       card.append(row);
      }
      return card;
     }});shown++;continue;
    }
    if(menu.code){
     if(![menu.title,...menu.dishes.flatMap(r=>[r.name,r.section])].join(" ").toLocaleLowerCase("en-GB").includes(term))continue;
     entries.push({menu,rows:menu.dishes,makeDetails:()=>workbookMenu(menu,lookup)});shown++;continue;
    }
    const refs=(menu.dishes||[]).map(x=>({ref:x,dish:lookup.get(x.dishId)})).filter(x=>x.dish);
    if(![menu.title,menu.menuType,menu.sourceReference,...refs.map(x=>x.dish.name)].join(" ").toLocaleLowerCase("en-GB").includes(term))continue;
    const makeDetails=()=>{const card=node("details","food-menu-collection");card.append(menuCover(menu,refs.map(x=>x.ref)));
    card.append(node("small",null,menu.menuType+(menu.sourceReference?" · "+menu.sourceReference:"")));
    const ordered=refs.sort((a,b)=>a.ref.order-b.ref.order),content=node("div","food-menu-sections");card.append(content);let previous=null,section=null;
    for(const {ref,dish} of ordered){
     const group=ref.course||dish.category||"Menu";if(!section||group!==previous){section=node("section","food-menu-section");section.append(node("h4",null,group));content.append(section);}previous=group;
     const row=node("div","food-menu-line");row.append(detail(dish));section.append(row);
    }
    return card;};entries.push({menu,rows:refs.map(({ref,dish})=>({...ref,name:dish.name,section:ref.course||dish.category})),makeDetails});shown++;
   }
   const key=e=>String(e.menu.code||e.menu.id||e.menu.title),buttons=[];
   function show(entry){
    expanded=key(entry);for(const x of buttons)x.button.setAttribute("aria-pressed",String(x.entry===entry));pane.replaceChildren();
    const theme=foodCardTheme(entry.menu,cardDesign),preview=node("article","catalogue-food-card");
    preview.style.setProperty("--food-ink",theme.ink);preview.style.setProperty("--food-accent",theme.accent);preview.style.setProperty("--food-paper",theme.paper);
    preview.append(node("small","food-menu-brand","RAGASAAN"),node("span","food-menu-ornament","✦"),node("h2","food-menu-title",entry.menu.title));
    preview.append(node("small","card-key",cardKey));let previous=null;for(const row of entry.rows){const group=[row.section||row.course,row.subsection].filter(Boolean).join(" · ")||"Menu";if(group!==previous){preview.append(node("h3",null,group));previous=group;}const line=node("p",null,row.name),note=node("small","card-note","");if(row.photo){const img=node("img");img.src="/tasting-photo/"+row.photo;img.alt=row.name;img.loading="lazy";img.style.cssText="display:block;width:120px;max-width:100%;height:auto";line.prepend(img);}setCardNote(note,cardDeclaration(row,lookup,!!entry.menu.code));noteNodes.set(row,note);line.append(note);preview.append(line);}
    const details=entry.makeDetails(),summary=details.querySelector("summary");if(summary)summary.replaceWith(node("summary",null,entry.menu.code?"Food Menu Card · Match dishes":"Dish details"));
    if(entry.menu.code&&canEdit){details.open=openReviews.has(key(entry));details.addEventListener("toggle",()=>{if(details.open)openReviews.add(key(entry));else openReviews.delete(key(entry));});}
    const actions=details.querySelector(".food-menu-actions")||node("div","food-menu-actions");if(!actions.querySelector("button"))actions.append(button("Print / Save PDF",()=>guestPreview({...entry.menu,dishes:entry.rows})));if(entry.menu.code&&canEdit)actions.append(button("Match dishes ↓",()=>{details.open=true;details.scrollIntoView({block:"start",behavior:"smooth"});details.querySelector("summary")?.focus({preventScroll:true});}));pane.append(actions,preview,details);
   }
   for(const entry of entries){const choice=node("button","catalogue-choice"),name=node("strong",null,entry.menu.title),theme=foodCardTheme(entry.menu,cardDesign),swatch=node("span","catalogue-swatch","✦");swatch.style.background=theme.paper;swatch.style.color=theme.ink;swatch.style.borderColor=theme.accent;const label=node("span");label.append(name,node("small",null,entry.rows.length+" dishes"));choice.type="button";choice.append(swatch,label);choice.addEventListener("click",()=>show(entry));buttons.push({entry,button:choice});list.append(choice);}
   if(entries.length)show(entries.find(e=>key(e)===expanded)||entries[0]);else gallery.hidden=true;
   text("food-recipe-count",shown+" menu cards, linked to "+dishes.length+" unique dish records");
   if(!shown)target.append(node("p","ops-work-note",(location.hostname==="127.0.0.1"||location.hostname==="localhost"?"Local test database: no Menu Card collections are imported here. This does not confirm whether live Menu Studio records exist. ":"")+"No menu collections imported yet. Imported menus will reference canonical dishes rather than duplicate allergens."));
  }
 }
 async function open(){
  $("recipe-drinks-panel").hidden=true;
  $("recipe-food-panel").hidden=false;
  if(!loaded){
   const ticket=++loadEpoch;dishAccess={canEdit:false,canDelete:false};
   try{
    const first=await call("/api/menu/food-catalog?limit=150&offset=0");
    if(ticket!==loadEpoch)return;
    const fresh=[...(first.items||[])];
    const total=Math.min(10000,first.total||0);
    while(fresh.length<total){
     const next=await call("/api/menu/food-catalog?limit=150&offset="+fresh.length);
     if(ticket!==loadEpoch)return;
     if(!(next.items||[]).length)throw Error("Incomplete Dish Master; refresh before editing.");
     fresh.push(...next.items);
    }
    const joined=await call("/api/menu/food-collections");
    if(ticket!==loadEpoch)return;
    dishes=fresh;dishAccess={canAdd:first.dishAccess?.canAdd===true,canEdit:first.dishAccess?.canEdit===true,canDelete:first.dishAccess?.canDelete===true};menus=joined.menus||[];canEdit=joined.canEdit===true; // Only server-authorised reviewers may edit or link card items.
    loaded=true;
   }catch(e){say("Food Dish Master: "+e.message);text("food-recipe-count","Cannot load the linked Food Dish Master.");return;}
  }
  render();
 }
 function drinks(){
  $("recipe-food-panel").hidden=true;$("recipe-drinks-panel").hidden=false;
 }
 for(const b of document.querySelectorAll("[data-food-mode]"))b.addEventListener("click",()=>{mode=b.dataset.foodMode;render();});
 filter()?.addEventListener("input",e=>{search=e.target.value.trim();render();});
 $("recipe-tab-food")?.addEventListener("click",open);
 $("recipe-tab-drinks")?.addEventListener("click",drinks);
 return {open,drinks,invalidate:()=>{loadEpoch++;loaded=false;dishes=[];menus=[];openReviews.clear();canEdit=false;dishAccess={canEdit:false,canDelete:false};root()?.replaceChildren();}};
}
