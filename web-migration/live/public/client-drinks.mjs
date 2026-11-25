const root=document.querySelector("#main"),form=document.querySelector("#choices"),status=document.querySelector("#status");
const esc=text=>String(text??"").replace(/[&<>"]/g,ch=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[ch]));
let data=null;
const note=(value,error=false)=>{status.textContent=value;status.classList.toggle("error",error);};
async function load(){
 try{
  const r=await fetch("/api/client/drinks",{credentials:"same-origin",cache:"no-store"});
  const j=await r.json();if(!r.ok)throw Error(j.error||"Invitation is unavailable");
  data=j;
  const pending=j.status==="pending_review"||j.status==="approved";
  const sections=Object.entries(j.packages).map(([session,p])=>{
   const existing=j.proposed?.[session]||p;
   const groups=p.groups.map(g=>'<fieldset class="group" data-group="'+esc(g.id)+'"><legend><strong>'+esc(g.label)+'</strong> '+(g.limit!=null?' · choose up to '+g.limit:'')+'</legend><div class="choices">'+
    g.options.map(x=>'<label class="choice"><input type="checkbox" value="'+esc(x)+'" data-session="'+esc(session)+'" data-choice-group="'+esc(g.id)+'"'+((existing.selected?.[g.id]||[]).includes(x)?' checked':'')+(pending?' disabled':'')+'> '+esc(x)+'</label>').join("")+'</div></fieldset>').join("");
   const drinks=(type,limit)=>'<label class="field">'+(type==="cocktails"?"Cocktails":"Mocktails")+
    (limit!=null?' · up to '+limit+' different choices':' · planner to confirm')+
    '<input data-session="'+esc(session)+'" data-list="'+type+'" type="text" maxlength="700" placeholder="Names separated by commas" value="'+esc((existing[type]||[]).join(", "))+'"'+(pending?' disabled':'')+'></label>';
   return '<section class="section" data-package-session="'+esc(session)+'"><h2>'+esc(session)+' · '+esc(p.tier||p.base)+'</h2>'+
    '<p class="muted">Available categories and selection limits shown below. Your planner will review all submitted choices.</p>'+groups+
    drinks("cocktails",p.cocktailLimit?.cocktails)+drinks("mocktails",p.cocktailLimit?.mocktails)+'</section>';
  }).join("");
  form.innerHTML='<h2>Event '+esc(j.event.number||"")+' · '+esc(j.event.date)+'</h2>'+sections+
    (pending?'<p class="muted">'+(j.status==="approved"?"Your selection has been approved. You can print this copy until the event finishes.":"Your previous selection is awaiting planner review.")+'</p><button type="button" id="print-choices">Print selections</button>':
     '<button type="submit">Submit choices to planner</button>');
  form.hidden=false;root.setAttribute("aria-busy","false");
  form.querySelector("#print-choices")?.addEventListener("click",()=>window.print());
  note(j.status==="approved"?"Selections approved by the planner.":pending?"Your choices are awaiting planner review.":"Choices remain a draft until you submit and the planner approves them.");
 }catch(e){root.setAttribute("aria-busy","false");note(e.message,true);}
}
form.addEventListener("submit",async ev=>{
 ev.preventDefault();if(!data||["pending_review","approved"].includes(data.status))return;
 const packages={};
 for(const [session,p] of Object.entries(data.packages)){
  const section=[...form.querySelectorAll("[data-package-session]")].find(x=>x.dataset.packageSession===session);
  const selected={};
  for(const group of p.groups){
   const values=[...section.querySelectorAll('[data-choice-group]')].filter(x=>x.dataset.choiceGroup===group.id&&x.checked).map(x=>x.value);
   if(group.limit!=null&&values.length>group.limit){note(session+" · "+group.label+": too many choices.",true);return;}
   if(values.length)selected[group.id]=values;
  }
  const names=type=>String(section.querySelector('[data-list="'+type+'"]')?.value||"").split(",").map(s=>s.trim()).filter(Boolean);
  packages[session]={selected,cocktails:names("cocktails"),mocktails:names("mocktails")};
 }
 const button=form.querySelector('button[type="submit"]');button.disabled=true;root.setAttribute("aria-busy","true");
 try{
  const response=await fetch("/api/client/drinks",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json","X-Client-CSRF":data.csrf},body:JSON.stringify({packages})});
  const result=await response.json();if(!response.ok)throw Error(result.error||"Unable to submit choices");
  form.innerHTML='<section class="section"><h2>Selections submitted</h2><p>Your planner will review and approve them before the Event Sheet or purchase orders are updated.</p></section>';
  note("Submitted for review.");
 }catch(e){button.disabled=false;note(e.message,true);}
 finally{root.setAttribute("aria-busy","false");}
});
load();