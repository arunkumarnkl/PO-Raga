// Per-account restrictions: role permissions are the upper bound.
import {FEATURES,ACTIONS} from "./permissions.mjs";
import {permissionModuleRows} from "./permission-modules.mjs";
export async function mountUserRestrictions({host,user,call,notice}){
 const node=(tag,label="")=>{const n=document.createElement(tag);n.textContent=label;return n;};
 const path="/api/admin/users/"+encodeURIComponent(user.id)+"/restrictions";
 host.replaceChildren(node("p","Loading individual permissions…"));
 let data;
 try{data=await call(path);}catch(e){host.replaceChildren(node("p",e.message));return;}
 if(!host.isConnected)return;
 const draft=structuredClone(data.restrictions||{});
 const title=node("h4","Individual permissions · "+user.username);
 const description=node("p","Role: "+data.policyRole+". Checked actions are allowed by the role and not individually restricted. Changing these controls cannot grant access above the role.");
 const alert=node("p",data.reviewRequired?"Role changed or restrictions need review. Review and save to restore the appropriate access.":"");
 alert.setAttribute("role","status");
 const wrap=node("div");wrap.className="tablewrap";
 const table=node("table");table.className="role-matrix";
 const head=table.createTHead().insertRow();
 for(const label of ["Module / function",...ACTIONS.map(a=>a[0].toUpperCase()+a.slice(1))]){const h=node("th",label);h.scope="col";head.append(h);}
 const body=table.createTBody();
 const boxes=[];
 for(const module of permissionModuleRows(FEATURES)){
  const entries=module.entries.filter(([key,f])=>!f.adminOnly&&((data.base[key]||[]).length||(draft[key]||[]).length));
  if(!entries.length)continue;
  const group=body.insertRow(),h=node("th",module.label);h.colSpan=5;group.append(h);
  for(const [key,feature] of entries){
   const tr=body.insertRow(),label=node("th",feature.label);label.scope="row";tr.append(label);
   for(const action of ACTIONS){
    const cell=tr.insertCell();
    if(!feature.actions.includes(action)){cell.textContent="—";continue;}
    const box=node("input");box.type="checkbox";
    box.setAttribute("aria-label",feature.label+" "+action+" for "+user.username);
    const allowed=(data.base[key]||[]).includes(action);
    boxes.push({box,key,action,allowed});
    box.addEventListener("change",()=>{
     const denied=new Set(draft[key]||[]);
     if(box.checked)denied.delete(action);else denied.add(action);
     if(denied.size)draft[key]=[...denied];else delete draft[key];
     refresh();
    });
    cell.append(box);
   }
  }
 }
 const save=node("button","Save individual permissions"),reset=node("button","Use role defaults"),cancel=node("button","Close");
 save.type=reset.type=cancel.type="button";reset.className=cancel.className="secondary";
 function refresh(){
  for(const {box,key,action,allowed} of boxes){
   const denied=draft[key]||[],viewAllowed=(data.base[key]||[]).includes("view")&&!denied.includes("view");
   box.checked=allowed&&!denied.includes(action)&&(action==="view"||viewAllowed);
   box.disabled=!allowed||action!=="view"&&!viewAllowed;
  }
  save.disabled=!data.reviewRequired&&JSON.stringify(draft)===JSON.stringify(data.restrictions||{});
 }
 reset.addEventListener("click",()=>{for(const k of Object.keys(draft))delete draft[k];refresh();});
 cancel.addEventListener("click",()=>host.replaceChildren());
 save.addEventListener("click",async()=>{
  if(!window.confirm("Save individual access restrictions for "+user.username+"?"))return;
  save.disabled=true;reset.disabled=true;
  try{
   const result=await call(path,"POST",{policyRole:data.policyRole,expectedRevision:data.revision,restrictions:draft});
   data=result;alert.textContent="Individual permissions saved.";notice.textContent="Individual permissions saved for "+user.username+".";
  }catch(e){alert.textContent=e.message;}
  finally{reset.disabled=false;refresh();}
 });
 wrap.append(table);const actions=node("div");actions.className="po-live-actions";actions.append(save,reset,cancel);
 host.replaceChildren(title,description,alert,wrap,actions);refresh();
}
