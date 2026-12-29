const el=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
const btn=(text,fn)=>{const b=el("button",text);b.type="button";b.className="secondary";b.addEventListener("click",fn);return b;};
const money=p=>new Intl.NumberFormat("en-GB",{style:"currency",currency:"GBP"}).format(p/100);
const pence=value=>{
 const raw=String(value||"0");
 if(!/^\d+(\.\d{1,2})?$/.test(raw))throw Error("Enter prices with up to two decimal places.");
 const [a,b=""]=raw.split(".");return Number(a)*100+Number(b.padEnd(2,"0"));
};
export function mountTakeaways({call,can,getProfile}){
 const dialog=el("dialog");dialog.className="raga-hub-dialog";document.body.append(dialog);
 let profile=null,orders=[],offset=null,ticket=0;
 const msg=t=>{const n=el("p",t);n.setAttribute("role","status");return n;};
 function frame(title){
  dialog.replaceChildren();const head=el("div");head.className="raga-hub-dialog-head";
  head.append(el("h2",title),btn("Close",()=>dialog.close()));dialog.append(head);
  if(!dialog.open)dialog.showModal();
 }
 function field(parent,label,type,value="",options=null){
  const wrap=el("label",label),input=el(options?"select":type==="textarea"?"textarea":"input");
  if(options)for(const value of options){const opt=el("option",value);opt.value=value;input.append(opt);}
  else if(type!=="textarea")input.type=type;
  input.value=value;wrap.append(input);parent.append(wrap);return input;
 }
 async function load(append=false){
  const current=profile,version=++ticket;
  const data=await call("/api/hub/takeaways?offset="+(append?offset:0));
  if(version!==ticket||current!==getProfile()||!dialog.open)return false;
  orders=append?[...orders,...data.orders]:data.orders;offset=data.nextOffset;return true;
 }
 async function open(next){
  profile=next;frame("Takeaway orders");dialog.append(msg("Loading orders…"));
  try{if(await load())list();}catch(e){if(dialog.open)dialog.append(msg(e.message),btn("Retry",()=>void open(next)));}
 }
 function list(){
  frame("Takeaway orders");
  if(can(profile,"planning","edit"))dialog.append(btn("New takeaway order",()=>edit(null)));
  const search=el("input");search.type="search";search.placeholder="Search loaded orders";search.setAttribute("aria-label","Search loaded orders");
  const host=el("div");host.className="raga-hub-list";
  const draw=()=>{
   host.replaceChildren();const q=search.value.toLowerCase().trim();
   const found=orders.filter(o=>[o.customer,o.date,o.status,...o.items.map(i=>i.name)].join(" ").toLowerCase().includes(q));
   for(const o of found){const row=el("article");row.append(el("strong",o.customer),el("span",[o.date,o.time,o.status,o.payment,money(o.totalPence)].join(" · ")),btn(can(profile,"planning","edit")?"Open":"View",()=>edit(o)));host.append(row);}
   if(!found.length)host.append(msg("No matching loaded orders."));
  };
  search.addEventListener("input",draw);draw();dialog.append(search,host);
  if(offset!==null)dialog.append(btn("Load more",async()=>{try{if(await load(true))list();}catch(e){dialog.append(msg(e.message));}}));
 }
 function edit(order){
  frame(order?"Takeaway order":"New takeaway order");const o=order||{},form=el("form");form.className="raga-hub-form";
  const customer=field(form,"Customer","text",o.customer);customer.required=true;customer.maxLength=120;
  const contact=field(form,"Contact details","text",o.contact);contact.maxLength=254;
  const date=field(form,"Collection date","date",o.date);date.required=true;
  const time=field(form,"Collection time","time",o.time);time.required=true;
  const status=field(form,"Order status","select",o.status||"Draft",["Draft","Confirmed","Preparing","Ready","Collected","Cancelled"]);
  const payment=field(form,"Payment status","select",o.payment||"Unpaid",["Unpaid","Part paid","Paid","Refunded"]);
  const lines=el("div");lines.className="raga-hub-sessions";const rows=[];
  const total=el("strong","Order total £0.00");
  function recalc(){try{total.textContent="Order total "+money(rows.reduce((sum,r)=>sum+Number(r.qty.value)*pence(r.price.value),0));}catch{total.textContent="Check item prices";}}
  function add(item={}){
   if(rows.length>=50)return;
   const row=el("div"),name=field(row,"Item","text",item.name),qty=field(row,"Quantity","number",item.qty??1),price=field(row,"Unit price (£)","number",item.unitPence===undefined?"":(item.unitPence/100).toFixed(2));
   name.required=true;name.maxLength=150;qty.required=true;qty.min="1";qty.max="10000";qty.step="1";price.required=true;price.min="0";price.max="1000000";price.step="0.01";
   const r={row,name,qty,price};rows.push(r);
   row.append(btn("Remove item",()=>{if(rows.length<=1)return;rows.splice(rows.indexOf(r),1);row.remove();recalc();}));
   row.addEventListener("input",recalc);lines.append(row);recalc();
  }
  for(const item of o.items||[{}])add(item);
  form.append(lines,btn("Add item",()=>add()),total);
  const notes=field(form,"Notes","text",o.notes);notes.maxLength=1000;
  const save=el("button","Save order");save.type="submit";
  if(can(profile,"planning","edit"))form.append(save);
  else for(const input of form.querySelectorAll("input,select"))input.disabled=true;
  form.append(btn("Back to orders",list));const message=msg("");dialog.append(form,message);
  form.addEventListener("submit",async e=>{
   e.preventDefault();save.disabled=true;message.textContent="Saving…";
   try{
    const payload={customer:customer.value,contact:contact.value,date:date.value,time:time.value,status:status.value,payment:payment.value,notes:notes.value,
     items:rows.map(r=>({name:r.name.value,qty:Number(r.qty.value),unitPence:pence(r.price.value)}))};
    await call("/api/hub/takeaways"+(order?"/"+order.id:""),order?"PATCH":"POST",{order:payload,revision:order?.revision});
    if(!dialog.open)return;if(await load())list();
   }catch(e){message.textContent=e.message||"Unable to save order.";}finally{save.disabled=false;}
  });
 }
 dialog.addEventListener("close",()=>{ticket++;profile=null;orders=[];});
 return {open,clear(){ticket++;profile=null;orders=[];if(dialog.open)dialog.close();}};
}
