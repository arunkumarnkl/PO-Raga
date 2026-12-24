const key=v=>String(v??'').trim().replace(/\.0+$/,'');
const stmt=(db,q,...args)=>db.prepare(q).bind(...args);
async function member(db,id,requireSales=true){
 const row=await stmt(db,"SELECT payload FROM po_master_snapshots WHERE dataset='contacts'").first();
 if(!row)return null;
 const [headers,...rows]=JSON.parse(row.payload);
 const matching=rows.filter(r=>key(r[headers.indexOf('id')])===id);
 if(matching.length!==1)return null;
 const value=k=>String(matching[0][headers.indexOf(k)]??'').trim();
 if(!value('name')||(requireSales&&(!value('email')||!['','Active'].includes(value('team_status')))))return null;
 return {display_name:value('name'),email:value('email'),phone:value('phone').replace(/^(7\d{9})(?:\.0+)?$/,'0$1')};
}
export async function teamProfile(db,account){
 const link=await stmt(db,'SELECT contact_id,sales FROM team_login_links WHERE account=?',account).first();
 if(link)return link.sales?member(db,link.contact_id):null;
 // Preserve previous invitations and access until an administrator links the account.
 return await stmt(db,'SELECT display_name,email,phone FROM sales_profiles WHERE account=? AND active=1',account).first()??null;
}
export async function setTeamLogin(db,session,x){
 const error=(status,message)=>Response.json({error:message,message},{status});
 if(session.role!=='Admin')return error(403,'Admin required');
 const id=key(x.contact),account=x.account;
 if(!/^\d+$/.test(id)||typeof account!=='string'||typeof x.sales!=='boolean'||typeof x.previous!=='string')return error(422,'Invalid team link');
 if((x.sales&&!account)||(account&&!await member(db,id,x.sales)))return error(422,'Choose an active member with a work email and login');
 const previous=await stmt(db,'SELECT account,changed_at FROM team_login_links WHERE contact_id=?',id).first();
 if((previous?.changed_at||'')!==x.previous)return error(409,'Team link changed. Reload the directory.');
 const change=account
  ?stmt(db,`INSERT INTO team_login_links(contact_id,account,sales,changed_by,changed_at)
    SELECT ?,?,?,?,? FROM auth_users u WHERE u.id=? AND NOT EXISTS(SELECT 1 FROM auth_user_deletions WHERE user_id=u.id)
    AND NOT EXISTS(SELECT 1 FROM auth_staff_access WHERE COALESCE(planner_contact_id,'')<>'' AND
      ((user_id=u.id AND planner_contact_id<>?) OR (user_id<>u.id AND planner_contact_id=?)))
    AND COALESCE((SELECT changed_at FROM team_login_links WHERE contact_id=?),'')=?
    ON CONFLICT(contact_id) DO UPDATE SET account=excluded.account,sales=excluded.sales,changed_by=excluded.changed_by,changed_at=excluded.changed_at`,
    id,account,+x.sales,session.id,new Date().toISOString(),account,id,id,id,x.previous)
  :stmt(db,'DELETE FROM team_login_links WHERE contact_id=? AND changed_at=?',id,x.previous);
 try{
  const [result]=await db.batch([change,stmt(db,'UPDATE sales_profiles SET active=0 WHERE changes()=1 AND account IN (?,?)',previous?.account||'',account)]);
  if(!result.meta.changes)return error(409,'Check the login and existing planner link. Refresh before saving.');
  return Response.json({ok:true});
 }catch(e){
  if(String(e).includes('UNIQUE'))return error(409,'That login is already linked to a team member.');
  throw e;
 }
}
