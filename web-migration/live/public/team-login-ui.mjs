const contactId=v=>String(v??'').replace(/\.0+$/,'');
export function accountTitle(u){
 if(!u)return '';
 if(u.kitchen)return 'Kitchen';
 if(u.finance)return 'Finance';
 if(u.role==='Admin')return 'Operations Manager';
 if(u.planning_role==='GM')return 'Director';
 if(u.planning_role==='Planner')return 'Planning only';
 return u.role==='Standard user'?'Co-Ordinator + PO':u.role;
}
export function teamDirectory(users,links){
 const accounts=new Map(users.map(u=>[u.id,u]));
 const byContact=new Map(links.map(l=>[l.contact_id,l]));
 const planners=new Map(users.filter(u=>u.planner_contact_id).map(u=>[contactId(u.planner_contact_id),u]));
 return function lookup(raw){
  const id=contactId(raw),link=byContact.get(id),planner=planners.get(id);
  const user=link?accounts.get(link.account):planner;
  return {id,link,user,login:user?.username||(link?'Deleted login':''),access:accountTitle(user),
   proposal:link?.sales&&user?'Sales':user?.role==='Admin'?'Admin':user?.finance?'Finance':'—'};
 };
}
export function teamControls({root,entry,users,save,settings,el,report}){
 const button=(text,fn)=>{
  const b=el('button',text);b.type='button';b.className='secondary';b.onclick=fn;root.append(b);return b;
 };
 const {id,link,user}=entry;
 const login=el('select');login.setAttribute('aria-label','Login profile');
 login.add(new Option('No team login',''));
 for(const u of users)login.add(new Option(u.username+' · '+accountTitle(u),u.id));
 login.value=user?.id||'';
 const label=el('label',' Sales access'),sales=el('input');sales.type='checkbox';
 sales.checked=!!link?.sales&&!!user;label.prepend(sales);
 login.onchange=()=>{sales.checked=false;sales.disabled=!login.value};
 sales.disabled=!login.value;root.append(login,label);
 button('Save link',async e=>{
  const b=e.currentTarget;
  if(!confirm('Update the team link and Sales access? Existing login permissions stay in place.'))return;
  b.disabled=true;
  try{await save({contact:id,account:login.value,sales:sales.checked,previous:link?.changed_at||''})}
  catch(err){report(err.message,true);b.disabled=false}
 });
 button('Login & access settings',()=>settings(users.find(u=>u.id===login.value)));
}
