// Account-owned UI preferences share the existing layout store. The reserved
// key is excluded from the column layout API and its reset controls.
const key='gpreferencesv1';
export function validUiPreferences(p){
 if(!p||typeof p!=='object'||Array.isArray(p)||Object.keys(p).some(k=>!['group','favorites','landing','planningMode'].includes(k)))return false;
 const id=s=>typeof s==='string'&&/^[a-zA-Z0-9_-]{0,80}$/.test(s);
 return (p.group===undefined||['Home','Events','Menus','Operations','Finance','Reports','Settings'].includes(p.group))&&
  (p.favorites===undefined||Array.isArray(p.favorites)&&p.favorites.length<=40&&p.favorites.every(id))&&
  (p.landing===undefined||id(p.landing))&&
  (p.planningMode===undefined||['week','five','month','year'].includes(p.planningMode));
}
export async function uiPreferences(req,db,session,{json,fault,body,csrfOkay}){
 if(!session?.id||session.must_reset)return fault(403,'SIGN_IN_REQUIRED');
 if(!['GET','POST'].includes(req.method))return fault(405,'METHOD_NOT_ALLOWED');
 if(req.method==='POST'&&!csrfOkay(req,session))return fault(403,'CSRF_CHECK_FAILED');
 await db.prepare('CREATE TABLE IF NOT EXISTS staff_table_layouts(account TEXT NOT NULL, grid TEXT NOT NULL, layout TEXT NOT NULL, revision TEXT NOT NULL, PRIMARY KEY(account,grid))').run();
 const row=await db.prepare('SELECT layout,revision FROM staff_table_layouts WHERE account=? AND grid=?').bind(session.id,key).first();
 if(req.method==='GET')return json({preferences:row?JSON.parse(row.layout):{},revision:row?.revision||'',csrf:session.csrf_token});
 const input=await body(req,5000);
 if(!validUiPreferences(input.preferences)||typeof input.revision!=='string')return fault(422,'INVALID_PREFERENCES');
 const revision=crypto.randomUUID(),data=JSON.stringify(input.preferences);
 const result=await (input.revision
  ?db.prepare('UPDATE staff_table_layouts SET layout=?,revision=? WHERE account=? AND grid=? AND revision=?').bind(data,revision,session.id,key,input.revision)
  :db.prepare('INSERT OR IGNORE INTO staff_table_layouts(account,grid,layout,revision) VALUES(?,?,?,?)').bind(session.id,key,data,revision)).run();
 return result.meta.changes?json({revision}):fault(409,'PREFERENCES_CHANGED');
}
