// Layouts contain opaque column IDs and sizes only. Ownership comes from the session.
export async function tableLayouts(req,db,session,{json,fault,body,csrfOkay}){
 if(!session?.id||session.must_reset)return fault(403,'SIGN_IN_REQUIRED');
 if(!['GET','POST'].includes(req.method))return fault(405,'METHOD_NOT_ALLOWED');
 if(req.method==='POST'&&!csrfOkay(req,session))return fault(403,'CSRF_CHECK_FAILED');
 await db.prepare('CREATE TABLE IF NOT EXISTS staff_table_layouts(account TEXT NOT NULL, grid TEXT NOT NULL, layout TEXT NOT NULL, revision TEXT NOT NULL, PRIMARY KEY(account,grid))').run();
 const q=(s,...a)=>db.prepare(s).bind(...a),owner=session.id;
 if(req.method==='GET'){
  const rows=(await q("SELECT grid,layout,revision FROM staff_table_layouts WHERE account=? AND grid<>'gpreferencesv1'",owner).all()).results;
  return json({csrf:session.csrf_token,layouts:rows.map(r=>({grid:r.grid,revision:r.revision,columns:JSON.parse(r.layout)}))})
 }
 const {grid,columns,revision=''}=await body(req,25000);
 if(typeof grid!=='string'||grid==='gpreferencesv1'||!/^g[a-z0-9]{1,32}$/.test(grid)||typeof revision!=='string'||!Array.isArray(columns)||columns.length>160||
 new Set(columns.map(c=>c?.id)).size!==columns.length||columns.some(c=>typeof c?.id!=='string'||!/^c[a-z0-9]{1,32}$/.test(c.id)||typeof c.hide!=='boolean'||!Number.isInteger(c.width)||c.width!==0&&(c.width<48||c.width>800))||columns.length&&columns.every(c=>c.hide))return fault(422,'INVALID_LAYOUT');
 const data=JSON.stringify(columns.map(({id,width,hide})=>({id,width,hide}))),rev=crypto.randomUUID();
 const result=await (!columns.length?q('DELETE FROM staff_table_layouts WHERE account=? AND grid=? AND revision=?',owner,grid,revision):
 revision?q('UPDATE staff_table_layouts SET layout=?,revision=? WHERE account=? AND grid=? AND revision=?',data,rev,owner,grid,revision):
 q('INSERT OR IGNORE INTO staff_table_layouts SELECT ?,?,?,? WHERE (SELECT count(*) FROM staff_table_layouts WHERE account=?)<300',owner,grid,data,rev,owner)).run();
 return result.meta.changes?json({revision:columns.length?rev:''}):fault(409,'LAYOUT_CHANGED')
}
