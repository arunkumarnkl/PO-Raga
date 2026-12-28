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
 for(const x of ['Approve','Change','Previous','Revised'])header.append(node('th',x));
 const thead=node('thead');thead.append(header);const tbody=node('tbody');
 const describe=x=>{if(!x)return '—';return Object.entries(x).filter(([k])=>k!=='id').map(([k,v])=>k+': '+(Array.isArray(v)?v.map(t=>typeof t==='object'?JSON.stringify(t):t).join(', '):typeof v==='object'?JSON.stringify(v):v||'—')).join(' · ');};
 const selected=new Map(),approved=new Set(p.approvals.plannerItems||[]);
 for(const c of p.changes){
  const tr=node('tr'),cell=node('td'),check=node('input');check.type='checkbox';check.checked=p.approvals.planner||approved.has(c.id);check.disabled=check.checked||p.approvals.declined;check.setAttribute('aria-label','Approve '+c.label);selected.set(c.id,check);
  cell.append(check);tr.append(cell,node('td',c.label),node('td',describe(c.before)),node('td',describe(c.after)));tbody.append(tr);
 }
 table.append(thead,tbody);
 const wrapper=node('div');wrapper.className='ops-table-scroll';wrapper.append(table);
 const approvals=node('p','Planner: '+(p.approvals.planner?'Approved':approved.size+' / '+p.changes.length+' changes approved')+' · Client: '+(p.approvals.client?'Verified acceptance':'Pending'));
 const feedback=node('p',p.releaseBlocked||'Previous approved handover remains active until both approvals are recorded.');feedback.setAttribute('role','status');
 const actions=node('div');actions.className='ops-work-actions';
 const evidence=node('input');evidence.placeholder='Client acceptance reference / date';evidence.maxLength=500;evidence.setAttribute('aria-label','Verified client acceptance evidence');
 let busy=false;
 const button=(label,action)=>{const b=node('button',label);b.type='button';b.onclick=async()=>{
  if(!active()||busy)return;
  const changeIds=action==='planner-selected'?[...selected].filter(([id,check])=>check.checked&&!approved.has(id)).map(([id])=>id):[];
  if(action==='planner-selected'&&!changeIds.length){feedback.textContent='Select at least one pending change.';return;}
  if(action==='client'&&!evidence.value.trim()){feedback.textContent='Enter verified client acceptance reference.';return;}
  busy=true;for(const el of actions.querySelectorAll('button'))el.disabled=true;
  try{const result=await call(path,'POST',{action,baseRevision:p.baseRevision,menuRevision:p.menuRevision,fingerprint:p.fingerprint,evidence:action==='client'?evidence.value.trim():'',...(action==='client-receipt'?{receiptId:p.clientResponse.id}:{}),...(action==='planner-selected'?{changeIds}:{})});
   if(!active())return;
   feedback.textContent=result.release?.released?'Menu change approved and released. Issued documents remain unchanged.':result.proposal?.approvals?.declined?'Change declined. Previous handover retained.':result.release?.reason==='BOTH_APPROVALS_REQUIRED'?'Approval recorded. Remaining changes or client acceptance pending.':'Approval recorded. Release held: '+(result.release?.reason||'review required');
   await onChange();
  }catch(e){if(active()){feedback.textContent=e.message||'Change could not be approved. Refresh the notification.';for(const el of actions.querySelectorAll('button'))el.disabled=false;}}
  finally{busy=false;}
 };return b;};
 if(!p.approvals.declined){
  if(!p.approvals.planner)actions.append(button('Approve selected changes','planner-selected'),button('Approve all changes','planner'));
  if(!p.approvals.client){
   if(p.clientResponse?.decision==='accept'){actions.append(node('span','Client accepted this exact menu revision.'),button('Use client portal acceptance','client-receipt'));}
   else{
    if(p.clientResponse?.decision==='changes')actions.append(node('p','Client requested: '+p.clientResponse.note));
    const share=node('button','Share revised menu');share.type='button';
    share.onclick=async()=>{
     if(!active()||busy)return;share.disabled=true;busy=true;
     try{
      const r=await call('/api/ops/client-review/'+encodeURIComponent(eventId),'POST',{action:'create-revision',sheetRevision:p.baseRevision,menuRevision:p.menuRevision});
      if(!active())return;
      const link=node('input');link.readOnly=true;link.value=r.url;link.setAttribute('aria-label','Confidential revised menu link');
      const code=node('input');code.readOnly=true;code.value=r.accessCode;code.setAttribute('aria-label','Separate access code');
      const panel=node('div');panel.className='ops-work-fields';
      panel.append(node('p','Share with the verified client. Send link and access code separately. Expires '+r.expiresAt+'.'),link,code);
      actions.after(panel);link.focus();link.select();
     }catch(e){if(active())feedback.textContent=e.message||'Unable to create revised menu invitation.';}
     finally{busy=false;share.disabled=false;}
    };
    actions.append(share);
   }
   actions.append(evidence,button('Record external client acceptance','client'));
  }
  if(p.approvals.planner&&p.approvals.client&&!p.structural)actions.append(button('Retry release','release'));
  actions.append(button('Decline changes','decline'));
 }else feedback.textContent='Change declined. Edit the working menu to submit a revised proposal.';
 host.replaceChildren(head,status,wrapper,approvals,actions,feedback);
}
