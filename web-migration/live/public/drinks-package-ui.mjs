// Compact package picker shared by staff and client pages. All text is rendered as text nodes.
export function renderPackagePicker(root,model,initial={}){
 const doc=root.ownerDocument,make=(tag,text)=>{const n=doc.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
 const option=(s,value,label)=>{const n=make("option",label);n.value=value;s.append(n);};
 const field=(parent,label,control)=>{const l=make("label",label+" ");l.append(control);parent.append(l);return control;};
 const select=(parent,label,items,value)=>{const s=make("select");for(const [v,t] of items)option(s,v,t);s.value=value||"";field(parent,label,s);return s;};
 const packages=model.packages||[],sessions=model.sessions||[],requests=model.requests||[];
 const picks=[],special=[];
 root.replaceChildren();root.append(make("h3","Select drinks packages"));
 const note=make("p","One alcohol package per event. Soft packages are selectable by meal. Included alcohol-package soft drinks replace overlapping requirements at approval.");root.append(note);
 const addPicker=(type,session,prior)=>{
  const area=make("section");area.className="drinks-package-card";root.append(area);
  const s=select(area,type==="alcohol"?"Alcohol package":session,[["","Not selected"],...packages.filter(p=>p.type===type&&p.enabled!==false).map(p=>[p.id,p.name+(typeof p.price==="number"?" · £"+p.price.toFixed(2)+" + VAT":"")])],prior?.packageId);
  const content=make("div");area.append(content);
  const entry={type,session,select:s,groups:[],tableWine:null};picks.push(entry);
  function render(old={}){
   content.replaceChildren();entry.groups=[];entry.tableWine=null;
   const p=packages.find(x=>x.id===s.value);if(!p)return;
   content.append(make("p",p.duration/60+" hours · minimum "+p.minGuests+" guests"+(typeof p.mealAddOn==="number"&&p.mealAddOn?" · breakfast/lunch add-on £"+p.mealAddOn.toFixed(2)+" + VAT":"")));
   if(p.notes)content.append(make("small",p.notes));
   for(const g of p.groups){
    const box=make("fieldset");box.append(make("legend",g.name+(g.fixed?" · included":g.limit===null?" · no stated limit":" · choose "+g.limit)));
    if(g.fixed){box.append(make("p",g.choices.map(c=>c.label).join(", ")));content.append(box);continue;}
    const checked=[],counter=make("small");box.append(counter);
    for(const c of g.choices){const cb=make("input");cb.type="checkbox";cb.checked=(old.selected?.[g.id]||[]).includes(c.label);field(box,c.label,cb);checked.push({label:c.label,cb});}
    const update=()=>{const n=checked.filter(x=>x.cb.checked).length;counter.textContent=n+" selected"+(g.limit===null?"":" / "+g.limit);for(const x of checked)x.cb.disabled=!x.cb.checked&&g.limit!==null&&n>=g.limit;};
    for(const x of checked)x.cb.onchange=update;update();
    if(!checked.length)box.append(make("p","No approved options configured; ask your planner."));
    entry.groups.push({id:g.id,checked});content.append(box);
   }
   if(type==="alcohol"){const cb=make("input");cb.type="checkbox";cb.checked=old.tableWine===true;field(content,"Wine served on tables"+(typeof p.tableWineAddOn==="number"?" · £"+p.tableWineAddOn.toFixed(2)+" + VAT / guest":""),cb);entry.tableWine=cb;}
   if(p.included?.length)content.append(make("p","Included extras: "+p.included.join(", ")));
  }
  s.onchange=()=>render();render(prior);
 };
 addPicker("alcohol","",initial.alcohol);
 for(const session of sessions)addPicker("soft",session,(initial.soft||[]).find(x=>x.session===session));
 const requestsHost=make("section");requestsHost.className="drinks-package-card";root.append(requestsHost,make("p","Special requests are not included automatically and will require planner review."));
 requestsHost.append(make("h3","Special requests / add item"));
 const rows=make("div");requestsHost.append(rows);
 const addRequest=(prior={})=>{
  const row=make("div");row.className="drinks-package-request";rows.append(row);
  const session=select(row,"Session",sessions.map(s=>[s,s]),prior.session||sessions[0]);
  const kind=select(row,"Request type",[["catalogue","Existing product / recipe"],["custom","Custom item"]],prior.kind||"catalogue");
  const list=select(row,"Item",[["","Choose item"],...requests.map(x=>[x.id,x.label+(x.category?" · "+x.category:"")])],prior.itemId);
  const custom=make("input");custom.maxLength=120;custom.value=prior.kind==="custom"?prior.label||"":"";field(row,"Custom item",custom);
  const note=make("input");note.maxLength=400;note.value=prior.note||"";field(row,"Notes",note);
  const item={row,session,kind,list,custom,note};special.push(item);
  const toggle=()=>{list.parentElement.hidden=kind.value!=="catalogue";custom.parentElement.hidden=kind.value!=="custom";};kind.onchange=toggle;toggle();
  const remove=make("button","Remove");remove.type="button";remove.onclick=()=>{special.splice(special.indexOf(item),1);row.remove();};row.append(remove);
 };
 const addButton=make("button","+ Add request");addButton.type="button";addButton.onclick=()=>{if(special.length<30)addRequest();};requestsHost.append(addButton);
 for(const x of initial.special||[])addRequest(x);
 return (onlySession)=>{const result={alcohol:null,soft:[],special:[]};
  for(const p of picks){if(onlySession!==undefined&&(p.type!=="soft"||p.session!==onlySession))continue;if(!p.select.value)continue;const selected=Object.fromEntries(p.groups.map(g=>[g.id,g.checked.filter(x=>x.cb.checked).map(x=>x.label)]));const value={packageId:p.select.value,selected};if(p.type==="alcohol")result.alcohol={...value,tableWine:p.tableWine?.checked===true};else result.soft.push({session:p.session,...value});}
  for(const s of special){if(onlySession!==undefined&&s.session.value!==onlySession)continue;if(s.kind.value==="catalogue"&&!s.list.value||s.kind.value==="custom"&&!s.custom.value.trim())throw Error("Complete or remove each special request.");result.special.push({session:s.session.value,kind:s.kind.value,...(s.kind.value==="catalogue"?{itemId:s.list.value}:{label:s.custom.value.trim()}),note:s.note.value.trim()});}
  return result;
 };
}
export function mountDrinksPackages({call,$,getProfile,say}){
 const host=$("drinks-package-panel"),doc=host.ownerDocument;
 const make=(tag,text)=>{const n=doc.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
 const button=(parent,label,fn)=>{const b=make("button",label);b.type="button";b.onclick=fn;parent.append(b);return b;};
 const field=(parent,label,control)=>{const l=make("label",label+" ");l.append(control);parent.append(l);return control;};
 const input=(parent,label,value,change,type="text")=>{const n=make("input");n.type=type;if(type==="checkbox")n.checked=!!value;else n.value=value??"";n.onchange=()=>change(type==="checkbox"?n.checked:type==="number"?Number(n.value):n.value);field(parent,label,n);return n;};
 const select=(parent,label,items,value,change)=>{const n=make("select");for(const [v,t] of items){const o=make("option",t);o.value=v;n.append(o);}n.value=value??"";n.onchange=()=>change(n.value);field(parent,label,n);return n;};
 let serial=0;
 async function open(requestedEventId="",receiptId=""){
  const token=++serial,profile=getProfile();host.hidden=false;host.replaceChildren(make("p","Loading drinks packages…"));
  try{
   const data=await call("/api/drinks-packages");if(token!==serial||profile!==getProfile()||host.hidden)return;
   host.replaceChildren(make("h2","Drinks Packages"));
   const actions=make("div"),body=make("div");host.append(actions,body);
   function browse(){
    body.replaceChildren();
    for(const type of ["soft","alcohol"]){
     const packages=data.packages.filter(p=>p.enabled!==false&&p.type===type);if(!packages.length)continue;
     body.append(make("h3",type==="soft"?"Soft Drinks Packages":"Alcohol Packages"));
     const gallery=make("div");gallery.className="drinks-package-gallery";body.append(gallery);
     for(const p of packages){
      const c=make("details");c.className="drinks-package-card drinks-package-menu-card";
      const cover=make("summary");cover.className="food-menu-cover";
      const brand=make("small","RAGASAAN");brand.className="food-menu-brand";
      cover.append(brand,make("strong",p.name),make("small",typeof p.price==="number"?"£"+p.price.toFixed(2)+" + VAT":"Price not shown"),make("small",p.duration/60+" hours · minimum "+p.minGuests+" guests"));
      const groups=make("div");groups.className="food-menu-cover-preview";for(const g of p.groups.filter(g=>!g.fixed).slice(0,5))groups.append(make("span",g.name+(g.limit===null?"":" · Choose "+g.limit)));
      cover.append(groups,make("span","View package"));c.append(cover);
      if(p.notes)c.append(make("p",p.notes));
      for(const g of p.groups)c.append(make("p",g.name+(g.fixed?" · Included":g.limit===null?"":" · Choose "+g.limit)+": "+(g.choices.map(x=>x.label).join(", ")||"Recipe Book selection")));
      if(p.included?.length)c.append(make("p","Included extras: "+p.included.join(", ")));
      gallery.append(c);
     }
    }
   }
   button(actions,"Package list",browse);
   if(data.canSelect)button(actions,"Plan event packages",async()=>{
    body.replaceChildren(make("p","Loading assigned events…"));try{
     const x=await call("/api/ops/events");if(token!==serial||profile!==getProfile()||host.hidden)return;body.replaceChildren();
     const eventControl=select(body,"Event",[["","Select event"],...(x.events||[]).map(e=>[e.id,[e.no,e.date,e.venue,e.title].filter(Boolean).join(" · ")])],requestedEventId,loadEvent);
     const area=make("div");body.append(area);let generation=0;
     async function loadEvent(id){const turn=++generation;area.replaceChildren();if(!id)return;try{
      const event=await call("/api/drinks-packages/event/"+encodeURIComponent(id));if(turn!==generation||token!==serial||profile!==getProfile()||host.hidden)return;
      const saved=event.draft||{},controls=make("div"),picker=make("div");area.append(controls,picker);
      let share=saved.shareWithClient===true,prices=saved.showPrices===true;
      input(controls,"Enable client package selection",share,v=>share=v,"checkbox");input(controls,"Show client prices",prices,v=>prices=v,"checkbox");
      const collect=renderPackagePicker(picker,{packages:data.packages,sessions:event.event.sessions,requests:data.requests},saved.selection);
      const status=make("p",event.approved?.draftRevision===event.revision?"Approved":saved.status||"Not saved");area.append(status);
      if(receiptId&&id===requestedEventId)button(area,"Load client request into planner draft",async()=>{if(!window.confirm("Replace the current unapproved package draft with the client request?"))return;try{await call("/api/drinks-packages/event/"+encodeURIComponent(id),"POST",{receiptId,expectedRevision:event.revision,masterRevision:data.revision,shareWithClient:share,showPrices:prices});await loadEvent(id);}catch(e){status.textContent=e.message;}});
      const saveDraft=async(sessionName)=>{try{const selection=collect(sessionName);const r=await call("/api/drinks-packages/event/"+encodeURIComponent(id),"POST",{selection,...(sessionName!==undefined?{sessionSave:sessionName}:{}),expectedRevision:event.revision,masterRevision:data.revision,shareWithClient:share,showPrices:prices});event.revision=r.revision;status.textContent=(sessionName?sessionName+" draft saved. Other sessions retained.":"Draft saved.")+" Not released to PO.";}catch(e){status.textContent=e.message;}};
      const sessionBar=make("div");sessionBar.className="ops-work-actions";area.append(sessionBar);
      for(const sessionName of event.event.sessions)button(sessionBar,"Save "+sessionName+" draft",()=>saveDraft(sessionName));
      button(area,"Save planner draft (all sessions & shared alcohol)",()=>saveDraft());
      button(area,"Approve saved package draft",async()=>{if(!window.confirm("Approve the saved package selections for Event Sheet and PO review? Save any changes first. Special requests must be reviewed separately; they do not automatically create extra quantities."))return;try{const r=await call("/api/drinks-packages/event/"+encodeURIComponent(id),"POST",{action:"approve",expectedRevision:event.revision,masterRevision:data.revision,reviewedSpecial:true});status.textContent="Approved. Linked PO requires review. "+(r.warnings||[]).join(" ");}catch(e){status.textContent=e.message+" — check saved selection limits and Admin product/recipe mappings.";if(e.details?.length){const list=make("ul");for(const detail of e.details)list.append(make("li",detail));status.append(list);}}});

     }catch(e){if(turn===generation)area.replaceChildren(make("p",e.message));}}
     if(eventControl.value)await loadEvent(eventControl.value);
    }catch(e){body.replaceChildren(make("p",e.message));}
   });
   if(data.canEdit)button(actions,"Admin package settings",()=>{
    const draft=structuredClone(data.packages);
    function edit(){
     body.replaceChildren(make("h3","Package master settings"),make("p","Map each drink to its existing Product or Recipe record. Existing PO formulas remain the default. Recipe rates must be configured before automatic servings are enabled."));
     for(const p of draft){
      const card=make("details");card.className="drinks-package-card";card.append(make("summary",p.name));const form=make("div");card.append(form);body.append(card);
      input(form,"Package name",p.name,v=>p.name=v);input(form,"Enabled",p.enabled,v=>p.enabled=v,"checkbox");
      input(form,"Price + VAT",p.price,v=>p.price=v,"number");input(form,"Duration (minutes)",p.duration,v=>p.duration=v,"number");input(form,"Minimum guests",p.minGuests,v=>p.minGuests=v,"number");
      input(form,"Breakfast/lunch add-on",p.mealAddOn,v=>p.mealAddOn=v,"number");input(form,"Table wine add-on",p.tableWineAddOn,v=>p.tableWineAddOn=v,"number");
      input(form,"Terms / notes",p.notes,v=>p.notes=v);
      input(form,"Included extras (semicolon separated)",p.included.join("; "),v=>p.included=v.split(";").map(x=>x.trim()).filter(Boolean));
      for(const g of p.groups){
       const section=make("fieldset");section.append(make("legend",g.name));form.append(section);
       input(section,"Category name",g.name,v=>g.name=v);input(section,"Fixed inclusion",g.fixed,v=>g.fixed=v,"checkbox");
       const limit=make("input");limit.type="number";limit.min="0";limit.max="100";limit.value=g.limit??"";limit.onchange=()=>g.limit=limit.value===""?null:Number(limit.value);field(section,"Selection limit (blank = unspecified)",limit);
       select(section,"Calculation method",[["existing-po","Existing PO rules"],["servings-per-guest","Recipe servings per guest"],["manual-review","Manual review"]],g.formula.method,v=>g.formula.method=v);
       const rate=make("input");rate.type="number";rate.min="0";rate.max="20";rate.step="0.01";rate.value=g.formula.servingsPerGuest??"";rate.onchange=()=>g.formula.servingsPerGuest=rate.value===""?null:Number(rate.value);field(section,"Servings per guest",rate);
       const list=g.kind==="recipe"?data.options.recipes:data.options.products;
       const rows=make("div");section.append(rows);
       function choices(){
        rows.replaceChildren();for(const c of g.choices){const row=make("div");row.className="drinks-package-request";rows.append(row);input(row,"Guest wording",c.label,v=>c.label=v);
         select(row,"Mapped "+g.kind,[["","Unmapped — review required"],...list.map(x=>[x.id,x.label+" · "+x.category])],c.ref,v=>c.ref=v);
         button(row,"Remove",()=>{g.choices.splice(g.choices.indexOf(c),1);choices();});
        }
       }
       button(section,"+ Add / replace choice",()=>{g.choices.push({label:"",ref:""});choices();});choices();
      }
     }
     const status=make("p");body.append(status);
     button(body,"Save package master",async()=>{try{const r=await call("/api/drinks-packages","POST",{expectedRevision:data.revision,packages:draft});data.revision=r.revision;data.packages=structuredClone(draft);status.textContent="Package master saved. Existing event drafts require review after catalogue changes.";}catch(e){status.textContent=e.message;}});
    }edit();
   });
   browse();if(requestedEventId&&data.canSelect)actions.children[1]?.click();
  }catch(e){if(token===serial&&profile===getProfile())host.replaceChildren(make("p",e.message));}
 }
 return {open,close(){serial++;host.hidden=true;host.replaceChildren();}};
}
