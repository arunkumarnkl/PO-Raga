// Shared control. The server alone determines departmental receipt permissions.
// A browser print dialog cannot prove a physical print; a reported receipt is
// explicit, not an allergen review or a service approval.
export async function mountCurrentAllergenControls({host,call,eventId,department='',active=()=>true}){
 const d=host.ownerDocument;
 const base='/api/ops/menu-allergens/'+encodeURIComponent(eventId)+'?department='+encodeURIComponent(department);
 const node=(tag,t)=>{const n=d.createElement(tag);n.textContent=t;return n;};
 async function load(){
  let x;try{x=await call(base);}catch(e){if(active())host.textContent='Current allergen summary unavailable. Check the saved menu.';return;}
  if(!active())return;
  const title=node('strong','Current Allergen Summary'),status=node('span',x.trackPrint?x.printStatus:'');
  status.setAttribute('role','status');
  if(x.printStatus==='Reprint required')status.className='ops-warning';
  const actions=node('div','');actions.className='ops-work-actions';
  const print=node('a',x.printStatus==='Reprint required'?'Reprint / Save PDF':'View / Print / Save PDF');
  print.className='secondary';print.href=base+'&format=html&fingerprint='+encodeURIComponent(x.fingerprint);print.target='_blank';print.rel='noopener noreferrer';
  const word=node('a','Word');word.className='secondary';word.href=base+'&format=docx&fingerprint='+encodeURIComponent(x.fingerprint);
  actions.append(print,word);
  if(x.trackPrint){
   const mark=node('button','Record printed');mark.type='button';mark.className='secondary';
   mark.title='Record a completed print or saved PDF for '+department;
   mark.onclick=async()=>{if(!active())return;mark.disabled=true;try{await call(base,'POST',{action:'printed',fingerprint:x.fingerprint});if(active())await load();}catch(e){if(active()){status.textContent='Menu changed or print receipt failed. Refresh and print the current version.';mark.disabled=false;}}};
   actions.append(mark);
  }
  host.replaceChildren(title,status,actions);
 }
 await load();
}
