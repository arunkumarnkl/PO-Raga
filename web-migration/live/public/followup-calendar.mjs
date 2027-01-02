// Self-contained renderer, also embedded in the Sales workspace.
export function mountFollowupCalendar(host,request,{canEdit=true,eventLabel=""}={}){
 const doc=host.ownerDocument,el=(tag,text,cls)=>{const n=doc.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
 const button=(label,fn)=>{const b=el("button",label);b.type="button";b.onclick=fn;return b;};
 const local=()=>{const p=Object.fromEntries(new Intl.DateTimeFormat("en-GB",{timeZone:"Europe/London",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).formatToParts(new Date()).map(x=>[x.type,x.value]));return p.year+"-"+p.month+"-"+p.day+"T"+p.hour+":"+p.minute;};
 const shift=(month,n)=>new Date(Date.UTC(+month.slice(0,4),+month.slice(5)-1+n,1)).toISOString().slice(0,7);
 const dayShift=(day,n)=>new Date(Date.parse(day+"T12:00:00Z")+n*86400000).toISOString().slice(0,10);
 const fmt=(v,opts)=>new Intl.DateTimeFormat("en-GB",{timeZone:"UTC",...opts}).format(new Date(v+"Z"));
 let month=local().slice(0,7),selected="",tasks=[],filter="open",busy=false,disposed=false;
 const root=el("section",undefined,"follow-calendar");host.replaceChildren(root);
 const status=el("p");status.setAttribute("role","status");
 const refresh=async()=>{
  if(busy||!root.isConnected)return;
  busy=true;status.textContent="Loading follow-ups…";
  try{const r=await request();if(disposed||!root.isConnected)return;tasks=r.tasks||[];status.textContent="";canEdit=r.canEdit!==false;draw();}
  catch(e){if(root.isConnected)status.textContent=e.message||"Could not load follow-ups.";}
  finally{busy=false;}
 };
 const save=async(input,dialog)=>{
  if(busy)return;busy=true;
  const msg=dialog.querySelector("[role=status]");msg.textContent="Saving…";
  try{await request(input);dialog.close();dialog.remove();}
  catch(e){msg.textContent=e.message||"Could not save. Refresh and try again.";busy=false;return;}
  busy=false;await refresh();
 };
 function editor(row,day){
  const dialog=el("dialog",undefined,"follow-dialog"),form=el("form");dialog.append(form);
  form.append(el("h3",row?"Edit follow-up":"Add follow-up"),el("p",eventLabel,"follow-muted"));
  const field=(label,tag,type,value,opts=[])=>{
   const wrap=el("label",label),input=el(tag);if(type)input.type=type;
   for(const [v,t] of opts){const o=el("option",t);o.value=v;input.append(o);}
   input.value=value||"";wrap.append(input);form.append(wrap);return input;
  };
  const title=field("Task title","input","text",row?.title);title.required=true;title.maxLength=160;
  const type=field("Task type","select","",row?.type||"Call",["Call","Email","Meeting","Venue visit","Tasting follow-up","Proposal follow-up","Other"].map(x=>[x,x]));
  const owner=field("Responsible team","select","",row?.ownerRole||"Sales",[["Sales","Sales"],["Planner","Planner / Co-Ordinator"]]);
  const start=field("From · UK time","input","datetime-local",row?.start||((day||local().slice(0,10))+"T09:00"));start.required=true;
  const end=field("To · UK time","input","datetime-local",row?.end||((day||local().slice(0,10))+"T09:30"));end.required=true;
  const reminder=field("Remind me / team at","input","datetime-local",row?.reminder||"");
  const note=field("Notes","textarea","",row?.notes||"");note.maxLength=1000;note.rows=3;
  const hint=el("p","In-app reminder appears in the follow-up calendar when due.","follow-muted");form.append(hint);
  const msg=el("p");msg.setAttribute("role","status");form.append(msg);
  const actions=el("div",undefined,"follow-actions"),cancel=button("Cancel",()=>dialog.close()),submit=el("button","Save task","follow-primary");submit.type="submit";actions.append(cancel,submit);form.append(actions);
  start.onchange=()=>{if(!row&&start.value&&end.value<=start.value){const d=new Date(start.value+":00Z");d.setUTCMinutes(d.getUTCMinutes()+30);end.value=d.toISOString().slice(0,16);}};
  form.onsubmit=e=>{e.preventDefault();if(end.value<=start.value||reminder.value&&reminder.value>start.value){msg.textContent="End must follow start. Reminder must be at or before start.";return;}
   submit.disabled=true;void save({id:row?.id||crypto.randomUUID(),revision:row?.revision||0,action:"save",title:title.value,type:type.value,ownerRole:owner.value,start:start.value,end:end.value,reminder:reminder.value||null,notes:note.value},dialog).finally(()=>{submit.disabled=false;});
  };
  dialog.addEventListener("close",()=>dialog.remove(),{once:true});root.append(dialog);dialog.showModal();title.focus();
 }
 async function action(row,kind){
  if(kind==="delete"&&!confirm("Delete this follow-up task?"))return;
  if(busy)return;busy=true;status.textContent="Saving…";
  try{await request({id:row.id,revision:row.revision,action:kind});busy=false;await refresh();}
  catch(e){busy=false;status.textContent=e.message||"Could not save.";}
 }
 function draw(){
  const head=el("div",undefined,"follow-head"),heading=el("div");heading.append(el("h3","Follow-up calendar"),el("p",eventLabel+" · UK time","follow-muted"));head.append(heading);
  if(canEdit)head.append(button("+ Add reminder task",()=>editor(null,selected||local().slice(0,10))));
  const nav=el("div",undefined,"follow-actions"),label=el("strong",fmt(month+"-01T12:00",{month:"long",year:"numeric"}));
  nav.append(button("‹",()=>{month=shift(month,-1);selected="";draw();}),label,button("›",()=>{month=shift(month,1);selected="";draw();}),button("Today",()=>{month=local().slice(0,7);selected=local().slice(0,10);draw();}),button("Refresh",()=>void refresh()));
  const due=tasks.filter(t=>t.status==="Open"&&t.reminder&&t.reminder<=local());
  const alert=el("p",due.length?due.length+" reminder"+(due.length===1?" is":"s are")+" due or overdue.":"No reminders due.","follow-alert");alert.dataset.due=String(!!due.length);
  const grid=el("div",undefined,"follow-grid");for(const d of ["Mon","Tue","Wed","Thu","Fri","Sat","Sun"])grid.append(el("small",d));
  const first=month+"-01",offset=(new Date(first+"T12:00Z").getUTCDay()+6)%7,start=dayShift(first,-offset);
  for(let i=0;i<42;i++){
   const d=dayShift(start,i),cell=button(String(+d.slice(-2)),()=>{selected=selected===d?"":d;draw();});
   cell.className="follow-day";cell.dataset.outside=String(!d.startsWith(month));cell.dataset.selected=String(selected===d);
   const count=tasks.filter(t=>t.start.slice(0,10)===d&&t.status==="Open").length;
   if(count)cell.append(el("span",String(count),"follow-count"));cell.setAttribute("aria-label",d+", "+count+" open tasks");grid.append(cell);
  }
  const filters=el("div",undefined,"follow-actions");
  for(const [k,l] of [["open","Open"],["completed","Completed"],["all","All"]]){const b=button(l,()=>{filter=k;draw();});b.setAttribute("aria-pressed",String(filter===k));filters.append(b);}
  if(selected)filters.append(button("Clear day "+selected,()=>{selected="";draw();}));
  const list=el("div",undefined,"follow-list");
  const rows=tasks.filter(t=>t.start.startsWith(selected||month)&&(filter==="all"||t.status===(filter==="open"?"Open":"Completed")));
  if(!rows.length)list.append(el("p","No matching tasks.","follow-muted"));
  for(const t of rows){
   const card=el("article",undefined,"follow-card"),info=el("div");
   info.append(el("strong",t.title),el("p",t.type+" · "+t.ownerRole+" · "+t.start.replace("T"," ")+" – "+t.end.replace("T"," "),"follow-muted"),
    el("p",t.status+(t.status==="Open"&&t.reminder&&t.reminder<=local()?" · Reminder due":""),"follow-muted"));
   if(t.notes)info.append(el("p",t.notes));
   card.append(info);
   if(canEdit){const a=el("div",undefined,"follow-actions");if(t.status==="Open")a.append(button("Edit",()=>editor(t,t.start.slice(0,10))),button("Complete",()=>void action(t,"complete")));else a.append(button("Reopen",()=>void action(t,"reopen")));a.append(button("Delete",()=>void action(t,"delete")));card.append(a);}
   list.append(card);
  }
  root.replaceChildren(head,nav,alert,grid,filters,list,status);
 }
 void refresh();
 const timer=setInterval(()=>{if(!root.isConnected||disposed){clearInterval(timer);return;}if(!root.querySelector("dialog[open]")&&!busy)draw();},60000);
 return ()=>{disposed=true;clearInterval(timer);};
}
export const followupCalendarStyle=`
.follow-calendar{color:#173e32;background:#fffdf6;border:1px solid #cbb784;border-radius:12px;padding:14px;margin:12px 0;font:14px/1.45 system-ui,sans-serif;min-width:0}
.follow-calendar h3,.follow-dialog h3{font:22px Georgia,serif;margin:0}
.follow-head,.follow-actions,.follow-card{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.follow-head,.follow-card{justify-content:space-between}
.follow-actions{margin:10px 0}
.follow-calendar button,.follow-dialog button{font:inherit;color:#184335;background:#fffaf0;border:1px solid #b8a36b;border-radius:6px;padding:6px 10px;cursor:pointer}
.follow-calendar button[aria-pressed=true],.follow-dialog .follow-primary{background:#075044;color:white;border-color:#075044}
.follow-muted{color:#51665a;font-size:12px;margin:3px 0}
.follow-alert{padding:7px 10px;border-radius:6px;background:#edf3e9;color:#254936}
.follow-alert[data-due=true]{background:#f9e9bc;color:#694607}
.follow-grid{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:3px;text-align:center;margin:10px 0}
.follow-grid small{font-size:11px;color:#506559}
.follow-calendar .follow-day{min-width:0;min-height:32px;padding:3px;background:#fffaf0;border:1px solid #e0d4b2}
.follow-calendar .follow-day[data-outside=true]{opacity:.48}
.follow-calendar .follow-day[data-selected=true]{border:2px solid #146451}
.follow-count{display:inline-block;background:#145746;color:white;border-radius:10px;font-size:10px;padding:0 4px;margin-left:3px}
.follow-card{border-top:1px solid #e0d6bc;padding:9px 0;overflow-wrap:anywhere}
.follow-dialog{width:min(460px,94vw);max-height:90vh;overflow:auto;border:1px solid #bda568;border-radius:12px;background:#fffdf6;color:#173e32;padding:18px}
.follow-dialog::backdrop{background:#102d2580}
.follow-dialog form{display:grid;gap:8px}
.follow-dialog label{display:grid;gap:3px;font-size:12px;color:#29483b}
.follow-dialog :is(input,select,textarea){width:100%;font:14px system-ui;color:#173e32;background:white;border:1px solid #bba876;border-radius:5px;padding:6px;box-sizing:border-box}
`;
