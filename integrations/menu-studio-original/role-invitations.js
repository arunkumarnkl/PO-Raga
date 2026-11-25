/* Reusable role-based staff invitation links (manual share; no sending domain).
   API and D1 enforce link validity, role assignment, usage limits and Admin approval. */
(()=>{
'use strict';
const $=id=>document.getElementById(id);
const api=(path,method='GET',body,auth=true)=>window.ragaRoleInviteApi.request(path,method,body,auth);
const say=(id,value)=>{const node=$(id);if(node)node.textContent=String(value||'');};
const escapeHtml=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const roleName=role=>({admin:'Administrator',planner:'Event Planner',chef:'Chef'}[role]||'Staff');
let inviteToken='';
function enter(){
 const found=location.hash.match(/(?:^#|&)invite=([a-f0-9]{64})(?:&|$)/i);
 if(!found)return false;
 inviteToken=found[1];
 document.body.classList.add('ragasaan-locked');
 $('rs-login-form').hidden=true;
 $('rs-client-panel').hidden=true;
 $('rs-invite-activate-panel').hidden=false;
 const form=$('rs-invite-activate-form');
 form?.querySelectorAll('input,button').forEach(el=>el.disabled=true);
 say('rs-invite-details','Checking invitation validity…');
 api('/invitations/preview','POST',{token:inviteToken},false).then(result=>{
   say('rs-invite-details',roleName(result.role)+' invitation · '+result.remaining+
    ' registration(s) remaining · Expires '+new Date(result.expiresAt).toLocaleString());
   form?.querySelectorAll('input,button').forEach(el=>el.disabled=false);
 }).catch(err=>say('rs-invite-details','Link unavailable: '+err.message));
 return true;
}
async function register(event){
 event.preventDefault();
 const email=String($('rs-invite-email')?.value||'').trim().toLowerCase();
 const name=String($('rs-invite-name')?.value||'').trim();
 const password=String($('rs-invite-password')?.value||'');
 if(!/^\S+@\S+\.\S+$/.test(email)||!name||password.length<8){
   say('rs-invite-activate-status','Enter a valid email, your name and a password of at least 8 characters.');return;
 }
 const submit=$('rs-invite-activate-form')?.querySelector('button[type=submit]');
 if(submit)submit.disabled=true;
 say('rs-invite-activate-status','Submitting registration for Administrator approval…');
 try{
   const result=await api('/invitations/register','POST',{token:inviteToken,email,name,password},false);
   if(result?.pendingApproval!==true)throw Error('Registration was not confirmed by the Security API');
   $('rs-invite-password').value='';
   const form=$('rs-invite-activate-form');
   if(form)form.hidden=true;
   say('rs-invite-activate-status','Access request submitted for '+roleName(result.role)+
     '. An Administrator must verify your identity and approve the request before you can sign in. You will not receive an automatic email.');
 }catch(err){say('rs-invite-activate-status',err.message);}
 finally{if(submit)submit.disabled=false;}
}
async function refresh(){
 if(window.ragaRoleInviteApi?.role?.()!=='admin')return;
 try{
   const result=await api('/admin/invitations');
   const root=$('rs-invite-list');if(!root)return;
   root.innerHTML=(result.invitations||[]).map(inv=>{
     const revoked=!!inv.revokedAt,expired=new Date(inv.expiresAt)<=new Date(),
       full=Number(inv.useCount)>=Number(inv.maxUses);
     const state=revoked?'Revoked':expired?'Expired':full?'Full':'Active';
     const people=(inv.registrations||[]).map(reg=>{
       const review=reg.status==='pending'?'<span class="raga-pill">Awaiting approval</span>'+
         '<div class="raga-actions"><button type="button" class="raga-btn primary" data-invite-approve="'+escapeHtml(reg.id)+'">Approve</button>'+
         '<button type="button" class="raga-btn danger" data-invite-reject="'+escapeHtml(reg.id)+'">Reject</button></div>':
         '<span class="raga-pill">'+escapeHtml(reg.status)+'</span>';
       return '<div class="raga-list-item"><strong>'+escapeHtml(reg.name)+'</strong>'+
         ' · '+escapeHtml(reg.email)+'<div class="raga-small">Requested '+escapeHtml(new Date(reg.createdAt).toLocaleString())+
         '</div>'+review+'</div>';
     }).join('');
     return '<div class="raga-list-item"><strong>'+escapeHtml(inv.label)+'</strong> · '+
       escapeHtml(roleName(inv.role))+' · '+escapeHtml(state)+
       '<div class="raga-small">'+Number(inv.useCount)+'/'+Number(inv.maxUses)+
       ' registrations · Expires '+escapeHtml(new Date(inv.expiresAt).toLocaleString())+'</div>'+
       (!revoked&&!expired&&!full?'<button type="button" class="raga-btn danger" data-invite-revoke="'+escapeHtml(inv.id)+'">Revoke link</button>':'')+
       people+'</div>';
   }).join('')||'<p class="raga-help">No invitation links yet.</p>';
   root.querySelectorAll('[data-invite-revoke]').forEach(button=>button.addEventListener('click',async()=>{
     if(!confirm('Revoke this link? No more registrations will be allowed.'))return;
     button.disabled=true;
     try{
       const result=await api('/admin/invitations/'+button.dataset.inviteRevoke+'/revoke','POST',{});
       if(!result.revoked)throw Error('Revocation was not confirmed');
       say('rs-invite-send-status','Invitation revoked.');
       await refresh();
     }catch(err){button.disabled=false;say('rs-invite-send-status',err.message);}
   }));
   for(const action of ['approve','reject']){
     root.querySelectorAll('[data-invite-'+action+']').forEach(button=>button.addEventListener('click',async()=>{
       const registrationId=button.dataset['invite'+action[0].toUpperCase()+action.slice(1)];
       if(!confirm((action==='approve'?'Verify this person’s identity before APPROVING account access.':'Reject this account request?')+
         ' The requested role is assigned by the invite link.'))return;
       button.disabled=true;
       try{
         const reply=await api('/admin/invitations/registrations/'+registrationId+'/'+action,'POST',{});
         if(!reply.reviewed)throw Error('The Security API did not confirm the decision');
         say('rs-invite-send-status','Registration '+(action==='approve'?'approved. The account can now sign in.':'rejected.') );
         await refresh();
       }catch(err){button.disabled=false;say('rs-invite-send-status',err.message);}
     }));
   }
 }catch(err){say('rs-invite-send-status','Unable to load invitation records: '+err.message);}
}
async function createLink(){
 if(window.ragaRoleInviteApi?.role?.()!=='admin'){
   say('rs-invite-send-status','Administrator sign-in required.');return;
 }
 const role=$('rs-invite-role').value,label=$('rs-invite-label').value.trim();
 const days=Number($('rs-invite-days').value),maxUses=Number($('rs-invite-max-uses').value);
 if(!label||!Number.isInteger(days)||days<1||days>(role==='admin'?1:7)||
     !Number.isInteger(maxUses)||maxUses<1||maxUses>(role==='admin'?5:50)){
   say('rs-invite-send-status','Invalid limits: Administrator links expire within one day with up to five registrations; other roles allow up to seven days and 50 registrations.');
   return;
 }
 const button=$('rs-invite-send');button.disabled=true;
 say('rs-invite-send-status','Generating a reusable invitation link…');
 try{
   const result=await api('/admin/invitations','POST',{role,label,days,maxUses});
   if(result?.created!==true||!result?.link)throw Error('The Security API did not confirm link creation');
   $('rs-invite-link-out').value=result.link;
   say('rs-invite-send-status','Reusable '+roleName(role)+' link created for up to '+result.maxUses+
     ' registrations. Copy it now and share privately. Every registration requires your approval before login.');
   await refresh();
 }catch(err){say('rs-invite-send-status','Link not created: '+err.message);}
 finally{button.disabled=false;}
}
function setup(){
 $('rs-invite-activate-form')?.addEventListener('submit',register);
 $('rs-invite-send')?.addEventListener('click',createLink);
 $('rs-invite-refresh')?.addEventListener('click',refresh);
 $('rs-invite-role')?.addEventListener('change',()=>{
   const role=$('rs-invite-role').value,days=$('rs-invite-days'),max=$('rs-invite-max-uses');
   days.max=role==='admin'?'1':'7'; max.max=role==='admin'?'5':'50';
   if(role==='admin'){days.value='1';max.value=String(Math.min(5,Math.max(1,Number(max.value)||1)));}
 });
 $('rs-invite-copy')?.addEventListener('click',async()=>{
   const link=$('rs-invite-link-out')?.value;if(!link)return;
   try{await navigator.clipboard.writeText(link);say('rs-invite-send-status','Link copied. Share privately; every registration must be approved.');}
   catch{say('rs-invite-send-status','Select the link and copy it manually.');}
 });
}
window.RagaInvite={entry:enter,refresh};
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',setup);
else setup();
})();
