import {sessionRooms} from "./session-halls.mjs";
export function draftRooms(form){
 const sessions=[...form.querySelectorAll("[data-event-session-row]")].map(row=>{
  const value=name=>row.querySelector('[name="eventSession'+name+'"]')?.value.trim()||"";
  return {name:value("Name"),hall:value("Hall"),pax:Number(value("Pax")),pack:value("Pack")};
 });
 return {sessions,hall:form.elements.eventDefaultHall?.value.trim()||""};
}
// Keep mounted rich-text fields and package controls alive when a shared
// room splits into two groups, or two groups return to one room.
export function bindHallChanges(form,refresh){
 let rooms=sessionRooms(draftRooms(form));
 form.addEventListener("change",ev=>{
  if(!["eventSessionHall","eventDefaultHall","eventSessionPax"].includes(ev.target.name))return;
  const next=sessionRooms(draftRooms(form)),changes=new Map();
  for(const [key,m] of next){
   const old=rooms.get(key);
   if(old&&m&&old.hall!==m.hall)changes.set(m.name,{from:old.hall,to:m.hall});
  }
  rooms=next;
  const field=(node,name)=>node.querySelector('[name="'+name+'"]');
  const bars=new Map([...form.querySelectorAll("[data-bar-row]")].map(r=>[r.dataset.barRow,r]));
  const table=form.querySelector(".ops-hall-note-table"),body=form.querySelector("[data-bar-service-table] tbody");
  const groups=new Map();
  for(const row of form.querySelectorAll("[data-hall-row]")){
   const session=field(row,"hallSession").value,input=field(row,"hallName"),change=changes.get(session);
   if(change&&input.value===change.from)input.value=change.to;
   const hall=input.value||"Unassigned hall";
   if(!groups.has(hall))groups.set(hall,[]);
   groups.get(hall).push(row);
   const pax=bars.get(row.dataset.hallRow)?.querySelector(".bar-pax"),meal=next.get(session.trim().toLowerCase().replace(/\s+/g," "));
   if(pax&&meal)pax.textContent=" · "+meal.pax+" PAX";
  }
  if(changes.size&&groups.size&&table){
   const headers=[];
   for(const [hall,rows] of groups){
    const group=rows[0].closest("[data-hall-location]").cloneNode(false);
    group.dataset.hallLocation=hall;
    const h=rows[0].closest("[data-hall-location]").querySelector("h5").cloneNode(true);
    h.firstChild.textContent=hall;group.append(h,...rows);headers.push(group);
   }
   table.querySelectorAll("[data-hall-location]").forEach(n=>n.remove());table.append(...headers);
   if(body){
    const head=body.querySelector(".bar-hall-heading");
    if(head){
     body.querySelectorAll(".bar-hall-heading").forEach(n=>n.remove());
     for(const [hall,rows] of groups){
      const tr=head.cloneNode(true);tr.querySelector("th").textContent=hall;body.append(tr);
      for(const row of rows){const bar=bars.get(row.dataset.hallRow);if(bar)body.append(bar);}
     }
    }
   }
  }
  for(const el of form.querySelectorAll('[data-seat-field="scope"] option,[data-floor-scope] option')){
   if(!el.value)continue;
   const [name,hall]=JSON.parse(el.value),change=changes.get(name);
   if(change&&hall===change.from){el.value=JSON.stringify([name,change.to]);el.textContent=[name,change.to].filter(Boolean).join(" · ");}
  }
  for(const row of form.querySelectorAll("[data-floor-fixture-row]")){
   const change=changes.get(row.querySelector('[data-fixture-field="session"]').value),hall=row.querySelector('[data-fixture-field="hall"]');
   if(change&&hall.value===change.from)hall.value=change.to;
  }
  if(changes.size)form.querySelector("[data-floor-scope]")?.dispatchEvent(new Event("change"));
  refresh();
 });
}
