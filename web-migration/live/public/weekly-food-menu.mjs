import {eventMenuSummary} from "./menu-event-summary.mjs";

const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const list=v=>Array.isArray(v)?v:[];
const compare=new Intl.Collator("en-GB",{numeric:true,sensitivity:"base"});
export function orderWeeklyMenuEvents(events){
 return [...events].sort((a,b)=>compare.compare(a.no||a.id,b.no||b.id)||String(a.date).localeCompare(String(b.date))||String(a.id).localeCompare(String(b.id)));
}
export function weeklyMenuWeek(week){
 if(typeof week!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(week))return null;
 const start=new Date(week+"T12:00:00Z");
 if(!Number.isFinite(+start)||start.toISOString().slice(0,10)!==week||start.getUTCDay()!==1)return null;
 const end=new Date(+start);end.setUTCDate(end.getUTCDate()+7);
 return {start:week,end:end.toISOString().slice(0,10)};
}
// Food-only projection: no client details, suppliers, finances, or drinks.
export function weeklyMenuEntry(event,sheet,raw={},review=null){
 const base={id:event.id,no:event.no||"",date:event.date||"",venue:event.venue||"",revision:sheet?.revision||0,meals:[]};
 if(!sheet)return {...base,status:"Not started",printable:false};
 if(sheet.status!=="Final"||!sheet.planner_approved_at||!sheet.client_approved_at)return {...base,status:"Awaiting final approval",printable:false};
 const sessions=list(raw.eventInfo?.sessions||event.sessions);
 const match=name=>sessions.find(s=>String(s.name).toLowerCase()===String(name).toLowerCase());
 const current=eventMenuSummary(review,sheet.revision);
 if(review?.locked&&review.approvalStatus==="Final"&&current.state==="draft"){
  const meals=current.meals.map(m=>({name:m.name,pax:match(m.name)?.pax??null,courses:m.dishes.reduce((groups,d)=>{
   const key=JSON.stringify([d.course,d.service,d.time]);let group=groups.find(g=>g.key===key);
   if(!group){group={key,course:d.course,service:d.service,time:d.time,dishes:[]};groups.push(group);}
   group.dishes.push(d.name);return groups;
  },[]).map(({key,...g})=>g)}));
  return {...base,meals,menuRevision:current.revision,status:"Ready",printable:meals.length>0};
 }
 // Never substitute draft Menu Studio data for a broken or stale approved pin.
 if(review)return {...base,status:"Approved menu requires review",printable:false};
 // Legacy final sheets with no pinned Pro menu retain their saved courses.
 const groups=new Map();
 for(const m of list(raw.menus)){
  const dishes=list(m.dishes).filter(d=>typeof d==="string"&&d.trim());
  if(!dishes.length)continue;
  const name=String(m.session||"General");
  if(!groups.has(name))groups.set(name,{name,pax:match(name)?.pax??null,courses:[]});
  groups.get(name).courses.push({course:m.course||"",service:m.servingType||"",time:m.time||"",dishes});
 }
 const meals=[...groups.values()];
 return {...base,meals,status:meals.length?"Legacy final · verify menu and allergens":"No saved food menu",printable:meals.length>0,legacy:true};
}
export function weeklyMenuPrintDocument(week,events){
 const printable=orderWeeklyMenuEvents(events.filter(e=>e.printable));
 if(!printable.length)throw Error("No approved food menus are available to print for this selection.");
 const pages=printable.map(e=>'<article class="weekly-menu-page"><header class="event-heading"><p class="brand">RAGASAAN · KITCHEN</p><h1>Food Menu · Event No '+esc(e.no||e.id)+'</h1><p>'+esc([e.date,e.venue].filter(Boolean).join(" · "))+'</p><p class="weekly-menu-revision">Event Sheet revision '+esc(e.revision)+(e.menuRevision?' · Menu revision '+esc(e.menuRevision):'')+'</p>'+(e.legacy?'<p class="event-approval">Legacy final menu — verify current approved menu and allergens before service.</p>':'')+'</header><div class="weekly-menu-meals">'+e.meals.map(m=>'<section class="weekly-menu-meal event-food"><h2>'+esc(m.name)+(m.pax!=null?' · '+esc(m.pax)+' guests':'')+'</h2>'+m.courses.map(c=>'<div class="weekly-menu-course"><h3>'+esc([c.course,c.service,c.time].filter(Boolean).join(" · ")||"Menu")+'</h3><ul>'+c.dishes.map(d=>'<li>'+esc(d)+'</li>').join("")+'</ul></div>').join("")+'</section>').join("")+'</div><footer class="weekly-menu-footer">Week commencing '+esc(week)+' · Food menu only · Refer to the approved allergen sheet separately.</footer></article>').join("");
 return '<!doctype html><html lang="en"><meta charset="utf-8"><title>Weekly Food Menus '+esc(week)+'</title><style></style><body>'+pages+'</body></html>';
}
