import {can,canManage,ROLE_DESCRIPTIONS} from "./permissions.mjs";
import {mountPoUI} from "./po-ui.mjs";
import {mountAdminUI} from "./admin-ui.mjs";
// Authentication and role-based workspace UI.
const viewIds=["setup","login","password","workspace"];
const $=id=>document.getElementById(id);
let signedIn=null,companyLogo=null,logoVersion=0;
let cachedRecipes=null;
const titleNodes=[...document.querySelectorAll("[data-section-title]")];
const defaultTitles=new Map(titleNodes.map(node=>[node.dataset.sectionTitle,node.textContent]));
function showTitles(titles={}){
 for(const node of titleNodes)node.textContent=titles[node.dataset.sectionTitle]||defaultTitles.get(node.dataset.sectionTitle);
}
function installTitleEditors(admin){
 document.querySelectorAll(".admin-title-edit").forEach(node=>node.remove());
 if(!admin)return;
 for(const node of titleNodes){
  const edit=document.createElement("button");edit.type="button";edit.className="secondary admin-title-edit";edit.textContent="Edit title";
  edit.setAttribute("aria-label","Edit title for "+defaultTitles.get(node.dataset.sectionTitle));
  edit.addEventListener("click",async()=>{
   const title=window.prompt("Section title (up to 60 characters)",node.textContent);
   if(title===null||!title.trim())return;
   try{const result=await call("/api/admin/studio/titles","POST",{key:node.dataset.sectionTitle,title:title.trim()});showTitles(result.titles);say("Title saved. GitHub JSON publishes automatically.",true);}
   catch(e){say(e.message);}
  });
  if(node.tagName==="LEGEND")node.parentElement.insertBefore(edit,node.nextSibling);else node.after(edit);
 }
}
 const toolPanels=["planning-workspace","po-workspace","po-history","recipe-catalogue","admin-studio"];
 const toolButtons=["open-planning","open-po","po-history-open","open-recipes","open-admin-studio"];
 function showTool(active){
  if(active!=="po-workspace")poUI.leave();
  toolPanels.forEach((id,i)=>{
   $(id).hidden=id!==active;
   if(id===active)$(toolButtons[i]).setAttribute("aria-current","page");
   else $(toolButtons[i]).removeAttribute("aria-current");
  });
  if(active!=="admin-studio")$("admin").hidden=true;
 }
function recipeResults(){
 const query=$("recipe-filter").value.trim().toLowerCase(),out=$("recipe-results");
 out.replaceChildren();
 const allItems=recipe=>[...recipe.ingredients,...(recipe.glassware||[]),...(recipe.garnish||[])];
 const filtered=(cachedRecipes||[]).filter(recipe=>[recipe.name,recipe.category,...allItems(recipe).map(x=>x.name)].join(" ").toLowerCase().includes(query));
 $("recipe-count").textContent=filtered.length+" matching recipes";
 const node=(tag,text)=>{const el=document.createElement(tag);if(text)el.textContent=text;return el;};
 const description=(item,showMeasure=false)=>item.qty+" "+(showMeasure&&item.unit&&/^(ml|g|kg|l)$/i.test(item.unit)?item.unit+" ":"")+item.name;
 for(const item of filtered.slice(0,150)){
  const card=node("article");card.className="recipe-card";
  const head=node("div");head.className="recipe-card-head";head.append(node("h3",item.name),node("small",item.category));
  if(item.photo?.path){
   const img=node("img");img.src=item.photo.path;img.loading="lazy";img.decoding="async";img.alt=item.photo.reference?"Reference photo for "+item.name:item.photo.illustration?"AI illustration for "+item.name:item.name;
   head.prepend(img);card.append(head);
   if(item.photo.reference||item.photo.illustration){const hint=node("small",item.photo.illustration?"AI serving illustration":"Reference photo"+(item.photo.credit?" · "+item.photo.credit:""));hint.className="recipe-photo-credit";card.append(hint);}
  }else card.append(head);
  const details=node("details"),summary=node("summary","Hide ingredients"),list=node("ul");
  details.open=true;
  details.addEventListener("toggle",()=>{summary.textContent=details.open?"Hide ingredients":"Show ingredients ("+item.ingredients.length+")";});
  for(const ingredient of item.ingredients)list.append(node("li",description(ingredient,true)));
  details.append(summary,list);card.append(details);
  const footer=node("footer");footer.className="recipe-serving-footer";
  for(const [title,entries] of [["Glassware",item.glassware||[]],["Garnish",item.garnish||[]]]){
   const row=node("span");row.className="recipe-serving-line";
   row.append(node("strong",title),node("span",entries.map(item=>description(item)).join(" · ")||"Not specified"));footer.append(row);
  }
  card.append(footer);out.append(card);
 }
}
const errorText={
 LOGIN_REQUIRED:"Sign in to continue.",INVALID_CREDENTIALS:"Incorrect username or password.",
 TOO_MANY_ATTEMPTS:"Too many login attempts. Try again in 15 minutes.",
 SETUP_SECRET_REQUIRED:"The one-time Admin setup secret is not configured.",
 RATE_LIMIT_SECRET_REQUIRED:"Login rate limiting is not configured.",
 SETUP_KEY_INVALID:"Incorrect one-time setup key.",
 ALREADY_CONFIGURED:"The first Admin has already been created. Sign in instead.",
 CSRF_CHECK_FAILED:"Security token invalid. Refresh the page and sign in again.",
 PASSWORD_POLICY_FAILED:"Use a new password of 14–128 characters, without the username.",
 USE_USERNAME_3_TO_40_AND_PASSWORD_14_TO_128:"Username must be 3–40 letters/numbers/._- and password 14–128 characters.",
 USERNAME_ALREADY_EXISTS_OR_WRITE_FAILED:"Username already exists or account could not be created.",
 ROLE_FORBIDDEN:"This action isn’t allowed for your role.",
 VIEW_PERMISSION_REQUIRED:"Turn on View for this feature first.",
 INVALID_PERMISSIONS:"Those permissions could not be saved.",
 INVALID_EMAIL_RECIPIENTS:"Enter valid email addresses separated by commas or semicolons.",
 INVALID_COMPANY_LOGO:"Choose a valid PNG or JPG no larger than 2,400 pixels in either direction.",
 COMPANY_LOGO_TOO_LARGE:"Choose a company logo up to 384 KB.",
 CANNOT_DELETE_SELF:"You can’t delete the account you’re signed in with.",
 PROTECTED_ADMIN_ACCOUNT:"The original administrator account is protected.",
 USER_NOT_FOUND:"This user is no longer available. Refresh the user list.",
 PASSWORD_CHANGE_REQUIRED:"You must change your password before continuing.",
 D1_NOT_CONFIGURED:"Secure database is not connected.",
 D1_SCHEMA_MISSING:"The purchase-order database is missing its tables. Apply the PO migrations to the correct D1 database.",
 PO_MASTER_NOT_READY:"The purchase-order master is missing or incomplete. Check the PO D1 binding and master import.",
 MANUAL_GUIDE_QUANTITY_REQUIRED:"Enter a manual Reception or Dinner quantity on each red row before saving.",
 REVISION_CONFLICT:"This order has changed. Refresh Stored POs and try again.",
 SERVER_ERROR:"The server encountered an error. Check Cloudflare logs without sharing secrets."
};
function say(message,success=false){const target=$("status");target.textContent=message;target.classList.toggle("success",success);}
function paintCompanyLogo(){
 const image=$("po-company-header-logo");
 const visible=companyLogo&&!$("workspace").hidden;
 if(visible)image.src=companyLogo;else image.removeAttribute("src");
 image.hidden=!visible;
}
function setCompanyLogo(value){logoVersion++;companyLogo=value||null;paintCompanyLogo();}
function show(id){for(const view of viewIds)$(view).hidden=view!==id;$("workspace-nav").hidden=id!=="workspace";if(id!=="workspace")companyLogo=null;paintCompanyLogo();}
async function call(path,method="GET",data=null,extra={},signal){
 const headers={...extra};if(data!==null)headers["Content-Type"]="application/json";
 if(signedIn?.csrf&&method!=="GET")headers["X-CSRF-Token"]=signedIn.csrf;
 const response=await fetch(path,{method,signal,credentials:"same-origin",headers,body:data===null?undefined:JSON.stringify(data),cache:"no-store"});
 let result;try{result=await response.json();}catch{throw Error("Invalid server response");}
 if(!response.ok)throw Error(errorText[result.error]||(result.error==="INVALID_INPUT"&&result.message?result.message:result.error)||"Request failed");
 return result;
}
const fields=form=>Object.fromEntries(new FormData(form).entries());
const buttonBusy=(form,yes)=>{const button=form.querySelector('button[type="submit"]');if(button)button.disabled=yes;};
async function start(){
 say("");try{
  const profile=await call("/api/auth/me");signedIn=profile;return showProfile(profile);
 }catch(e){
  if(e.message!=="Sign in to continue.")return say(e.message);
  signedIn=null;
 }
 try{const status=await call("/api/setup/status");show(status.needsSetup?"setup":"login");}
 catch(e){say(e.message);}
}
function applyWorkspaceAppearance(settings){
 const theme=["plum","sage","gold"].includes(settings?.theme)?settings.theme:"plum";
 document.documentElement.dataset.poTheme=theme;
 poUI.setNavigation(settings?.navigation);
 const planningHost=$("planning-host");
 if(planningHost)planningHost.dataset.poTheme=theme;
}
let planningUI=null,planningMountPromise=null,planningTab="Plan";
async function openPlanningPanel(tab="Plan",planId=null,marker=null){
 try{
  showTool("planning-workspace");
  if(!planningUI){
   if(!planningMountPromise){
    planningMountPromise=(async()=>{
     const host=$("planning-host"),shadow=host.shadowRoot||host.attachShadow({mode:"open"});
     host.dataset.poTheme=document.documentElement.dataset.poTheme||"plum";
     if(!shadow.querySelector("link[data-planning-style]")){
      const link=document.createElement("link");link.rel="stylesheet";link.href="/planning.css";link.dataset.planningStyle="true";shadow.append(link);
     }
     if(!shadow.querySelector("#planning-shell")){
      const shell=document.createElement("div");shell.id="planning-shell";
      shell.innerHTML='<span id="role-label" hidden></span><nav id="navigation" aria-label="Planning view"></nav><div id="notice" role="status" aria-live="polite" hidden></div><div id="screen"><p>Loading weekly planning…</p></div><dialog id="drawer" aria-labelledby="drawer-title"><div class="drawer-header"><h2 id="drawer-title"></h2><button type="button" data-op="close">Close</button></div><div id="drawer-content"></div></dialog><section id="print-area" aria-label="Planning print layout"></section>';
      shadow.append(shell);
     }
     const module=await import("./planning.mjs");
     planningUI=await module.mountPlanning({host:shadow,workspace:true,initialTab:tab,initialPlan:planId,
      onOpenPO:async(event,options={})=>{
       const context=await call("/api/planning/event/"+encodeURIComponent(event.id));
       await poUI.openPlanning(context,options);
      },
      onReturnToPlanning:async(plan,returned)=>openPlanningPanel("Plan",plan,returned),
      onEmailStaffing:async({range,events})=>{
       try{
        const routing=await call("/api/po/email-routing"),recipients=String(routing.staffingTo||"").split(/[;,]/).map(x=>x.trim()).filter(Boolean).join(",");
        if(!recipients)throw Error("No staffing email recipient is configured.");
        const body="Hi,\n\nPlease review / confirm staffing for the following events in the "+range+" planning cycle.\n\n"+
         events.map(e=>[e.date,"Event "+(e.no||"—"),e.venue,"Planner: "+e.planner,e.sessions,"Agency: "+(e.agency||"Unassigned"),"Manager: "+(e.manager||"Unassigned"),e.roles.join(", ")||"Staff numbers not entered","Status: "+e.status].join(" | ")).join("\n\n")+
         "\n\nPlease confirm agency, manager and role allocation, then update the Planning Sheet status.\n\nRegards,\nRagasaan Events Team";
        location.href="mailto:"+recipients+"?subject="+encodeURIComponent("Staffing plan · "+range)+"&body="+encodeURIComponent(body);
       }catch(e){say("Unable to compose staffing email: "+e.message);}
      }
     });
     return planningUI;
    })();
   }
   await planningMountPromise;
   if(!planningUI){planningMountPromise=null;return;}
   if(tab!=="Plan"||planId||marker)await planningUI.openTab(tab,planId);
  }else await planningUI.openTab(tab,planId);
  if(marker)await planningUI.refresh(planId,marker);
  const activeButton=tab==="Stock"?"open-stock":tab==="Dispatch"?"open-dispatch":tab==="Admin"?"open-planning-admin":"open-planning";
  for(const id of ["open-planning","open-stock","open-dispatch","open-planning-admin"])$(id)?.removeAttribute("aria-current");
  $(activeButton)?.setAttribute("aria-current","page");
 }catch(e){
  planningMountPromise=null;
  say("Planning workspace: "+e.message);
 }
}
let openedWorkspace=false;
async function showProfile(profile){
 if(!Object.hasOwn(profile,"planningOnly")){try{profile={...profile,...await call("/api/auth/me")};}catch{}}
 signedIn=profile;const label=profile.username+" · "+profile.role;
 $("who").textContent=label;
 $("self-account").hidden=profile.role==="Admin";
 $(profile.role==="Admin"?"admin-self-account":"self-account").append($("open-password"));
 if(profile.mustReset){show("password");$("cancel-password").hidden=true;return;}
 try{applyWorkspaceAppearance(await call("/api/po/workspace-settings"));}catch{applyWorkspaceAppearance(null);}
 $("cancel-password").hidden=false;show("workspace");
 $("admin").hidden=true;
 $("admin-studio").hidden=true;
 $("open-admin-studio").hidden=profile.planningOnly||!canManage(profile);
 $("open-admin-studio").textContent=profile.role==="Admin"?"Admin Settings":"Manage Records";
 $("open-planning").hidden=!(profile.planningOnly||["Admin","Standard user"].includes(profile.role));
 $("open-planning-admin").hidden=true;
 for(const link of document.querySelectorAll("[data-operations-link]"))link.hidden=profile.role!=="Admin";
 $("open-po").hidden=profile.planningOnly||!can(profile,"orders","add");
 $("po-history-open").hidden=profile.planningOnly||!can(profile,"orders");
 $("open-recipes").hidden=profile.planningOnly||!can(profile,"recipeBook");
 if(!can(profile,"orders")){$("po-workspace").hidden=true;$("po-history").hidden=true;}
 installTitleEditors(profile.role==="Admin");
 const requestedLogoVersion=logoVersion;
 call("/api/po/company-logo").then(result=>{if(signedIn===profile&&requestedLogoVersion===logoVersion)setCompanyLogo(result.logo);}).catch(()=>{});
 try{const result=await call("/api/po/titles");showTitles(result.titles);}catch{}
 if(profile.role==="Admin")await loadUsers();
 if(!openedWorkspace){
  openedWorkspace=true;
  const query=new URL(location.href).searchParams,planningEvent=query.get("planningEvent"),workspace=query.get("workspace");
  if(workspace==="planning"&&!$("open-planning").hidden){
   const section=query.get("section")||"Plan",tab=({stock:"Stock",dispatch:"Dispatch",admin:"Admin",plan:"Plan"})[section.toLowerCase()]||"Plan";
   await openPlanningPanel(tab,query.get("plan")||null,query.get("returned")||null);
   if(["venues","staffing","vendors","users","staffmatrix","warehouse","grid"].includes(section))try{await planningUI?.show(section);}catch(e){say(e.message);}
   return;
  }
  if(!profile.planningOnly&&profile.role==="Admin"&&planningEvent){
   try{await poUI.openPlanning(await call("/api/planning/event/"+encodeURIComponent(planningEvent)),{applyLatest:query.get("planningMode")==="apply"});}
   catch(e){say("Cannot open the linked PO: "+e.message);}
  }else if(workspace==="build"&&!$("open-po").hidden)$("open-po").click();
  else if(workspace==="recipes"&&!$("open-recipes").hidden)$("open-recipes").click();
  else if(workspace==="stored"&&!$("po-history-open").hidden)$("po-history-open").click();
  else if(["venues","admin"].includes(workspace)&&!$("open-admin-studio").hidden)$("open-admin-studio").click();
 }
}
async function loadUsers(){
 try{const users=await call("/api/admin/users"),body=$("users-body");body.replaceChildren();
  for(const user of users.users){
   const row=document.createElement("tr"),name=document.createElement("td");name.textContent=user.username;
   const roleCell=document.createElement("td"),select=document.createElement("select");select.setAttribute("aria-label","Role for "+user.username);
   for(const role of ["Admin","Standard user","Bartenders"]){
    const option=document.createElement("option");option.textContent=role;option.value=role;option.selected=role===user.role;select.append(option);
   }
   roleCell.append(select);
   const resetCell=document.createElement("td");resetCell.textContent=user.must_reset?"Required":"No";
   const actions=document.createElement("td"),change=document.createElement("button");change.textContent="Save role";
   change.disabled=user.username===signedIn.username||!!user.protected;change.addEventListener("click",async()=>{
    try{await call("/api/admin/users/"+encodeURIComponent(user.id),"PATCH",{role:select.value});say("Role updated",true);await loadUsers();}
    catch(e){say(e.message);}
   });
   const newPassword=document.createElement("input");newPassword.type="password";newPassword.placeholder="New temp password";newPassword.autocomplete="new-password";newPassword.maxLength=128;newPassword.setAttribute("aria-label","New temporary password for "+user.username);
   const reset=document.createElement("button");reset.textContent="Reset password";reset.disabled=user.username===signedIn.username;
   reset.addEventListener("click",async()=>{try{await call("/api/admin/users/"+encodeURIComponent(user.id)+"/reset-password","POST",{newPassword:newPassword.value});
    newPassword.value="";say("Temporary password set; user must change it at next login.",true);await loadUsers();
   }catch(e){say(e.message);}});
   const remove=document.createElement("button");remove.type="button";remove.className="secondary po-delete";remove.textContent="Delete user";
   remove.setAttribute("aria-label","Delete user "+user.username);
   remove.disabled=user.username===signedIn.username||!!user.protected;
   if(remove.disabled)remove.title=user.protected?"Original administrator account is protected":"You cannot delete your own account";
   remove.addEventListener("click",async()=>{
    if(!window.confirm("Delete "+user.username+"? They will be signed out and lose access. Existing purchase orders and history will be kept."))return;
    remove.disabled=true;
    try{await call("/api/admin/users/"+encodeURIComponent(user.id),"DELETE");say("User deleted. Their purchase orders were kept.",true);await loadUsers();}
    catch(e){say(e.message);remove.disabled=false;}
   });
   actions.append(change,newPassword,reset,remove);
   const description=document.createElement("small");description.className="role-user-description";
   const describe=()=>{description.textContent=ROLE_DESCRIPTIONS[select.value]||"";};
   select.addEventListener("change",describe);describe();roleCell.append(description);
   row.append(name,roleCell,resetCell,actions);body.append(row);
  }
 }catch(e){say(e.message);}
}
$("setup-form").addEventListener("submit",async(event)=>{
 event.preventDefault();const form=event.currentTarget,values=fields(form);
 if(values.password!==values.confirmation)return say("Passwords do not match.");
 buttonBusy(form,true);try{
  await call("/api/setup/admin","POST",{username:values.username,password:values.password},{"X-Admin-Setup-Key":values.setupKey});
  form.reset();say("Administrator created. Please sign in.",true);show("login");
 }catch(e){say(e.message);}
 finally{form.elements.setupKey.value="";buttonBusy(form,false);}
});
$("login-form").addEventListener("submit",async(event)=>{
 event.preventDefault();const form=event.currentTarget,values=fields(form);buttonBusy(form,true);
 try{const profile=await call("/api/auth/login","POST",{username:values.username,password:values.password});
  form.reset();say("Signed in.",true);await showProfile(profile);
 }catch(e){say(e.message);}
 finally{form.elements.password.value="";buttonBusy(form,false);}
});
$("password-form").addEventListener("submit",async(event)=>{
 event.preventDefault();const form=event.currentTarget,values=fields(form);
 if(values.newPassword!==values.confirmation)return say("Passwords do not match.");
 buttonBusy(form,true);try{
  await call("/api/auth/password","POST",{currentPassword:values.currentPassword,newPassword:values.newPassword});
  showTool(null);poUI.reset();cachedRecipes=null;installTitleEditors(false);showTitles();signedIn=null;openedWorkspace=false;form.reset();say("Password updated. Please sign in again.",true);show("login");
 }catch(e){say(e.message);}finally{buttonBusy(form,false);}
});
$("cancel-password").addEventListener("click",()=>{if(signedIn&&!signedIn.mustReset)show("workspace");});
$("open-password").addEventListener("click",()=>{say("");show("password");});
$("logout").addEventListener("click",async()=>{
 try{await call("/api/auth/logout","POST",{});showTool(null);poUI.reset();cachedRecipes=null;installTitleEditors(false);showTitles();signedIn=null;openedWorkspace=false;say("Signed out.",true);show("login");}
 catch(e){say(e.message);}
});
$("open-planning").addEventListener("click",()=>openPlanningPanel("Plan"));
$("open-stock").addEventListener("click",()=>openPlanningPanel("Stock"));
$("open-dispatch").addEventListener("click",()=>openPlanningPanel("Dispatch"));
$("open-planning-admin").addEventListener("click",()=>openPlanningPanel("Admin"));
$("admin-open-planning-access")?.addEventListener("click",()=>openPlanningPanel("Admin"));
$("open-recipes").addEventListener("click",async()=>{if(!can(signedIn,"recipeBook"))return;try{if(!cachedRecipes){const data=await call("/api/catalog/recipes");cachedRecipes=data.items;}showTool("recipe-catalogue");recipeResults();}catch(e){say(e.message);}});
$("close-recipes").addEventListener("click",()=>{showTool(null);$("open-recipes").focus();});
$("recipe-filter").addEventListener("input",recipeResults);
const newUserForm=$("new-user-form");
function showNewRoleDescription(){$("new-user-role-description").textContent=ROLE_DESCRIPTIONS[newUserForm.elements.role.value]||"";}
newUserForm.elements.role.addEventListener("change",showNewRoleDescription);showNewRoleDescription();
newUserForm.addEventListener("submit",async(event)=>{
 event.preventDefault();const form=event.currentTarget,values=fields(form);buttonBusy(form,true);
 try{await call("/api/admin/users","POST",{username:values.username,password:values.password,role:values.role});
  form.reset();showNewRoleDescription();say("User created. The user must change the temporary password at first sign-in.",true);await loadUsers();
 }catch(e){say(e.message);}finally{form.elements.password.value="";buttonBusy(form,false);}
});
const poUI=mountPoUI({call,say,$,getProfile:()=>signedIn,showTool,onReturnToPlanning:(plan,marker)=>openPlanningPanel("Plan",plan,marker)});
mountAdminUI({call,say,$,getProfile:()=>signedIn,showTool,onCompanyLogo:setCompanyLogo,onWorkspaceAppearance:applyWorkspaceAppearance,onRecipesChanged:()=>{cachedRecipes=null;}});
start();
