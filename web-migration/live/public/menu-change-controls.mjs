// In-app revision notification; no separate approval workspace.
export async function mountMenuChangeNotification({host,call,eventId,proposal,active=()=>true,onChange=()=>{}}){
 const path='/api/ops/menu-change/'+encodeURIComponent(eventId),d=host.ownerDocument;
 const node=(tag,text)=>{const n=d.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
 let current=proposal;
 if(current===undefined){try{current=(await call(path)).proposal;}catch{if(active())host.textContent='Menu change status unavailable.';return;}}
 if(!active())return;
 host.hidden=!current;if(!current){host.replaceChildren();return;}
 const p=current,head=node('h3','Menu change notification'),status=node('p','Approved service revision '+p.baseRevision+' → current menu revision '+p.menuRevision);
 const table=node('table'),header=node('tr');
 for(const x of ['Change','Previous','Revised'])header.append(node('th',x));
 const thead=node('thead');thead.append(header);const tbody=node('tbody');
 const describe=x=>{if(!x)return '—';return Object.entries(x).filter(([k])=>k!=='id').map(([k,v])=>k+': '+(Array.isArray(v)?v.map(t=>typeof t==='object'?JSON.stringify(t):t).join(', '):typeof v==='object'?JSON.stringify(v):v||'—')).join(' · ');};
 for(const c of p.changes){const tr=node('tr');tr.append(node('td',c.label),node('td',describe(c.before)),node('td',describe(c.after)));tbody.append(tr);}
 table.append(thead,tbody);
 const wrapper=node('div');wrapper.className='ops-table-scroll';wrapper.append(table);
 const approvals=node('p','Planner: '+(p.approvals.planner?'Approved':'Pending')+' · Client: '+(p.approvals.client?'Verified acceptance':'Pending'));
 const feedback=node('p',p.releaseBlocked||'Previous approved handover remains active until both approvals are recorded.');feedback.setAttribute('role','status');
 const actions=node('div');actions.className='ops-work-actions';
 const evidence=node('input');evidence.placeholder='Client acceptance reference / date';evidence.maxLength=500;evidence.setAttribute('aria-label','Verified client acceptance evidence');
 let busy=false;
 const button=(label,action)=>{const b=node('button',label);b.type='button';b.onclick=async()=>{
  if(!active()||busy)return;
  if(action==='client'&&!evidence.value.trim()){feedback.textContent='Enter verified client acceptance reference.';return;}
  busy=true;for(const el of actions.querySelectorAll('button'))el.disabled=true;
  try{const result=await call(path,'POST',{action,baseRevision:p.baseRevision,menuRevision:p.menuRevision,fingerprint:p.fingerprint,evidence:action==='client'?evidence.value.trim():''});
   if(!active())return;
   feedback.textContent=result.release?.released?'Menu change approved and released. Issued documents remain unchanged.':result.proposal?.approvals?.declined?'Change declined. Previous handover retained.':result.release?.reason==='BOTH_APPROVALS_REQUIRED'?'Approval recorded. Awaiting other approval.':'Approval recorded. Release held: '+(result.release?.reason||'review required');
   await onChange();
  }catch(e){if(active()){feedback.textContent=e.message||'Change could not be approved. Refresh the notification.';for(const el of actions.querySelectorAll('button'))el.disabled=false;}}
  finally{busy=false;}
 };return b;};
 if(!p.approvals.declined){
  if(!p.approvals.planner)actions.append(button('Approve all changes','planner'));
  if(!p.approvals.client)actions.append(evidence,button('Record client acceptance','client'));
  if(p.approvals.planner&&p.approvals.client&&!p.structural)actions.append(button('Retry release','release'));
  actions.append(button('Decline changes','decline'));
 }else feedback.textContent='Change declined. Edit the working menu to submit a revised proposal.';
 host.replaceChildren(head,status,wrapper,approvals,actions,feedback);
}
