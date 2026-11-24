/* Food Recipe Book reads ms_dishes (Menu Studio canonical dish IDs).
   Menu collections hold references, never copied dish/allergen values. */
export function mountFoodRecipeBook({call,$,say}){
 let dishes=[],menus=[],loaded=false,mode="dishes",search="";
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
   const lookup=new Map(dishes.map(d=>[d.id,d]));
   for(const menu of menus){
    const refs=(menu.dishes||[]).map(x=>({ref:x,dish:lookup.get(x.dishId)})).filter(x=>x.dish);
    if(![menu.title,menu.menuType,menu.sourceReference,...refs.map(x=>x.dish.name)].join(" ").toLocaleLowerCase("en-GB").includes(term))continue;
    const card=node("article","food-menu-collection");
    card.append(node("h3",null,menu.title));
    card.append(node("small",null,menu.menuType+(menu.sourceReference?" · "+menu.sourceReference:"")));
    const ordered=refs.sort((a,b)=>a.ref.order-b.ref.order);
    for(const {ref,dish} of ordered){
     const row=node("div","food-menu-line");row.append(detail(dish));
     row.append(node("small",null,ref.course||dish.category));
     card.append(row);
    }
    target.append(card);shown++;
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
    menus=joined.menus||[];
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
