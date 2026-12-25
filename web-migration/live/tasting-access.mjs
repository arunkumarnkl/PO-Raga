// The module may narrow existing permissions. Ownership and role checks still
// run independently for each event, invitation, approval and payment.
const calendarRights=['view','export','days','settings'];
const bookingRights=['view','request','change','cancel','online'];
const teamRights=[...bookingRights,'export','remind','exception'];
export const tastingLimits={
 Director:[...calendarRights,'decideException'],
 Admin:[...calendarRights,'approve'],
 Operations:[...calendarRights,'approve'],
 Kitchen:['view','print'],
 Sales:[...teamRights,'deposit'],
 Planner:[...teamRights,'outcome'],
 Client:bookingRights
};
export function validTastingPolicy(policy){
 return !!policy&&typeof policy==='object'&&!Array.isArray(policy)&&
  Object.keys(policy).length===Object.keys(tastingLimits).length&&
  Object.entries(tastingLimits).every(([role,limit])=>{
   const values=policy[role];
   return Array.isArray(values)&&values.length<=limit.length&&new Set(values).size===values.length&&
    values.every(v=>limit.includes(v))&&
    (values.includes('view')||(!values.length&&!['Director','Admin'].includes(role)));
  });
}
export function tastingRoles(access){
 if(access.client)return ['Client'];
 if(access.kitchen)return ['Kitchen'];
 const roles=[];
 if(access.manager)roles.push(access.director?'Director':access.admin||access.session?.role==='Admin'?'Admin':'Operations');
 if(access.sales)roles.push('Sales');
 if(access.planner)roles.push('Planner');
 return roles;
}
export function tastingRights(access,policy){
 const roles=tastingRoles(access);
 const enabled=role=>roles.includes(role)&&!!policy[role]?.includes('view');
 const rights=Object.fromEntries(roles.filter(enabled).flatMap(r=>policy[r]).map(k=>[k,true]));
 const manage=enabled('Director')||enabled('Admin');
 return {enabled,rights,manage};
}
export function storedTastingPolicy(saved){
 if(!saved)return tastingLimits;
 // Existing calendars may have stored the previous kitchen configuration.
 if(Array.isArray(saved.Kitchen)&&saved.Kitchen.some(k=>['export','days','settings'].includes(k))){
  const old=saved.Kitchen;
  return {...saved,Kitchen:old.includes('view')?(old.includes('export')?['view','print']:['view']):[]};
 }
 return saved;
}
export async function tastingVisible(db,access){
 const row=await db.prepare("SELECT value FROM tasting_state WHERE id='access'").first();
 const policy=storedTastingPolicy(row?JSON.parse(row.value):null);
 return validTastingPolicy(policy)&&!!tastingRights(access,policy).rights.view;
}
