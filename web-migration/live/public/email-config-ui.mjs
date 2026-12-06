import {errorPopup} from "./save-notice.mjs";
const endpoint="/api/admin/email-config";
const outcomes={
 connected:"Gmail connected. Save a Ragasaan test inbox before sending a test.",
 cancelled:"Google sign-in was cancelled. No connection changed.",
 restart:"The sign-in expired or the settings changed. Open Connect Gmail again.",
 "wrong-account":"Google signed in with a different address. Choose the Gmail address saved below.",
 permission:"The Google account did not grant offline send access. Reconnect and allow sending.",
 failed:"Gmail could not be connected. Check the Google OAuth setup and try again."
};
const errors={
 INVALID_EMAIL_ACCOUNT:"Use one @gmail.com address and one @ragasaan.com address per Outlook or test field.",
 REVISION_CONFLICT:"These settings changed in another session. Reopen Email Configuration and try again.",
 GMAIL_SETUP_REQUIRED:"Google OAuth setup is not ready yet.",
 INTERNAL_RECIPIENT_REQUIRED:"Save a Ragasaan test recipient first.",
 MAILBOX_CONNECTION_REQUIRED:"This mailbox isn’t connected. Finish setup before testing.",
 GMAIL_RECONNECT_REQUIRED:"Gmail access expired or was revoked. Reconnect and try again.",
 GMAIL_TEST_REJECTED:"Gmail declined the test. Reconnect and check that sending access is granted.",
 MAIL_TEST_WAIT_OR_REFRESH:"Wait one minute between tests, or reopen the tab if the settings changed.",
 OUTLOOK_TEST_REJECTED_CHECK_IT_APPROVAL:"Outlook declined the test. Ask IT to approve Send As for this mailbox.",
 MAIL_TEST_STATUS_UNKNOWN_CHECK_INBOX:"Check the test inbox before trying again. The provider did not confirm submission."
};
const views=new WeakMap();
function create(host,call){
 host.innerHTML=`
  <h3>Email Configuration</h3>
  <p>Connect Gmail to send staffing and purchase order emails. Connection tests go only to the saved Ragasaan inbox. Outlook is available for internal tests only.</p>
  <form>
   <fieldset class="po-appearance-options">
    <legend>Personal Gmail</legend>
    <label>Gmail sender<input type="email" name="gmail" maxlength="254" autocomplete="off"></label>
    <p class="po-hint" data-mail="google-status"></p>
    <details data-mail="google-setup"><summary>Google OAuth setup</summary>
     <p class="po-hint">Enable Gmail API and register this redirect URL in a Google OAuth Web application. Add GMAIL_OAUTH_CLIENT_ID, GMAIL_OAUTH_CLIENT_SECRET and GMAIL_TOKEN_KEY as Worker secrets. Then return here to connect.</p>
     <label>Google redirect URL<input name="redirect" readonly></label>
    </details>
    <div class="po-live-actions"><button type="button" data-action="connect">Connect Gmail</button><button type="button" data-action="disconnect" class="secondary">Disconnect Gmail</button><button type="button" data-action="gmail" class="secondary">Send Gmail test</button></div>
   </fieldset>
   <fieldset class="po-appearance-options">
    <legend>Outlook / Microsoft 365</legend>
    <label>Outlook test sender<input type="email" name="outlook" maxlength="254" autocomplete="off"></label>
    <p class="po-hint" data-mail="outlook-status"></p>
    <button type="button" data-action="outlook" class="secondary">Send Outlook test</button>
   </fieldset>
   <fieldset class="po-appearance-options">
    <legend>Internal test recipient</legend>
    <label>Ragasaan test inbox<input type="email" name="recipient" maxlength="254" autocomplete="off" placeholder="name@ragasaan.com"></label>
    <button type="submit">Save email settings</button>
   </fieldset>
   <p role="status" aria-live="polite" data-mail="notice"></p>
  </form><form data-handover-settings><fieldset class="po-appearance-options"><legend>Event Sheet handover recipients</legend><p class="po-hint">Internal Ragasaan addresses only. Separate multiple addresses with commas. Blank disables the department. Automatic sending is off by default and requires a deployment-approved HTTPS origin. Saving does not send emails.</p><label>Operations<input name="Operations" maxlength="2540" autocomplete="off" placeholder="department@ragasaan.com"></label><label><input type="checkbox" name="auto-Operations"> Automatic on final approval</label><label>Kitchen<input name="Kitchen" maxlength="2540" autocomplete="off" placeholder="department@ragasaan.com"></label><label><input type="checkbox" name="auto-Kitchen"> Automatic on final approval</label><label>Staffing<input name="Staffing" maxlength="2540" autocomplete="off" placeholder="department@ragasaan.com"></label><label><input type="checkbox" name="auto-Staffing"> Automatic on final approval</label><label>Bar<input name="Bar" maxlength="2540" autocomplete="off" placeholder="department@ragasaan.com"></label><label><input type="checkbox" name="auto-Bar"> Automatic on final approval</label><label>Warehouse<input name="Warehouse" maxlength="2540" autocomplete="off" placeholder="department@ragasaan.com"></label><label><input type="checkbox" name="auto-Warehouse"> Automatic on final approval</label><label>Finance<input name="Finance" maxlength="2540" autocomplete="off" placeholder="department@ragasaan.com"></label><label><input type="checkbox" name="auto-Finance"> Automatic on final approval</label><label>Venue<input name="Venue" maxlength="2540" autocomplete="off" placeholder="department@ragasaan.com"></label><label><input type="checkbox" name="auto-Venue"> Automatic on final approval</label><button type="submit" disabled>Save handover recipients</button><p role="status" data-handover-status></p></fieldset></form>`;
 const form=host.querySelector("form"),input=name=>form.elements.namedItem(name),
  node=name=>host.querySelector('[data-mail="'+name+'"]'),button=action=>host.querySelector('[data-action="'+action+'"]');
 let data=null,busy=false;
 const handover=host.querySelector("[data-handover-settings]"),handoverStatus=handover.querySelector("[data-handover-status]");let handoverData=null,handoverBusy=false;
 const handoverFields=["Operations","Kitchen","Staffing","Bar","Warehouse","Finance","Venue"];
 const enableHandover=()=>{for(const field of handover.elements)field.disabled=!handoverData||handoverBusy;};
 async function loadHandover(){try{handoverData=await call(endpoint+"/handover");for(const name of handoverFields){handover.elements.namedItem(name).value=handoverData.recipients[name]||"";handover.elements.namedItem("auto-"+name).checked=(handoverData.automaticDepartments||[]).includes(name);}handoverStatus.textContent="";}catch(e){errorPopup(e,handoverStatus);}enableHandover();}
 handover.addEventListener("submit",async e=>{e.preventDefault();if(!handoverData||handoverBusy)return;const automaticDepartments=handoverFields.filter(name=>handover.elements.namedItem("auto-"+name).checked);if(automaticDepartments.some(name=>!handover.elements.namedItem(name).value.trim())){handoverStatus.textContent="Enter recipients for each automatic department.";return;}if(automaticDepartments.some(name=>!(handoverData.automaticDepartments||[]).includes(name))&&!window.confirm("Enable automatic handover emails on future final approvals for the selected departments?"))return;handoverBusy=true;enableHandover();try{handoverData=await call(endpoint+"/handover","POST",{revision:handoverData.revision,automaticDepartments,recipients:Object.fromEntries(handoverFields.map(name=>[name,handover.elements.namedItem(name).value]))});for(const name of handoverFields){handover.elements.namedItem(name).value=handoverData.recipients[name]||"";handover.elements.namedItem("auto-"+name).checked=(handoverData.automaticDepartments||[]).includes(name);}handoverStatus.textContent="Handover recipients saved. No emails sent.";}catch(e){handoverStatus.textContent=e.message;}finally{handoverBusy=false;enableHandover();}});
 const changed=()=>data&&[["gmail","gmailAddress"],["outlook","outlookAddress"],["recipient","internalTo"]]
  .some(([field,key])=>input(field).value.trim().toLowerCase()!==data[key]);
 function update(){
  for(const field of form.elements)if(field.name!=="redirect")field.disabled=!data||busy;
  if(!data||busy)return;
  button("connect").disabled=!!changed()||!data.gmailAddress||!data.gmailSetup||data.gmailConnected;
  button("disconnect").disabled=!!changed()||!data.gmailConnected;
  button("gmail").disabled=!!changed()||!data.gmailConnected||!data.internalTo;
  button("outlook").disabled=!!changed()||!data.outlookSetup||!data.outlookAddress||!data.internalTo;
 }
 function render(result){
  data=result;
  input("gmail").value=result.gmailAddress||"";
  input("outlook").value=result.outlookAddress||"";
  input("recipient").value=result.internalTo||"";
  input("redirect").value=result.googleRedirectUri||"";
  node("google-setup").hidden=result.gmailSetup;
  node("google-status").textContent=result.gmailConnected?"Gmail connected.":result.gmailSetup?"Ready to connect through Google sign-in.":"Google OAuth setup is required before connecting.";
  node("outlook-status").textContent=result.outlookSetup?"Microsoft 365 credentials are present. The test confirms this mailbox can send after IT approval.":"Waiting for Microsoft 365 setup and IT approval.";
  update();
 }
 async function request(task){
  if(busy)return;
  busy=true;update();node("notice").textContent="Working…";
  try{await task();}catch(e){errorPopup(errors[e.message]||e.message,node("notice"));}
  finally{busy=false;update();}
 }
 form.addEventListener("input",update);
 form.addEventListener("submit",event=>{
  event.preventDefault();
  if(!data)return;
  request(async()=>{
   const changedMailbox=input("gmail").value.trim().toLowerCase()!==data.gmailAddress;
   render(await call(endpoint,"POST",{revision:data.revision,gmailAddress:input("gmail").value,
    outlookAddress:input("outlook").value,internalTo:input("recipient").value}));
   node("notice").textContent=changedMailbox?"Email settings saved. Connect the new Gmail address before sending.":"Email settings saved.";
  });
 });
 for(const action of ["connect","disconnect","gmail","outlook"])button(action).addEventListener("click",()=>{
  if(button(action).disabled||!data)return;
  if((action==="gmail"||action==="outlook")&&
    !window.confirm("Send an internal test from "+(action==="gmail"?data.gmailAddress:data.outlookAddress)+" to "+data.internalTo+"?"))return;
  if(action==="disconnect"&&!window.confirm("Disconnect this Gmail account?"))return;
  request(async()=>{
   if(action==="connect"){
    const result=await call(endpoint+"/google/start","POST",{revision:data.revision});
    window.location.assign(result.url);
   }else if(action==="disconnect"){
    render(await call(endpoint+"/google/disconnect","POST",{revision:data.revision}));
    node("notice").textContent="Gmail disconnected.";
   }else{
    const result=await call(endpoint+"/test","POST",{revision:data.revision,provider:action});
    node("notice").textContent="Test submitted from "+result.sender+" to "+result.to+". Check the test inbox.";
   }
  });
 });
 return async()=>request(async()=>{
  render(await call(endpoint));
  await loadHandover();
  const url=new URL(window.location.href),result=url.searchParams.get("gmail");
  node("notice").textContent=Object.hasOwn(outcomes,result)?outcomes[result]:"";
  if(result){url.searchParams.delete("gmail");history.replaceState(history.state,"",url);}
 });
}
export async function showEmailAccounts(host,call){
 if(!views.has(host))views.set(host,create(host,call));
 await views.get(host)();
}
