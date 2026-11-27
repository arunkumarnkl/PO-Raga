/* Food Recipe Book reads ms_dishes (Menu Studio canonical dish IDs).
   Menu collections hold references, never copied dish/allergen values. */
export function mountFoodRecipeBook({call,$,say}){
 let canEdit=false,expanded="";
 let dishes=[],menus=[],loaded=false,mode="menus",search="";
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
  const grid=node("div","food-recipe-grid");
  for(const d of list){
   const card=node("article","recipe-card food-recipe-card");
   card.append(detail(d));
   if(d.category)card.append(node("small","food-recipe-course",d.category+(d.subcategory?" · "+d.subcategory:"")));
   grid.append(card);
  }
  return grid;
 }
 const confirmed=r=>["Exact Match","Admin confirmed"].includes(r.matchStatus)&&!!r.dishId;
 function button(label,action){
  const b=node("button","secondary",label);b.type="button";b.addEventListener("click",action);return b;
 }
 function editCardItem(menu,item={}){
  const dialog=node("dialog"),form=node("form");dialog.append(form);
  form.append(node("h3",null,item.entryId?"Edit menu item":"Add menu item"));
  function field(label,value,max){
   const box=node("label",null,label),input=node("input");input.value=value||"";input.maxLength=max;box.append(input);form.append(box);return input;
  }
  const name=field("Guest dish wording",item.name,500);name.required=true;
  const section=field("Section",item.section,180),sub=field("Subsection",item.subsection,180);
  const recipeLabel=node("label",null,"Recipe Book dish"),recipe=node("select");
  recipe.append(new Option(item.entryId?"Keep current recipe":"Create recipe for this card",""));
  for(const d of dishes){
   const option=new Option([d.name,d.category,d.subcategory].filter(Boolean).join(" · "),d.id);
   recipe.append(option);
  }
  recipe.value=item.dishId||"";recipeLabel.append(recipe);form.append(recipeLabel);
  const verify=node("input");verify.type="checkbox";verify.checked=confirmed(item);
  const label=node("label");label.append(verify,document.createTextNode(" I have verified this recipe match"));form.append(label);
  recipe.addEventListener("change",()=>{verify.checked=false;if(!name.value&&recipe.value)name.value=dishes.find(d=>d.id===recipe.value)?.name||"";});
  const error=node("p");error.setAttribute("role","alert");form.append(error);
  const path="/api/menu/admin/food-cards/"+menu.code+"/items"+(item.entryId?"/"+item.entryId:"");
  let busy=false;
  async function save(method){
   if(busy)return;busy=true;
   try{
    await call(path,method,{name:name.value,section:section.value,subsection:sub.value,recipeId:recipe.value,confirmed:verify.checked,revision:item.revision});
    dialog.close();loaded=false;await open();
   }catch(e){if(dialog.open)error.textContent=e.message;else say(e.message);}finally{busy=false;}
  }
  const submit=node("button",null,"Save item");submit.type="submit";form.append(submit,button("Cancel",()=>dialog.close()));
  if(item.entryId)form.append(button("Remove from this card",()=>{if(window.confirm("Remove this item from "+menu.title+"?"))save("DELETE");}));
  form.addEventListener("submit",e=>{e.preventDefault();save(item.entryId?"PATCH":"POST");});
  document.body.append(dialog);dialog.addEventListener("close",()=>dialog.remove(),{once:true});dialog.showModal();name.focus();
 }
 function guestPreview(menu){
  const win=window.open("","_blank");if(!win){say("Allow the guest preview window to open.");return;}
  win.opener=null;const doc=win.document;doc.title=menu.title;
  const css=doc.createElement("style");
  css.textContent='@page{size:A4;margin:18mm}body{margin:0;background:#f2eee5;color:#263e3e;font:16px Georgia,serif}main{box-sizing:border-box;max-width:760px;margin:20px auto;background:#fffdf7;padding:48px 58px;border-top:5px solid #aa8854}header{text-align:center;padding:12px 0 22px;border-bottom:1px solid #baa780}small{letter-spacing:.32em;color:#80643f}h1{font-size:36px;font-weight:normal;margin:12px 0}h2{font-size:19px;color:#715632;margin:25px 0 4px;break-after:avoid}p{margin:0;padding:8px 0;border-bottom:1px solid #e6e0d5;break-inside:avoid;line-height:1.35}button{display:block;margin:12px auto;padding:8px 20px}@media print{body,main{background:white}main{max-width:none;margin:0;padding:0}button{display:none}}';
  doc.head.append(css);
  const make=(tag,text)=>{const el=doc.createElement(tag);el.textContent=text;return el;};
  const print=make("button","Print / Save PDF");print.onclick=()=>win.print();
  const page=make("main",""),header=make("header","");header.append(make("small","RAGASAAN"),make("h1",menu.title));page.append(header);
  let last="";
  for(const r of menu.dishes){const group=[r.section,r.subsection].filter(Boolean).join(" · ");if(group&&group!==last)page.append(make("h2",group));last=group;page.append(make("p",r.name));}
  doc.body.append(print,page);
 }
 function menuCover(menu,entries){
  const cover=node("summary","food-menu-cover");cover.append(node("small","food-menu-brand","RAGASAAN"),node("strong","food-menu-title",menu.title),node("small","food-menu-size",entries.length+" dishes"));
  const preview=node("div","food-menu-cover-preview");for(const name of [...new Set(entries.map(r=>r.section||r.course).filter(Boolean))].slice(0,4))preview.append(node("span",null,name));cover.append(preview,node("span","food-menu-view","View menu"));return cover;
 }
 function workbookMenu(menu,lookup){
  const card=node("details","food-menu-collection");card.open=menu.code===expanded;
  card.addEventListener("toggle",()=>{if(card.open)expanded=menu.code;});
  card.append(menuCover(menu,menu.dishes),button("Guest preview / print",()=>guestPreview(menu)));
  if(canEdit)card.append(button("Add menu item",()=>editCardItem(menu)));
  let previous="";
  for(const r of menu.dishes){
   const group=[r.section,r.subsection].filter(Boolean).join(" · ");
   if(group&&group!==previous)card.append(node("h4",null,group));previous=group;
   const line=node("div","food-menu-line"),d=lookup.get(r.dishId);
   if(confirmed(r)&&d)line.append(detail({...d,name:r.name}));else line.append(node("strong",null,r.name),node("small",null,"Recipe match requires review"));
   if(canEdit)line.append(button("Edit",()=>editCardItem(menu,r)));card.append(line);
  }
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
   const gallery=node("div","food-menu-gallery");target.append(gallery);
   const lookup=new Map(dishes.map(d=>[d.id,d]));
   for(const menu of menus){
    if(menu.code){
     if(![menu.title,...menu.dishes.flatMap(r=>[r.name,r.section])].join(" ").toLocaleLowerCase("en-GB").includes(term))continue;
     gallery.append(workbookMenu(menu,lookup));shown++;continue;
    }
    const refs=(menu.dishes||[]).map(x=>({ref:x,dish:lookup.get(x.dishId)})).filter(x=>x.dish);
    if(![menu.title,menu.menuType,menu.sourceReference,...refs.map(x=>x.dish.name)].join(" ").toLocaleLowerCase("en-GB").includes(term))continue;
    const card=node("details","food-menu-collection");card.append(menuCover(menu,refs.map(x=>x.ref)));
    card.append(node("small",null,menu.menuType+(menu.sourceReference?" · "+menu.sourceReference:"")));
    const ordered=refs.sort((a,b)=>a.ref.order-b.ref.order);
    for(const {ref,dish} of ordered){
     const row=node("div","food-menu-line");row.append(detail(dish));
     row.append(node("small",null,ref.course||dish.category));
     card.append(row);
    }
    gallery.append(card);shown++;
   }
   text("food-recipe-count",shown+" menu cards, linked to "+dishes.length+" unique dish records");
   if(!shown)target.append(node("p","ops-work-note",(location.hostname==="127.0.0.1"||location.hostname==="localhost"?"Local test database: no Menu Card collections are imported here. This does not confirm whether live Menu Studio records exist. ":"")+"No menu collections imported yet. Imported menus will reference canonical dishes rather than duplicate allergens."));
  }
 }
 async function open(){
  $("recipe-drinks-panel").hidden=true;
  $("recipe-food-panel").hidden=false;
  if(!loaded){
   try{
    const first=await call("/api/menu/food-catalog?limit=150&offset=0");
    dishes=[...(first.items||[])];
    const total=Math.min(10000,first.total||0);
    while(dishes.length<total){
     const next=await call("/api/menu/food-catalog?limit=150&offset="+dishes.length);
     if(!(next.items||[]).length)break;
     dishes.push(...next.items);
    }
    const joined=await call("/api/menu/food-collections");
    menus=joined.menus||[];canEdit=joined.canEdit;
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
 return {open,drinks,invalidate:()=>{loaded=false;dishes=[];menus=[];}};
}
