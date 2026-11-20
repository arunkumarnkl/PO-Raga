import {cleanOrder,deliveryRows,items,rules,suggestion} from "./cclg-engine.mjs";
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
const options=(values,current)=>values.map(([value,label])=>`<option value="${esc(value)}"${value===current?" selected":""}>${esc(label)}</option>`).join("");
const patterns=[/high.?ball|hi.?ball|slim.?jim/i,/white wine/i,/red wine/i,/champagne|flute/i,/lassi/i,/coupe/i,/rock/i,/mule/i,/hurricane/i,/sling/i,/martini/i,/whisk/i,/shot/i,/pint/i];
export function openCCLG({event,venue,products,suppliers,show,host,save,close,standalone=false}){
 const order=cleanOrder(event.cclg)||{sessions:{},lines:{}};
 const sessions=event.sessions,glassInputs=event.cclgInputs||{};
 const unit="Warehouse / Unit",sourceList=[unit,...new Set(suppliers.map(v=>v.name).filter(v=>v&&v!==unit&&!/^suppliers?$/i.test(v.trim())))];
 const norm=s=>String(s||"").toLowerCase().trim();
 for(const s of sessions){
  const settings=order.sessions[s.name]||={style:"Buffet",hall:"",qty:{}};
  if(settings.tables==null)settings.tables=glassInputs.tables?.[s.name]??(Number(event.calc?.tables)||Math.ceil(s.pax/(Number(event.calc?.guestsPerTable)||12)));
 }
 const rows=Object.entries(items);
 for(const [id,[cat,,varieties,reusable]] of rows){
  if(order.lines[id])continue;
  const isGlass=cat==="Glass Ware",matches=isGlass?products.filter(p=>patterns[Number(id.slice(1))-100]?.test(p.name)):[];
  order.lines[id]={source:(cat==="Linen"?event.bookings?.Linen?.supplier:event.bookings?.CCG?.supplier)||((cat==="Warehouse"||cat==="Service Gears")?unit:""),variety:varieties.split(",")[0],sku:matches.length===1?matches[0].id:"",reuse:reusable};
 }
 let filter="",preview="",problems=[],drawing=false,deliverySnapshot=[];
 const printed=lines=>[...new Set(lines.map(d=>d.source+" · "+d.hall))].map(group=>"<h3>"+esc(group)+"</h3>"+table(["Item","Variety","Required","Order"],lines.filter(d=>d.source+" · "+d.hall===group).map(d=>"<tr><td>"+esc(d.name)+"</td><td>"+esc(d.variety)+"</td><td>"+d.qty+"</td><td>"+d.order+(items[d.id]?.[0]==="Glass Ware"?" crate(s) × "+d.pack:"")+"</td></tr>").join(""))).join("");

 const col=(s)=>order.sessions[s.name];
 const hall=s=>col(s).hall||s.hall||event.hall||venue?.name||"";
 const table=(heads,body)=>`<div class="grid"><table><thead><tr>${heads.map(h=>"<th>"+esc(h)+"</th>").join("")}</tr></thead><tbody>${body}</tbody></table></div>`;
 const field=(i,p,v,type="number")=>`<input aria-label="${esc(p)}" data-i="${i}" data-p="${p}" type="${type}" ${type==="number"?'min="0" max="1000000" step="1"':'maxlength="65"'} value="${esc(v)}">`;
 const check=(i,p,label,v)=>`<label><input type="checkbox" data-i="${i}" data-p="${p}" ${v?"checked":""}>${esc(label)}</label>`;
 function total(id,s){
  const c=col(s),override=c.qty[id];
  if(override!=null)return override;
  const line=order.lines[id];
  const drink=glassInputs.glassDemand?.find(d=>d.id===line.sku);
  return suggestion(id,s,c)+(drink?.sessions?.[s.name]||0);
 }
 function calculate(){
  const output=[],groups=new Map(),issues=new Set(),chosen=new Set();
  deliverySnapshot=[];
  for(const d of glassInputs.glassDemand||[])if(!Object.values(order.lines).some(l=>l.sku===d.id))issues.add("Match Drinks PO glass "+(products.find(p=>p.id===d.id)?.name||d.id)+" to a glass row.");

  for(const [id,[category,name,varieties,reusable]] of rows){
   const line=order.lines[id],glass=category==="Glass Ware",product=products.find(p=>p.id===line.sku);
   const pack=glass&&Number.isSafeInteger(product?.pack)&&product.pack>0?product.pack:glass?0:1;
   if(product&&chosen.has(product.id))issues.add("Select the glass product "+product.name+" on one row only.");
   if(product)chosen.add(product.id);
   const counts=sessions.map(s=>({qty:total(id,s),hall:hall(s)}));
   const deliveries=deliveryRows(counts,pack,line.reuse);
   const source=line.source||"Choose supplier";
   if(deliveries.length&&!line.source)issues.add("Choose a source for "+name+".");
   if(deliveries.length&&glass&&!pack)issues.add("Choose a Products SKU with a whole glasses-per-crate size for "+name+".");
   for(const d of deliveries){
    if(!d.hall)issues.add("Enter the delivery hall.");
    if(d.order!==null)deliverySnapshot.push({id,hall:d.hall,name:product?.name||name,variety:line.variety,source,qty:d.qty,pack,order:d.order});
    const loc=source+" · "+d.hall;
    if(!groups.has(loc))groups.set(loc,[]);
    groups.get(loc).push([product?.name||name,line.variety,d.qty,glass?(pack?d.order+" crate(s) × "+pack:"Set crate size"):d.order]);
   }
   if(filter&&filter!==category)continue;
   const choices=[...new Set([line.source,...sourceList])].filter(Boolean);
   const skuOptions=glass?`<select aria-label="Glass product and crate size" data-id="${id}" data-line="sku">${options([["","Choose glass SKU"],...products.map(p=>[p.id,p.name+" · "+(p.pack?p.pack+"/crate":"set crate size in Products")])],line.sku)}</select>`:"";
   output.push(`<tr><td>${esc(id)}</td><td>${esc(name)}${skuOptions}<input aria-label="Variety" data-id="${id}" data-line="variety" value="${esc(line.variety)}" maxlength="120" placeholder="Variety"></td>${sessions.map((s,i)=>`<td><input aria-label="${esc(name+" "+s.name)}" type="number" min="0" max="1000000" step="1" data-i="${i}" data-qty="${id}" placeholder="${total(id,s)}" value="${col(s).qty[id]??""}"></td>`).join("")}<td>${glass&&!pack&&deliveries.length?"Set crate size":deliveries.reduce((sum,d)=>sum+(d.order||0),0)+(glass?" crates":"")}</td><td><select aria-label="Source" data-id="${id}" data-line="source">${options([["","Choose supplier"],...choices.map(v=>[v,v])],line.source)}</select>${reusable||glass?`<label><input type="checkbox" data-id="${id}" data-line="reuse" ${line.reuse?"checked":""}>Reuse within hall</label>`:""}</td></tr>`);
  }
  preview=[...groups].map(([loc,lines])=>"<section><h3>"+esc(loc)+"</h3>"+table(["Item","Variety","Required","Order"],lines.map(l=>"<tr>"+l.map(v=>"<td>"+esc(v)+"</td>").join("")+"</tr>").join(""))+"</section>").join("");
  problems=[...issues];
  return table(["ID","Item / variety",...sessions.map(s=>s.name+" · "+hall(s)),"Order qty","Source"],output.join(""));
 }
 function render(){
  if(drawing)return;
  drawing=true;
  const controls=sessions.map((s,i)=>{
   const c=col(s);
   return `<fieldset><legend>${esc(s.name)} · ${esc(s.pax)} guests</legend><div class="field-grid"><label>Service style<select data-i="${i}" data-p="style">${options(Object.keys(rules).map(k=>[k,k]),c.style)}</select></label><label>Tables${field(i,"tables",c.tables)}</label><label>Delivery hall${field(i,"hall",hall(s),"text")}</label></div>${check(i,"coffee","Tea & coffee",c.coffee)}${check(i,"dessert","Dessert crockery & cutlery",c.dessert)}${check(i,"lassi","Lassi",c.lassi)}${c.style==="Table service"?check(i,"buffetDessert","Buffet dessert",c.buffetDessert):""}${c.style==="Buffet"&&/lunch|dinner/i.test(s.name)?check(i,"thali","Steel thali",c.thali)+(c.thali?"<label>Katori per thali"+field(i,"katori",c.katori||0)+"</label>":""):""}${c.style==="Bowl food"?"<label>White bowls"+field(i,"white",c.white||0)+"</label><label>Coloured bowls"+field(i,"colour",c.colour||0)+"</label>":""}</fieldset>`;
  }).join("");
  const body=calculate();
  const low=[];
  for(const s of sessions)if(col(s).style==="Table service"&&!/reception|drinks/i.test(s.name)){
   for(const id of ["C102","C103","C104","C110s","C111s","C112s","C113s","C114s","C115s","C116s"]){
    const ratio=col(s).buffetDessert?(id==="C112s"?0.7:id==="C116s"?1.1:1):1;
    if(total(id,s)<Math.ceil(s.pax*ratio-1e-8))low.push(s.name+" · "+items[id][1]);
   }
  }
  show("Build CCLG PO",`<div id="cclg-work"><h3>${esc(venue?.name)} · ${esc(event.date)} · Event ${esc(event.no)}</h3><p>${standalone?"Standalone order":"From Weekly Planning"} · ${esc(event.title)} ${esc(event.dayName)}</p>${controls}<p>${standalone?"Enter glassware quantities by session.":glassInputs.drinksReady?"Linked Drinks PO · check cocktail glass SKU matches.":"Drinks PO unavailable or needs review. Enter cocktail and mocktail glass quantities by session."}</p><h3>Calculate & review</h3><label>Category <select data-filter>${options([["","All items"],...[...new Set(rows.map(([,r])=>r[0]))].map(k=>[k,k])],filter)}</select></label><p>Suggested quantities appear in empty fields. Clear an override to restore the suggestion. Glassware orders round up by delivery hall.</p>${body}${low.length?"<p>Below three-course allowance: "+esc(low.join(", "))+"</p>":""}<h3>Order preview</h3>${preview||"<p>No quantities entered.</p>"}<p role="status">${esc(problems.join(" "))}</p><div class="actions"><button type="button" data-save>Save draft</button><button type="button" data-final>Preview & save PO</button><button type="button" data-print>Print PO</button>${order.deliveries?.length?'<button type="button" data-saved-print>Print last saved PO</button>':""}<button type="button" data-close>Close</button></div></div>`);
  const root=host("cclg-work");
  root.onchange=({target:t})=>{
   if(!t.checkValidity()){t.reportValidity();return;}
   if(t.hasAttribute("data-filter"))filter=t.value;
   else if(t.dataset.line)order.lines[t.dataset.id][t.dataset.line]=t.type==="checkbox"?t.checked:t.value;
   else{
    const s=col(sessions[Number(t.dataset.i)]);
    if(t.dataset.qty){if(t.value==="")delete s.qty[t.dataset.qty];else s.qty[t.dataset.qty]=Number(t.value);}
    else s[t.dataset.p]=t.type==="checkbox"?t.checked:t.type==="number"?Number(t.value):t.value;
   }
   render();
  };
  root.onclick=async({target:t})=>{
   if(t.hasAttribute("data-close"))return close();
   if(t.hasAttribute("data-saved-print")){
    host("print-area").innerHTML='<section class="print-page"><h2>Saved CCLG PO · '+esc(event.no)+'</h2><p>'+esc(venue?.name)+" · "+esc(event.date)+'</p>'+printed(order.deliveries)+"</section>";
    window.print();return;
   }
   if(!t.matches("[data-save],[data-final],[data-print]"))return;
   if(!t.hasAttribute("data-save")&&(problems.length||!preview)){root.querySelector('[role="status"]').textContent=problems[0]||"Enter a quantity first.";return;}
   if(t.hasAttribute("data-print")){
    host("print-area").innerHTML='<section class="print-page"><h2>CCLG purchase order · '+esc(event.no)+'</h2><p>'+esc(venue?.name)+" · "+esc(event.date)+'</p>'+preview+"</section>";
    window.print();return;
   }
   if(t.hasAttribute("data-final"))order.deliveries=deliverySnapshot;
   const controls=[...root.querySelectorAll("[data-save],[data-final]")];
   controls.forEach(b=>b.disabled=true);
   try{await save(cleanOrder(order));}
   catch(e){root.querySelector('[role="status"]').textContent=e.message;}
   finally{controls.forEach(b=>b.disabled=false);}
  };
  drawing=false;
 }
 render();
}
