// Self-contained so the same cards can be used in the private client portal.
export function renderWineCards(root,items,{selected=[],onChange=null}={}){
 const make=(tag,text,parent)=>{const e=document.createElement(tag);if(text!=null)e.textContent=text;if(parent)parent.append(e);return e};
 const grid=make("div",null,root);
 grid.style.cssText="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(230px,100%),1fr));gap:12px;margin:12px 0";
 for(const w of items){
  const card=make("article",null,grid);
  card.style.cssText="border:1px solid #b49a62;border-radius:12px;padding:12px;background:#fffaf0;color:#29251d;display:flex;gap:12px;align-items:start;min-width:0";
  if(w.image){const img=make("img",null,card);img.src=w.image;img.alt="Bottle of "+w.name;img.style.cssText="width:66px;height:110px;object-fit:contain;flex:none";}
  const body=make("div",null,card);
  make("small",w.type+" · "+w.country,body);
  const title=make("h3",w.name,body);title.style.cssText="font:600 17px Georgia,serif;margin:5px 0;color:#25483d";
  make("small",w.grapes,body);
  const note=make("p",w.notes,body);note.style.margin="6px 0";
  make("small",w.flavours,body);
  if(onChange){
   const label=make("label",null,body),input=make("input",null,label);input.type="checkbox";input.checked=selected.includes(w.id);
   label.append(document.createTextNode(" Choose wine"));label.style.cssText="display:block;margin-top:8px;cursor:pointer";
   input.onchange=()=>onChange(w.id,input.checked);
  }
 }
 return grid;
}
export function mountWineLibrary({root,call}){
 const el=(tag,text,parent)=>{const e=document.createElement(tag);if(text!=null)e.textContent=text;if(parent)parent.append(e);return e};
 const button=(parent,text,fn)=>{const b=el("button",text,parent);b.type="button";b.onclick=async()=>{try{await fn()}catch(e){status.textContent=e.message||"Unable to complete action."}};return b};
 let status;
 async function open(){
  root.replaceChildren();el("h2","Wine List · Ragasaan",root);
  el("p","Menu & Recipe · Wine catalogue and bottle reference cards",root);
  status=el("p","Loading wine list…",root);status.setAttribute("role","status");
  const data=await call("/api/wine-list");status.textContent=data.items.length+" wines · "+data.items.filter(w=>w.productId).length+" linked to Products";
  const bar=el("div",null,root);bar.style.cssText="display:flex;gap:8px;flex-wrap:wrap;align-items:center";
  const filter=el("select",null,bar);filter.setAttribute("aria-label","Wine type");for(const type of ["All wines","Red","White","Rosé"])filter.add(new Option(type,type));
  const search=el("input",null,bar);search.type="search";search.placeholder="Search wine or grape";
  button(bar,"Print menu card",()=>{
   const win=window.open("","_blank");if(!win)throw Error("Allow pop-ups to print the menu.");
   const doc=win.document;doc.title="Ragasaan Wine List";const h=doc.createElement("h1");h.textContent="Ragasaan · Wine List";doc.body.append(h);
   const host=doc.createElement("div");doc.body.append(host);renderWineCards(host,filtered());
   const images=[...doc.images];Promise.all(images.map(img=>img.complete?Promise.resolve():new Promise(resolve=>{img.onload=img.onerror=resolve}))).then(()=>{win.focus();win.print()});
  });
  const area=el("div",null,root),filtered=()=>data.items.filter(w=>(filter.value==="All wines"||w.type===filter.value)&&[w.name,w.grapes,w.country].join(" ").toLowerCase().includes(search.value.toLowerCase()));
  const draw=()=>{area.replaceChildren();renderWineCards(area,filtered())};filter.onchange=search.oninput=draw;draw();
  if(!data.canManage)return;
  const details=el("details",null,root);el("summary","Match products and create missing SKUs",details);
  el("p","Exact name matches are suggested. Review each link. Unlinked wines retain a catalogue reference until a Product is created with verified purchase details.",details);
  const list=el("div",null,details),controls=[];
  const datalist=el("datalist",null,details);datalist.id="wine-products-"+Math.random().toString(36).slice(2);
  for(const p of data.products){const o=el("option",null,datalist);o.value=p.id+" · "+p.name+(p.sku?" · "+p.sku:"");}
  for(const w of data.items){
   const row=el("details",null,list);el("summary",w.name+" · "+w.status,row);
   const label=el("label","Existing product ",row),input=el("input",null,label);input.setAttribute("list",datalist.id);input.placeholder="Search product ID or name";
   const match=data.products.find(p=>p.id===(w.productId|| (w.matches.length===1?w.matches[0]:"")));
   if(match)input.value=match.id+" · "+match.name+(match.sku?" · "+match.sku:"");
   const mode=el("select",null,row);for(const [v,t] of [["link","Link existing / leave provisional"],["create","Create new Product"]])mode.add(new Option(t,v));
   const form=el("div",null,row);form.hidden=true;
   const field=(label,type="number")=>{const l=el("label",label+" ",form),i=el("input",null,l);i.type=type;if(type==="number"){i.min="0";i.step="any"}return i};
   const source=el("select",null,el("label","Source ",form));for(const v of ["","Supplier","Majestics","Unit"])source.add(new Option(v||"Choose source",v));
   const bottle=field("Bottle size (ml)"),cases=field("Bottles per case"),price=field("Price £");
   const basis=el("select",null,el("label","Price basis ",form));for(const v of ["","Pack","Single"])basis.add(new Option(v||"Choose basis",v));
   mode.onchange=()=>{form.hidden=mode.value!=="create";input.disabled=!form.hidden};
   controls.push(()=>({id:w.id,...(mode.value==="create"?{create:{source:source.value,bottleSize:Number(bottle.value),caseSize:Number(cases.value),price:Number(price.value),basis:basis.value}}:{productId:input.value.split(" · ")[0].trim()})}));
  }
  button(details,"Save reviewed mappings",async()=>{
   const mappings=controls.map(fn=>fn());
   if(mappings.some(m=>m.create)&&!confirm("Create the listed Products using the entered purchase details?"))return;
   const result=await call("/api/wine-list","POST",{expectedRevision:data.revision,masterRevision:data.masterRevision,mappings});
   await open();status.textContent="Mappings saved. "+result.created+" products created.";
  });
 }
 return open();
}
